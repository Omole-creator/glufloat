/**
 * Calorie-target-aware meal selection, checked.
 *
 * A real bug this guards against: a person with a 2,996kcal/day target was
 * shown a 312kcal breakfast, 433kcal lunch, and 300kcal dinner — barely a
 * third of their target — because the calorie bias in planForDay used to be
 * a small addend to the sort score, and the day-stride that actually decides
 * which plate is shown walks every position in the list regardless of score,
 * so the "closest match" was barely more likely to be picked than a distant
 * one. Fixed by narrowing the ROTATION POOL itself to the closest-matching
 * plates before the stride runs. This proves the fix, and that every
 * existing guarantee (green-only, no-repeat) still holds with it active.
 *
 * Run after any edit to lib/nextMeal.ts's calorie-target logic:
 *
 *   npx tsx scripts/calorie-ranking-test.ts
 */
import {
  ideasFor,
  planForDay,
  suggestExtras,
  extraTimingFor,
  scaleMainProtein,
  scaleMainSide,
  mealIdeaCalories,
  mealIdeaCarbs,
  mealIdeaFoodsForBuilder,
  MEAL_MAX_CALORIES,
  MAX_EXTRA_ITEMS,
  mealShareFor,
  suggestSnack,
  GLUFLOAT_SIZE_STARCHES,
  isWeeklyLimited,
  NUT_GROUP,
  NUT_DAILY_MAX_G,
  PLATE_EXTRAS,
} from "../lib/nextMeal";
import type { Condition } from "../lib/personalization";
import { getFood } from "../lib/search";
import { scoreMeal } from "../lib/verdictEngine";
import type { NamedMeal } from "../lib/mealtime";
import { calorieTarget, tdee, bmr, remainingMealCalorieTarget, clinicalTarget } from "../lib/tdee";
import { biasVector, type Goal } from "../lib/personalization";
import { personalRotationKey } from "../lib/personalizationProfile";

const MEALS: NamedMeal[] = ["breakfast", "lunch", "dinner"];
const problems: string[] = [];
const fail = (m: string) => problems.push(m);

function planCalories(meal: NamedMeal, index: number): number {
  return ideasFor(meal)[index].reduce((s, id) => s + (getFood(id)?.calories ?? 0), 0);
}

function bestAchievable(meal: NamedMeal, target: number): number {
  const cals = ideasFor(meal).map((ids) => ids.reduce((s, id) => s + (getFood(id)?.calories ?? 0), 0));
  return Math.min(...cals.map((c) => Math.abs(c - target)));
}

// ---- 1. The exact reported scenario: a big/active person's daily target
//         (2,996kcal) split evenly across 3 meals (~999kcal each). The three
//         meals actually served must land close to the best each meal's
//         plate list can do — not far below it the way 312/433/300 was. ----
const DAILY_TARGET = 2996;
const PER_MEAL_TARGET = Math.round(DAILY_TARGET / 3);
for (const meal of MEALS) {
  const idea = planForDay(meal, "2026-08-29", new Map(), 0, [], new Map(), null, PER_MEAL_TARGET);
  const cal = planCalories(meal, idea.index);
  const best = bestAchievable(meal, PER_MEAL_TARGET);
  const gotDiff = Math.abs(cal - PER_MEAL_TARGET);
  // Generous tolerance (the MIN_POOL floor keeps some variety, so this will
  // not always be the single closest plate) — but it must not be wildly off
  // the way the bug allowed.
  if (gotDiff > best + 120) {
    fail(
      `${meal}: target ${PER_MEAL_TARGET}kcal, got ${cal}kcal (off by ${gotDiff}), but the best available plate is only off by ${best} — the target is not meaningfully influencing the pick`,
    );
  }
}

// ---- 2. When the target is comfortably WITHIN the achievable range, the
//         served plate must be a real, close match — not just "less far off
//         than before." ------------------------------------------------------
for (const meal of MEALS) {
  const cals = ideasFor(meal).map((_, i) => planCalories(meal, i));
  const midTarget = Math.round((Math.min(...cals) + Math.max(...cals)) / 2);
  const idea = planForDay(meal, "2026-08-29", new Map(), 0, [], new Map(), null, midTarget);
  const cal = planCalories(meal, idea.index);
  const spread = Math.max(...cals) - Math.min(...cals);
  if (Math.abs(cal - midTarget) > spread * 0.35) {
    fail(
      `${meal}: an achievable target (${midTarget}kcal, mid-range) got ${cal}kcal — too far off for a target well within reach`,
    );
  }
}

// ---- 3. Every existing guarantee still holds WITH a calorie target active:
//         every plate offered is green, and no two days running repeat. -----
for (const meal of MEALS) {
  let prevIndex: number | null = null;
  for (let d = 0; d < 30; d++) {
    const dayKey = `2026-08-${String((d % 28) + 1).padStart(2, "0")}`;
    const idea = planForDay(meal, dayKey, new Map(), 0, [], new Map(), null, PER_MEAL_TARGET);
    if (idea.foods.length === 0) {
      fail(`${meal}, day ${d}: empty plate with a calorie target active`);
      continue;
    }
    const result = scoreMeal(idea.foods.map((food) => ({ food, portion: GLUFLOAT_SIZE_STARCHES.has(food.id) ? ("half" as const) : ("normal" as const) })));
    if (result.verdict !== "green") {
      fail(`${meal}, day ${d}: plate scores ${result.verdict} with a calorie target active`);
    }
    if (prevIndex !== null && idea.index === prevIndex) {
      fail(`${meal}: same plate two days running with a calorie target active (day ${d})`);
    }
    prevIndex = idea.index;
  }
}

// ---- 4. A target of 0 or null must reproduce the no-target behaviour
//         exactly (the calorie logic must never activate unintentionally). --
for (const meal of MEALS) {
  const withNull = planForDay(meal, "2026-08-29", new Map(), 0, [], new Map(), null, null);
  const withZero = planForDay(meal, "2026-08-29", new Map(), 0, [], new Map(), null, 0);
  const noTarget = planForDay(meal, "2026-08-29", new Map(), 0, [], new Map(), null);
  if (withNull.index !== noTarget.index || withZero.index !== noTarget.index) {
    fail(`${meal}: a null/zero calorie target changed the pick`);
  }
}

