"use client";
/* SerdarOS 96 — desktop cats. Kömür (the site's black cat) plus the visitor's own cat, chosen and named
   in the guest profile. Each cat walks along the desktop floor (just above the taskbar), sits, grooms,
   yawns, stretches, naps and talks in a speech bubble. Click = pet (hearts + a line), right click /
   long press / Shift+F10 = stats panel (hunger, happiness, feeding). The layer ignores pointer events;
   only the sprite button is clickable. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useOS } from "@/components/os/OSContext";
import { useLang, type L } from "@/lib/i18n";
import { GUEST_STATS_KEY, KOMUR_KEY, hungerLevel, petCat, readCat } from "@/lib/cat-stats";
import { GUEST_CAT_EVENT, GUEST_CAT_KEY, W, framesFor, isCoat, type CoatId, type Frame, type GuestCat } from "@/lib/cat-sprites";
import CatStats from "./CatStats";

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

type Mode = "sit" | "walk" | "jump" | "groom" | "sleep" | "yawn" | "stretch" | "eat";
const SPEED = 46;
const pickL = (arr: L[]) => arr[Math.floor(Math.random() * arr.length)];

type CatProps = { name: string; coat: CoatId; storeKey: string; quips: L[]; startAt: number; guest?: boolean };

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
  const [bubble, setBubble] = useState<{ id: number; text: string } | null>(null);
  const [bubbleSide, setBubbleSide] = useState<"mid" | "left" | "right">("mid");
  const [hearts, setHearts] = useState<number[]>([]);
  const [panel, setPanel] = useState<{ left: number; bottom: number } | null>(null);

  const clickRef = useRef<() => void>(() => {});
  const eatRef = useRef<() => void>(() => {});
  const pausedRef = useRef(false);
  const longPress = useRef<{ timer?: ReturnType<typeof setTimeout>; x: number; y: number; fired: boolean }>({ x: 0, y: 0, fired: false });
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const say = useCallback((l: L, ms = 3800) => {
    clearTimeout(bubbleTimer.current);
    setBubble({ id: Date.now(), text: l[langRef.current] });
    bubbleTimer.current = setTimeout(() => setBubble(null), ms);
  }, []);
  const addHearts = useCallback(() => {
    const id = Date.now();
    setHearts((h) => [...h.slice(-4), id]);
    setTimeout(() => setHearts((h) => h.filter((x) => x !== id)), 1100);
  }, []);

  const openStats = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    const tb = document.querySelector(".taskbar");
    const tbH = tb ? tb.getBoundingClientRect().height : 48;
    const w = Math.min(300, window.innerWidth - 16);
    const cx = r ? r.left + r.width / 2 : window.innerWidth / 2;
    setPanel({ left: Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, cx - w / 2))), bottom: Math.round(tbH + 56) });
  }, []);
  const closeStats = useCallback(() => setPanel(null), []);
  const focusCat = useCallback(() => btnRef.current?.focus({ preventScroll: true }), []);
  const onFed = useCallback(() => eatRef.current(), []);
  useEffect(() => { pausedRef.current = panel != null; }, [panel]);
  useEffect(() => () => clearTimeout(bubbleTimer.current), []);

  useEffect(() => {
    const layer = layerRef.current, btn = btnRef.current;
    if (!layer || !btn) return;
    const reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    let x = 0, dir = 1, target = 0, mode: Mode = "sit", modeUntil = 0, modeT0 = 0, jumpY = 0;
    let frame: Frame = "sit", stepAcc = 0, legs = 0, raf: number | null = null, last = 0, nextQuip = 0, lastQuip = -1;
    let lastDirLeft = false, lastSide = "mid";
    let nextChat = performance.now() + 15000 + Math.random() * 25000;
    let lastBeg = 0;
    let jumpTimer: ReturnType<typeof setTimeout> | undefined;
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
    const maxX = () => Math.max(0, window.innerWidth - W - 4);
    function setFrame(f: Frame) {
      if (f === frame) return;
      frame = f;
      setFrameState(f);
    }
    function setMode(m: Mode, now: number, dur: number) {
      if (mode === "sleep" && m !== "sleep") setSleeping(false);
      if (mode === "eat" && m !== "eat") setEating(false);
      mode = m; modeT0 = now; modeUntil = now + dur;
      if (m === "sleep") setSleeping(true);
      if (m === "eat") setEating(true);
    }
    function place() {
      layer!.style.bottom = floorBottom() + "px";
      btn!.style.transform = "translate3d(" + Math.round(x) + "px," + Math.round(-jumpY) + "px,0)";
      const left = dir < 0;
      if (left !== lastDirLeft) { lastDirLeft = left; setDirLeft(left); }
      const side = x < 90 ? "left" : x > window.innerWidth - W - 110 ? "right" : "mid";
      if (side !== lastSide) { lastSide = side; setBubbleSide(side as "mid" | "left" | "right"); }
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
      // hungry cats nap less and wander more (looking for food)
      const table: [Mode, number][] = hungry
        ? [["sit", 0.4], ["walk", 0.4], ["groom", 0.05], ["yawn", 0.05], ["stretch", 0.05], ["sleep", 0.05]]
        : [["sit", 0.28], ["walk", 0.34], ["groom", 0.13], ["yawn", 0.07], ["stretch", 0.08], ["sleep", 0.1]];
      let acc = 0, pick: Mode = "sit";
      for (const [m, p] of table) { acc += p; if (r < acc) { pick = m; break; } }
      if (pick === "walk" && mode === "walk") pick = "sit";
      if (pick === "walk") {
        const mx = maxX();
        const dist = 80 + Math.random() * Math.min(420, mx);
        const goRight = x < 40 ? true : x > mx - 40 ? false : Math.random() < 0.5;
        target = Math.max(0, Math.min(mx, x + (goRight ? dist : -dist)));
        dir = target >= x ? 1 : -1;
        setMode("walk", now, Infinity);
      } else if (pick === "groom") setMode("groom", now, 2400 + Math.random() * 1800);
      else if (pick === "yawn") setMode("yawn", now, 1200);
      else if (pick === "stretch") setMode("stretch", now, 1500);
      else if (pick === "sleep") setMode("sleep", now, 9000 + Math.random() * 9000);
      else setMode("sit", now, 1700 + Math.random() * 3800);
    }
    function tick(ts: number) {
      raf = null;
      if (!alive) return;
      const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
      last = ts;
      const now = performance.now();
      const still = !!(reduced && reduced.matches);
      if (pausedRef.current && mode === "walk") setMode("sit", now, 1000);

      if (mode === "jump") {
        const k = (now - modeT0) / 520;
        if (k >= 1) { jumpY = 0; setMode("sit", now, 1500); }
        else jumpY = 4 * 34 * k * (1 - k);
        setFrame("walkA");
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
        if (mode !== "sleep" && !pausedRef.current && Math.random() < 0.45) say(pickL(isHungry() ? HUNGRY_QUIPS : quipsRef.current));
      }
      x = Math.max(0, Math.min(maxX(), x));
      place();
      loop();
    }
    function loop() {
      if (raf || !alive || document.hidden) return;
      raf = requestAnimationFrame(tick);
    }

    clickRef.current = () => {
      const now = performance.now();
      petCat(storeKey);
      if (mode === "sleep") {
        setMode("stretch", now, 1500);
        say(pickL(WAKE_QUIPS));
        return;
      }
      addHearts();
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
    eatRef.current = () => {
      const now = performance.now();
      jumpY = 0;
      setMode("eat", now, reduced && reduced.matches ? 1500 : 3200);
      addHearts();
    };

    function onVis() { last = 0; loop(); }
    function onResize() { x = Math.min(x, maxX()); place(); }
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
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      clickRef.current = () => {};
      eatRef.current = () => {};
    };
  }, [storeKey, startAt, say, addHearts]);

  const clearLongPress = () => { clearTimeout(longPress.current.timer); longPress.current.timer = undefined; };

  return (
    <div className={"scat" + (guest ? " scat--guest" : "")} ref={layerRef}>
      <button
        type="button"
        ref={btnRef}
        className={"scat__cat" + (jumping ? " scat__cat--jump" : "")}
        aria-label={name + (guest ? t(" — senin kedin", " — your cat") : t(" — masaüstü kedisi", " — the desktop cat")) + t(" (durum için sağ tık veya Shift+F10)", " (right-click or Shift+F10 for stats)")}
        aria-haspopup="dialog"
        aria-expanded={panel != null}
        onClick={(e) => {
          e.stopPropagation();
          if (longPress.current.fired) { longPress.current.fired = false; return; }
          clickRef.current();
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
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
          if (e.pointerType !== "touch") return;
          const lp = longPress.current;
          lp.fired = false;
          lp.x = e.clientX;
          lp.y = e.clientY;
          clearTimeout(lp.timer);
          lp.timer = setTimeout(() => { lp.fired = true; openStats(); }, 550);
        }}
        onPointerMove={(e) => {
          const lp = longPress.current;
          if (lp.timer && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) clearLongPress();
        }}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
      >
        <span className="scat__shadow" />
        {eating && <span className="scat__bowl" data-dir={dirLeft ? "left" : "right"} aria-hidden="true" />}
        <span className="scat__sprite" data-dir={dirLeft ? "left" : "right"} dangerouslySetInnerHTML={{ __html: frames[frame] }} />
        {sleeping && (
          <span className="scat__zzz" aria-hidden="true">
            <i>z</i><i>z</i><i>Z</i>
          </span>
        )}
        {hearts.map((h, i) => (
          <span key={h} className="scat__heart" style={{ left: 22 + ((i * 13) % 30) + "px" }} aria-hidden="true">♥</span>
        ))}
        {bubble && (
          <span key={bubble.id} className={"scat__bubble scat__bubble--" + bubbleSide} aria-hidden="true">{bubble.text}</span>
        )}
        <span className="scat__name">{name}</span>
      </button>
      <span className="sr-only" aria-live="polite">{bubble ? name + ": " + bubble.text : ""}</span>
      {panel && (
        <CatStats name={name} storeKey={storeKey} left={panel.left} bottom={panel.bottom} onClose={closeStats} onFed={onFed} returnFocus={focusCat} />
      )}
    </div>
  );
}

