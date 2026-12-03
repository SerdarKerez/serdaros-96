/* Pixel-art desktop cats: shared sprite rows, coat palettes and SVG rendering.
   Rows are 18x11, facing right. K body, G soft edge, E eye, P nose/tongue, Z closed eye.
   Coats with `stripes` paint every third body column on the back in the stripe colour. */
import type { L } from "@/lib/i18n";

export const GW = 18, GH = 11, SCALE = 4;
export const W = GW * SCALE, H = GH * SCALE;

const WALK_A = [
  ".............K...K",
  "K............KK.KK",
  "K............KKKKK",
  ".K...........KEKEK",
  "..K..........KKKKP",
  "..KKKKKKKKKKKKKKK.",
  "...KKKKKKKKKKKKKK.",
  "...KKKKKKKKKKKKK..",
  "...KGKKKKKKKKKGK..",
  "...K.K......K.K...",
  "..K...K....K...K..",
];
const WALK_B = WALK_A.slice(0, 9).concat(["....KK.......KK...", "....KK.......KK..."]);
const SIT = [
  "..........K...K...",
  "..........KK.KK...",
  "..........KKKKK...",
  "..........KEKEK...",
  "..........KKKKP...",
  ".........KKKKK....",
  "........KKKKKK....",
  ".......KKKKKKK....",
  ".......KKKKKKK....",
  "..K....KKKKKKKK...",
  "...KKKKKKGKKGKK...",
];
const SIT_BLINK = SIT.slice(0, 3).concat(["..........KZKZK..."], SIT.slice(4));
const SIT_TAIL = SIT.slice(0, 8).concat([".K.....KKKKKKK....", "..K....KKKKKKKK...", "...KKKKKKGKKGKK..."]);
// grooming: paw up to the face, tongue out / eyes shut
const GROOM_A = SIT.slice(0, 4).concat(["..........KKKKPP..", ".........KKKKKKK..", "........KKKKKK.K..", ...SIT.slice(7)]);
const GROOM_B = SIT.slice(0, 3).concat(["..........KZKZK...", "..........KKKKKK..", ".........KKKKKKK..", "........KKKKKK....", ...SIT.slice(7)]);
// yawn: eyes shut, mouth open
const YAWN = SIT.slice(0, 3).concat(["..........KZKZK...", "..........KKKPP...", "..........KPPK....", ...SIT.slice(6)]);
// eating: head down towards the bowl
const EAT_A = [
  "..................",
  "..................",
  "........KKKKK.....",
  ".......KKKKKKK....",
  ".......KKKKKKKK.K.",
  "..K....KKKKKKKKKK.",
  "...K...KKKKKKKKKKK",
  "...K...KKKKKKKKZKZ",
  "....K..KKKKKKKKKKK",
  "...KK..KKKKKKKKKKP",
  "...KKKKKKGKKGKK...",
];
const EAT_B = EAT_A.slice(0, 8).concat(["....K..KKKKKKKKKKK", "...KK..KKKKKKKKKKK", "...KKKKKKGKKGKKP.."]);
// sleeping loaf, tail wrapped
const SLEEP_A = [
  "..................",
  "..................",
  "..................",
  "..................",
  "............K...K.",
  "............KK.KK.",
  "......KKKKKKKKKKK.",
  "....KKKKKKKKKZKZK.",
  "...KKKKKKKKKKKKKKP",
  "..KKKKKKKKKKKKKKK.",
  ".KKGKKKKKKKKKKKGK.",
];
const SLEEP_B = SLEEP_A.slice(0, 6).concat(["......KKKKKKKKKKK.", "....KKKKKKKKKZKZK.", "...KKKKKKKKKKKKKKP", "..KKKKKKKKKKKKKKK.", "KKKGKKKKKKKKKKKGK."]);
// stretch: front paws forward, back up
const STRETCH = [
  "..................",
  "K.................",
  ".K................",
  "..KKKKKK..........",
  "..KKKKKKKK........",
  "...KKKKKKKKK..K...K",
  "...KGKKKKKKKKKKK.KK",
  "...K.KKKKKKKKKKKKKK",
  "...K..K...KKKKKEKEK",
  "...K..K......KKKKKP",
  "..KK..KK....KKKKKK.",
].map((r) => r.slice(0, 18));