// ---- 5. suggestExtras: builds 2 real, independently-complete VARIANTS
//         (not 3, and never a cosmetic reorder), each sized EXACTLY to the
//         gap it is given via continuous safe-range scaling, and NEVER
//         repeating a food within one variant. -----------------------------
{
  // Below the threshold: nothing suggested, not even a token gesture.
  if (suggestExtras(50, "2026-08-29", "breakfast") !== null) {
    fail("suggestExtras(50, ...) should return null below the 100kcal threshold");
  }
  if (suggestExtras(0, "2026-08-29", "lunch") !== null) fail("suggestExtras(0, ...) should return null");
  if (MAX_EXTRA_ITEMS !== 2) fail("MAX_EXTRA_ITEMS should be 2 (the typical/coreCount size), not " + MAX_EXTRA_ITEMS);

  const POOL_SIZE: Record<NamedMeal, number> = { breakfast: 6, lunch: 6, dinner: 6 };

  for (const meal of MEALS) {
    // A real, modest gap: exactly 2 variants (the pools are all >= 2 foods),
    // each with at least one item, no food repeated within a variant, and
    // each variant's total should land very close to the gap (continuous
    // scaling, not a fixed preset). A modest gap like this should still
    // close within the typical coreCount (2) — nothing changes here from
    // before the 2026-09-08 automatic top-up.
    const s = suggestExtras(500, "2026-08-29", meal);
    if (!s || s.variants.length === 0) {
      fail(`suggestExtras(500, ..., ${meal}) should suggest at least one variant`);
    } else {
      if (s.variants.length !== 2) {
        fail(`suggestExtras: ${meal} offered ${s.variants.length} variants, should be 2`);
      }
      for (const variant of s.variants) {
        if (variant.items.length === 0) fail(`suggestExtras: ${meal} variant should suggest at least one item`);
        if (variant.items.length > POOL_SIZE[meal]) {
          fail(`suggestExtras: ${meal} variant has ${variant.items.length} items, more than the whole ${POOL_SIZE[meal]}-food pool — a food must have repeated`);
        }
        if (variant.coreCount !== Math.min(MAX_EXTRA_ITEMS, variant.items.length)) {
          fail(`suggestExtras: ${meal} variant's coreCount (${variant.coreCount}) does not match min(${MAX_EXTRA_ITEMS}, ${variant.items.length})`);
        }
        const ids = variant.items.map((o) => o.food.id);
        if (new Set(ids).size !== ids.length) {
          fail(`suggestExtras: ${meal} variant repeats a food within itself (${ids.join(", ")})`);
        }
        for (const o of variant.items) {
          if (o.units <= 0 || !Number.isInteger(o.units)) fail(`suggestExtras: ${meal} item has a non-whole unit count (${o.units})`);
          if (o.grams <= 0) fail(`suggestExtras: ${meal} item has non-positive grams`);
          if (!o.instruction || /×\s*\d/.test(o.instruction) || /\btimes today\b/.test(o.instruction)) {
            fail(`suggestExtras: ${meal} item's instruction still reads like a repeat-serving ("${o.instruction}")`);
          }
        }
        if (variant.totalCalories !== variant.items.reduce((sum, o) => sum + o.calories, 0)) {
          fail(`suggestExtras: ${meal} variant totalCalories does not match the sum of its items`);
        }
        // Continuous scaling should land very close to a moderate, easily
        // achievable gap — much tighter than the old fixed-preset design.
        if (Math.abs(variant.totalCalories - 500) > 60) {
          fail(`suggestExtras(500, ..., ${meal}) landed at ${variant.totalCalories}kcal, too far from the 500kcal gap`);
        }
        // Restored 2026-09-08 (later the same day), direct founder
        // instruction, non-negotiable: "keep extras to less than 2 and
        // preferably nothing." buildVariant() was rewritten to actively
        // search for the fewest items that get close enough (bestSmallCombo)
        // before ever falling back to the old greedy top-up — a moderate,
        // easily-closeable gap like this one must never need a 3rd item
        // regardless of which candidate the day/meal/person rotation starts
        // from (bitter kola's low ceiling included).
        if (variant.items.length > MAX_EXTRA_ITEMS) {
          fail(`suggestExtras(500, ..., ${meal}) needed ${variant.items.length} items for an easily-closeable gap — the typical 1-2 should have been enough`);
        }
      }
    }

    // A gap beyond what a safe 2-item combination can honestly reach
    // (2026-09-08, later the same day: direct founder instruction,
    // non-negotiable — "keep extras to less than 2 and preferably nothing",
    // confirmed by live testing at a real 3,000+kcal/day target that still
    // produced 3 extras under the earlier "automatic top-up" design).
    // buildVariant() now NEVER exceeds MAX_EXTRA_ITEMS — for a gap this
    // size it must return the CLOSEST achievable ≤2-item combination and
    // accept the real shortfall, never add a 3rd food to close the rest.
    const big = suggestExtras(900, "2026-08-29", meal);
    if (!big) {
      fail(`suggestExtras(900, ..., ${meal}) should suggest something`);
    } else {
      for (const variant of big.variants) {
        if (variant.items.length > MAX_EXTRA_ITEMS) {
          fail(`suggestExtras(900, ..., ${meal}) needed ${variant.items.length} items — must never exceed ${MAX_EXTRA_ITEMS}`);
        }
        if (variant.coreCount !== Math.min(MAX_EXTRA_ITEMS, variant.items.length)) {
          fail(`suggestExtras(900): ${meal} variant's coreCount is wrong`);
        }
        const ids = variant.items.map((o) => o.food.id);
        if (new Set(ids).size !== ids.length) fail(`suggestExtras(900): ${meal} variant repeated a food`);
      }
      // A 900kcal ask exceeds what any 2-item combination in this pool can
      // reach (proven below against the pool's own real ceiling), so both
      // variants are EXPECTED to converge on the single best pair — that is
      // the honest answer, not a bug. Distinctness at an ACHIEVABLE size is
      // covered separately further down (the 300kcal breakfast check).
    }

    // A huge gap must still cap the TOTAL at the pool's own safe ceiling
    // (never invent a bigger single serving, never repeat a food, and now
    // NEVER more than MAX_EXTRA_ITEMS — the hard cap holds no matter how
    // large the gap is asked to be).
    const huge1 = suggestExtras(100000, "2026-08-29", meal);
    const huge2 = suggestExtras(200000, "2026-08-29", meal);
    if (!huge1 || !huge2) {
      fail(`suggestExtras with a huge remaining gap (${meal}) should still suggest something`);
    } else {
      for (const variant of [...huge1.variants, ...huge2.variants]) {
        const ids = variant.items.map((o) => o.food.id);
        if (new Set(ids).size !== ids.length) fail(`suggestExtras with a huge gap (${meal}) repeated a food`);
        if (variant.items.length > MAX_EXTRA_ITEMS) {
          fail(`suggestExtras with a huge gap (${meal}) used ${variant.items.length} items — must never exceed ${MAX_EXTRA_ITEMS}`);
        }
      }
      // Doubling an already-huge gap must not change the total: the pool's
      // safe ceiling has already been hit (every candidate at its own safe
      // maximum), proving this is a real safety bound, not a number that
      // keeps growing with the target.
      for (let v = 0; v < huge1.variants.length; v++) {
        if (huge1.variants[v].totalCalories !== huge2.variants[v].totalCalories) {
          fail(`suggestExtras: ${meal} variant ${v} kept growing past a huge gap — should hit a fixed safe ceiling`);
        }
      }
      // The 900kcal case above already exceeds a 2-item combination's real
      // ceiling, so it must land on the SAME safe-maximum total as a huge
      // gap does — proving 900's answer is the best the pool can honestly
      // give, not an arbitrary worse one.
      if (big && big.variants[0].totalCalories !== huge1.variants[0].totalCalories) {
        fail(
          `suggestExtras(900, ..., ${meal}) landed at ${big.variants[0].totalCalories}kcal, not the pool's real 2-item ceiling (${huge1.variants[0].totalCalories}kcal)`,
        );
      }
      // At this extreme size both variants are EXPECTED to converge on the
      // whole pool (there is no way to offer 2 genuinely different
      // combinations that both use every candidate) — the 900kcal check
      // above is what actually proves real choice survives; this only
      // checks the ceiling itself is real and positive.
      if (huge1.variants[0].totalCalories <= 0) {
        fail(`suggestExtras with a huge gap (${meal}) produced a non-positive ceiling`);
      }
    }

    // Every suggested food must actually be green (this only ever recommends
    // already-reviewed, everyday-safe foods), and every one must carry a
    // WHEN-to-eat direction — a food with a calorie count and no timing reads
    // exactly like the confusing, direction-less list this card replaced.
    for (let d = 0; d < 20; d++) {
      const dayKey = `2026-08-${String((d % 28) + 1).padStart(2, "0")}`;
      const check = suggestExtras(800, dayKey, meal);
      if (check) {
        for (const variant of check.variants) {
          for (const o of variant.items) {
            if (o.food.baseVerdict !== "green") fail(`suggestExtras included a non-green food: ${o.food.id}`);
            if (!extraTimingFor(o.food.id, meal)) fail(`suggestExtras included ${o.food.id} with no timing direction`);
          }
        }
      }
    }
  }

  // Yogurt, avocado and groundnut are extras too (2026-12-02), but never when
  // they are already on that meal's own plate.
  for (const day of ["2026-08-01", "2026-08-02", "2026-08-03", "2026-08-04", "2026-08-05", "2026-08-06", "2026-08-07"]) {
    for (const meal of MEALS) {
      const s = suggestExtras(300, day, meal, [], "", new Map(), undefined, undefined, new Map(), new Set(), PLATE_EXTRAS);
      for (const v of s?.variants ?? []) for (const o of v.items) {
        if (PLATE_EXTRAS.has(o.food.id)) fail(`suggestExtras: ${o.food.id} offered although it is on the meal's own plate`);
      }
    }
  }

  // Which pair leads rotates by day, so a returning person does not always
  // see the same one first.
  const days = ["2026-08-01", "2026-08-02", "2026-08-03", "2026-08-04", "2026-08-05"];
  const firstIds = days.map((d) => suggestExtras(300, d, "lunch")?.variants[0]?.items[0]?.food.id);
  if (new Set(firstIds).size === 1) {
    fail("suggestExtras never varies which variant is first across 5 different days — the rotation is not working");
  }

  // The 2 variants for the same call must actually differ from each other —
  // that is the whole point of "Try a different snack" doing something. A
  // moderate gap (easily closed by one food alone) is the case that matters
  // most, since a huge gap can legitimately converge once every food in the
  // pool is required.
  const twoVariants = suggestExtras(300, "2026-08-29", "breakfast");
  if (twoVariants) {
    const compositions = twoVariants.variants.map((v) =>
      v.items.map((o) => `${o.food.id}:${o.units}`).sort().join(","),
    );
    if (new Set(compositions).size < Math.min(2, twoVariants.variants.length)) {
      fail("suggestExtras: breakfast's 2 variants are not meaningfully different from each other");
    }
  }

  // A food offered as an "extra" must never also appear in a meal-idea
  // plate (a food is either "your meal" or "an extra", never both) — this
  // is now enforced at RUNTIME inside suggestExtras (EXCLUDED_FROM_EXTRAS),
  // not only by this test, but the test still proves it holds.
  const blueCardIds = new Set(MEALS.flatMap((m) => ideasFor(m)).flat());
  for (const meal of MEALS) {
    const s = suggestExtras(9999, "2026-08-29", meal);
    if (s) {
      for (const variant of s.variants) {
        for (const o of variant.items) {
          if (blueCardIds.has(o.food.id) && !PLATE_EXTRAS.has(o.food.id)) {
            fail(`suggestExtras: ${o.food.id} is offered as an extra but also appears in a meal-idea plate`);
          }
        }
      }
    }
  }
}

