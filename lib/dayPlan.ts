/**
 * The whole day's meals, planned together (2026-12-18, founder: most homes
 * plan breakfast, lunch and dinner in the morning). The ONE way a blue-card
 * plate is worked out: components/TodaysMeal.tsx (all three meals) and
 * lib/useTodaysCalories.ts (the meal of right now, for the extras) both call
 * `planMealToday`, so the card and the extras can never be sized against
 * different plates.
 *
 * What a day plan adds on top of planForDay:
 * - A plate, once shown for a meal today, is KEPT (its index is remembered in
 *   gf_meal_shown), as long as every safety rule still allows it. Only its
 *   sizes follow the calorie share. "Try another meal" picks a new one.
 * - A meal later today is sized for the share it will have if the meals
 *   before it go to plan (`mealTargetToday`), so lunch planned at 8am is the
 *   same lunch at 1pm on a day that goes to plan.
 * - The weekly counts include today's other planned plates that are not eaten
 *   yet, so lunch and dinner cannot both take the last swallow of the week.
 * - The main food (swallow, rice, yam, beans) and the soup of another of
 *   today's meals are not offered again (founder, 2026-12-29). A meal the
 *   person CHOSE is the one compared with, not the plate they are browsing.
 *
 * Nothing here records a meal as eaten. Only "I ate this" does that.
 */
import {
  planForDay,
  mealShareFor,
  plannedMealShare,
  ideasFor,
  OAT_HIGH_NEED_TARGET,
  type MealIdea,
  type PracticeRules,
  type SwapContext,
} from "./nextMeal";
import { eatenAtMeal, type EatenToday } from "./history";
import { oatSkipFor, shownToday, toAvoid } from "./mealRotationMemory";
import { readLocal } from "./plannedLocal";
import { withStoredSwap, shownPlateWithSwap, applySwap, type StoredSwap } from "./mealSwapMemory";
import { personalRotationKey, type PersonalizationProfile } from "./personalizationProfile";
import { getFood } from "./search";
import type { PlateAxes } from "./personalization";
import type { NamedMeal } from "./mealtime";

export const MEAL_ORDER: NamedMeal[] = ["breakfast", "lunch", "dinner"];

/** Fired when the day's plates change (planned, re-picked or swapped). */
export const DAY_PLAN_CHANGED = "gf-day-plan-changed";

export interface DayEnv {
  dayKey: string;
  /** The meal of right now (already rolled to one they eat). */
  clockMeal: NamedMeal;
  counts: Map<string, number>;
  liked: Map<string, number>;
  bias: PlateAxes | null;
  profile: PersonalizationProfile;
  /** null when no calorie target applies (tier or details missing). */
  dailyTarget: number | null;
  /** todaysEaten() */
  rows: EatenToday[];
  /** foodCountsThisWeek() */
  week: Map<string, number>;
  /** Dietitian rules with nut allergies folded in. */
  rules: PracticeRules | null;
}

export interface PlannedMeal {
  meal: NamedMeal;
  /** The plate as planned, before any swap. */
  base: MealIdea;
  /** With today's swap, if any. */
  idea: MealIdea;
  ctx: SwapContext;
  calTarget: number | null;
}

/** The meals this person eats, in order. */
export function mealsOfDay(pattern: NamedMeal[]): NamedMeal[] {
  const set = MEAL_ORDER.filter((m) => pattern.includes(m));
  return set.length > 0 ? set : MEAL_ORDER;
}

/** "past", "now" or "later", against the meal of right now. */
export function mealWhen(meal: NamedMeal, clockMeal: NamedMeal): "past" | "now" | "later" {
  const d = MEAL_ORDER.indexOf(meal) - MEAL_ORDER.indexOf(clockMeal);
  return d < 0 ? "past" : d === 0 ? "now" : "later";
}

/**
 * This meal's calorie share. The meal of right now: mealShareFor, exactly as
 * before. A later meal: its share once the meals before it are eaten at their
 * own share. An earlier meal: its share on a day that went to plan.
 */
export function mealTargetToday(env: DayEnv, meal: NamedMeal): number | null {
  const t = env.dailyTarget;
  if (!t) return null;
  const p = env.profile;
  const eaten = env.rows.reduce((s, r) => s + r.calories, 0);
  const when = mealWhen(meal, env.clockMeal);
  if (when === "past") return plannedMealShare(t, p.mealPattern, meal, p.conditions);
  const nowShare = mealShareFor(t, eaten, p.mealPattern, env.clockMeal, p.conditions, eatenAtMeal(env.rows, env.clockMeal));
  if (when === "now") return nowShare;
  let e = eaten + nowShare;
  for (const m of MEAL_ORDER) {
    const i = MEAL_ORDER.indexOf(m);
    if (i <= MEAL_ORDER.indexOf(env.clockMeal) || i >= MEAL_ORDER.indexOf(meal)) continue;
    if (!p.mealPattern.includes(m)) continue;
    e += mealShareFor(t, e, p.mealPattern, m, p.conditions);
  }
  return mealShareFor(t, e, p.mealPattern, meal, p.conditions);
}

