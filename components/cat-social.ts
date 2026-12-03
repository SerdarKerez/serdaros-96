/* SerdarOS 96 — cats reacting to each other. Each <Cat> registers a small controller; this "director"
   now and then (more often when they are close) plays a two-cat scene when both are idle on the same
   surface (the floor or the same window): nose boop, grooming, tag, play fight, cuddle nap, metal duet,
   high five. It also reacts to events: food envy, petting jealousy, "are you OK?" after a fall.
   A scene aborts as soon as one cat is clicked, dragged or its stats panel opens. */
import type { L } from "@/lib/i18n";
import { W } from "@/lib/cat-sprites";

export type Who = "komur" | "guest";
export type Pose = "sit" | "groom" | "knead" | "arch" | "sleep" | "headbang" | "brawl" | "crouch";
export type Side = "left" | "right" | "mid";

export interface CatCtl {
  who: Who;
  name: string;
  info(): { x: number; perch: HTMLElement | null; bounds: [number, number]; idle: boolean; hungry: boolean; busy: boolean };
  begin(): boolean;
  goto(x: number, speed?: number, run?: boolean): Promise<boolean>;
  pose(p: Pose, ms: number): Promise<boolean>;
  hop(): Promise<boolean>;
  face(x: number): void;
  say(l: L, side?: Side): void;
  hearts(): void;
  end(): void;
}