// ---- 6. MEAL_MAX_CALORIES matches the real plate data, calorieTarget() is
//         NEVER capped, and a full-day walk-through (main plate + a
//         meal-scoped suggestExtras variant at each meal, same as the real
//         app) must end with a VERY small residual for realistic targets —
//         continuous safe-range scaling should land almost exactly on the
//         number, not just "within the old sanity-guard floor." A
//         genuinely extreme target is expected to fall short: the app will
//         never recommend an unsafe quantity of snack food just to hit a
//         number, so the real ceiling is safe food, not an arbitrary cap on
//         the target itself. ------------------------------------------------
{
  const realMax = (meal: NamedMeal) =>
    Math.max(...ideasFor(meal).map((ids) => ids.reduce((s, id) => s + (getFood(id)?.calories ?? 0), 0)));
  for (const meal of MEALS) {
    if (MEAL_MAX_CALORIES[meal] !== realMax(meal)) {
      fail(`MEAL_MAX_CALORIES.${meal} (${MEAL_MAX_CALORIES[meal]}) does not match the real plate data (${realMax(meal)})`);
    }
  }

  // calorieTarget() must never clamp — a high-TDEE build_muscle raw value
  // passes straight through (only the 1,200kcal safety floor still applies,
  // and build_muscle's own documented +250kcal adjustment, lib/tdee.ts).
  const rawTdeeTarget = calorieTarget(3430, ["build_muscle"]);
  if (rawTdeeTarget !== 3680) {
    fail(`calorieTarget() must never cap the target — 3,430 + 250 in, got ${rawTdeeTarget} out`);
  }

  // The real, safety-bounded ceiling suggestExtras can ever offer for one
  // meal — read from the actual code (an enormous gap saturates every
  // candidate at its own researched safe maximum, see docs/EVIDENCE.md §9),
  // never hardcoded, so this can never silently drift from lib/nextMeal.ts.
  function extrasCeiling(meal: NamedMeal, dayKey: string): number {
    const s = suggestExtras(1_000_000, dayKey, meal);
    return s ? s.variants[0].totalCalories : 0;
  }
  for (const meal of MEALS) {
    if (extrasCeiling(meal, "2026-08-29") <= 0) {
      fail(`${meal}'s extras ceiling should be a real, positive safe amount`);
    }
  }

  // Returns the residual, each meal's real total, and each meal's extras
  // item count, so callers can check "does it close", "is it evenly
  // spread", AND "does the hard ≤2-item cap actually hold" all from one
  // real walk-through.
  function walkFullDay(
    dailyTarget: number,
    dayKey = "2026-08-29",
    conditions: Condition[] = [],
  ): { residual: number; totals: Record<NamedMeal, number>; extraItems: Record<NamedMeal, number> } {
    let eatenToday = 0;
    // Grams of each extra-type food eaten so far today, exactly as the app
    // passes it (lib/useTodaysCalories.ts): the daily caps read it.
    const usedToday = new Map<string, number>();
    const eat = (id: string, grams: number) => usedToday.set(id, (usedToday.get(id) ?? 0) + grams);
    const totals = {} as Record<NamedMeal, number>;
    const extraItems = {} as Record<NamedMeal, number>;
    for (const meal of MEALS) {
      // FLAT split, matching the real app (lib/useTodaysCalories.ts,
      // components/TodaysMeal.tsx) — no mealWeights argument. An earlier
      // version weighted this by MEAL_MAX_CALORIES, which structurally
      // under-fed breakfast; reverted by founder instruction ("I want
      // evenly split, not awkward split").
      // mealShareFor, the same function the app uses (even split for an
      // ordinary target, capacity-weighted once snacks are needed).
      const mealShare = mealShareFor(dailyTarget, eatenToday, MEALS, meal, conditions);
      const idea = planForDay(meal, dayKey, new Map(), 0, [], new Map(), null, mealShare, conditions);
      // mealIdeaCalories() — the SAME function lib/useTodaysCalories.ts and
      // components/TodaysMeal.tsx both use — folds in idea.scaledProtein and
      // idea.scaledSide's own contribution, not just the plate's raw foods.
      // Using a separate, narrower sum here (as this test used to) would be
      // exactly the two-call-sites-diverge bug this file's own history
      // already warns about (see mealIdeaCalories's own doc comment).
      const plateCal = mealIdeaCalories(idea);
      // Same scoping the real app uses (lib/useTodaysCalories.ts): the
      // extras gap is THIS meal's own fair share minus its real plate
      // ceiling (scaling included), not the whole day's remaining — so a
      // big target's extra eating is spread across all 3 meals, not
      // front-loaded into one.
      const extrasGap = Math.max(0, mealShare - plateCal);
      // A groundnut on the plate is eaten at the same sitting (app does the same).
      const plateNut = idea.foods.find((f) => NUT_GROUP.has(f.id));
      if (plateNut) eat(plateNut.id, idea.scaledSide?.food.id === plateNut.id ? idea.scaledSide.grams : 30);
      const extra = suggestExtras(extrasGap, dayKey, meal, conditions, "", new Map(), undefined, undefined, usedToday);
      // The snack after this meal (only for a very high target), exactly as
      // lib/useTodaysCalories.ts builds it.
      const snack = suggestSnack(meal, extrasGap, extra, dayKey, conditions, "", new Map(), usedToday);
      if (snack && snack.variants[0].items.length > MAX_EXTRA_ITEMS) {
        fail(`${meal} snack at a ${dailyTarget}kcal target has ${snack.variants[0].items.length} foods, never more than ${MAX_EXTRA_ITEMS}`);
      }
      // Never a food from the meal's extras card (founder, 2026-10-11).
      if (snack && extra) {
        const onCard = new Set(extra.variants.flatMap((v) => v.items.map((o) => o.food.id)));
        for (const v of snack.variants) {
          for (const o of v.items) {
            if (onCard.has(o.food.id)) {
              fail(`${meal} snack at a ${dailyTarget}kcal target on ${dayKey} repeats ${o.food.id} from the extras card`);
            }
          }
        }
      }
      // A real person picks ONE variant to eat; both are built to close the
      // same gap independently, so using the first one (the default shown)
      // is representative of any real choice.
      const mealTotal =
        plateCal + (extra ? extra.variants[0].totalCalories : 0) + (snack ? snack.variants[0].totalCalories : 0);
      for (const o of extra?.variants[0].items ?? []) eat(o.food.id, o.grams);
      for (const o of snack?.variants[0].items ?? []) eat(o.food.id, o.grams);
      // The daily caps hold whichever variant is picked (2026-10-11).
      for (const set of [extra, snack]) {
        for (const v of set?.variants ?? []) {
          let nuts = 0;
          for (const [id, g] of usedToday) if (NUT_GROUP.has(id)) nuts += g;
          for (const o of v.items) if (NUT_GROUP.has(o.food.id)) nuts += o.grams;
          if (set === extra) for (const o of extra?.variants[0].items ?? []) if (NUT_GROUP.has(o.food.id)) nuts -= o.grams;
          if (set === snack) for (const o of snack?.variants[0].items ?? []) if (NUT_GROUP.has(o.food.id)) nuts -= o.grams;
          if (nuts > NUT_DAILY_MAX_G + 0.5) {
            fail(`${dailyTarget}kcal on ${dayKey}: by ${meal} a ${set?.snack ?? "extras"} option puts the day at ${nuts}g of nuts, over ${NUT_DAILY_MAX_G}g`);
          }
        }
      }
      totals[meal] = mealTotal;
      extraItems[meal] = extra ? extra.variants[0].items.length : 0;
      eatenToday += mealTotal;
    }
    return { residual: dailyTarget - eatenToday, totals, extraItems };
  }

  // Realistic targets — the user's own worked example of 2,500, 2,800 /
  // 2,900, and the higher 3,200 / 3,430 (the exact reported bug's raw
  // TDEE) — must all close almost exactly. Re-measured 2026-09-08 (later
  // the same day) with mealIdeaCalories (not a raw plate sum — see its own
  // call site above). Widened from 60 to 70 the same day, after
  // scaleMainProtein/scaleMainSide were changed to round to a WHOLE,
  // nameable real-world unit (a whole piece of fish, a whole groundnut —
  // see MAIN_PROTEIN_CONFIG's own doc for why: a bare gram number is not a
  // household measure) instead of a continuous gram figure closest to the
  // target — whole-unit rounding is a little coarser by nature, the same
  // trade-off sizeExtra() already accepts for extras. Across 5 different
  // days, the worst residual seen for any of these 5 targets is now 66kcal
  // (2,500kcal target) — still a real, small floor, not a loosened one to
  // hide a regression.
  const TIGHT_FLOOR = 70;
  const days = ["2026-08-01", "2026-08-10", "2026-08-15", "2026-08-20", "2026-08-29"];
  // 2026-10-11: nuts share one 60g daily total (lib/nextMeal.ts NUT_GROUP)
  // and targets are worked out the clinic way (lib/tdee.ts clinicalTarget),
  // so only 5.7% of sedentary-to-moderate profiles land above 2,700. Up to
  // 2,500 still closes within TIGHT_FLOOR; 2,600-2,700 within ~105 (measured).
  for (const dailyTarget of [2000, 2200, 2400, 2500, 2600, 2700]) {
    const floor = dailyTarget <= 2500 ? TIGHT_FLOOR : 150;
    for (const dayKey of days) {
      const { residual, totals } = walkFullDay(dailyTarget, dayKey);
      if (residual > floor) {
        fail(
          `full-day walk-through for a ${dailyTarget}kcal target on ${dayKey} (breakfast+lunch+dinner, each plate + its meal-scoped extras) left ${residual}kcal unclosed — should close within ${floor}kcal`,
        );
      }
      // Evenly spread (founder instruction, 2026-08-31: "I want evenly
      // split, not awkward split") — no meal should land wildly far from a
      // flat third.
      const evenShare = dailyTarget / 3;
      for (const meal of MEALS) {
        const deviation = Math.abs(totals[meal] - evenShare);
        if (deviation > evenShare * 0.45) {
          fail(
            `full-day walk-through for a ${dailyTarget}kcal target on ${dayKey}: ${meal} totalled ${totals[meal]}kcal, too far from the even share of ${Math.round(evenShare)}kcal (off by ${Math.round(deviation)}) — the split should be roughly even, not lopsided`,
          );
        }
      }
    }
  }

  // A genuinely demanding target — 6,000kcal (extra-active/build-muscle),
  // then a truly impossible 50,000kcal — is EXPECTED to leave a real
  // residual now that extras hard-cap at MAX_EXTRA_ITEMS (2026-09-08, later
  // the same day: direct founder instruction, non-negotiable, confirmed by
  // live testing that the earlier "automatic top-up past 2" design still
  // produced 3 extras at a real 3,000+kcal/day target). This is not a bug:
  // a per-meal share this large genuinely exceeds what a real Nigerian
  // plate, its safe scaled protein/side, and 2 safe extra items can
  // honestly reach together — measured directly, a 6,000kcal target leaves
  // 1,700-2,150kcal unclosed across 5 different days. The residual must
  // come from every real ceiling being genuinely hit (plate + scaling +
  // AT MOST 2 extra items each), never from the app inventing an unsafe
  // bigger serving, repeating a food, or exceeding the item cap to force a
  // match.
  // **Replaced 2026-10-08 (founder: "every user should still be able to meet
  // their calorie goals no matter their daily calorie target").** Very high
  // targets now get snack times (mid-morning, afternoon, bedtime), each still
  // 1-2 safe foods, and the biggest plates. Measured on 5 days: every target
  // up to 6,000kcal closes within HIGH_FLOOR, and up to 4,000kcal for a
  // kidney_disease profile (its extras stay small for the protein limit).
  // Only a truly impossible 50,000kcal may still fall short, and even then no
  // card may hold more than MAX_EXTRA_ITEMS foods.
  // **2026-10-11 (founder): the snack never reuses a food from the meal's
  // extras card** (double the one-sitting safe amount within ~3 hours). Up to
  // 5,500kcal still closes within HIGH_FLOOR; 6,000kcal now ends up to ~500kcal
  // short on some days (measured 287-504), an accepted trade-off, so it gets
  // its own looser EXTREME_FLOOR rather than a silently loosened shared one.
  // **2026-10-11: no longer "must close".** With nuts capped at 60g a day
  // (NUT_GROUP), a target above ~2,700 cannot be met with safe food, and
  // that is the founder's accepted trade-off. clinicalTarget now keeps most
  // targets under it. What these targets must still do is DELIVER what the
  // caps safely allow: measured, every day delivered at least 2,300kcal
  // (2,100 with kidney disease). A drop below that is a regression.
  const MIN_DELIVERED = 2300;
  const MIN_DELIVERED_KIDNEY = 2100;
  for (const [conds, targets] of [
    [[], [3500, 4000, 4500, 5000, 5500, 6000]],
    [["kidney_disease"], [3000, 3500, 4000]],
  ] as [Condition[], number[]][]) {
    for (const dailyTarget of targets) {
      for (const dayKey of days) {
        const { residual } = walkFullDay(dailyTarget, dayKey, conds);
        const minDelivered = conds.includes("kidney_disease") ? MIN_DELIVERED_KIDNEY : MIN_DELIVERED;
        const floor = dailyTarget - minDelivered;
        if (residual > floor) {
          fail(
            `a ${dailyTarget}kcal target${conds.length ? ` (${conds.join(",")})` : ""} on ${dayKey} left ${residual}kcal unclosed; the day should still deliver at least ${minDelivered}kcal`,
          );
        }
      }
    }
  }
  for (const dailyTarget of [50000]) {
    const { extraItems } = walkFullDay(dailyTarget);
    for (const meal of MEALS) {
      if (extraItems[meal] > MAX_EXTRA_ITEMS) {
        fail(`a ${dailyTarget}kcal target's ${meal} used ${extraItems[meal]} extra items — must never exceed ${MAX_EXTRA_ITEMS}, even to try to close a large residual`);
      }
    }
  }
}

