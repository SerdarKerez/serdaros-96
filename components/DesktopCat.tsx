"use client";
/* SerdarOS 96 — desktop cats. Kömür (the site's black cat) plus the visitor's own cat, chosen and named
   in the guest profile. Each cat walks along the desktop floor (just above the taskbar), sits, grooms,
   yawns, stretches, naps and talks in a speech bubble. Click = pet (hearts + a line), right click /
   long press / Shift+F10 = stats panel (hunger, happiness, feeding). Drag a cat onto a window and it sits
   there (following the window); when the window closes or minimizes it falls back down. The layer ignores pointer events;
   only the sprite button is clickable. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useOS } from "@/components/os/OSContext";
import { useLang, type L } from "@/lib/i18n";
import { GUEST_STATS_KEY, KOMUR_KEY, hungerLevel, petCat, readCat } from "@/lib/cat-stats";
import { GUEST_CAT_EVENT, GUEST_CAT_KEY, H, W, framesFor, isCoat, type CoatId, type Frame, type GuestCat } from "@/lib/cat-sprites";
import CatStats from "./CatStats";
import { playScene, registerCat, socialEvent, socialTick, type CatCtl, type Pose, type Side } from "./cat-social";

const KOMUR = "Kömür";

const KOMUR_QUIPS: L[] = [
  { tr: "Miyav! Kod derlendi mi?", en: "Meow! Did the code compile?" },
  { tr: "Bir SELECT * daha görürsem klavyenin üstüne yatarım.", en: "One more SELECT * and I'm lying down on the keyboard." },
  { tr: "Mama > bug fix. Bilimsel gerçek.", en: "Food > bug fix. Scientific fact." },
  { tr: "Gitarı D Standard’a indir, biraz Pantera çal.", en: "Tune down to D Standard and play some Pantera." },
  { tr: "Commit mesajını düzgün yaz, miyav.", en: "Write a proper commit message, meow." },
  { tr: "Ben de veri mühendisiyim: kutuları ETL ediyorum.", en: "I'm a data engineer too: I ETL boxes." },
  { tr: "Mrrr… şu an 7/24 çalışan bir uyku servisiyim.", en: "Mrrr… right now I'm a 24/7 sleep service." },
  { tr: "Bug buldum! …Ah, sadece bir sinekmiş.", en: "Found a bug! …Oh, it's just a fly." },
  { tr: "Mouse dedin, kulağım dikildi.", en: "You said mouse? My ears perked up." },
  { tr: "Bu masaüstü benim bölgem. Tamam mı?", en: "This desktop is my territory. Got it?" },
  { tr: "Rammstein açınca kuyruğum kendi kendine sallanıyor.", en: "When Rammstein plays, my tail wags on its own." },
  { tr: "Sen veriyi temizle, ben tüylerimi temizlerim.", en: "You clean the data, I'll clean my fur." },
  { tr: "Klavye sıcak. Üstüne yatabilir miyim? Teşekkürler.", en: "The keyboard is warm. May I lie on it? Thanks." },
  { tr: "Bugün kaç commit attın? Ben üç kez esnedim.", en: "How many commits today? I yawned three times." },
  { tr: "Gojira çalarken bile uyuyabilirim. Yetenek.", en: "I can sleep even while Gojira plays. Talent." },
  { tr: "Pencereleri kapatma, arkalarında saklanıyorum.", en: "Don't close the windows, I hide behind them." },
];
const HUNGRY_QUIPS: L[] = [
  { tr: "Acıktım… sağ tıkla da bir mama ver.", en: "I'm hungry… right-click me and give me some food." },
  { tr: "Miyav! Mama kabı boş, haberin olsun.", en: "Meow! The food bowl is empty, just so you know." },
  { tr: "Karnım guruldarken kod review yapamam.", en: "I can't review code while my tummy is rumbling." },
  { tr: "404: Mama bulunamadı.", en: "404: Food not found." },
  { tr: "Sağ tıkla, menüde mama var. Biliyorum.", en: "Right-click me, there's food in that menu. I know it." },
];
const WAKE_QUIPS: L[] = [
  { tr: "Mrr? Uyuyordum ama…", en: "Mrr? I was sleeping…" },
  { tr: "Rüyamda sonsuz mama vardı!", en: "I dreamt of endless food!" },
  { tr: "Zzz… ha? Buradayım, buradayım!", en: "Zzz… huh? I'm here, I'm here!" },
];
const PURR: L[] = [
  { tr: "Purrrr…", en: "Purrrr…" },
  { tr: "Mrrrp!", en: "Mrrrp!" },
  { tr: "Miyav ♥", en: "Meow ♥" },
];

function guestQuips(name: string, owner: string): L[] {
  return [
    { tr: `Ben ${name}! ${KOMUR} abim bana burayı gezdiriyor.`, en: `I'm ${name}! Big brother ${KOMUR} is showing me around.` },
    { tr: `${owner}, beni seçtiğin için teşekkürler!`, en: `${owner}, thanks for choosing me!` },
    { tr: "Burası çok güzel bir masaüstü, miyav.", en: "This is a lovely desktop, meow." },
    { tr: `${KOMUR}'ün maması benimkinden büyük mü?`, en: `Is ${KOMUR}'s bowl bigger than mine?` },
    { tr: "Pencerelerin üstünde uyuyabilir miyim?", en: "Can I nap on top of the windows?" },
    { tr: "İmleci kovalamak en sevdiğim spor.", en: "Chasing the cursor is my favourite sport." },
    { tr: "Python öğreneceğim. Yılan değil mi o? Korkmuyorum!", en: "I'm going to learn Python. That's a snake, right? I'm not scared!" },
    { tr: "Bana sağ tıkla, nasıl olduğumu gör.", en: "Right-click me to see how I'm doing." },
  ];
}

/* ---------- visitor's cat (localStorage + same-tab event) ---------- */
const RAW_KEY = "serdaros-" + GUEST_CAT_KEY;
function subscribeGuest(cb: () => void) {
  window.addEventListener(GUEST_CAT_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(GUEST_CAT_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function guestSnapshot(): string | null {
  try { return window.localStorage.getItem(RAW_KEY); } catch { return null; }
}
function parseGuest(raw: string | null): GuestCat | null {
  if (!raw) return null;
  try {
    const g = JSON.parse(raw) as Partial<GuestCat>;
    return isCoat(g.coat) && typeof g.name === "string" && g.name.trim() ? { coat: g.coat, name: g.name.trim().slice(0, 16) } : null;
  } catch {
    return null;
  }
}

export default function DesktopCat() {
  const { ready, isTouch, profile } = useOS();
  const raw = useSyncExternalStore(subscribeGuest, guestSnapshot, () => null);
  const guest = useMemo(() => parseGuest(raw), [raw]);
  const owner = profile.saved ? profile.name : "";
  const gQuips = useMemo(() => (guest ? guestQuips(guest.name, owner || "Misafir") : []), [guest, owner]);
  const twoCats = ready && !isTouch && guest != null;
  useEffect(() => {
    if (!twoCats) return;
    const id = window.setInterval(socialTick, 1000);
    return () => window.clearInterval(id);
  }, [twoCats]);
  if (!ready || isTouch) return null;
  return (
    <>
      <Cat name={KOMUR} coat="komur" storeKey={KOMUR_KEY} quips={KOMUR_QUIPS} startAt={0.62} />
      {guest && (
        <Cat key={guest.coat + ":" + guest.name} name={guest.name} coat={guest.coat} storeKey={GUEST_STATS_KEY} quips={gQuips} startAt={0.28} guest />
      )}
    </>
  );
}

/* ---------- drag & drop / window perching lines ---------- */
const PICKUP_QUIPS: L[] = [
  { tr: "Hey! Nereye götürüyorsun beni?", en: "Hey! Where are you taking me?" },
  { tr: "Miyav! Yükseklik korkum var!", en: "Meow! I'm scared of heights!" },
  { tr: "Tamam, taşı… ama sakın düşürme.", en: "Fine, carry me… just don't drop me." },
  { tr: "Uçuyorum! Wheee!", en: "I'm flying! Wheee!" },
  { tr: "Ense kökümden tutma, ben kedi yavrusu değilim!", en: "Not by the scruff, I'm not a kitten!" },
];
const PERCH_QUIPS: L[] = [
  { tr: "Buradan manzara harika!", en: "The view from up here is great!" },
  { tr: "Yüksekten her şeyi görüyorum. Bug'ları da.", en: "I can see everything from up here. Bugs too." },
  { tr: "Bu pencerenin üstü sıcakmış, burada kalıyorum.", en: "This window is warm, I'm staying here." },
  { tr: "Atlamam, merak etme… belki.", en: "I won't jump, don't worry… probably." },
];
const perchOn = (title: string): L => ({ tr: `"${title}" artık benim tahtım.`, en: `"${title}" is my throne now.` });
const FALL_QUIPS: L[] = [
  { tr: "Ayy! Pencere nereye gitti?!", en: "Whoa! Where did the window go?!" },
  { tr: "Kim kapattı o pencereyi?!", en: "Who closed that window?!" },
  { tr: "Bir dahakine haber ver, miyav!", en: "Warn me next time, meow!" },
  { tr: "Dört ayak üstüne düştüm, tabii ki.", en: "Landed on all fours, obviously." },
];
const LAND_QUIPS: L[] = [
  { tr: "Pat! Dört ayak üstü.", en: "Thud! All four paws." },
  { tr: "Yere sağ salim indim. On üzerinden on.", en: "Landed safely. Ten out of ten." },
  { tr: "Bir daha yapalım mı?", en: "Shall we do that again?" },
];
const QUAKE_QUIPS: L[] = [
  { tr: "Deprem mi var?! Pencere sallanıyor!", en: "Earthquake?! The window is shaking!" },
  { tr: "Yavaş sür, arkada kedi var!", en: "Drive slowly, there's a cat on board!" },
];
const HOP_DOWN: L[] = [
  { tr: "Hop! Aşağı iniyorum.", en: "Hop! Coming down." },
  { tr: "Burası sıkıcılaştı, aşağıdayım.", en: "It got boring up here, I'm going down." },
];

const FUN_QUIPS: Record<string, L[]> = {
  knead: [
    { tr: "Purrr… yoğuruyorum, rahatsız etme.", en: "Purrr… kneading, do not disturb." },
    { tr: "Bu battaniye tam kıvamında.", en: "This blanket is just the right texture." },
  ],
  chase: [
    { tr: "Kuyruğum beni takip ediyor!", en: "My tail is following me!" },
    { tr: "Başım döndü… kim kazandı?", en: "I'm dizzy… who won?" },
  ],
  butterfly: [
    { tr: "Kelebek! Kelebek! Gel buraya!", en: "Butterfly! Butterfly! Come here!" },
    { tr: "Kaçtı… bir dahakine yakalarım.", en: "It got away… next time." },
  ],
  yarn: [
    { tr: "Yumak! En sevdiğim veri yapısı.", en: "Yarn! My favourite data structure." },
    { tr: "Bu yumağı tamamen dolaştıracağım.", en: "I'm going to tangle this yarn completely." },
  ],
  roll: [
    { tr: "Karnımı okşa! …Şaka, ısırırım.", en: "Rub my belly! …Kidding, I'll bite." },
    { tr: "Sırtüstü yatmak en iyi debug pozisyonu.", en: "Lying on my back is the best debugging position." },
  ],
  zoom: [
    { tr: "ZOOMIES! Gece 3 enerjisi!", en: "ZOOMIES! 3 a.m. energy!" },
    { tr: "Hh hh… neydi o şimdi?", en: "Pant pant… what was that?" },
  ],
  pounce: [
    { tr: "Yakaladım! …Hiçbir şeyi.", en: "Got it! …Nothing." },
    { tr: "Avcı modu: açık.", en: "Hunter mode: on." },
  ],
  arch: [
    { tr: "Pışşt! Orada bir şey vardı!", en: "Hiss! There was something there!" },
    { tr: "O gölge bana baktı!", en: "That shadow looked at me!" },
  ],
  sneeze: [
    { tr: "Hapşu! …Pardon.", en: "Achoo! …Excuse me." },
    { tr: "Hapşu! Toz mu var bu masaüstünde?", en: "Achoo! Is this desktop dusty?" },
  ],
  headbang: [
    { tr: "\\m/ Kafa sallama zamanı!", en: "\\m/ Headbang time!" },
    { tr: "Bu riff Pantera'dan mı?", en: "Is this riff Pantera?" },
    { tr: "Rammstein çalınca duramıyorum!", en: "Can't stop when Rammstein plays!" },
  ],
};
/** The 10 extra animations. Floor-only ones need room to run. */
const FUN = ["knead", "chase", "butterfly", "yarn", "roll", "zoom", "pounce", "arch", "sneeze", "headbang"] as const;
type Fun = (typeof FUN)[number];
const FLOOR_ONLY: Fun[] = ["yarn", "zoom", "chase", "pounce"];
/** Opening line and closing line of an animation. */
const START_Q: Partial<Record<Fun, number>> = { chase: 0, butterfly: 0, zoom: 0, pounce: 1 };

type Mode = "sit" | "walk" | "jump" | "groom" | "sleep" | "yawn" | "stretch" | "eat" | "drag" | "fall" | "social" | Fun;
const SPEED = 46;
const GRAVITY = 2200;
const pickL = (arr: L[]) => arr[Math.floor(Math.random() * arr.length)];

type CatProps = { name: string; coat: CoatId; storeKey: string; quips: L[]; startAt: number; guest?: boolean };
type DragApi = { start: () => void; move: (cx: number, cy: number) => void; end: (cx: number, cy: number) => void };
const isFun = (m: string): m is Fun => (FUN as readonly string[]).includes(m);

/* Console toy: kedi("roll") plays an animation on Kömür, kedi("yarn", "misafir") on the visitor's cat,
   kedi() lists the animations. */
const players = new Map<"komur" | "guest", (f: Fun) => void>();
function installConsole() {
  const w = window as unknown as Record<string, unknown>;
  if (w.kedi) return;
  w.kedi = (anim?: string, cat?: string) => {
    if (anim === "sahne" || anim === "scene") return playScene(cat ?? "");
    if (!anim || !isFun(anim)) return "kedi(animasyon, kedi?) — animasyonlar: " + FUN.join(", ") + ' · kedi: "komur" (varsayılan) veya "misafir" · iki kedi birlikte: kedi("sahne", "greet")';
    const who = cat && /^(misafir|guest|2)$/i.test(cat) ? "guest" : "komur";
    const play = players.get(who);
    if (!play) return who === "guest" ? "Misafir kedisi yok: Misafir profilinden bir kedi seç." : "Kedi hazır değil.";
    play(anim);
    return "▶ " + anim;
  };
}

function Cat({ name, coat, storeKey, quips, startAt, guest }: CatProps) {
  const { lang, t } = useLang();
  const frames = framesFor(coat);
  const langRef = useRef(lang);
  const quipsRef = useRef(quips);
  useEffect(() => { langRef.current = lang; quipsRef.current = quips; });

  const layerRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [frame, setFrameState] = useState<Frame>("sit");
  const [dirLeft, setDirLeft] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [sleeping, setSleeping] = useState(false);
  const [eating, setEating] = useState(false);
  const [held, setHeld] = useState(false);
  const [falling, setFalling] = useState(false);
  const [landing, setLanding] = useState(0);
  const [up, setUp] = useState(false);
  const [anim, setAnim] = useState<string | null>(null);
  const yarnRef = useRef<HTMLSpanElement>(null);
  const [bubble, setBubble] = useState<{ id: number; text: string } | null>(null);
  const [bubbleSide, setBubbleSide] = useState<"mid" | "left" | "right">("mid");
  const [bubbleForce, setBubbleForce] = useState<Side | null>(null);
  const [bubbleBelow, setBubbleBelow] = useState(false);
  const [hearts, setHearts] = useState<number[]>([]);
  const [panel, setPanel] = useState<{ left: number; bottom: number } | null>(null);

  const clickRef = useRef<() => void>(() => {});
  const eatRef = useRef<() => void>(() => {});
  const petRef = useRef<() => void>(() => {});
  const dragApi = useRef<DragApi>({ start() {}, move() {}, end() {} });
  const pausedRef = useRef(false);
  const press = useRef<{ pid: number; x: number; y: number; dragging: boolean; timer?: ReturnType<typeof setTimeout>; longFired: boolean } | null>(null);
  const suppressClick = useRef(false);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const say = useCallback((l: L, ms = 3800, side: Side | null = null) => {
    clearTimeout(bubbleTimer.current);
    setBubble({ id: Date.now(), text: l[langRef.current] });
    setBubbleForce(side);
    bubbleTimer.current = setTimeout(() => { setBubble(null); setBubbleForce(null); }, ms);
  }, []);
  const addHearts = useCallback(() => {
    const id = Date.now();
    setHearts((h) => [...h.slice(-4), id]);
    setTimeout(() => setHearts((h) => h.filter((x) => x !== id)), 1100);
  }, []);

  const openStats = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    const w = Math.min(300, window.innerWidth - 16);
    const cx = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const catTop = r ? r.top : window.innerHeight - 100;
    // above the cat; on a high window there may be no room, then keep it on screen
    const bottom = Math.max(8, Math.min(window.innerHeight - catTop + 12, window.innerHeight - 360));
    setPanel({ left: Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, cx - w / 2))), bottom: Math.round(bottom) });
  }, []);
  const closeStats = useCallback(() => setPanel(null), []);
  const focusCat = useCallback(() => btnRef.current?.focus({ preventScroll: true }), []);
  const onFed = useCallback(() => eatRef.current(), []);
  const onPet = useCallback(() => petRef.current(), []);
  useEffect(() => { pausedRef.current = panel != null; }, [panel]);
  useEffect(() => () => clearTimeout(bubbleTimer.current), []);

  useEffect(() => {
    const layer = layerRef.current, btn = btnRef.current;
    if (!layer || !btn) return;
    const reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    // x: left edge (viewport px). y: height of the cat's feet above the desktop floor (px).
    let x = 0, y = 0, vy = 0, dir = 1, target = 0, mode: Mode = "sit", modeUntil = 0, modeT0 = 0, jumpY = 0;
    let frame: Frame = "sit", stepAcc = 0, legs = 0, raf: number | null = null, last = 0, nextQuip = 0, lastQuip = -1;
    let lastDirLeft = false, lastSide = "mid", lastUp = false, lastBelow = false;
    let nextChat = performance.now() + 15000 + Math.random() * 25000;
    let lastBeg = 0, lastQuake = 0, fallStartY = 0;
    // yarn ball (viewport x, velocity) and per-animation scratch values
    let yarnX = 0, yarnV = 0, bats = 0, funX0 = 0, lastFlip = 0, lastFun: Fun | null = null;
    // two-cat scenes (see cat-social.ts): the director drives this cat step by step
    type Social = { sub: "hold" | "goto" | "pose" | "hop"; t0: number; tx: number; speed: number; run: boolean; pose: Pose; until: number; resolve: ((v: boolean) => void) | null };
    let social: Social | null = null;
    const who = guest ? "guest" : "komur";
    function socialStep(next: Partial<Social>): Promise<boolean> {
      const s = social;
      if (!s || mode !== "social") return Promise.resolve(false);
      s.resolve?.(true);
      return new Promise((res) => { Object.assign(s, next, { t0: performance.now(), resolve: res }); });
    }
    function socialDone(v: boolean) {
      if (!social) return;
      const r = social.resolve;
      social.resolve = null;
      social.sub = "hold";
      social.t0 = performance.now();
      r?.(v);
    }
    // the window the cat is sitting on (null = desktop floor)
    let perch: { el: HTMLElement; relX: number; lx: number; ly: number } | null = null;
    let jumpTimer: ReturnType<typeof setTimeout> | undefined;
    let landTimer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;

    const isHungry = () => {
      const l = hungerLevel(readCat(storeKey).satiety);
      return l === "hungry" || l === "starving";
    };
    function floorBottom() {
      const tb = document.querySelector(".taskbar");
      const h = tb && tb.getBoundingClientRect().height;
      return h && h < 200 ? h : 48;
    }
    const floorTop = () => window.innerHeight - floorBottom();
    const maxX = () => Math.max(0, window.innerWidth - W - 4);
    /** Visible window rect, or null if closed / minimized. */
    function winRect(el: HTMLElement): DOMRect | null {
      if (!el.isConnected || el.hidden) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    }
    /** y for feet resting on top of a window (maximized windows: sit on the title bar). */
    const surfaceY = (r: DOMRect) => floorTop() - Math.max(r.top, H + 2);
    const bounds = (): [number, number] => {
      const r = perch && winRect(perch.el);
      return r ? [Math.max(0, r.left), Math.max(Math.max(0, r.left), Math.min(maxX(), r.right - W))] : [0, maxX()];
    };
    function setFrame(f: Frame) {
      if (f === frame) return;
      frame = f;
      setFrameState(f);
    }
    function setMode(m: Mode, now: number, dur: number) {
      if (mode === "social" && m !== "social") {
        const s = social;
        social = null;
        setSleeping(false);
        s?.resolve?.(false);
      }
      if (mode === "sleep" && m !== "sleep") setSleeping(false);
      if (mode === "eat" && m !== "eat") setEating(false);
      if (mode === "drag" && m !== "drag") setHeld(false);
      if (mode === "fall" && m !== "fall") setFalling(false);
      mode = m; modeT0 = now; modeUntil = now + dur;
      setAnim(isFun(m) ? m : null);
      if (m === "sleep") setSleeping(true);
      if (m === "eat") setEating(true);
      if (m === "drag") setHeld(true);
      if (m === "fall") setFalling(true);
    }
    function place() {
      layer!.style.bottom = floorBottom() + "px";
      btn!.style.transform = "translate3d(" + Math.round(x) + "px," + Math.round(-(y + jumpY)) + "px,0)";
      const left = dir < 0;
      if (left !== lastDirLeft) { lastDirLeft = left; setDirLeft(left); }
      const side = x < 90 ? "left" : x > window.innerWidth - W - 110 ? "right" : "mid";
      if (side !== lastSide) { lastSide = side; setBubbleSide(side as "mid" | "left" | "right"); }
      if (yarnRef.current) yarnRef.current.style.transform = "translate3d(" + Math.round(yarnX) + "px," + Math.round(-y) + "px,0) rotate(" + Math.round(yarnX * 6) + "deg)";
      const isUp = y > 1 || mode === "drag" || mode === "fall";
      if (isUp !== lastUp) { lastUp = isUp; setUp(isUp); }
      // near the top of the screen the bubble goes below the cat
      const below = floorTop() - y - H < 80;
      if (below !== lastBelow) { lastBelow = below; setBubbleBelow(below); }
    }
    function land(now: number, onto: HTMLElement | null) {
      const height = fallStartY - y;
      vy = 0;
      setMode("sit", now, 1600 + Math.random() * 1500);
      if (!(reduced && reduced.matches)) {
        setLanding(Date.now());
        clearTimeout(landTimer);
        landTimer = setTimeout(() => setLanding(0), 450);
      }
      if (onto) {
        const r = winRect(onto)!;
        perch = { el: onto, relX: x - r.left, lx: r.left, ly: r.top };
        const title = onto.getAttribute("aria-label");
        say(title && Math.random() < 0.5 ? perchOn(title) : pickL(PERCH_QUIPS));
      } else if (height > 140) {
        say(pickL(LAND_QUIPS));
      }
      if (height > 80) setTimeout(() => socialEvent("landed", who), 50);
    }
    function startFall(now: number, quip?: L[]) {
      perch = null;
      jumpY = 0;
      fallStartY = y;
      setMode("fall", now, Infinity);
      if (quip) say(pickL(quip));
    }
    function startFun(f: Fun, now: number) {
      const [lo, hi] = bounds();
      lastFun = f;
      funX0 = x;
      jumpY = 0;
      const qi = START_Q[f];
      if (qi !== undefined) say(FUN_QUIPS[f][qi], 2800);
      else if (Math.random() < 0.7 || f === "sneeze" || f === "headbang") say(pickL(FUN_QUIPS[f]), 3000);
      switch (f) {
        case "chase": lastFlip = now; setMode(f, now, 2600); break;
        case "butterfly": setMode(f, now, 5200); break;
        case "yarn":
          bats = 0;
          yarnX = Math.max(lo, Math.min(hi + W - 14, x + (dir > 0 ? W + 30 : -44)));
          yarnV = 0;
          setMode(f, now, 14000);
          break;
        case "zoom":
          target = x - lo > hi - x ? lo : hi;
          dir = target >= x ? 1 : -1;
          setMode(f, now, 8000);
          break;
        case "pounce": setMode(f, now, 2000); break;
        case "arch": setMode(f, now, 1700); break;
        case "sneeze": setMode(f, now, 1500); break;
        case "headbang": setMode(f, now, 3600); break;
        default: setMode(f, now, 3200);
      }
    }
    function pickFun(): Fun {
      const [lo, hi] = bounds();
      const roomy = hi - lo > 220;
      const pool = FUN.filter((f) => f !== lastFun && (roomy || !FLOOR_ONLY.includes(f)));
      return pool[Math.floor(Math.random() * pool.length)];
    }
    function decide(now: number) {
      if (reduced && reduced.matches) { setMode("sit", now, 4000); return; }
      const hungry = isHungry();
      if (hungry && now - lastBeg > 45000 && Math.random() < 0.5) {
        lastBeg = now;
        say(pickL(HUNGRY_QUIPS));
      }
      const r = Math.random();
      if (pausedRef.current) {
        if (r < 0.25) setMode("groom", now, 2400 + Math.random() * 1600);
        else if (r < 0.35) setMode("yawn", now, 1100);
        else setMode("sit", now, 1500 + Math.random() * 2000);
        return;
      }
      // on a window: now and then hop down to the floor
      if (perch && r < 0.07) {
        vy = -320;
        startFall(now, HOP_DOWN);
        return;
      }
      // hungry cats nap less and wander more (looking for food)
      const table: [Mode, number][] = hungry
        ? [["sit", 0.36], ["walk", 0.38], ["groom", 0.05], ["yawn", 0.05], ["stretch", 0.05], ["sleep", 0.05], ["knead", 0.06]]
        : [["sit", 0.2], ["walk", 0.26], ["groom", 0.09], ["yawn", 0.05], ["stretch", 0.05], ["sleep", 0.08], ["knead", 0.27]];
      const r2 = Math.random();
      let acc = 0, pick: Mode = "sit";
      for (const [m, p] of table) { acc += p; if (r2 < acc) { pick = m; break; } }
      if (pick === "walk" && mode === "walk") pick = "sit";
      // "knead" in the table stands for "one of the 10 extra animations"
      if (pick === "knead") { startFun(pickFun(), now); return; }
      if (pick === "walk") {
        const [lo, hi] = bounds();
        if (hi - lo < 20) { setMode("sit", now, 2500); return; }
        const dist = 60 + Math.random() * Math.min(420, hi - lo);
        const goRight = x < lo + 40 ? true : x > hi - 40 ? false : Math.random() < 0.5;
        target = Math.max(lo, Math.min(hi, x + (goRight ? dist : -dist)));
        dir = target >= x ? 1 : -1;
        setMode("walk", now, Infinity);
      } else if (pick === "groom") setMode("groom", now, 2400 + Math.random() * 1800);
      else if (pick === "yawn") setMode("yawn", now, 1200);
      else if (pick === "stretch") setMode("stretch", now, 1500);
      else if (pick === "sleep") setMode("sleep", now, 9000 + Math.random() * 9000);
      else setMode("sit", now, 1700 + Math.random() * 3800);
    }
    function tickSocial(s: Social, now: number, dt: number) {
      const e = now - s.t0;
      if (s.sub === "goto") {
        const d = s.tx - x;
        if (Math.abs(d) <= 1.5 || e > 12000) {
          x = Math.abs(d) <= 1.5 ? s.tx : x;
          jumpY = 0;
          if (s.run) setAnim(null);
          socialDone(true);
        } else {
          dir = d > 0 ? 1 : -1;
          const st = Math.min(Math.abs(d), s.speed * dt);
          x += dir * st;
          stepAcc += st;
          if (stepAcc > (s.run ? 9 : 7)) { stepAcc = 0; legs ^= 1; }
          jumpY = s.run ? Math.abs(Math.sin(e / 70)) * 3 : 0;
          setFrame(legs ? "walkB" : "walkA");
        }
      } else if (s.sub === "pose") {
        const p = s.pose;
        const alt = (ms: number, a: Frame, b: Frame) => (Math.floor(e / ms) % 2 ? b : a);
        if (p === "groom") setFrame(alt(320, "groomA", "groomB"));
        else if (p === "knead") setFrame(alt(280, "kneadA", "kneadB"));
        else if (p === "arch") setFrame("arch");
        else if (p === "sleep") setFrame(alt(1100, "sleepA", "sleepB"));
        else if (p === "headbang") setFrame(alt(200, "sit", "headDown"));
        else if (p === "brawl") setFrame(alt(90, "walkA", "walkB"));
        else if (p === "crouch") setFrame("crouch");
        else setFrame(Math.floor(now / 250) % 24 === 5 ? "blink" : "sit");
        if (now >= s.until) {
          if (p === "sleep") setSleeping(false);
          setAnim(null);
          socialDone(true);
        }
      } else if (s.sub === "hop") {
        const k = e / 420;
        if (k >= 1) { jumpY = 0; socialDone(true); }
        else jumpY = 4 * 22 * k * (1 - k);
        setFrame("walkA");
      } else {
        setFrame(Math.floor(now / 250) % 24 === 5 ? "blink" : "sit");
      }
    }
    function endFun(now: number, f: Fun) {
      jumpY = 0;
      const qi = START_Q[f];
      if (qi !== undefined) say(FUN_QUIPS[f][1 - qi], 2800);
      setMode("sit", now, 1800 + Math.random() * 1500);
    }
    function tickFun(f: Fun, now: number, dt: number) {
      const e = now - modeT0;
      const [lo, hi] = bounds();
      switch (f) {
        case "knead":
          setFrame(Math.floor(e / 280) % 2 ? "kneadB" : "kneadA");
          break;
        case "chase": {
          // spin after the tail: quick direction flips with little hops
          if (now - lastFlip > 240) { lastFlip = now; dir = -dir; }
          x += dir * 70 * dt;
          if (Math.abs(x - funX0) > 26) x = funX0 + Math.sign(x - funX0) * 26;
          jumpY = Math.abs(Math.sin(e / 120)) * 6;
          setFrame(Math.floor(e / 90) % 2 ? "walkB" : "walkA");
          break;
        }
        case "butterfly": {
          // watch the butterfly, then leap at it every ~1.1 s
          const k = (e % 1100) / 1100;
          const j = (k - 0.6) / 0.4;
          jumpY = k > 0.6 ? 4 * 30 * j * (1 - j) : 0;
          setFrame(k > 0.6 ? "walkA" : Math.floor(e / 400) % 3 === 0 ? "blink" : "sit");
          break;
        }
        case "yarn": {
          // roll the yarn, chase it, bat it again (3 times)
          yarnX += yarnV * dt;
          yarnV *= Math.pow(0.18, dt);
          if (yarnX < lo) { yarnX = lo; yarnV = Math.abs(yarnV) * 0.6; }
          if (yarnX > hi + W - 14) { yarnX = hi + W - 14; yarnV = -Math.abs(yarnV) * 0.6; }
          const catNose = dir > 0 ? x + W - 8 : x + 8;
          const gap = yarnX + 7 - catNose;
          if (Math.abs(yarnV) < 25 && Math.abs(gap) < 10) {
            if (bats >= 3) { endFun(now, f); say(FUN_QUIPS.yarn[1], 2800); return; }
            bats++;
            yarnV = (gap >= 0 ? 1 : -1) * (170 + Math.random() * 120);
          } else if (Math.abs(yarnV) < 60) {
            dir = gap >= 0 ? 1 : -1;
            x += dir * 75 * dt;
            stepAcc += 75 * dt;
            if (stepAcc > 7) { stepAcc = 0; legs ^= 1; }
          }
          setFrame(Math.abs(yarnV) >= 60 ? "crouch" : legs ? "walkB" : "walkA");
          break;
        }
        case "roll":
          setFrame(Math.floor(e / 420) % 2 ? "rollB" : "rollA");
          break;
        case "zoom": {
          const stepX = 250 * dt * dir;
          x += stepX;
          stepAcc += Math.abs(stepX);
          if (stepAcc > 9) { stepAcc = 0; legs ^= 1; }
          jumpY = Math.abs(Math.sin(e / 70)) * 3;
          setFrame(legs ? "walkB" : "walkA");
          if ((dir > 0 && x >= target) || (dir < 0 && x <= target) || x <= lo || x >= hi) {
            x = Math.max(lo, Math.min(hi, x));
            endFun(now, f);
            return;
          }
          break;
        }
        case "pounce": {
          // crouch + butt wiggle, then leap forward ~90 px
          if (e < 1300) setFrame("crouch");
          else {
            const k = Math.min(1, (e - 1300) / 450);
            x = Math.max(lo, Math.min(hi, funX0 + dir * 90 * k));
            jumpY = 4 * 32 * k * (1 - k);
            setFrame("walkA");
            if (k >= 1) { endFun(now, f); return; }
          }
          break;
        }
        case "arch":
          setFrame("arch");
          break;
        case "sneeze":
          setFrame(e < 650 ? (Math.floor(e / 160) % 2 ? "blink" : "yawn") : "sneeze");
          break;
        case "headbang":
          setFrame(Math.floor(e / 200) % 2 ? "headDown" : "sit");
          break;
      }
      if (now >= modeUntil) endFun(now, f);
    }
    /** Window tops the falling cat crosses this frame (feet from prevBottom to newBottom, viewport px). */
    function findLanding(prevBottom: number, newBottom: number): { el: HTMLElement; top: number } | null {
      const cx = x + W / 2;
      let best: { el: HTMLElement; top: number } | null = null;
      document.querySelectorAll<HTMLElement>(".desktop-window").forEach((el) => {
        const r = winRect(el);
        if (!r || cx < r.left + 6 || cx > r.right - 6) return;
        const top = Math.max(r.top, H + 2);
        if (top >= prevBottom - 0.5 && top <= newBottom && (!best || top < best.top)) best = { el, top };
      });
      return best;
    }
    function tick(ts: number) {
      raf = null;
      if (!alive) return;
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
      last = ts;
      const now = performance.now();
      const still = !!(reduced && reduced.matches);
      if (pausedRef.current && mode === "walk") setMode("sit", now, 1000);

      // follow the window we sit on; fall if it was closed or minimized
      if (perch && mode !== "drag") {
        const r = winRect(perch.el);
        if (!r) {
          startFall(now, FALL_QUIPS);
        } else {
          if ((Math.abs(r.left - perch.lx) > 2 || Math.abs(r.top - perch.ly) > 2) && now - lastQuake > 9000 && mode !== "sleep") {
            lastQuake = now;
            say(pickL(QUAKE_QUIPS), 2600);
          }
          perch.lx = r.left; perch.ly = r.top;
          x = r.left + perch.relX;
          y = surfaceY(r);
          if (y < 0) y = 0;
        }
      }

      if (mode === "drag") {
        setFrame(Math.floor(now / 180) % 2 ? "walkB" : "walkA");
      } else if (mode === "fall") {
        vy += GRAVITY * dt;
        const ft = floorTop();
        const prevBottom = ft - y;
        y -= vy * dt;
        const newBottom = ft - y;
        setFrame("walkB");
        const hit = vy > 0 ? findLanding(prevBottom, newBottom) : null;
        if (hit) { y = ft - hit.top; land(now, hit.el); }
        else if (y <= 0) { y = 0; land(now, null); }
      } else if (mode === "jump") {
        const k = (now - modeT0) / 520;
        if (k >= 1) { jumpY = 0; setMode("sit", now, 1500); }
        else jumpY = 4 * 34 * k * (1 - k);
        setFrame("walkA");
      } else if (mode === "social" && social) {
        tickSocial(social, now, dt);
      } else if (isFun(mode) && !still) {
        tickFun(mode, now, dt);
      } else if (mode === "walk" && !still) {
        const stepX = SPEED * dt * dir;
        x += stepX;
        stepAcc += Math.abs(stepX);
        if (stepAcc > 7) { stepAcc = 0; legs ^= 1; }
        setFrame(legs ? "walkB" : "walkA");
        if ((dir > 0 && x >= target) || (dir < 0 && x <= target)) { x = target; decide(now); }
      } else {
        const e = now - modeT0;
        if (mode === "groom") setFrame(Math.floor(e / 320) % 2 ? "groomB" : "groomA");
        else if (mode === "sleep") setFrame(Math.floor(e / 1100) % 2 ? "sleepB" : "sleepA");
        else if (mode === "eat") setFrame(Math.floor(e / 260) % 2 ? "eatB" : "eatA");
        else if (mode === "yawn") setFrame("yawn");
        else if (mode === "stretch") setFrame("stretch");
        else {
          // sitting / idle: occasional blink and tail flick
          const phase = Math.floor(now / 250) % 24;
          setFrame(phase === 5 ? "blink" : phase >= 14 && phase <= 16 ? "tail" : "sit");
        }
        if (now >= modeUntil) {
          if (mode === "eat") { setMode("sit", now, 2000); say(pickL(PURR), 2500); }
          else if (mode === "sleep") { setMode("stretch", now, 1500); }
          else decide(now);
        }
      }
      // now and then the cat says something on its own
      if (now >= nextChat) {
        nextChat = now + 25000 + Math.random() * 35000;
        if (mode !== "sleep" && mode !== "drag" && mode !== "fall" && mode !== "social" && !pausedRef.current && Math.random() < 0.45) {
          say(pickL(isHungry() ? HUNGRY_QUIPS : perch && Math.random() < 0.4 ? PERCH_QUIPS : quipsRef.current));
        }
      }
      if (mode !== "drag" && mode !== "fall") {
        const [lo, hi] = bounds();
        x = Math.max(lo, Math.min(hi, x));
        if (perch) { const r = winRect(perch.el); if (r) perch.relX = x - r.left; }
      }
      place();
      loop();
    }
    function loop() {
      if (raf || !alive || document.hidden) return;
      raf = requestAnimationFrame(tick);
    }

    clickRef.current = () => {
      const now = performance.now();
      if (mode === "drag" || mode === "fall") return;
      petCat(storeKey);
      if (mode === "sleep") {
        setMode("stretch", now, 1500);
        say(pickL(WAKE_QUIPS));
        return;
      }
      addHearts();
      socialEvent("petted", who);
      if (!(reduced && reduced.matches) && mode !== "jump" && mode !== "eat") {
        setMode("jump", now, 520);
        setJumping(true);
        clearTimeout(jumpTimer);
        jumpTimer = setTimeout(() => setJumping(false), 520);
      }
      if (now < nextQuip) return;
      nextQuip = now + 1200;
      if (isHungry() && Math.random() < 0.6) { say(pickL(HUNGRY_QUIPS)); return; }
      const list = quipsRef.current;
      let i: number;
      do { i = Math.floor(Math.random() * list.length); } while (i === lastQuip && list.length > 1);
      lastQuip = i;
      say(list[i]);
    };
    petRef.current = () => {
      if (mode === "drag" || mode === "fall") return;
      const now = performance.now();
      petCat(storeKey);
      addHearts();
      jumpY = 0;
      say(pickL(mode === "sleep" ? WAKE_QUIPS : PURR), 2400);
      lastFun = "knead";
      setMode("knead", now, 3000);
      socialEvent("petted", who);
    };
    eatRef.current = () => {
      if (mode === "drag" || mode === "fall") return;
      const now = performance.now();
      jumpY = 0;
      setMode("eat", now, reduced && reduced.matches ? 1500 : 3200);
      addHearts();
      socialEvent("fed", who);
    };
    dragApi.current = {
      start() {
        const now = performance.now();
        perch = null;
        jumpY = 0;
        vy = 0;
        setMode("drag", now, Infinity);
        say(pickL(PICKUP_QUIPS), 2600);
      },
      move(cx, cy) {
        const ft = floorTop();
        x = Math.max(0, Math.min(maxX(), cx - W / 2));
        y = Math.max(0, Math.min(ft - H, ft - (cy + H / 2)));
        place();
      },
      end(cx, cy) {
        const now = performance.now();
        // dropped onto a window? Pick the topmost window under the pointer.
        let win: HTMLElement | null = null;
        for (const el of document.elementsFromPoint(cx, cy)) {
          if (el.closest(".scat")) continue;
          win = (el as HTMLElement).closest<HTMLElement>(".desktop-window");
          break;
        }
        const r = win && winRect(win);
        if (win && r) {
          const feet = floorTop() - y;
          const top = Math.max(r.top, H + 2);
          if (feet > top) {
            // dropped onto the window body: climb onto its top edge with a hop
            x = Math.max(r.left, Math.min(r.right - W, x));
            y = Math.max(0, surfaceY(r));
            fallStartY = y;
            land(now, win);
            setMode("jump", now, 520);
            return;
          }
        }
        startFall(now);
      },
    };

    const IDLE: Mode[] = ["sit", "walk", "groom", "yawn", "stretch"];
    const ctl: CatCtl = {
      who,
      name,
      info: () => ({
        x,
        perch: perch?.el ?? null,
        bounds: bounds(),
        idle: !pausedRef.current && IDLE.includes(mode),
        hungry: isHungry(),
        busy: pausedRef.current || mode === "drag" || mode === "fall" || mode === "social",
      }),
      begin() {
        if (pausedRef.current || mode === "drag" || mode === "fall") return false;
        const now = performance.now();
        jumpY = 0;
        setMode("social", now, Infinity);
        social = { sub: "hold", t0: now, tx: x, speed: 60, run: false, pose: "sit", until: 0, resolve: null };
        return true;
      },
      goto(tx, speed = 65, run = false) {
        const [lo, hi] = bounds();
        if (run) setAnim("zoom");
        return socialStep({ sub: "goto", tx: Math.max(lo, Math.min(hi, tx)), speed, run });
      },
      pose(p, ms) {
        setAnim(p === "arch" || p === "headbang" || p === "brawl" ? p : null);
        setSleeping(p === "sleep");
        return socialStep({ sub: "pose", pose: p, until: performance.now() + ms });
      },
      hop() { return socialStep({ sub: "hop" }); },
      face(tx) { dir = tx >= x + W / 2 ? 1 : -1; },
      say(l, side) { say(l, 2600, side ?? null); },
      hearts() { addHearts(); },
      end() { if (mode === "social") setMode("sit", performance.now(), 1500 + Math.random() * 2500); },
    };
    const unregister = registerCat(ctl);

    // console: kedi("roll") / kedi("yarn", "misafir")
    const player = (f: Fun) => {
      if (mode === "drag" || mode === "fall") return;
      startFun(f, performance.now()); // on a narrow window the moves stay within its edges
    };
    players.set(who, player);
    installConsole();

    function onVis() { last = 0; loop(); }
    function onResize() {
      x = Math.min(x, maxX());
      if (!perch && mode !== "drag") y = Math.min(y, Math.max(0, floorTop() - H));
      place();
    }
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("resize", onResize);

    x = Math.min(maxX(), Math.max(0, window.innerWidth * startAt));
    modeUntil = performance.now() + 2500;
    place();
    loop();

    return () => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(jumpTimer);
      clearTimeout(landTimer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      clickRef.current = () => {};
      eatRef.current = () => {};
      petRef.current = () => {};
      if (players.get(who) === player) players.delete(who);
      unregister();
      dragApi.current = { start() {}, move() {}, end() {} };
    };
  }, [storeKey, startAt, say, addHearts, guest, name]);

  const endPress = () => {
    const p = press.current;
    if (p) clearTimeout(p.timer);
    press.current = null;
  };

  const cls =
    "scat__cat" +
    (jumping ? " scat__cat--jump" : "") +
    (held ? " scat__cat--held" : "") +
    (falling ? " scat__cat--falling" : "") +
    (landing ? " scat__cat--land" : "");

  return (
    <div className={"scat" + (guest ? " scat--guest" : "") + (up ? " scat--up" : "")} ref={layerRef}>
      <button
        type="button"
        ref={btnRef}
        className={cls}
        data-anim={anim ?? undefined}
        aria-label={
          name +
          (guest ? t(" — senin kedin", " — your cat") : t(" — masaüstü kedisi", " — the desktop cat")) +
          t(" (sürükleyip pencerelerin üstüne bırakabilirsin; durum için sağ tık veya Shift+F10)", " (drag it onto a window; right-click or Shift+F10 for stats)")
        }
        aria-haspopup="dialog"
        aria-expanded={panel != null}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressClick.current) { suppressClick.current = false; return; }
          clickRef.current();
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (press.current?.dragging) return;
          if (panel) closeStats(); else openStats();
        }}
        onKeyDown={(e) => {
          if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
            e.preventDefault();
            e.stopPropagation();
            openStats();
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          suppressClick.current = false;
          const p = { pid: e.pointerId, x: e.clientX, y: e.clientY, dragging: false, longFired: false } as NonNullable<typeof press.current>;
          press.current = p;
          // capture right away: the cat may walk out from under the pointer before the drag starts
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
          if (e.pointerType === "touch") {
            p.timer = setTimeout(() => {
              if (press.current === p && !p.dragging) { p.longFired = true; suppressClick.current = true; openStats(); }
            }, 550);
          }
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p || e.pointerId !== p.pid) return;
          if (!p.dragging) {
            if (p.longFired || Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
            p.dragging = true;
            clearTimeout(p.timer);
            if (panel) closeStats();
            dragApi.current.start();
          }
          dragApi.current.move(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          const p = press.current;
          if (p && e.pointerId === p.pid && p.dragging) {
            suppressClick.current = true;
            dragApi.current.end(e.clientX, e.clientY);
          }
          endPress();
        }}
        onPointerCancel={(e) => {
          const p = press.current;
          if (p && e.pointerId === p.pid && p.dragging) dragApi.current.end(e.clientX, e.clientY);
          endPress();
        }}
        onDragStart={(e) => e.preventDefault()}
      >
        <span className="scat__shadow" />
        {eating && <span className="scat__bowl" data-dir={dirLeft ? "left" : "right"} aria-hidden="true" />}
        <span className="scat__sprite" data-dir={dirLeft ? "left" : "right"} dangerouslySetInnerHTML={{ __html: frames[frame] }} />
        {landing > 0 && (
          <span key={landing} className="scat__dust" aria-hidden="true">
            <i /><i /><i />
          </span>
        )}
        {anim === "butterfly" && <span className="scat__fly" data-dir={dirLeft ? "left" : "right"} aria-hidden="true"><i /><i /></span>}
        {anim === "headbang" && (
          <span className="scat__notes" aria-hidden="true"><i>♪</i><i>♫</i><i>♪</i></span>
        )}
        {anim === "zoom" && <span className="scat__speed" data-dir={dirLeft ? "left" : "right"} aria-hidden="true"><i /><i /><i /></span>}
        {anim === "arch" && <span className="scat__alert" aria-hidden="true">!</span>}
        {anim === "brawl" && (
          <span className="scat__brawl" data-dir={dirLeft ? "left" : "right"} aria-hidden="true"><i>✶</i><i>✦</i><i>✶</i></span>
        )}
        {anim === "sneeze" && <span className="scat__sneeze" data-dir={dirLeft ? "left" : "right"} aria-hidden="true"><i /><i /><i /></span>}
        {sleeping && (
          <span className="scat__zzz" aria-hidden="true">
            <i>z</i><i>z</i><i>Z</i>
          </span>
        )}
        {hearts.map((h, i) => (
          <span key={h} className="scat__heart" style={{ left: 22 + ((i * 13) % 30) + "px" }} aria-hidden="true">♥</span>
        ))}
        {bubble && (
          <span key={bubble.id} className={"scat__bubble scat__bubble--" + (bubbleForce ?? bubbleSide) + (bubbleBelow ? " scat__bubble--below" : "")} aria-hidden="true">
            {bubble.text}
          </span>
        )}
        <span className="scat__name">{name}</span>
      </button>
      {anim === "yarn" && <span ref={yarnRef} className="scat__yarn" aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">{bubble ? name + ": " + bubble.text : ""}</span>
      {panel && (
        <CatStats name={name} storeKey={storeKey} left={panel.left} bottom={panel.bottom} onClose={closeStats} onFed={onFed} onPet={onPet} returnFocus={focusCat} />
      )}
    </div>
  );
}
