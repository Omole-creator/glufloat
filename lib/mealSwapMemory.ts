import { oatPlateIds, oatPlateWith, swapInPlate, type MealIdea, type OatChange, type SwapContext } from "./nextMeal";
import type { NamedMeal } from "./mealtime";

/**
 * The one swap a person made on today's blue card ("I don't have this"),
 * remembered on the device for that meal on that day. Both the blue card
 * (components/TodaysMeal.tsx) and the extras sizing (lib/useTodaysCalories.ts)
 * read it through `withStoredSwap`, so the plate and the extras card always
 * agree on what is being eaten. Any other day or meal reads as no swap.
 */
const KEY = "gf_meal_swap";
export const SWAP_CHANGED = "gf-meal-swap-changed";

/** `oat` is set instead of from/to when the soup or protein of an oat swallow plate was changed. */
export type StoredSwap = { day: string; meal: NamedMeal; plate: number; from: string; to: string; turn: number; oat?: OatChange };

type StoredMap = Partial<Record<NamedMeal, StoredSwap>>;

/** Every meal's swap. An older version kept one swap for the whole app. */
function readAll(): StoredMap {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null") as StoredMap | StoredSwap | null;
    if (!v) return {};
    if ("day" in v && typeof (v as StoredSwap).meal === "string") return { [(v as StoredSwap).meal]: v as StoredSwap };
    return v as StoredMap;
  } catch {
    return {};
  }
}

function read(meal: NamedMeal): StoredSwap | null {
  return readAll()[meal] ?? null;
}

/**
 * Remember a swap for one meal (or forget it with null) and tell the page.
 * Each meal keeps its own, since the day's three meals show together.
 */
export function writeSwap(meal: NamedMeal, s: StoredSwap | null): void {
  try {
    const all = readAll();
    if (s) all[meal] = s;
    else delete all[meal];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: the swap lasts until the page is closed */
  }
  window.dispatchEvent(new Event(SWAP_CHANGED));
}

/** `idea` with today's remembered swap applied, when it was made on this same plate. */
export function withStoredSwap(meal: NamedMeal, day: string, idea: MealIdea, ctx: SwapContext): MealIdea {
  return applySwap(meal, day, idea, ctx, read(meal));
}

/** `idea` with this swap applied, when it was made on this same plate today. */
export function applySwap(meal: NamedMeal, day: string, idea: MealIdea, ctx: SwapContext, s: StoredSwap | null): MealIdea {
  if (!s || s.day !== day || s.meal !== meal || s.plate !== idea.index) return idea;
  if (s.oat) return oatPlateWith(idea, s.oat, ctx);
  return swapInPlate(meal, idea, s.from, ctx, s.turn) ?? idea;
}

/** The food ids of the plate shown for `meal` today, with today's swap applied. */
export function shownPlateWithSwap(meal: NamedMeal, day: string, index: number, plate: string[]): string[] {
  const s = read(meal);
  if (!s || s.day !== day || s.meal !== meal || s.plate !== index) return plate;
  if (s.oat) return oatPlateIds(plate, s.oat);
  return plate.map((id) => (id === s.from ? s.to : id));
}

/** Today's swap for a meal, as stored (for saving a chosen meal to the account). */
export function swapFor(meal: NamedMeal, day: string): StoredSwap | null {
  const s = read(meal);
  return s && s.day === day ? s : null;
}

/** Put a swap saved on the account back on this phone, without telling the page. */
export function restoreSwap(meal: NamedMeal, s: StoredSwap | null): void {
  try {
    const all = readAll();
    if (s) all[meal] = s;
    else delete all[meal];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}