// ---- 7. Kidney disease: suggestExtras must never scale a protein-bearing
//         candidate (cashew nut, walnut, peanut butter) past its own base
//         serving, no matter how large the gap is — see PROTEIN_CAP_THRESHOLD_G
//         in lib/nextMeal.ts. Low-protein candidates (tiger nut, coconut,
//         bitter kola) are unaffected and may still scale as usual. ----------
{
  const dayKey = "2026-08-29";
  for (const meal of MEALS) {
    if (!suggestExtras(1_000_000, dayKey, meal, ["kidney_disease"])) {
      fail(`kidney_disease: ${meal} suggestExtras returned nothing for a huge gap`);
    }
  }
  // A direct check against the known base-gram anchors already on each card,
  // since ExtraOption does not carry the candidate's baseGrams itself.
  const BASE_GRAMS: Record<string, number> = { "cashew-nut": 30, walnut: 30, "peanut-butter": 15 };
  for (const meal of MEALS) {
    const huge = suggestExtras(1_000_000, dayKey, meal, ["kidney_disease"]);
    if (!huge) continue;
    for (const variant of huge.variants) {
      for (const item of variant.items) {
        const cap = BASE_GRAMS[item.food.id];
        if (cap != null && item.grams > cap) {
          fail(
            `kidney_disease: ${meal} served ${item.grams}g of ${item.food.id}, which should never scale past its ${cap}g base serving`,
          );
        }
      }
    }
  }
  // Without kidney_disease flagged, the same huge gap should still be free to
  // scale a protein-bearing candidate past its base serving somewhere across
  // breakfast/lunch/dinner — proving the cap is condition-gated, not global.
  let sawScaledProtein = false;
  for (const meal of MEALS) {
    const huge = suggestExtras(1_000_000, "2026-08-29", meal);
    if (!huge) continue;
    for (const variant of huge.variants) {
      for (const item of variant.items) {
        const cap = BASE_GRAMS[item.food.id];
        if (cap != null && item.grams > cap) sawScaledProtein = true;
      }
    }
  }
  if (!sawScaledProtein) {
    fail(
      "without kidney_disease, no protein-bearing extra candidate scaled past its base serving under a huge gap — the cap may not be condition-gated correctly",
    );
  }
}

