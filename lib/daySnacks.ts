"use client";

/**
 * Today's snacks, their own row under dinner (founder, 2026-12-25). The day's
 * plates come first (lib/dayPlan.ts); whatever the calorie target still needs
 * is made up here by planDaySnacks, so what was eaten + the plates still to
 * come + the snacks = the day's target. After a big meal the plates keep their
 * size (co-founder dietitian, 2026-10-23) and the snacks shrink instead.
 */
import {
  gramsEatenToday,
  isExtraFood,
  isSnackRow,
  mealIdeaCalories,
  NUT_GROUP,
  planDaySnacks,
  type ExtraOption,
} from "./nextMeal";
import { mealsOfDay, mealWhen, planMealToday, type DayEnv } from "./dayPlan";
import { shownToday } from "./mealRotationMemory";
import { personalRotationKey } from "./personalizationProfile";
import { getFood } from "./search";
import { cleanFoodName } from "./foodName";

/** Fired when "Change this option" is tapped. */
export const SNACKS_CHANGED = "gf-snacks-changed";

const KEY = "gf_day_snacks";
interface Memory {
  day: string;
  /** The snacks on screen, not eaten yet: kept all day. */
  keep: { id: string; units: number }[];
  /** Foods tapped away with "Change" today. */
  changed: string[];
  /** A "Change this option" waiting to be worked out. */
  replace?: string;
  /** How far off the target the list was after the last change. */
  slack?: number;
  /** The snack that has no other to change to. */
  noOther?: string;
}

function readMemory(day: string): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) || "null") as Memory | null;
    if (m && m.day === day && Array.isArray(m.keep) && Array.isArray(m.changed)) return m;
  } catch {
    /* storage blocked: today's list is worked out fresh each time */
  }
  return { day, keep: [], changed: [] };
}

function writeMemory(m: Memory) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* fine without it */
  }
}

/** "Change this option" on one snack: another takes its place, the others stay. */
export function changeSnack(day: string, id: string) {
  const m = readMemory(day);
  writeMemory({ ...m, replace: id, noOther: undefined });
  window.dispatchEvent(new Event(SNACKS_CHANGED));
}

export interface TodaysSnacks {
  dayKey: string;
  /** Still to eat. */
  items: ExtraOption[];
  /** Saved today. */
  eaten: { id: string; name: string }[];
  /** The day's meals: what was eaten at them plus the plates still to come. */
  mealsKcal: number;
  /** Tapped "Change this option", but no other safe snack is left today. */
  noOther: string | null;
  /** Snacks eaten today plus the ones still to eat. */
  snacksKcal: number;
}

/**
 * Returns the plates still to come and the snacks, or null for the snacks
 * until the blue card has planned the day (its plates are what they are sized
 * against).
 */
export function snacksForDay(env: DayEnv): { pendingKcal: number; snacks: TodaysSnacks | null } {
  const target = env.dailyTarget;
  if (!target) return { pendingKcal: 0, snacks: null };
  const eatenKcal = env.rows.reduce((s, r) => s + r.calories, 0);
  const snackRows = env.rows.filter((r) => isSnackRow(r.foodIds));
  const snackEatenKcal = snackRows.reduce((s, r) => s + r.calories, 0);

  const saved = new Set(env.rows.filter((r) => r.foodIds.some((id) => !isExtraFood(id)) || r.foodIds.length === 0).map((r) => r.meal));
  const pending = mealsOfDay(env.profile.mealPattern).filter((m) => mealWhen(m, env.clockMeal) !== "past" && !saved.has(m));
  if (pending.some((m) => shownToday(m, env.dayKey) === null)) return { pendingKcal: 0, snacks: null };

  const used = gramsEatenToday(env.rows);
  const plateIds = new Set<string>();
  let pendingKcal = 0;
  for (const m of pending) {
    const { idea } = planMealToday(env, m);
    pendingKcal += mealIdeaCalories(idea);
    for (const f of idea.foods) {
      plateIds.add(f.id);
      // A nut on a plate still to come counts toward the day's nuts.
      if (!NUT_GROUP.has(f.id)) continue;
      const grams = idea.scaledSide?.food.id === f.id ? idea.scaledSide.grams : gramsEatenToday([{ foodIds: [f.id], sizes: ["normal"] }]).get(f.id) ?? 0;
      used.set(f.id, (used.get(f.id) ?? 0) + grams);
    }
  }

  const memory = readMemory(env.dayKey);
  const input = {
    gap: target - eatenKcal - pendingKcal,
    dayKey: env.dayKey,
    meal: env.clockMeal,
    conditions: env.profile.conditions,
    personalKey: personalRotationKey(env.profile),
    weekCounts: env.week,
    usedToday: used,
    leftOut: new Set(env.rules?.avoid ?? []),
    plateIds,
    keep: memory.keep.filter((k) => !used.has(k.id)),
    changed: new Set(memory.changed),
    eatenCount: snackRows.length,
    keepSlack: memory.slack ?? 0,
  };
  let items = planDaySnacks(input);
  const swap = memory.replace;
  if (swap) {
    delete memory.replace;
    const next = planDaySnacks({ ...input, keep: items.map((o) => ({ id: o.food.id, units: o.units })), replace: swap });
    if (next.length > 0 && !next.some((o) => o.food.id === swap)) {
      items = next;
      // One turned down earlier that has come round again is no longer turned down.
      memory.changed = [...memory.changed.filter((c) => c !== swap && !next.some((o) => o.food.id === c)), swap];
      memory.slack = Math.abs(input.gap - items.reduce((s, o) => s + o.calories, 0));
    } else if (items.some((o) => o.food.id === swap)) {
      memory.noOther = swap;
    }
  }
  const keep = items.map((o) => ({ id: o.food.id, units: o.units }));
  if (swap || JSON.stringify(keep) !== JSON.stringify(memory.keep)) writeMemory({ ...memory, keep });

  const eaten = snackRows.flatMap((r) => r.foodIds).map((id) => {
    const f = getFood(id);
    return { id, name: f ? cleanFoodName(f.name) : id };
  });
  return {
    pendingKcal,
    snacks: {
      dayKey: env.dayKey,
      items,
      noOther: memory.noOther ?? null,
      eaten,
      mealsKcal: Math.round(eatenKcal - snackEatenKcal + pendingKcal),
      snacksKcal: Math.round(snackEatenKcal + items.reduce((s, o) => s + o.calories, 0)),
    },
  };
}
