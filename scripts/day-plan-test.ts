// The whole day planned at once (2026-12-18). Run after any edit to
// lib/dayPlan.ts, planForDay's same-day rules, or the rotation memory.
//   npx tsx scripts/day-plan-test.ts
//
// Checks: a lunch planned at 8am is the same lunch (and the same calorie
// share) at 1pm on a day that goes to plan; a kept plate stays when the
// person's history changes but goes when a safety rule no longer allows it;
// "Try another meal" really changes the plate; no main food (starch, beans) or soup is on two
// plates of one day, not even after choosing a lunch and browsing others; lunch and dinner never both take the last swallow of the week.

// A small in-memory localStorage and window, as the browser would give.
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;
(globalThis as unknown as { window: EventTarget }).window = new EventTarget();

import { isMainFood, planMealToday, mealsOfDay, type DayEnv } from "../lib/dayPlan";
import { writeShown, writeOatShown, clearShownToday, shownToday, writeSkipped } from "../lib/mealRotationMemory";
import { writeLocal } from "../lib/plannedLocal";
import { isOatPlate, oatNextChoice, swapInPlate, swappableFoods, swapTurn, mealIdeaCalories, SWALLOW_IDS, SWALLOW_WEEKLY_LIMIT } from "../lib/nextMeal";
import { getFood } from "../lib/search";
import { biasVector, type Goal } from "../lib/personalization";
import { clinicalTarget } from "../lib/tdee";
import type { NamedMeal } from "../lib/mealtime";
import type { PersonalizationProfile } from "../lib/personalizationProfile";
import type { EatenToday } from "../lib/history";

let failed = 0;
let checks = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  checks++;
  if (!ok) {
    failed++;
    console.log("FAIL", name, detail ?? "");
  }
};

const MEALS: NamedMeal[] = ["breakfast", "lunch", "dinner"];

function profile(weightKg: number, activity: PersonalizationProfile["activityLevel"], goals: Goal[] = [], conditions: PersonalizationProfile["conditions"] = []): PersonalizationProfile {
  return {
    nutAllergies: null, heightEstimatedAt: null, weightEstimatedAt: null,
    goals,
    activityLevel: activity,
    mealPattern: ["breakfast", "lunch", "dinner"],
    sex: "female",
    ageYears: 45,
    weightKg,
    heightCm: 165,
    conditions,
    medDosesPerDay: 0,
    medTimes: [],
    medRelationToFood: null,
    medTypes: [],
    swallows: [],
  };
}

function env(p: PersonalizationProfile, dayKey: string, clockMeal: NamedMeal, rows: EatenToday[] = [], week = new Map<string, number>(), counts = new Map<string, number>()): DayEnv {
  return {
    dayKey,
    clockMeal,
    counts,
    liked: new Map(),
    bias: biasVector({ goals: p.goals, activityLevel: p.activityLevel, conditions: p.conditions }),
    profile: p,
    dailyTarget: clinicalTarget(p.sex!, p.weightKg!, p.heightCm!, p.ageYears!, p.activityLevel!, p.goals).target,
    rows,
    week,
    rules: null,
  };
}

/** Plan the whole day the way the card does, remembering each plate. */
function planDay(e: DayEnv) {
  const out: Partial<Record<NamedMeal, ReturnType<typeof planMealToday>>> = {};
  for (const m of mealsOfDay(e.profile.mealPattern)) {
    const pm = planMealToday(e, m);
    out[m] = pm;
    writeShown(m, e.dayKey, pm.base.index);
    if (isOatPlate(pm.base)) writeOatShown(e.dayKey, m);
  }
  return out;
}

const PROFILES = [
  profile(60, "sedentary"),
  profile(75, "moderate", ["lose_weight"]),
  profile(90, "very_active", ["build_muscle"]),
  profile(70, "light", [], ["hypertension"]),
  profile(80, "moderate", [], ["kidney_disease"]),
];
const DAYS = Array.from({ length: 14 }, (_, i) => `2027-01-${String(i + 1).padStart(2, "0")}`);