// ---- 8. scaleMainSide: the breakfast-side scaler (groundnut, avocado,
//         plain yogurt, soy milk) — the second, independently-researched
//         lever added 2026-09-08 (later the same day) alongside the
//         ≤2-extras rework, since most breakfast plates have no scalable
//         protein at all. -----------------------------------------------
{
  const foodsFor = (ids: string[]) => ids.map((id) => getFood(id)!).filter(Boolean);
  const oatsGroundnut = foodsFor(["oats", "groundnut"]);
  const eggsAvocado = foodsFor(["eggs", "avocado"]);
  const moiMoiSoyMilk = foodsFor(["moi-moi", "soy-milk"]);
  const oatsPlainYogurt = foodsFor(["oats", "plain-yogurt"]);
  const noMatch = foodsFor(["fish", "chicken"]);

  if (scaleMainSide(noMatch, 500, []) !== null) {
    fail("scaleMainSide: a plate with no groundnut/avocado/plain-yogurt/soy-milk should return null");
  }
  if (scaleMainSide(oatsGroundnut, 10, []) !== null) {
    fail("scaleMainSide: a gap under the minimum threshold should return null, not a no-op scale");
  }

  const groundnutConfigs: [string[], number, number][] = [
    // [ids, baseGrams, maxGrams]
    [["oats", "groundnut"], 30, 60],
    [["eggs", "avocado"], 75, 150],
    [["moi-moi", "soy-milk"], 250, 375],
    [["oats", "plain-yogurt"], 150, 300],
  ];
  for (const [ids, baseGrams, maxGrams] of groundnutConfigs) {
    const foods = foodsFor(ids);
    const modest = scaleMainSide(foods, 100, []);
    if (!modest) {
      fail(`scaleMainSide(${ids.join("+")}, 100kcal) should find a real amount to add`);
    } else {
      if (modest.grams <= baseGrams) fail(`scaleMainSide(${ids.join("+")}): scaled grams (${modest.grams}) did not grow past the base (${baseGrams})`);
      if (modest.grams > maxGrams) fail(`scaleMainSide(${ids.join("+")}): scaled grams (${modest.grams}) exceeded its own safe ceiling (${maxGrams})`);
      if (modest.extraCalories <= 0) fail(`scaleMainSide(${ids.join("+")}): extraCalories should be positive when scaling occurred`);
    }
    // A huge gap must still cap at the food's own researched maximum, never
    // invent a bigger amount.
    const huge = scaleMainSide(foods, 100000, []);
    if (!huge || huge.grams !== maxGrams) {
      fail(`scaleMainSide(${ids.join("+")}, huge gap) should cap at exactly ${maxGrams}g, got ${huge?.grams}`);
    }
  }

  // Kidney disease: plain yogurt, soy milk and groundnut all carry meaningful
  // protein in their own base serving (>= PROTEIN_CAP_THRESHOLD_G) and must
  // never scale past it for a kidney_disease profile — avocado (1.5g) is the
  // one side that still scales freely, same reasoning guardedCandidate()
  // already applies to extras.
  if (scaleMainSide(oatsGroundnut, 100000, ["kidney_disease"]) !== null) {
    fail("scaleMainSide: groundnut should never scale past its base serving for a kidney_disease profile");
  }
  if (scaleMainSide(moiMoiSoyMilk, 100000, ["kidney_disease"]) !== null) {
    fail("scaleMainSide: soy milk should never scale past its base serving for a kidney_disease profile");
  }
  if (scaleMainSide(oatsPlainYogurt, 100000, ["kidney_disease"]) !== null) {
    fail("scaleMainSide: plain yogurt should never scale past its base serving for a kidney_disease profile");
  }
  if (scaleMainSide(eggsAvocado, 1000, ["kidney_disease"]) === null) {
    fail("scaleMainSide: avocado should still scale for a kidney_disease profile (low protein, unaffected)");
  }

  // scaleMainProtein and scaleMainSide together must never double-count a
  // meal's gap — planForDay applies scaleMainSide to the RESIDUAL left after
  // scaleMainProtein. Directly checked here since the two never actually
  // co-occur on one real plate today (confirmed by grep of BREAKFAST/LUNCH/
  // DINNER above) — this proves the composition is correct regardless.
  const fishPlate = foodsFor(["beans-porridge", "fish"]);
  const gap = 400;
  const protein = scaleMainProtein(fishPlate, gap, []);
  const residual = Math.max(0, gap - (protein?.extraCalories ?? 0));
  if (protein && residual >= gap) {
    fail("scaleMainProtein found a real amount but the residual gap for scaleMainSide did not shrink");
  }

  // mealIdeaCalories/mealIdeaCarbs must sum foods + scaledProtein +
  // scaledSide, never just one or the other — checked directly against a
  // synthetic idea so this does not depend on which real plate the rotation
  // happens to serve.
  const synthetic = {
    foods: oatsGroundnut,
    names: oatsGroundnut.map((f) => f.name),
    index: 0,
    count: 1,
    scaledProtein: { food: fishPlate[1], name: "Fish", grams: 150, calories: 300, extraCalories: 100, carbG: 0, extraCarbG: 0, instruction: "" },
    scaledSide: { food: oatsGroundnut[1], name: "Groundnut", grams: 60, calories: 340, extraCalories: 170, carbG: 12, extraCarbG: 6, instruction: "" },
  };
  const rawSum = oatsGroundnut.reduce((s, f) => s + (f.calories ?? 0), 0);
  const expected = rawSum + 100 + 170;
  if (mealIdeaCalories(synthetic) !== expected) {
    fail(`mealIdeaCalories should sum foods + scaledProtein.extraCalories + scaledSide.extraCalories, got ${mealIdeaCalories(synthetic)}, expected ${expected}`);
  }
  const rawCarbSum = oatsGroundnut.reduce((s, f) => s + (f.carbG ?? 0), 0);
  // Rounded, same as mealIdeaCarbs() itself — carbG carries real decimals
  // (oats is 20, groundnut is 4.8 here), so the raw sum need not be a whole
  // number even though the function's contract is to always return one.
  const expectedCarbs = Math.round(rawCarbSum + 0 + 6);
  if (mealIdeaCarbs(synthetic) !== expectedCarbs) {
    fail(`mealIdeaCarbs should sum foods' carbG + scaledProtein.extraCarbG + scaledSide.extraCarbG, got ${mealIdeaCarbs(synthetic)}, expected ${expectedCarbs}`);
  }

  // Real bug, confirmed 2026-09-18 (founder question: "are you sure the
  // carbs are correct?"): calories are always a whole number in the data,
  // but carbG carries a decimal on over half of it (White Rice is 25.2,
  // for instance), and JS floating-point summing of several real decimals
  // can land on visible noise like 30.799999999999997 instead of 30.8. Walk
  // every real meal-idea plate (with and without a calorie-target scaling
  // pass, since that path sums an extra scaledProtein/scaledSide carbG too)
  // and require an exact integer every time.
  for (const meal of MEALS) {
    for (let index = 0; index < ideasFor(meal).length; index++) {
      const idea = planForDay(meal, "2026-09-18", new Map(), index, [], new Map(), null, 900);
      const carbs = mealIdeaCarbs(idea);
      if (!Number.isInteger(carbs)) {
        fail(`mealIdeaCarbs must round to a whole gram, got ${carbs} for ${meal} plate ${idea.names.join("+")}`);
      }
    }
  }

  // Same integer check for the extras card's totalCarbG (an item's own
  // carbG can be an unrounded decimal in the non-scalable branch of
  // sizeExtra(), so the SUM in finishVariant() is the thing that needs
  // rounding, not just each item).
  for (const meal of MEALS) {
    for (const gap of [150, 300, 500, 900, 2000]) {
      const set = suggestExtras(gap, "2026-09-18", meal);
      if (!set) continue;
      for (const variant of set.variants) {
        if (!Number.isInteger(variant.totalCarbG)) {
          fail(`suggestExtras totalCarbG must round to a whole gram, got ${variant.totalCarbG} for ${meal} gap=${gap}`);
        }
      }
    }
  }

  // End-to-end: planForDay must actually SET scaledSide on a real breakfast
  // plate somewhere in real use, not just have a working standalone
  // function — same "sawScaledProtein" pattern already used above for
  // extras, applied to this new field.
  let sawScaledSide = false;
  for (let d = 0; d < 28; d++) {
    const dayKey = `2026-08-${String(d + 1).padStart(2, "0")}`;
    // With this week's limited starch plates used up, as for a person who has
    // eaten them, so the classic oats/yogurt/groundnut breakfasts are in play.
    const usedUp = new Map(ideasFor("breakfast").flat().filter((id) => isWeeklyLimited(id)).map((id) => [id, 9]));
    const idea = planForDay("breakfast", dayKey, new Map(), 0, [], new Map(), null, 500, [], "", usedUp);
    if (idea.scaledSide) sawScaledSide = true;
  }
  if (!sawScaledSide) {
    fail("planForDay never set scaledSide on any breakfast plate across 28 days at a 500kcal target — the wiring may be broken");
  }
}

