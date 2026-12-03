"use client";
/* Kömür's stats panel: opens on right click / long press on the desktop cat.
   Shows hunger (from real elapsed time), happiness, age and feeding history; one food every 10 minutes. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLang } from "@/lib/i18n";
import { FOOD_EVERY_MS, feedCat, hungerLevel, readCat, type CatStats as Stats, type HungerLevel } from "@/lib/cat-stats";

const LEVEL: Record<HungerLevel, { tr: string; en: string; cls: string }> = {
  full: { tr: "Tok", en: "Full", cls: "ok" },
  peckish: { tr: "Hafif aç", en: "Peckish", cls: "mid" },
  hungry: { tr: "Aç", en: "Hungry", cls: "warn" },
  starving: { tr: "Çok aç!", en: "Starving!", cls: "bad" },
};

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

type Props = { name: string; storeKey: string; left: number; bottom: number; onClose: () => void; onFed: () => void; onPet: () => void; returnFocus: () => void };

export default function CatStats({ name, storeKey, left, bottom, onClose, onFed, onPet, returnFocus }: Props) {
  const { lang, t } = useLang();
  const [now, setNow] = useState(() => Date.now());
  const [stats, setStats] = useState<Stats>(() => readCat(storeKey));
  const [note, setNote] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      setStats(readCat(storeKey, n));
    }, 1000);
    return () => window.clearInterval(id);
  }, [storeKey]);

  useEffect(() => {
    feedRef.current?.focus({ preventScroll: true });
    const close = () => { onClose(); returnFocus(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement;
      if (!rootRef.current?.contains(el) && !el.closest?.(".scat__cat")) onClose();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose, returnFocus]);

  const [petCooling, setPetCooling] = useState(false);
  function pet() {
    if (petCooling) return;
    onPet();
    setStats(readCat(storeKey));
    setNote(t(name + " mırlıyor… ♥", name + " is purring… ♥"));
    setPetCooling(true);
    window.setTimeout(() => setPetCooling(false), 1500);
  }

  function feed() {
    const { result, stats: s } = feedCat(storeKey);
    setStats(s);
    setNow(Date.now());
    if (result === "fed") {
      const msg = t("Nyam nyam! " + name + " mamasını bitirdi.", "Nom nom! " + name + " finished the food.");
      setNote(msg);
      onFed();
    } else if (result === "full") {
      setNote(t(name + " tok, şimdi mama istemiyor.", name + " is full and doesn't want food right now."));
    } else {
      setNote(t("Mama henüz hazır değil.", "Food isn't ready yet."));
    }
  }

  const lvl = LEVEL[hungerLevel(stats.satiety)];
  const ageMs = now - stats.born;
  const age =
    ageMs < 3600e3
      ? t(Math.max(1, Math.floor(ageMs / 60e3)) + " dakika", Math.max(1, Math.floor(ageMs / 60e3)) + " min")
      : ageMs < 86400e3
        ? t(Math.floor(ageMs / 3600e3) + " saat", Math.floor(ageMs / 3600e3) + " h")
        : t(Math.floor(ageMs / 86400e3) + " gün", Math.floor(ageMs / 86400e3) + " days");
  const ago = (ts: number) => {
    const m = Math.floor((now - ts) / 60e3);
    if (m < 1) return t("az önce", "just now");
    if (m < 60) return t(m + " dk önce", m + " min ago");
    const h = Math.floor(m / 60);
    if (h < 24) return t(h + " sa önce", h + " h ago");
    return t(Math.floor(h / 24) + " gün önce", Math.floor(h / 24) + " days ago");
  };
  const wait = stats.nextFood - now;
  const full = stats.satiety >= 100;
  const progress = stats.foodReady ? 100 : Math.round(((FOOD_EVERY_MS - wait) / FOOD_EVERY_MS) * 100);

  return createPortal(
    <div
      ref={rootRef}
      className="cat-stats"
      role="dialog"
      aria-label={t(name + " — durum", name + " — stats")}
      style={{ left, bottom }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="cat-stats__title">
        <span>{name}.exe — {t("Durum", "Stats")}</span>
        <button type="button" aria-label={t("Kapat", "Close")} onClick={() => { onClose(); returnFocus(); }}>✕</button>
      </div>
      <div className="cat-stats__body">
        <p className="cat-stats__mood">
          {t("Ruh hali", "Mood")}: <b className={"cat-stats__lvl cat-stats__lvl--" + lvl.cls}>{lvl[lang]}</b>
        </p>

        <div className="cat-stats__row">
          <span>{t("Açlık", "Hunger")}</span>
          <span className="cat-stats__bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stats.hunger} aria-label={t("Açlık", "Hunger")}>
            <span className={"cat-stats__fill cat-stats__fill--" + lvl.cls} style={{ width: stats.hunger + "%" }} />
          </span>
          <b>{stats.hunger}%</b>
        </div>
        <div className="cat-stats__row">
          <span>{t("Mutluluk", "Happiness")}</span>
          <span className="cat-stats__bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stats.happiness} aria-label={t("Mutluluk", "Happiness")}>
            <span className="cat-stats__fill cat-stats__fill--happy" style={{ width: stats.happiness + "%" }} />
          </span>
          <b>{stats.happiness}%</b>
        </div>

        <dl className="cat-stats__facts">
          <div><dt>{t("Yaş", "Age")}</dt><dd>{age}</dd></div>
          <div><dt>{t("Yediği mama", "Meals eaten")}</dt><dd>{stats.feeds}</dd></div>
          <div><dt>{t("Son mama", "Last meal")}</dt><dd>{stats.lastFed ? ago(stats.lastFed) : t("hiç", "never")}</dd></div>
        </dl>

        <div className="cat-stats__food">
          <div className="cat-stats__food-head">
            <span>🥫 {t("Mama", "Food")}: <b>{stats.foodReady ? t("1 adet hazır", "1 ready") : "0"}</b></span>
            {!stats.foodReady && <span className="cat-stats__timer">{t("Sıradaki: ", "Next: ") + mmss(wait)}</span>}
          </div>
          <span className="cat-stats__bar cat-stats__bar--thin" aria-hidden="true">
            <span className="cat-stats__fill cat-stats__fill--food" style={{ width: progress + "%" }} />
          </span>
          <div className="cat-stats__actions">
            <button ref={feedRef} type="button" className="cat-stats__feed" onClick={feed} disabled={!stats.foodReady || full}>
              {full ? t("Tok, mama istemiyor", "Full, no food wanted") : stats.foodReady ? t("🥫 Mamayı ver", "🥫 Give food") : t("Mama bekleniyor…", "Waiting for food…")}
            </button>
            <button type="button" className="cat-stats__pet" onClick={pet} disabled={petCooling} aria-label={t(name + "'ı sev", "Pet " + name)}>
              ♥ {t("Sev", "Pet")}
            </button>
          </div>
          <p className="cat-stats__hint">{t("Her 10 dakikada 1 mama kazanırsın. Sevmek mutluluğu artırır.", "You earn 1 food every 10 minutes. Petting raises happiness.")}</p>
          <p className="cat-stats__note" role="status">{note ?? ""}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
