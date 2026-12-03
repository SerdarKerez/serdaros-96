"use client";
/* SerdarOS 96 — desktop shortcuts on a fixed grid (not movable), arrow-key navigation. */
import { useRef, useState } from "react";
import { getContent } from "@/lib/content-i18n";
import { useLang, type Lang } from "@/lib/i18n";
import { storage } from "@/lib/storage";
import { ICONS } from "@/components/icons";
import { metaFor } from "@/components/apps/registry";
import { getWS, useOS, useWM, type WS } from "./OSContext";

const CELL = { w: 94, h: 88, gapX: 10, gapY: 7, x0: 10, y0: 12 };
type Pos = { x: number; y: number };

function gridRows(ws: WS) {
  return Math.max(1, Math.floor((ws.h - 24 + CELL.gapY) / (CELL.h + CELL.gapY)));
}
function cellPos(i: number, ws: WS): Pos {
  const rows = gridRows(ws);
  const col = Math.floor(i / rows);
  const row = i % rows;
  return { x: CELL.x0 + col * (CELL.w + CELL.gapX), y: CELL.y0 + row * (CELL.h + CELL.gapY) };
}
function ids(lang: Lang): string[] {
  return getContent(lang).desktopIcons || [];
}
/** Fixed column-first grid; icons can't be moved. Older versions saved dragged positions: drop them. */
function layoutIcons(ws: WS, lang: Lang): Record<string, Pos> {
  storage.set("icons", null);
  const out: Record<string, Pos> = {};
  ids(lang).forEach((id, i) => {
    out[id] = cellPos(i, ws);
  });
  return out;
}

export default function DesktopIcons({
  selected,
  setSelected,
  iconsRef,
}: {
  selected: string | null;
  setSelected: (id: string | null) => void;
  iconsRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { openApp } = useOS();
  const { wm, ws, dispatch } = useWM();
  const touch = wm.touch;
  const { lang } = useLang();
  const [pos, setPos] = useState<Record<string, Pos>>(() => layoutIcons(getWS(), lang));
  const btns = useRef<Record<string, HTMLButtonElement | null>>({});
  const tap = useRef<{ pid: number; px: number; py: number; moved: boolean } | null>(null);

  // re-layout when the workspace changes size or we return to the desktop edition
  const [prev, setPrev] = useState({ ws, touch, lang });
  if (prev.ws !== ws || prev.touch !== touch || prev.lang !== lang) {
    setPrev({ ws, touch, lang });
    if (!touch) setPos(layoutIcons(ws, lang));
  }

  const focusNeighbour = (id: string, key: string) => {
    const a = pos[id];
    if (!a) return;
    let best: string | null = null;
    let bestD = Infinity;
    ids(lang).forEach((o) => {
      if (o === id || !pos[o]) return;
      const dx = pos[o].x - a.x;
      const dy = pos[o].y - a.y;
      const ok = key === "ArrowLeft" ? dx < -20 : key === "ArrowRight" ? dx > 20 : key === "ArrowUp" ? dy < -20 : dy > 20;
      if (!ok) return;
      const horiz = key === "ArrowLeft" || key === "ArrowRight";
      const d = horiz ? Math.abs(dx) + Math.abs(dy) * 3 : Math.abs(dy) + Math.abs(dx) * 3;
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    });
    if (best) {
      btns.current[best]?.focus();
      setSelected(best);
    }
  };

  return (
    <div ref={iconsRef} className="desktop__icons" role="group" aria-label="Desktop">
      {ids(lang).map((id) => {
        const m = metaFor(id, lang);
        const p = pos[id] || { x: 0, y: 0 };
        return (
          <button
            key={id}
            ref={(el) => {
              btns.current[id] = el;
            }}
            type="button"
            className="file-shortcut"
            data-id={id}
            aria-pressed={selected === id ? "true" : "false"}
            title={m.title}
            style={{ left: p.x, top: p.y }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              setSelected(id);
              dispatch({ type: "blur" });
              tap.current = e.pointerType === "touch" ? { pid: e.pointerId, px: e.clientX, py: e.clientY, moved: false } : null;
            }}
            onPointerMove={(e) => {
              const st = tap.current;
              if (st && e.pointerId === st.pid && Math.abs(e.clientX - st.px) + Math.abs(e.clientY - st.py) > 8) st.moved = true;
            }}
            onPointerUp={(e) => {
              const st = tap.current;
              tap.current = null;
              // touch: a single tap opens (no double tap on phones)
              if (st && e.pointerId === st.pid && !st.moved) openApp(id);
            }}
            onPointerCancel={() => { tap.current = null; }}
            onDragStart={(e) => e.preventDefault()}
            onDoubleClick={() => openApp(id)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                openApp(id);
                return;
              }
              if (e.key.indexOf("Arrow") !== 0) return;
              e.preventDefault();
              focusNeighbour(id, e.key);
            }}
            onFocus={() => setSelected(id)}
          >
            <span className="file-icon" dangerouslySetInnerHTML={{ __html: ICONS[m.icon] || ICONS.text || "" }} />
            <span>{m.title}</span>
          </button>
        );
      })}
    </div>
  );
}