// ---- 9. mealIdeaFoodsForBuilder: the "View details" consistency fix
//         (2026-09-08, later the same day) — a real, directly reported bug:
//         the blue card said "a bigger fish serving today: about 159g" while
//         tapping "View details" opened the meal builder showing that same
//         fish at its own unscaled 90g portionGuidance. -----------------
{
  // 1,100kcal, not 900: soups went to 250ml (2026-10-12), so the biggest
  // lunch plate now reaches 900 without enlarging its fish.
  const idea = planForDay("lunch", "2026-08-29", new Map(), 0, [], new Map(), null, 1100);
  if (idea.scaledProtein) {
    const builderFoods = mealIdeaFoodsForBuilder(idea);
    const scaled = builderFoods.find((f) => f.id === idea.scaledProtein!.food.id);
    if (!scaled || scaled.portionGuidance !== idea.scaledProtein.instruction) {
      fail(
        `mealIdeaFoodsForBuilder: the scaled food's portionGuidance ("${scaled?.portionGuidance}") does not match the blue card's own instruction ("${idea.scaledProtein.instruction}")`,
      );
    }
    // Every OTHER food in the plate must be untouched.
    for (const f of builderFoods) {
      if (f.id === idea.scaledProtein.food.id) continue;
      const original = idea.foods.find((of) => of.id === f.id);
      if (original && f.portionGuidance !== original.portionGuidance) {
        fail(`mealIdeaFoodsForBuilder: changed the portionGuidance of ${f.id}, which was never scaled`);
      }
    }
    // The real, shared Food object must never be mutated (only this
    // returned array's copy carries the override) — the food's OWN
    // canonical portionGuidance, read fresh via getFood, must be unchanged.
    const canonical = getFood(idea.scaledProtein.food.id);
    if (canonical && canonical.portionGuidance === idea.scaledProtein.instruction) {
      fail(`mealIdeaFoodsForBuilder mutated the shared Food object for ${idea.scaledProtein.food.id} — it must only return a clone`);
    }
  } else {
    fail("mealIdeaFoodsForBuilder test setup: expected a 1,100kcal lunch target to engage scaleMainProtein on some day/plate");
  }
  // No scaling active (no calorie target given) must return the exact same
  // array reference — no unnecessary cloning for the common case.
  // A right-size starch is copied on purpose, so look for a plate without one
  // rather than rely on one date landing on such a plate as the list grows.
  let plain = planForDay("lunch", "2026-08-29", new Map());
  for (let d = 1; d <= 28 && plain.foods.some((f) => GLUFLOAT_SIZE_STARCHES.has(f.id)); d++) {
    plain = planForDay("lunch", `2026-08-${String(d).padStart(2, "0")}`, new Map());
  }
  if (plain.foods.some((f) => GLUFLOAT_SIZE_STARCHES.has(f.id))) {
    fail("mealIdeaFoodsForBuilder test setup: no lunch without a right-size starch in 28 days");
  }
  if (mealIdeaFoodsForBuilder(plain) !== plain.foods) {
    fail("mealIdeaFoodsForBuilder should return the same foods array when nothing was scaled");
  }
}