const cats = new Map<Who, CatCtl>();
export function registerCat(c: CatCtl): () => void {
  cats.set(c.who, c);
  return () => { if (cats.get(c.who) === c) cats.delete(c.who); };
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const ABORT = Symbol("abort");
async function ok(p: Promise<boolean> | Promise<boolean[]>) {
  const v = await p;
  if (Array.isArray(v) ? v.includes(false) : !v) throw ABORT;
}

type SceneId = "greet" | "groom" | "tag" | "fight" | "cuddle" | "duet" | "highfive";
let busy = false;
let lastScene = 0;
let lastId: SceneId | null = null;

/** Positions so that the two noses are `gap` px apart (negative = overlap), centred between the cats. */
function meet(l: CatCtl, r: CatCtl, gap: number): [number, number] {
  const a = l.info(), b = r.info();
  const [lo, hi] = a.bounds;
  const off = W - 8 + gap; // right cat x - left cat x
  const mid = (a.x + b.x + W) / 2;
  const lx = Math.max(lo, Math.min(hi - off, mid - (off + W) / 2));
  return [lx, lx + off];
}

/* ---------- scenes (i = initiator, o = other; l/r = left/right cat) ---------- */
type Ctx = { i: CatCtl; o: CatCtl; l: CatCtl; r: CatCtl };
const sideOf = (c: CatCtl, x: Ctx): Side => (c === x.l ? "right" : "left");

async function approach(x: Ctx, gap: number, speed = 70) {
  const [lx, rx] = meet(x.l, x.r, gap);
  await ok(Promise.all([x.l.goto(lx, speed), x.r.goto(rx, speed)]));
  x.l.face(rx + 200);
  x.r.face(lx - 200);
}
const talk = (x: Ctx, c: CatCtl, l: L) => c.say(l, sideOf(c, x));

const SCENES: Record<SceneId, (x: Ctx) => Promise<void>> = {
  async greet(x) {
    await approach(x, 2);
    talk(x, x.i, pick<L>([
      { tr: `Selam ${x.o.name}! Burun burun?`, en: `Hi ${x.o.name}! Nose boop?` },
      { tr: `${x.o.name}, bugün nasılsın?`, en: `${x.o.name}, how are you today?` },
      { tr: `Merhaba komşu!`, en: `Hello, neighbour!` },
    ]));
    x.i.hearts(); x.o.hearts();
    await wait(1900);
    talk(x, x.o, pick<L>([
      { tr: `Burnun soğukmuş, ${x.i.name}!`, en: `Your nose is cold, ${x.i.name}!` },
      { tr: "Mamasız ama mutlu.", en: "No food, but happy." },
      { tr: "Mrrp! Seni görmek güzel.", en: "Mrrp! Good to see you." },
    ]));
    await ok(Promise.all([x.i.pose("sit", 1800), x.o.pose("sit", 1800)]));
  },
  async groom(x) {
    await approach(x, -26);
    talk(x, x.i, { tr: "Tüylerin karışmış, dur düzelteyim.", en: "Your fur is a mess, let me fix it." });
    const both = Promise.all([x.i.pose("groom", 3600), x.o.pose("knead", 3600)]);
    await wait(1800);
    talk(x, x.o, pick<L>([
      { tr: "Kulağımın arkası da, lütfen… purrr.", en: "Behind the ear too, please… purrr." },
      { tr: `En iyi kuaför sensin, ${x.i.name}.`, en: `You're the best groomer, ${x.i.name}.` },
    ]));
    await ok(both);
    x.i.hearts(); x.o.hearts();
    await ok(Promise.all([x.i.pose("sit", 1200), x.o.pose("sit", 1200)]));
  },
  async tag(x) {
    const a = x.i.info(), b = x.o.info();
    const [lo, hi] = a.bounds;
    // the other cat flees to the far side from the initiator
    const fleeTo = b.x >= a.x ? hi : lo;
    const chaseTo = fleeTo === hi ? hi - W - 6 : lo + W + 6;
    x.i.face(b.x);
    talk(x, x.i, { tr: `Ebe sensin, ${x.o.name}!`, en: `Tag, you're it, ${x.o.name}!` });
    await ok(x.i.hop());
    const flee = (async () => {
      await wait(350);
      x.o.say({ tr: "Yakalayamazsın!", en: "Can't catch me!" });
      return x.o.goto(fleeTo, 175, true);
    })();
    await ok(Promise.all([x.i.goto(chaseTo, 140, true), flee]));
    x.i.face(fleeTo); x.o.face(chaseTo);
    x.i.say({ tr: "Hh hh… sonra hallederiz.", en: "Pant pant… we'll settle this later." });
    await ok(Promise.all([x.i.pose("sit", 1800), x.o.pose("sit", 1800)]));
    x.o.say({ tr: "Kazandım! 🏆", en: "I won! 🏆" });
    await wait(1200);
  },
  async fight(x) {
    await approach(x, 24);
    talk(x, x.i, { tr: "Pışşt!", en: "Hiss!" });
    const arch = Promise.all([x.i.pose("arch", 1700), x.o.pose("arch", 1700)]);
    await wait(800);
    talk(x, x.o, { tr: "Asıl sen pışşt!", en: "No, YOU hiss!" });
    await ok(arch);
    await ok(Promise.all([x.l.goto(x.l.info().x + 12, 120), x.r.goto(x.r.info().x - 12, 120)]));
    await ok(Promise.all([x.i.pose("brawl", 1900), x.o.pose("brawl", 1900)]));
    x.l.face(x.r.info().x); x.r.face(x.l.info().x);
    talk(x, x.o, { tr: "Tamam tamam, berabere.", en: "Okay, okay, it's a draw." });
    await ok(Promise.all([x.i.pose("sit", 1500), x.o.pose("sit", 1500)]));
    talk(x, x.i, { tr: "Bu seferlik…", en: "Just this once…" });
    await wait(1400);
  },
  async cuddle(x) {
    talk(x, x.i, { tr: `Biraz kestirelim mi, ${x.o.name}?`, en: `Nap time, ${x.o.name}?` });
    const [lx, rx] = meet(x.l, x.r, -34);
    await ok(Promise.all([x.l.goto(lx, 60), x.r.goto(rx, 60)]));
    x.l.face(rx + 200); x.r.face(lx - 200);
    talk(x, x.o, { tr: "Yer var, gel. Sıcacık.", en: "There's room, come. Nice and warm." });
    x.i.hearts(); x.o.hearts();
    await wait(1200);
    await ok(Promise.all([x.i.pose("sleep", 9000), x.o.pose("sleep", 9500)]));
    x.o.say({ tr: "Mrr… iyi uyudum.", en: "Mrr… that was a good nap." });
    await wait(800);
  },
  async duet(x) {
    await approach(x, 40);
    talk(x, x.i, pick<L>([
      { tr: `Riff'i sen çal, ${x.o.name}!`, en: `You play the riff, ${x.o.name}!` },
      { tr: "Metallica mı Gojira mı?", en: "Metallica or Gojira?" },
    ]));
    await wait(1200);
    talk(x, x.o, pick<L>([
      { tr: "Davul bende! \\m/", en: "I've got the drums! \\m/" },
      { tr: "İkisi de! Kafa sallıyoruz!", en: "Both! Let's headbang!" },
    ]));
    await ok(Promise.all([x.i.pose("headbang", 3800), x.o.pose("headbang", 3800)]));
    talk(x, x.i, { tr: "Turneye çıkıyoruz.", en: "We're going on tour." });
    await wait(1500);
  },
  async highfive(x) {
    await approach(x, 6);
    talk(x, x.i, { tr: "Çak bi' pati!", en: "Paw five!" });
    await wait(700);
    await ok(Promise.all([x.i.hop(), x.o.hop()]));
    x.i.hearts(); x.o.hearts();
    talk(x, x.o, { tr: "Pati! Takım olduk.", en: "Paw! We're a team now." });
    await ok(Promise.all([x.i.pose("sit", 1600), x.o.pose("sit", 1600)]));
  },
};

async function play(id: SceneId, i: CatCtl, o: CatCtl) {
  if (busy) return;
  if (!i.begin()) return;
  if (!o.begin()) { i.end(); return; }
  busy = true;
  lastId = id;
  const [l, r] = i.info().x <= o.info().x ? [i, o] : [o, i];
  try {
    await SCENES[id]({ i, o, l, r });
  } catch (e) {
    if (e !== ABORT) console.error(e);
  } finally {
    i.end();
    o.end();
    busy = false;
    lastScene = Date.now();
  }
}

function pair(): [CatCtl, CatCtl] | null {
  const a = cats.get("komur"), b = cats.get("guest");
  if (!a || !b) return null;
  return Math.random() < 0.5 ? [a, b] : [b, a];
}

/** Called about once a second while both cats exist. */
export function socialTick() {
  if (busy || Date.now() - lastScene < 25000) return;
  const p = pair();
  if (!p) return;
  const [i, o] = p;
  const a = i.info(), b = o.info();
  if (!a.idle || !b.idle || a.perch !== b.perch) return;
  const close = Math.abs(a.x - b.x) < 130;
  if (Math.random() > (close ? 1 / 6 : 1 / 45)) return;
  const roomy = a.bounds[1] - a.bounds[0] > 420;
  const pool = (Object.keys(SCENES) as SceneId[]).filter(
    (s) => s !== lastId && (s !== "tag" || roomy) && (s !== "cuddle" || (!a.hungry && !b.hungry)),
  );
  void play(pick(pool), i, o);
}

/** Console/testing: play a scene now. */
export function playScene(id: string): string {
  if (!(id in SCENES)) return "sahneler: " + Object.keys(SCENES).join(", ");
  const p = pair();
  if (!p) return "İkinci kedi yok: Misafir profilinden bir kedi seç.";
  if (busy) return "Bir sahne zaten oynuyor.";
  void play(id as SceneId, p[0], p[1]);
  return "▶ " + id;
}

/* ---------- reactions to events ---------- */
export function socialEvent(type: "fed" | "petted" | "landed", who: Who) {
  const me = cats.get(who);
  const other = cats.get(who === "komur" ? "guest" : "komur");
  if (!me || !other || busy) return;
  const a = me.info(), b = other.info();
  if (b.busy) return;
  const sameSurface = a.perch === b.perch;

  if (type === "fed") {
    if (!b.idle || !sameSurface || Math.random() > 0.7) return;
    if (!other.begin()) return;
    busy = true;
    void (async () => {
      try {
        const gap = 40;
        const tx = b.x < a.x ? a.x - W - gap : a.x + W + gap;
        other.say({ tr: `Bana da mama! ${me.name} hep yiyor.`, en: `Food for me too! ${me.name} always eats.` });
        await ok(other.goto(tx, 85));
        other.face(a.x);
        await wait(900);
        me.say(pick<L>([
          { tr: "Bu benim! Kendi mamanı bekle.", en: "This is mine! Wait for your own food." },
          { tr: "Paylaşmak mı? O ne demek?", en: "Sharing? What does that mean?" },
        ]));
        await ok(other.pose("sit", 2200));
        other.say({ tr: "Hıh. Sağ tıkla da bana da ver…", en: "Hmph. Right-click me and feed me too…" });
        await wait(1500);
      } catch (e) {
        if (e !== ABORT) console.error(e);
      } finally {
        other.end();
        busy = false;
        lastScene = Date.now();
      }
    })();
  } else if (type === "petted") {
    if (Math.random() > 0.3) return;
    setTimeout(() => other.say(pick<L>([
      { tr: "Ya ben? Beni de sev!", en: "What about me? Pet me too!" },
      { tr: `Neden hep ${me.name}?`, en: `Why always ${me.name}?` },
      { tr: "Ben de buradayım, miyav.", en: "I'm here too, meow." },
    ])), 900);
  } else if (type === "landed") {
    if (!sameSurface || Math.abs(a.x - b.x) > 300) return;
    setTimeout(() => other.say({ tr: `İyi misin, ${me.name}?`, en: `Are you okay, ${me.name}?` }), 500);
    setTimeout(() => me.say(pick<L>([
      { tr: "Dört ayak üstü, merak etme.", en: "All four paws, don't worry." },
      { tr: "Hiç olmamış gibi yapıyorum.", en: "I'm pretending that never happened." },
    ])), 2300);
  }
}