const fix = (rows: string[]) => rows.map((r) => (r + ".".repeat(GW)).slice(0, GW));
// kneading: happy closed eyes, front paws pressing in turn
const KNEAD_BASE = SIT.slice(0, 3).concat(["..........KZKZK..."], SIT.slice(4, 9));
const KNEAD_A = KNEAD_BASE.concat(["..K....KKGKKKKK...", "...KKKKKK.KKGKK..."]);
const KNEAD_B = KNEAD_BASE.concat(["..K....KKKKKGKK...", "...KKKKKKGKK.KK..."]);
// rolling on its back, paws in the air
const ROLL_A = fix([
  "..................",
  "..................",
  "....K..K...K..K...",
  "....K..K...K..K...",
  "...KKKKKKKKKKKKK..",
  "..KGGGGGGGGGGGGKK.",
  ".KKKKKKKKKKKKKKKKK",
  "K.KKKKKKKKKKKKKZKZ",
  "K..KKKKKKKKKKKKKKP",
  ".K...........KK.KK",
  "..................",
]);
const ROLL_B = fix(["..................", "..................", "...K..K.....K..K..", "....K..K...K..K..."].concat(ROLL_A.slice(4)));
// hunting crouch, rear up
const CROUCH = fix([
  "..................",
  "..................",
  "..................",
  "..................",
  "K............K...K",
  ".K...........KK.KK",
  "..KKKKKKKK...KKKKK",
  "..KKKKKKKKKKKKEKEK",
  "...KKKKKKKKKKKKKKP",
  "...KGKKKKKKKKKGKK.",
  "..KK.KK.....KK.KK.",
]);
// spooked: arched back, tail up, standing tall
const ARCH = fix([
  "..K...............",
  "..K.....KKKK......",
  "...K..KKKKKKKK.K.K",
  "...K.KKKKKKKKKKKKK",
  "....KKKKKKKKKKEKEK",
  "....KKKKKKKKKKKKKP",
  ".....KK.....KK.K..",
  ".....K.......K....",
  ".....K.......K....",
  ".....K.......K....",
  "....KK......KK....",
]);
// sneeze: eyes shut, head pushed forward
const SNEEZE = SIT.slice(0, 3).concat(["..........KZKZK...", "..........KKKKKP..", ...SIT.slice(5)]);
// headbang: head dropped one pixel
const HEAD_DOWN = [".".repeat(GW), SIT[0], SIT[1], SIT[2], SIT[3], ".........KKKKKP...", ...SIT.slice(6)];

const ROWS = {
  kneadA: KNEAD_A, kneadB: KNEAD_B, rollA: ROLL_A, rollB: ROLL_B, crouch: CROUCH, arch: ARCH,
  sneeze: SNEEZE, headDown: HEAD_DOWN,
  walkA: WALK_A, walkB: WALK_B, sit: SIT, blink: SIT_BLINK, tail: SIT_TAIL,
  groomA: GROOM_A, groomB: GROOM_B, yawn: YAWN, eatA: EAT_A, eatB: EAT_B,
  sleepA: SLEEP_A, sleepB: SLEEP_B, stretch: STRETCH,
};
export type Frame = keyof typeof ROWS;

export type CoatId = "komur" | "tarcin" | "duman" | "pamuk" | "boncuk";
type Coat = { body: string; edge: string; eye: string; nose: string; closed: string; stripes?: string; label: L };

export const COATS: Record<CoatId, Coat> = {
  komur: { body: "#1b221d", edge: "#3a4a3f", eye: "#d8e8a0", nose: "#c99a9a", closed: "#3a4a3f", label: { tr: "Siyah", en: "Black" } },
  tarcin: { body: "#d9893a", edge: "#a65f22", eye: "#3f6a1e", nose: "#e9a3a0", closed: "#8a4a18", stripes: "#a8581d", label: { tr: "Sarman", en: "Orange tabby" } },
  duman: { body: "#7c878b", edge: "#5a6467", eye: "#e5cf5c", nose: "#d99aa3", closed: "#4a5356", label: { tr: "Gri", en: "Grey" } },
  pamuk: { body: "#f1ede2", edge: "#c3bba8", eye: "#4f97d6", nose: "#e6a0aa", closed: "#a59d89", label: { tr: "Beyaz", en: "White" } },
  boncuk: { body: "#8b6b4a", edge: "#634a32", eye: "#9fcf5a", nose: "#d99a8c", closed: "#4e3a27", stripes: "#5a4028", label: { tr: "Tekir", en: "Brown tabby" } },
};
export const GUEST_COATS: CoatId[] = ["tarcin", "duman", "pamuk", "boncuk", "komur"];
export const isCoat = (v: unknown): v is CoatId => typeof v === "string" && v in COATS;

function render(rows: string[], coat: Coat, w = W, h = H): string {
  let s = `<svg viewBox="0 0 ${GW} ${GH}" width="${w}" height="${h}" shape-rendering="crispEdges" aria-hidden="true">`;
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      const ch = r[x];
      let c: string | undefined;
      if (ch === "K") c = coat.stripes && y >= 5 && y <= 8 && x >= 4 && x <= 12 && x % 3 === 0 ? coat.stripes : coat.body;
      else if (ch === "G") c = coat.edge;
      else if (ch === "E") c = coat.eye;
      else if (ch === "P") c = coat.nose;
      else if (ch === "Z") c = coat.closed;
      if (c) s += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`;
    }
  });
  return s + "</svg>";
}

const cache = new Map<CoatId, Record<Frame, string>>();
export function framesFor(coat: CoatId): Record<Frame, string> {
  let f = cache.get(coat);
  if (!f) {
    const c = COATS[coat];
    f = Object.fromEntries(Object.entries(ROWS).map(([k, rows]) => [k, render(rows, c)])) as Record<Frame, string>;
    cache.set(coat, f);
  }
  return f;
}

/** Small sitting preview for pickers. */
export function catPreview(coat: CoatId, size = 44): string {
  return render(SIT, COATS[coat], size, Math.round((size * GH) / GW));
}

/* ---------- the visitor's own cat (chosen in the guest profile) ---------- */
export type GuestCat = { coat: CoatId; name: string };
export const GUEST_CAT_KEY = "guest-cat";
export const GUEST_CAT_EVENT = "serdaros:guest-cat";