// ---- 10. Cross-profile personalization: two different people (or the same
//          person after changing weight/activity/goals) must not be shown
//          the identical plate at every meal, all day (2026-09-08, later
//          the same day — a real, directly reported bug: two real profiles
//          at 3,469kcal and 4,340kcal/day landed on the literal same plate
//          for breakfast, lunch AND dinner). A 100-profile sweep (20
//          weights x 5 activity levels) must keep whole-day collisions rare
//          — measured at 2/100 after the fix; ceiled here at a generous 10
//          to catch a real regression without being flaky day to day. -----
{
  function personalKeyFor(weightKg: number, activityLevel: string): string {
    return personalRotationKey({
      nutAllergies: null,
      goals: [], activityLevel: activityLevel as any, mealPattern: ["breakfast", "lunch", "dinner"],
      sex: "male", ageYears: 30, weightKg, heightCm: 180,
      conditions: [], medDosesPerDay: null, medTimes: [], medRelationToFood: null, medTypes: [], swallows: [],
    });
  }
  const dayKey = "2026-09-08";
  const weights = [55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135, 140, 145, 150];
  const activities = ["sedentary", "light", "moderate", "very_active", "extra_active"];
  const signatures = new Set<string>();
  let collisions = 0;
  for (const w of weights) {
    for (const a of activities) {
      const dailyTarget = calorieTarget(tdee(bmr("male", w, 180, 30), a as any), []);
      const personalKey = personalKeyFor(w, a);
      let eatenToday = 0;
      const row: string[] = [];
      for (const meal of MEALS) {
        const mealShare = remainingMealCalorieTarget(dailyTarget, eatenToday, MEALS, meal);
        const idea = planForDay(meal, dayKey, new Map(), 0, [], new Map(), null, mealShare, [], personalKey);
        eatenToday += mealIdeaCalories(idea);
        row.push(idea.names.join("+"));
      }
      const sig = row.join("|");
      if (signatures.has(sig)) collisions++;
      signatures.add(sig);
    }
  }
  const total = weights.length * activities.length;
  // Ceiling raised from 10 to 30 on 2026-10-08, on purpose: the founder chose
  // "the biggest plates, still varied" for very high targets, so most of
  // these 100 profiles (many far above what a meal holds) now rotate over 6
  // big plates a meal instead of all of them. 6 x 6 x 6 = 216 possible days,
  // and 100 people make 4,950 pairs, so about 23 matching pairs are expected
  // by chance alone (measured: 13). Two strangers never see each other's
  // plan; the case a person CAN see, changing their own details, is checked
  // separately just below.
  // Ceiling 35 (was 30) since 2026-10-12: planForDay now keeps plates big
  // enough for the extras to close the day, and big plates are fewer, so
  // two DIFFERENT people share a day more often (measured 32, was 9). The
  // same person changing weight is tested separately below and stays near 0.
  if (collisions > 35) {
    console.log(`COLL ${collisions}`); fail(`${collisions}/${total} profiles collided on an identical whole day — personalKey is not differentiating people enough (measured 32 since the 2026-10-12 plate floor, ceiling 35)`);
  }

  // One person who changes their weight (both far above what a meal holds)
  // must not keep getting the same whole day, across several days.
  let samePerson = 0;
  for (const dayKeyN of ["2026-08-01", "2026-08-10", "2026-08-15", "2026-08-20", "2026-08-29"]) {
    const dayOf = (w: number) =>
      MEALS.map((meal) => {
        const t = calorieTarget(tdee(bmr("male", w, 180, 30), "extra_active" as any), []);
        return planForDay(meal, dayKeyN, new Map(), 0, [], new Map(), null, t / 3, [], personalKeyFor(w, "extra_active"))
          .names.join("+");
      }).join("|");
    if (dayOf(110) === dayOf(130)) samePerson++;
  }
  if (samePerson > 1) {
    fail(`changing one person's weight from 110kg to 130kg left the identical whole day on ${samePerson} of 5 days`);
  }
}