/**
 * The food ids of today's plate for another meal, swap applied, or null: the
 * one they chose, else the one the card shows. Until 2026-12-29 it was always
 * the one shown, so "Try another meal" at lunch, after choosing a lunch, let
 * the chosen lunch come up again at dinner.
 */
function pinnedIds(m: NamedMeal, dayKey: string): string[] | null {
  const chosen = readLocal(dayKey).find((r) => r.meal === m);
  if (chosen && chosen.foodIds.length > 0) return chosen.foodIds;
  const i = shownToday(m, dayKey);
  if (i == null) return null;
  const plate = ideasFor(m)[i];
  return plate ? shownPlateWithSwap(m, dayKey, i, plate) : null;
}

/** Weekly counts, plus today's other planned plates not eaten yet. */
function weekWithPlan(env: DayEnv, meal: NamedMeal): Map<string, number> {
  const out = new Map(env.week);
  for (const m of mealsOfDay(env.profile.mealPattern)) {
    if (m === meal || mealWhen(m, env.clockMeal) === "past") continue;
    if (env.rows.some((r) => r.meal === m)) continue;
    const ids = pinnedIds(m, env.dayKey);
    if (!ids) continue;
    for (const id of new Set(ids)) out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

/** The main foods and soups of today's other meals: planned, or already eaten. */
function mainsElsewhere(env: DayEnv, meal: NamedMeal): Set<string> {
  const out = new Set<string>();
  const add = (ids: string[]) => ids.filter(isMainFood).forEach((id) => out.add(id));
  for (const m of MEAL_ORDER) if (m !== meal) add(pinnedIds(m, env.dayKey) ?? []);
  for (const r of env.rows) if (r.meal !== meal) add(r.foodIds);
  return out;
}

/** What makes a meal "the same food" as another: its swallow, rice, yam or beans, and its soup. */
export function isMainFood(id: string): boolean {
  const role = getFood(id)?.role;
  return role === "starch" || role === "legume" || role === "soup";
}

/**
 * One meal of today's plan. `offset` > 0 is "Try another meal": it ignores
 * the kept plate. Writes nothing: the caller remembers what it shows.
 */
export function planMealToday(
  env: DayEnv,
  meal: NamedMeal,
  offset = 0,
  /** A plate the person chose (Planned meals): planned on that plate with its own swap. */
  chosen?: { plateIndex: number; swap: StoredSwap | null },
): PlannedMeal {
  const p = env.profile;
  const calTarget = mealTargetToday(env, meal);
  const week = weekWithPlan(env, meal);
  const sameDay = mainsElsewhere(env, meal);
  const oat = { skip: oatSkipFor(meal, env.dayKey), highNeed: (env.dailyTarget ?? 0) >= OAT_HIGH_NEED_TARGET };
  const base = planForDay(
    meal,
    env.dayKey,
    env.counts,
    offset,
    toAvoid(meal, env.dayKey),
    env.liked,
    env.bias,
    calTarget,
    p.conditions,
    personalRotationKey(p),
    week,
    p.swallows,
    env.rules,
    oat,
    {
      pin: chosen ? chosen.plateIndex : offset > 0 ? null : shownToday(meal, env.dayKey),
      avoidMains: sameDay,
    },
  );
  const ctx: SwapContext = {
    conditions: p.conditions,
    weekCounts: week,
    swallows: p.swallows,
    rules: env.rules,
    calorieTargetForMeal: calTarget,
    oat,
    sameDay,
  };
  const idea = chosen ? applySwap(meal, env.dayKey, base, ctx, chosen.swap) : withStoredSwap(meal, env.dayKey, base, ctx);
  return { meal, base, idea, ctx, calTarget };
}

/** The servings the blue card made bigger today, food id → grams. */
export function scaledGrams(idea: MealIdea): Record<string, number> {
  const out: Record<string, number> = {};
  if (idea.scaledProtein) out[idea.scaledProtein.food.id] = Math.round(idea.scaledProtein.grams);
  if (idea.scaledSide) out[idea.scaledSide.food.id] = Math.round(idea.scaledSide.grams);
  if (idea.swapped?.serving) out[idea.swapped.serving.food.id] = Math.round(idea.swapped.serving.grams);
  return out;
}

/** The same servings' calories, food id -> kcal. */
export function scaledKcal(idea: MealIdea): Record<string, number> {
  const out: Record<string, number> = {};
  if (idea.scaledProtein) out[idea.scaledProtein.food.id] = Math.round(idea.scaledProtein.calories);
  if (idea.scaledSide) out[idea.scaledSide.food.id] = Math.round(idea.scaledSide.calories);
  if (idea.swapped?.serving) out[idea.swapped.serving.food.id] = Math.round(idea.swapped.serving.calories);
  return out;
}