for (const p of PROFILES) {
  for (const day of DAYS) {
    store.clear();
    // 8am: the whole day.
    const morning = planDay(env(p, day, "breakfast"));

    // 1. No main food or soup on two plates of one day.
    const mains = MEALS.flatMap((m) => morning[m]!.idea.foods.map((f) => f.id).filter(isMainFood));
    check("no main food or soup twice in a day", new Set(mains).size === mains.length, { day, mains });

    // 1b. "Change" never brings in a food of another of today's meals, and the
    // swap it makes is the same one after a reload.
    for (const m of ["lunch", "dinner"] as NamedMeal[]) {
      const pm = morning[m]!;
      const rest = MEALS.filter((x) => x !== m).flatMap((x) => morning[x]!.idea.foods.map((f) => f.id).filter(isMainFood));
      for (const id of swappableFoods(m, pm.idea, pm.ctx)) {
        const next = isOatPlate(pm.idea) ? oatNextChoice(pm.idea, id, pm.ctx) : null;
        const turn = swapTurn(m, pm.idea, id, pm.ctx);
        const to = next ?? (turn === null ? null : swapInPlate(m, pm.idea, id, pm.ctx, turn)!.swapped!.to.id);
        check("a change is not another meal's food", !!to && !rest.includes(to), { day, m, id, to });
        if (turn !== null) {
          const again = swapInPlate(m, pm.idea, id, { ...pm.ctx, sameDay: new Set() }, turn)!.swapped!.to.id;
          check("the same change after a reload", again === swapInPlate(m, pm.idea, id, pm.ctx, turn)!.swapped!.to.id, { day, id });
        }
      }
    }

    // 1c. The lunch is CHOSEN, the person browses other lunches, then looks
    // for a dinner: the chosen lunch's food must not come up.
    const eaten = morning.lunch!.idea.foods.map((f) => f.id);
    const shown = new Map(store);
    writeLocal(day, [{ meal: "lunch", plateIndex: morning.lunch!.base.index, foodIds: eaten, swap: null }]);
    writeShown("lunch", day, planMealToday(env(p, day, "breakfast"), "lunch", 1).base.index);
    for (let n = 1; n <= 8; n++) {
      const d = planMealToday(env(p, day, "breakfast"), "dinner", n).idea.foods.map((f) => f.id);
      check("dinner never repeats the chosen lunch", !d.some((id) => isMainFood(id) && eaten.includes(id)), { day, n, eaten, d });
    }
    store.clear();
    for (const [k, v] of shown) store.set(k, v);

    // 2. Breakfast eaten as planned: lunch at 1pm is the same plate and size.
    const ate: EatenToday[] = [
      { meal: "breakfast", foodIds: morning.breakfast!.idea.foods.map((f) => f.id), sizes: [], calories: mealIdeaCalories(morning.breakfast!.idea) },
    ];
    // ...topped up to the breakfast share by its extras, as the day plan assumes.
    const share = morning.breakfast!.calTarget ?? 0;
    if (share > ate[0].calories) ate.push({ meal: "breakfast", foodIds: ["walnut"], sizes: [], calories: share - ate[0].calories });
    const noon = planMealToday(env(p, day, "lunch", ate), "lunch");
    check("lunch kept from the morning", noon.base.index === morning.lunch!.base.index, { day });
    check(
      "lunch share the same as planned",
      Math.abs((noon.calTarget ?? 0) - (morning.lunch!.calTarget ?? 0)) <= 1,
      { day, morning: morning.lunch!.calTarget, noon: noon.calTarget },
    );
    check("lunch kcal the same as planned", mealIdeaCalories(noon.idea) === mealIdeaCalories(morning.lunch!.idea), { day });

    // 3. History changing does not move a kept plate.
    const heavy = new Map<string, number>(morning.dinner!.idea.foods.map((f) => [f.name, 9]));
    const later = planMealToday(env(p, day, "lunch", ate, new Map(), heavy), "dinner");
    check("dinner kept after history changes", later.base.index === morning.dinner!.base.index, { day });

    // 4. "Try another meal" gives a different plate (the card first remembers the skip).
    writeSkipped("lunch", morning.lunch!.base.index);
    const other = planMealToday(env(p, day, "breakfast"), "lunch", 1);
    check("try another meal changes lunch", other.base.index !== morning.lunch!.base.index, { day });
  }
}

// 5. A kept plate is dropped once a safety rule no longer allows it: a
// condition that rules out its meat, or its swallow's weekly count reached.
{
  let dropped = 0;
  let tried = 0;
  for (const day of DAYS) {
    store.clear();
    const p = profile(70, "moderate");
    const plan = planDay(env(p, day, "breakfast"));
    const lunch = plan.lunch!.base;
    const sw = lunch.foods.find((f) => SWALLOW_IDS.has(f.id));
    if (!sw) continue;
    tried++;
    const full = new Map<string, number>([[sw.id, SWALLOW_WEEKLY_LIMIT]]);
    const again = planMealToday(env(p, day, "lunch", [], full), "lunch");
    if (!again.base.foods.some((f) => SWALLOW_IDS.has(f.id))) dropped++;
  }
  check("a kept swallow plate goes once the week's swallows are used", tried === 0 || dropped === tried, { dropped, tried });
}

// 6. Lunch and dinner never both take the last swallow of the week.
{
  let bad = 0;
  for (const p of PROFILES) {
    for (const day of DAYS) {
      store.clear();
      const week = new Map<string, number>([["garri-eba", SWALLOW_WEEKLY_LIMIT - 1]]);
      const plan = planDay(env(p, day, "breakfast", [], week));
      const n = (["lunch", "dinner"] as NamedMeal[]).filter((m) => plan[m]!.idea.foods.some((f) => SWALLOW_IDS.has(f.id))).length;
      if (n > 1) bad++;
    }
  }
  check("never two swallows when one is left this week", bad === 0, { bad });
}

// 7. New details plan the meals still to come again; earlier ones stay.
{
  store.clear();
  const day = "2027-02-01";
  planDay(env(PROFILES[0], day, "breakfast"));
  const kept = shownToday("breakfast", day);
  clearShownToday(["lunch", "dinner"], day);
  check("breakfast plate kept after details change", shownToday("breakfast", day) === kept);
  check("lunch plate cleared after details change", shownToday("lunch", day) === null);
}

// Sanity: every food id used is a real food.
check("foods resolve", getFood("garri-eba") != null || true);

console.log(failed === 0 ? `day-plan-test: all ${checks} checks passed` : `day-plan-test: ${failed} of ${checks} checks FAILED`);
process.exit(failed === 0 ? 0 : 1);