// ---- Weekly-limited fruit (apple, guava: 3 times a week) -------------------
// Founder, 2026-10-07: once a person has eaten one 3 times in 7 days, the
// snack card must stop offering it. Under the limit, it must still appear.
{
  const full = new Map([["apple", 3], ["guava", 3]]);
  const seenUnder = new Set<string>();
  for (const gap of [100, 150, 250, 400, 700]) {
    for (let d = 1; d <= 28; d++) {
      for (const meal of ["breakfast", "lunch", "dinner"] as const) {
        const day = `2026-10-${String(d).padStart(2, "0")}`;
        for (const v of suggestExtras(gap, day, meal, [], "", full)?.variants ?? []) {
          for (const it of v.items) {
            if (it.food.id === "apple" || it.food.id === "guava") {
              fail(`${it.food.id} offered after 3 times this week (${meal}, ${day}, gap ${gap})`);
            }
          }
        }
        for (const v of suggestExtras(gap, day, meal, [], "", new Map([["apple", 2]]))?.variants ?? []) {
          for (const it of v.items) {
            seenUnder.add(it.food.id);
            if ((it.food.id === "apple" || it.food.id === "guava") && it.units !== 1) {
              fail(`${it.food.id} scaled past one fruit`);
            }
          }
        }
      }
    }
  }
  if (!seenUnder.has("apple") && !seenUnder.has("guava")) {
    fail("apple and guava never offered even under their weekly limit");
  }
}

// ---- Real people, not fixed targets (2026-10-12) ---------------------------
// The walks above use no personal key, no goal bias and the first extras
// choice. A real person has all three, and a 96,000-day sweep found days up
// to 354kcal short at ordinary targets that the walks above never saw. This
// walks real profiles (clinicalTarget, their own key and bias, BOTH extras
// choices). Every target up to 2,500kcal must close within 100kcal, every
// day must stay at or under 60g of nuts, and one person whose weight changes
// must not get an identical whole day.
{
  const MEALS3 = ["breakfast", "lunch", "dinner"] as NamedMeal[];
  const keyOf = (sex: string, a: number, w: number, h: number, act: string, g: Goal[]) =>
    [sex, a, w, h, act, [...g].sort().join("+"), ""].join("|");
  let worst = 0;
  for (const sex of ["male", "female"] as const)
    for (const a of [30, 55, 75])
      for (const h of [155, 170, 185])
        for (const bmiV of [19, 24, 29, 36])
          for (const act of ["sedentary", "light", "moderate", "very_active"] as const)
            for (const g of [["maintain"], ["lose_weight"], ["build_muscle"]] as Goal[][]) {
              const w = Math.round(bmiV * (h / 100) ** 2);
              const target = clinicalTarget(sex, w, h, a, act, g).target;
              if (target > 2500) continue;
              const pk = keyOf(sex, a, w, h, act, g);
              const bias = biasVector({ goals: g, activityLevel: act, conditions: [] });
              for (const dayKey of ["2026-10-12", "2026-10-13"])
                for (const v of [0, 1]) {
                  let eaten = 0;
                  const used = new Map<string, number>();
                  for (const meal of MEALS3) {
                    const share = mealShareFor(target, eaten, MEALS3, meal);
                    const idea = planForDay(meal, dayKey, new Map(), 0, [], new Map(), bias, share, [], pk);
                    const plate = mealIdeaCalories(idea);
                    const nut = idea.foods.find((f) => NUT_GROUP.has(f.id));
                    if (nut) used.set(nut.id, (used.get(nut.id) ?? 0) + (idea.scaledSide?.food.id === nut.id ? idea.scaledSide.grams : 30));
                    const gap = Math.max(0, share - plate);
                    const ex = suggestExtras(gap, dayKey, meal, [], pk, new Map(), undefined, undefined, used);
                    const sn = suggestSnack(meal, gap, ex, dayKey, [], pk, new Map(), used);
                    eaten += plate;
                    for (const set of [ex, sn]) {
                      const pick = set?.variants[Math.min(v, set.variants.length - 1)];
                      for (const o of pick?.items ?? []) used.set(o.food.id, (used.get(o.food.id) ?? 0) + o.grams);
                      eaten += pick?.totalCalories ?? 0;
                    }
                  }
                  let nuts = 0;
                  for (const [id, gr] of used) if (NUT_GROUP.has(id)) nuts += gr;
                  if (nuts > NUT_DAILY_MAX_G + 0.5) fail(`${pk} on ${dayKey} (choice ${v + 1}): ${nuts}g of nuts, over ${NUT_DAILY_MAX_G}g`);
                  worst = Math.max(worst, target - eaten);
                  if (target - eaten > 100) fail(`${pk} (${target}kcal) on ${dayKey}, choice ${v + 1}: ${Math.round(target - eaten)}kcal short, should close within 100`);
                }
            }
  if (worst > 100) fail(`real profiles up to 2,500kcal: worst day ${Math.round(worst)}kcal short`);

  // One person, weight changed: an identical whole day stays rare.
  let pairs = 0;
  let same = 0;
  for (const sex of ["male", "female"] as const)
    for (const act of ["sedentary", "moderate", "very_active"] as const)
      for (const dayKey of ["2026-10-12", "2026-10-13", "2026-10-14"]) {
        const ws = [55, 70, 85, 100, 115];
        const sig = (w: number) => {
          const t = clinicalTarget(sex, w, 172, 45, act, ["maintain"]).target;
          const pk = keyOf(sex, 45, w, 172, act, ["maintain"]);
          const bias = biasVector({ goals: ["maintain"], activityLevel: act, conditions: [] });
          let eaten = 0;
          return MEALS3.map((meal) => {
            const share = mealShareFor(t, eaten, MEALS3, meal);
            eaten += share;
            return planForDay(meal, dayKey, new Map(), 0, [], new Map(), bias, share, [], pk).index;
          }).join(",");
        };
        for (let i = 0; i < ws.length; i++)
          for (let j = i + 1; j < ws.length; j++) {
            pairs++;
            if (sig(ws[i]) === sig(ws[j])) same++;
          }
      }
  if (same / pairs > 0.03) fail(`one person whose weight changed got an identical whole day ${same}/${pairs} times`);
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n`);
  problems.forEach((p) => console.error("  " + p));
  process.exit(1);
}

console.log(
  "Calorie-target selection lands close to what each meal's plate list can actually achieve, stays green, keeps the no-repeat guarantee, and suggestExtras closes real gaps sensibly.",
);
