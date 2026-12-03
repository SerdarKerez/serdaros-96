/* Desktop cat stats, stored per visitor in localStorage ("serdaros-cat" for Kömür, "serdaros-cat-guest" for the visitor's cat).
   Satiety drops with real elapsed time (also while the site is closed); the visitor gets
   one food every FOOD_EVERY_MS and can feed it from the stats panel. */
import { storage } from "@/lib/storage";

export const KOMUR_KEY = "cat";
export const GUEST_STATS_KEY = "cat-guest";
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

export const FOOD_EVERY_MS = 10 * MIN;
/** Satiety lost per hour (100 → 0 in 10 hours). */
const DECAY_PER_HOUR = 10;
/** Satiety gained per food. */
export const FOOD_VALUE = 30;
/** First visit: a little hungry, so there is something to do. */
const FIRST_SATIETY = 55;

type Saved = { born: number; satiety: number; at: number; feeds: number; lastFed: number | null; nextFood: number; pets: number[] };

export type CatStats = {
  satiety: number; // 0-100, 100 = full
  hunger: number; // 0-100, 100 = starving
  happiness: number; // 0-100
  feeds: number;
  born: number;
  lastFed: number | null;
  nextFood: number; // timestamp when the next food is available (<= now: available)
  foodReady: boolean;
};

function load(key: string, now: number): Saved {
  const s = storage.get<Partial<Saved> | null>(key, null);
  if (!s || typeof s.at !== "number" || typeof s.satiety !== "number") {
    return { born: now, satiety: FIRST_SATIETY, at: now, feeds: 0, lastFed: null, nextFood: now, pets: [] };
  }
  return {
    born: typeof s.born === "number" ? s.born : now,
    satiety: s.satiety,
    at: s.at,
    feeds: typeof s.feeds === "number" ? s.feeds : 0,
    lastFed: typeof s.lastFed === "number" ? s.lastFed : null,
    nextFood: typeof s.nextFood === "number" ? Math.min(s.nextFood, now + FOOD_EVERY_MS) : now,
    pets: Array.isArray(s.pets) ? s.pets.filter((t) => typeof t === "number" && now - t < HOUR).slice(-20) : [],
  };
}

const clamp = (v: number) => Math.max(0, Math.min(100, v));
const satietyAt = (s: Saved, now: number) => clamp(s.satiety - (Math.max(0, now - s.at) / HOUR) * DECAY_PER_HOUR);

function view(s: Saved, now: number): CatStats {
  const satiety = satietyAt(s, now);
  const pets = s.pets.filter((t) => now - t < HOUR).length;
  return {
    satiety: Math.round(satiety),
    hunger: Math.round(100 - satiety),
    happiness: Math.round(clamp(satiety * 0.75 + Math.min(1, pets / 5) * 25)),
    feeds: s.feeds,
    born: s.born,
    lastFed: s.lastFed,
    nextFood: s.nextFood,
    foodReady: now >= s.nextFood,
  };
}

export function readCat(key: string, now = Date.now()): CatStats {
  const s = load(key, now);
  if (!storage.get(key, null)) storage.set(key, s); // remember the birthday
  return view(s, now);
}

export type FeedResult = "fed" | "no-food" | "full";

export function feedCat(key: string, now = Date.now()): { result: FeedResult; stats: CatStats } {
  const s = load(key, now);
  const cur = satietyAt(s, now);
  if (now < s.nextFood) return { result: "no-food", stats: view(s, now) };
  if (cur >= 99.5) return { result: "full", stats: view(s, now) };
  const next: Saved = { ...s, satiety: clamp(cur + FOOD_VALUE), at: now, feeds: s.feeds + 1, lastFed: now, nextFood: now + FOOD_EVERY_MS };
  storage.set(key, next);
  return { result: "fed", stats: view(next, now) };
}

/** A click on the cat counts as petting (raises happiness for an hour). */
export function petCat(key: string, now = Date.now()): void {
  const s = load(key, now);
  storage.set(key, { ...s, pets: [...s.pets, now].slice(-20) });
}

export type HungerLevel = "full" | "peckish" | "hungry" | "starving";
export function hungerLevel(satiety: number): HungerLevel {
  if (satiety >= 75) return "full";
  if (satiety >= 50) return "peckish";
  if (satiety >= 25) return "hungry";
  return "starving";
}
