import { getFood } from "./search";
import type { Food } from "./types";
import type { NamedMeal } from "./mealtime";
import { cleanFoodName } from "./foodName";
import { biasScore, type PlateAxes, type Condition } from "./personalization";
import { remainingMealCalorieTarget } from "./tdee";
import { FOOD_SWAPS, type FoodSwap } from "./foodSwaps";
import { scoreMeal } from "./verdictEngine";

/**
 * Safe meal ideas to suggest for the meal happening right now.
 *
 * Every idea is a small, real Nigerian plate built only from foods the app marks
 * green, so a suggestion is always a good one, and the plates are grouped by the
 * meal people actually eat them at. This is what answers "what should I eat?"
 * without the person having to think of it themselves.
 *
 * TWO founder rules govern this file, and both have been broken here before:
 *
 *  1. **Every idea must be a real plate people eat together.** No odd
 *     combinations. That is why the lunch and dinner plates below are BUILT FROM
 *     TEMPLATES rather than free combinations: a swallow only ever meets a soup
 *     that is genuinely eaten with swallow, and only ever meets a protein from an
 *     explicit whitelist. Nothing here can produce "coleslaw in egusi soup".
 *  2. **The meal must suit the time of day.** Breakfast is a hand-written list of
 *     real Nigerian breakfasts. It used to contain two swallow-and-soup plates
 *     (oat swallow with vegetable soup, and oat swallow with egusi and fish),
 *     which are lunch plates and were being offered at 7am. Do not put a
 *     swallow-and-soup plate in the breakfast list; scripts/meal-ideas-test.ts
 *     fails if you do.
 *
 * Ids are the food ids in data/foods.json. If a food is ever renamed or removed,
 * getFood drops it and the rest of the plate still shows.
 */

/**
 * The only proteins that may be put into a soup. Deliberately a hand-kept list,
 * never everything with `category: protein` — that list contains coleslaw, tuna
 * salad and coated things that nobody puts in egusi.
 */
const SOUP_PROTEINS = [
  "fish",
  "chicken",
  "goat-meat",
  "beef",
  "turkey",
  "snail",
  "prawns-crayfish",
  "smoked-fish",
  "stockfish",
  // "pomo" was removed 2026-10-12 (co-founder dietitian): it does not raise
  // sugar, but it gives the body very little, so the app never puts it on a
  // plate it recommends. Its own card stays searchable.
  "shaki",
];

/**
 * Which SOUP_PROTEINS should not be handed to someone with a flagged
 * comorbidity. Computed from the food data itself, not a hand-kept id list
 * — a reviewing dietitian flagged that the app offers organ meat (pomo,
 * shaki) as an interchangeable swap for beef/fish with no regard for the
 * person's own comorbidities (2026-09-06 feedback: "before you start
 * prescribing a meal ... you have to make sure the meal is according to
 * their disease condition").
 *
 * Checking the data turned up the SAME gap on more proteins than first
 * reported: `beef` and `goat-meat` carry the identical "pick fish or
 * skinless chicken instead" instruction as the organ meats (they are ALL
 * red/organ meat under one healthNote), and `stockfish`/`smoked-fish` carry
 * their own, separate "very salty ... if you have high blood pressure, high
 * cholesterol, or kidney problems" instruction. `SOUP_PROTEINS` only ever
 * holds actual protein foods, and every healthNote a protein in this list
 * carries already exists specifically to tell a person with one of these
 * three conditions to choose something else — so rather than hand-pick which
 * ids to exclude (and risk it silently drifting out of step, the same trap
 * `scripts/health-notes.mjs`'s own notes warn about elsewhere in this
 * codebase), this reads the flag directly off whichever proteins actually
 * carry a healthNote. `fish`, `chicken`, `turkey`, `snail` and
 * `prawns-crayfish` carry none and are never excluded.
 */
const CONDITION_EXCLUDED_PROTEIN_IDS = new Set(
  SOUP_PROTEINS.filter((id) => Boolean(getFood(id)?.healthNote)),
);

/**
 * Beef and goat meat come back for high blood pressure or high cholesterol
 * (co-founder dietitian, 2026-10-23): lean, about 50g, at most 3 times in 7
 * days, counted together from the meals saved. Kidney disease still drops
 * them (her renal plan is the dietitian's to set). The other red, organ and
 * salty proteins stay dropped for all three conditions. Keep the ids in step
 * with LEAN_MEAT_IDS in scripts/health-notes.mjs.
 */
export const LEAN_RED_MEAT_IDS = new Set(["beef", "goat-meat"]);
export const LEAN_RED_MEAT_GRAMS = 50;
export const LEAN_RED_MEAT_WEEKLY_LIMIT = 3;

/**
 * Red meat is not a daily food for anybody (co-founder dietitian, 2026-11-19):
 * the beef and goat meat cards say "About 3 times a week". So once the two
 * together have been eaten 3 times in 7 days, the blue card stops offering
 * them to everyone, not only to people with high blood pressure or high
 * cholesterol. Keep in step with RED_MEAT_LIMIT in scripts/frequency-numbers.mjs.
 */
export const RED_MEAT_WEEKLY_LIMIT = 3;

/** Who gets beef or goat meat at the smaller, lean size. */
function leanRedMeatOnly(conditions: Condition[]): boolean {
  return (
    !conditions.includes("kidney_disease") &&
    (conditions.includes("hypertension") || conditions.includes("high_cholesterol"))
  );
}

/**
 * The proteins dropped from this person's blue-card plates. Without a
 * flagged condition, beef and goat meat once eaten 3 times this week; every protein with a healthNote for kidney disease;
 * for high blood pressure or high cholesterol, the same minus beef and goat
 * meat, until those two have been eaten 3 times this week.
 */
export function excludedProteinsFor(
  conditions: Condition[],
  weekCounts: ReadonlyMap<string, number> = new Map(),
): ReadonlySet<string> {
  let eaten = 0;
  for (const id of LEAN_RED_MEAT_IDS) eaten += weekCounts.get(id) ?? 0;
  if (conditions.length === 0) {
    return eaten >= RED_MEAT_WEEKLY_LIMIT ? LEAN_RED_MEAT_IDS : new Set();
  }
  if (!leanRedMeatOnly(conditions)) return CONDITION_EXCLUDED_PROTEIN_IDS;
  if (eaten >= LEAN_RED_MEAT_WEEKLY_LIMIT) return CONDITION_EXCLUDED_PROTEIN_IDS;
  return new Set([...CONDITION_EXCLUDED_PROTEIN_IDS].filter((id) => !LEAN_RED_MEAT_IDS.has(id)));
}

/**
 * Beef or goat meat on a plate for high blood pressure or high cholesterol,
 * cut to about 50g (from the card's 90g). The same shape as a bigger
 * serving, so the card, "Check a meal" and the calorie totals all use the
 * smaller size. Null for everyone else, or a plate with neither meat.
 */
export function leanRedMeatServing(foods: Food[], conditions: Condition[]): ScaledPortion | null {
  if (!leanRedMeatOnly(conditions)) return null;
  const food = foods.find((f) => LEAN_RED_MEAT_IDS.has(f.id));
  if (!food) return null;
  const base = Number(/\((\d+)g\)/.exec(food.portionGuidance)?.[1]);
  if (!Number.isFinite(base) || base <= LEAN_RED_MEAT_GRAMS) return null;
  const ratio = LEAN_RED_MEAT_GRAMS / base;
  const calories = (food.calories ?? 0) * ratio;
  const carbG = (food.carbG ?? 0) * ratio;
  const name = cleanFoodName(food.name);
  const meat = food.id === "beef" ? "beef" : "goat meat";
  return {
    food,
    name,
    grams: LEAN_RED_MEAT_GRAMS,
    calories,
    extraCalories: calories - (food.calories ?? 0),
    carbG,
    extraCarbG: carbG - (food.carbG ?? 0),
    instruction: `Have one medium chunk of ${meat} (about ${LEAN_RED_MEAT_GRAMS}g). Choose lean, trimmed meat, prepared with minimal salt and added oil.`,
  };
}

/**
 * One food's normal serving, expressed as a whole, countable real-world
 * unit (not just a gram number) — the same anchor already on that food's
 * own card, so a scaled-up amount can be described the same honest way a
 * scale-free household would actually measure it out.
 */
interface MainProteinConfig {
  /** The base serving's grams — read directly from that food's own
   *  `portionGuidance` (data/foods.json), not a separate invented figure. */
  baseGrams: number;
  /** How many of the countable unit make up `baseGrams` (e.g. fish: 1
   *  palm-size piece = 100g; chicken: 2 medium pieces = 90g). */
  baseUnits: number;
  /** Turns a whole unit count + its total grams into the anchored phrase
   *  a person without a scale can actually picture — matches the singular/
   *  plural wording already used on that food's own card. */
  describe: (units: number, grams: number) => string;
}

/**
 * The real, countable anchor for each scalable main-plate protein's OWN
 * normal serving. Deliberately the exact same 5 foods
 * `CONDITION_EXCLUDED_PROTEIN_IDS` excludes (every `SOUP_PROTEINS` entry
 * with NO healthNote): scaling a protein that already carries a salt/fat/
 * cardiovascular caution (beef, goat meat, pomo, shaki, stockfish, smoked
 * fish) would compound an existing concern, not just add calories, so those
 * are never candidates here regardless of the calorie math. `eggs` is a
 * real, common main-plate protein too but is deliberately excluded — its
 * own portionGuidance ("One to two eggs") has no single clean gram anchor
 * to scale from, and guessing one would be exactly the kind of invented
 * number this codebase's history (see CLAUDE.md's `PortionMini` note) has
 * already been burned by.
 *
 * **`describe()` was added 2026-09-08 (a later correction, direct question:
 * "how will they know what 158g or 90g look like if they don't have a
 * weighing scale?").** The instruction used to state only a bare gram
 * number — the exact "no vague sizes... give the real number OR a
 * household measure" rule this app enforces everywhere else was itself
 * being broken by this one feature, because a gram figure alone is not a
 * household measure. Each `describe()` here reuses the SAME countable unit
 * already on that food's own card (`portionGuidance`), scaled to a whole
 * number of units — never a fraction of a piece or prawn, matching the
 * same "always a whole countable unit" rule the extras pool already
 * follows in `sizeExtra()`.
 */
const MAIN_PROTEIN_CONFIG: Record<string, MainProteinConfig> = {
  fish: {
    baseGrams: 100,
    baseUnits: 1,
    describe: (units, grams) =>
      units <= 1
        ? `1 piece of fish, about as wide as your palm (${grams}g)`
        : `${units} pieces of fish, each about as wide as your palm (${grams}g in total)`,
  },
  chicken: {
    baseGrams: 90,
    baseUnits: 2,
    describe: (units, grams) => `${units} medium pieces of chicken (${grams}g in total)`,
  },
  turkey: {
    baseGrams: 90,
    baseUnits: 2,
    describe: (units, grams) => `${units} turkey pieces (${grams}g in total)`,
  },
  snail: {
    baseGrams: 90,
    baseUnits: 3,
    describe: (units, grams) => `${units} medium snails (${grams}g)`,
  },
  "prawns-crayfish": {
    baseGrams: 90,
    baseUnits: 10,
    describe: (units, grams) => `${units} prawns (${grams}g)`,
  },
};

/**
 * How far a scalable protein's serving may safely grow, researched
 * 2026-09-08 (a founder question: can the main plate carry more of a
 * person's calorie need directly, instead of relying on many small
 * extras?). The honest answer has a real ceiling, not an open one: this
 * app's OWN base servings already sit at 14-28g protein (roughly the
 * commonly-cited 20-25g-per-meal target), and multiple sources caution that
 * eating more than about 75g of protein in one meal can cause a mild,
 * delayed rise in blood sugar 3-5 hours later — protein itself does not
 * spike glucose, but a genuinely large amount still has a measurable
 * gluconeogenesis effect. [Splenda](https://www.splenda.com/blog/the-importance-of-protein-for-people-with-diabetes/),
 * [DiabetesTeam](https://www.diabetesteam.com/resources/best-protein-for-diabetes-nutrition-and-blood-sugar).
 *
 * **2x (a full doubling), not 1.75x — changed 2026-09-08, a later
 * correction.** The original 1.75x figure was picked as one shared,
 * conservative multiplier across all 5 foods; it was never re-checked
 * against the household-anchor fix this same day required (`describe()`
 * above — a scaled amount must round to a WHOLE real unit, a whole piece
 * of fish, never "1.75 pieces"). Rounding a continuous 1.75x target UP to
 * the next whole piece silently overshot the multiplier itself for the
 * coarser-grained foods (2 pieces of fish = 200g = 2x, already past
 * 175g). Rather than round DOWN and quietly lose most of the feature for
 * those foods (fish's only other option is 1 piece — no scaling at all),
 * the multiplier was re-derived directly from the research above instead
 * of picked as a round number: at a full double, protein stays at 44.0g
 * (fish), 55.8g (chicken, the highest of the 5), 52.2g (turkey), 28.8g
 * (snail), 43.2g (prawns/crayfish) — every one comfortably under the 75g
 * effect threshold, checked directly against each food's own real
 * `proteinG`, not assumed. A full double also happens to be exactly one
 * more of whatever whole unit that food's own card already uses (2 pieces
 * of fish, double the chicken/turkey pieces, double the snails/prawns),
 * so it needs no separate rounding rule at all — the safe ceiling and the
 * nameable household amount are the same number.
 */
const MAIN_PROTEIN_MAX_MULTIPLIER = 2;

/** How small the calorie gap has to be before scaling the protein up is not
 * worth the bother — matches the same threshold `MIN_ADD_KCAL` uses for
 * extras, for the same reason (not worth a whole extra serving instruction
 * over a rounding-sized difference). */
const MIN_PROTEIN_SCALE_KCAL = 20;

/** One food, scaled up from its own normal serving to help close a meal's
 * real calorie gap directly, rather than only through extras. Shared shape
 * for both the main-plate protein scaler and the breakfast side scaler
 * below — `ScaledProtein` is kept as the name used at protein call sites. */
export interface ScaledPortion {
  food: Food;
  name: string;
  /** The FULL new serving in grams (not just the added amount). */
  grams: number;
  /** The FULL new serving's calories (not just the added amount). */
  calories: number;
  /** calories - the food's own normal-serving calories; what this
   *  contributes toward closing the meal's gap. */
  extraCalories: number;
  /** The FULL new serving's carbohydrate in grams, scaled by the same
   *  grams ratio as calories (same food, same concentration per gram) —
   *  needed so somebody dosing insulin sees the real carb count for the
   *  size actually being served, not the food's normal-serving figure. */
  carbG: number;
  /** carbG - the food's own normal-serving carbG; what this scaling adds. */
  extraCarbG: number;
  /** A plain instruction naming the new size against the normal one, so a
   *  person sees both numbers, never just a bigger one with no anchor. */
  instruction: string;
}

export type ScaledProtein = ScaledPortion;

/**
 * Scales up the first scalable protein found in `foods` (a resolved plate)
 * to help close `gapKcal` of a meal's own calorie share — never past its
 * own safe ceiling (`MAIN_PROTEIN_MAX_MULTIPLIER`), and never at all for a
 * `kidney_disease` profile (protein is a real, tight daily budget for
 * kidney disease — `lib/tdee.ts`'s `proteinCapG` — the same reasoning
 * `lib/nextMeal.ts`'s own `guardedCandidate` already applies to extras).
 * Returns null when the plate has no scalable protein, the gap is too
 * small to bother, or the profile is kidney_disease.
 */
export function scaleMainProtein(
  foods: Food[],
  gapKcal: number,
  conditions: Condition[],
): ScaledProtein | null {
  if (conditions.includes("kidney_disease")) return null;
  if (!gapKcal || gapKcal < MIN_PROTEIN_SCALE_KCAL) return null;
  const food = foods.find((f) => MAIN_PROTEIN_CONFIG[f.id] != null);
  if (!food) return null;
  const config = MAIN_PROTEIN_CONFIG[food.id];
  const baseGrams = config.baseGrams;
  const baseKcal = food.calories ?? 0;
  if (baseKcal <= 0) return null;
  const kcalPerGram = baseKcal / baseGrams;
  const gramsPerUnit = baseGrams / config.baseUnits;
  const maxGrams = Math.round(baseGrams * MAIN_PROTEIN_MAX_MULTIPLIER);
  const targetGrams = baseGrams + Math.round(gapKcal / kcalPerGram);
  const rawGrams = Math.max(baseGrams, Math.min(maxGrams, targetGrams));
  // Always a WHOLE countable unit — never "1.75 pieces of fish" — the same
  // rule sizeExtra() already follows for extras. Never rounds below the
  // base unit count, so this can never quietly shrink the serving.
  const units = Math.max(config.baseUnits, Math.round(rawGrams / gramsPerUnit));
  const grams = Math.round(units * gramsPerUnit);
  if (grams <= baseGrams) return null;
  const calories = Math.round(grams * kcalPerGram);
  const baseCarb = food.carbG ?? 0;
  const carbG = Math.round((baseCarb * grams) / baseGrams);
  return {
    food,
    name: cleanFoodName(food.name),
    grams,
    calories,
    extraCalories: calories - baseKcal,
    carbG,
    extraCarbG: carbG - baseCarb,
    // Only the size to eat today (founder, 2026-10-24): no "instead of the
    // usual", no reason. The same words show in "View details".
    instruction: `Today, have ${config.describe(units, grams)}.`,
  };
}

/**
 * Real gram anchors and safe single-sitting ceilings for the second item on
 * a BREAKFAST plate that is neither a starch nor a protein — a fat/dairy
 * side, the same shape `docs/EVIDENCE.md` §9 already researched for the
 * extras pool. Deliberately the exact 4 foods §9 already names as "real
 * no-cook snacks, rejected from the extras pool only because they are
 * already used inside a BREAKFAST plate" — that rejection reasoning points
 * straight here: scale them as part of the meal they already belong to,
 * the same way `scaleMainProtein` scales a lunch/dinner soup's protein.
 * Multipliers researched against the ADA diabetes exchange list (fetched
 * live 2026-09-07): groundnut's 30g base already equals exactly one ADA
 * "fat exchange" (20 small peanuts), so 60g matches the same 60g/"1-2oz"
 * ceiling §9 already set for walnut/cashew/tiger-nut; avocado's 75g base
 * already exceeds a single ADA exchange (1/8 medium fruit), so a whole
 * 150g fruit is an ordinary single-sitting amount; plain yogurt's 300g is a
 * modest step past the ADA's one-cup (240g) milk exchange; soy milk gets a
 * smaller 1.5x (not 2x) for the same reason coconut did in §9 — doubling a
 * whole cup of one beverage in a sitting is a lot, a more modest top-up is
 * more realistic. See `docs/EVIDENCE.md`'s breakfast-side-scaling section
 * for the full citations. All four carry negligible sodium (5-113mg base).
 *
 * **`describe()` added 2026-09-08 (a later correction — see
 * `MAIN_PROTEIN_CONFIG`'s own doc for the exact question that prompted
 * it): a bare gram/ml number is not a household measure.** Avocado and soy
 * milk are described in halves (a half-fruit, a half-cup) since their real
 * base servings already are one — a whole fruit or a whole cup would be a
 * fabricated finer unit neither food's own card uses.
 */
interface MainSideConfig {
  baseGrams: number;
  maxGrams: number;
  /** How many of the countable half/whole unit make up `baseGrams`. */
  baseUnits: number;
  describe: (units: number, grams: number) => string;
}

const MAIN_SIDE_CONFIG: Record<string, MainSideConfig> = {
  groundnut: {
    baseGrams: 30,
    maxGrams: 60,
    baseUnits: 20,
    describe: (units, grams) => `${units} groundnuts (${grams}g)`,
  },
  avocado: {
    baseGrams: 75,
    maxGrams: 150,
    baseUnits: 1, // 1 half
    describe: (halves, grams) =>
      halves <= 1 ? `half of a medium avocado (${grams}g)` : `a whole avocado (${grams}g)`,
  },
  "plain-yogurt": {
    baseGrams: 150,
    maxGrams: 300,
    baseUnits: 1, // the card's "a little over half a cup (150g)"
    describe: (units, grams) =>
      units <= 1
        ? `a little over half a cup of yogurt (${grams}g)`
        : `a little over one cup of yogurt (${grams}g)`,
  },
  "soy-milk": {
    baseGrams: 250,
    maxGrams: 375,
    baseUnits: 2, // 2 half-cups = 1 cup
    describe: (halfCups, grams) =>
      halfCups <= 2
        ? `1 cup of soy milk (${grams}ml)`
        : `1 and a half cups of soy milk (${grams}ml)`,
  },
};

/** Same threshold `scaleMainProtein` uses — not worth a whole extra
 * instruction over a rounding-sized difference. */
const MIN_SIDE_SCALE_KCAL = 20;

/**
 * Scales up a breakfast plate's non-starch, non-protein side (groundnut,
 * avocado, plain yogurt, or soy milk — see `MAIN_SIDE_CONFIG`) to help
 * close `gapKcal` directly, the same idea as `scaleMainProtein` but for the
 * one real lever a plain-toppings breakfast has (most breakfast plates have
 * no `MAIN_PROTEIN_CONFIG` food at all). For a `kidney_disease` profile,
 * a candidate whose own base serving already carries meaningful protein
 * (plain yogurt 5.3g, soy milk 7g — both at or above the same
 * `PROTEIN_CAP_THRESHOLD_G` threshold `guardedCandidate()` uses for extras;
 * avocado at 1.5g and groundnut... see the exception below) is capped at
 * exactly its base serving, never scaled past it. Groundnut's base (7.8g)
 * is also above that threshold, so it is capped the same way for
 * `kidney_disease` — avocado is the one side that still scales freely for
 * that profile. Returns null when the plate has no matching side, the gap
 * is too small to bother, or the food's own calories are unset.
 */
export function scaleMainSide(
  foods: Food[],
  gapKcal: number,
  conditions: Condition[],
): ScaledPortion | null {
  if (!gapKcal || gapKcal < MIN_SIDE_SCALE_KCAL) return null;
  const food = foods.find((f) => MAIN_SIDE_CONFIG[f.id] != null);
  if (!food) return null;
  const config = MAIN_SIDE_CONFIG[food.id];
  const capProtein =
    conditions.includes("kidney_disease") && (food.proteinG ?? 0) >= PROTEIN_CAP_THRESHOLD_G;
  const maxGrams = capProtein ? config.baseGrams : config.maxGrams;
  const baseKcal = food.calories ?? 0;
  if (baseKcal <= 0) return null;
  const kcalPerGram = baseKcal / config.baseGrams;
  const gramsPerUnit = config.baseGrams / config.baseUnits;
  const targetGrams = config.baseGrams + Math.round(gapKcal / kcalPerGram);
  const rawGrams = Math.max(config.baseGrams, Math.min(maxGrams, targetGrams));
  // Always a whole countable unit (or half-unit, for avocado/soy milk,
  // matching their own real base serving) — never a fraction that has no
  // household way to measure it out.
  const units = Math.max(config.baseUnits, Math.round(rawGrams / gramsPerUnit));
  const grams = Math.round(units * gramsPerUnit);
  if (grams <= config.baseGrams) return null;
  const calories = Math.round(grams * kcalPerGram);
  const baseCarb = food.carbG ?? 0;
  const carbG = Math.round((baseCarb * grams) / config.baseGrams);
  return {
    food,
    name: cleanFoodName(food.name),
    grams,
    calories,
    extraCalories: calories - baseKcal,
    carbG,
    extraCarbG: carbG - baseCarb,
    // Only the size to eat today (founder, 2026-10-24): no "instead of the
    // usual", no reason. The same words show in "View details".
    instruction: `Today, have ${config.describe(units, grams)}.`,
  };
}

/**
 * Green soups that are genuinely eaten with a swallow. The stews and sauces
 * (tomato stew, ayamase, ofe akwu, garden egg sauce) are left out on purpose:
 * they are eaten with rice, and there is no green rice in the data, so pairing
 * one with a swallow would be an odd plate.
 */
const SWALLOW_SOUPS = [
  "egusi-soup",
  "ogbono-soup",
  "efo-riro",
  "edikang-ikong",
  "afang-soup",
  "oha-soup",
  "bitterleaf-soup",
  "okra-soup",
  "vegetable-soup",
  "banga-soup",
  "groundnut-soup",
  "white-soup",
  "ora-soup",
  "owho-soup",
  "native-soup",
  "ofe-owerri",
  "okazi-soup",
  "editan-soup",
  "atama-soup",
  "miyan-kuka",
  "miyan-taushe",
  "miyan-kubewa",
];

/** Beans plates: a legume base with something eaten alongside it. */
const BEANS_BASES = ["cooked-beans", "beans-porridge"];
const BEANS_PARTNERS = ["fish", "chicken", "eggs", "smoked-fish", "beef"];

/**
 * Real Nigerian breakfasts, written out one by one. Light, quick, and the kind
 * of thing that actually goes on a table in the morning.
 */
const BREAKFAST: string[][] = [
  ["oats", "plain-yogurt"],
  ["oats", "groundnut"],
  ["oats", "soy-milk"],
  ["moi-moi", "tea-coffee"],
  ["moi-moi", "soy-milk"],
  ["moi-moi", "eggs"],
  ["okpa", "tea-coffee"],
  ["okpa", "soy-milk"],
  ["ekuru", "pepper-sauce"],
  ["eggs", "avocado"],
  ["eggs", "tea-coffee"],
  ["scrambled-egg", "avocado"],
  ["omelette", "tea-coffee"],
  ["beans-porridge", "eggs"],
  ["beans-porridge", "fish"],
  ["cooked-beans", "eggs"],
  ["dan-wake", "tea-coffee"],
  ["wara", "pepper-sauce"],
  ["plain-yogurt", "groundnut"],
  ["egg-sauce", "avocado"],
];

/**
 * A soup-and-swallow plate for every green soup, each with a protein taken from
 * the whitelist. `shift` moves the protein along so lunch and dinner do not hand
 * back the same plates on the same day.
 */
function soupPlates(shift: number): string[][] {
  return SWALLOW_SOUPS.map((soup, i) => [
    "oat-swallow",
    soup,
    SOUP_PROTEINS[(i + shift) % SOUP_PROTEINS.length],
  ]);
}

/** Beans with something to eat it with, one plate per pairing. */
function beansPlates(partners: string[]): string[][] {
  return BEANS_BASES.flatMap((base) => partners.map((p) => [base, p]));
}

/** Pepper soup, eaten on its own in the evening. A real, light dinner. */
function pepperSoupPlates(): string[][] {
  return ["fish", "chicken", "goat-meat", "turkey"].map((p) => [
    "pepper-soup",
    p,
  ]);
}

/**
 * Starch plates beyond the always-green ones (founder, 2026-10-08). Each is a
 * real Nigerian plate built from that starch's own "Eat it with" line, and
 * each scores green in the real engine:
 *
 * - `SIZE_PLATES_*`: green only at the Glufloat size of the starch (the size
 *   on its card, the engine's "small size"). The blue card and search say so
 *   (`MealIdea.sizeNote`), and "Check a meal" opened from them scores the
 *   starch at that size (`gluFloatSize` on the copy). Each starch at most 2
 *   times in 7 days, AND at most 2 of these plates in 7 days in total
 *   (`SIZE_GROUP_LIMIT`), so a fast-sugar starch is never on the card every
 *   day.
 * - `STEADY_PLATES`: green at the normal plate already (moderate-GI starches).
 *   Each at its card's own count, 3 times in 7 days, like ofada and brown rice.
 *
 * Lunch and breakfast only: dinner keeps to low-GI foods. Only plates eaten
 * and logged count, over the last 7 days (`foodCountsThisWeek`).
 * `scripts/meal-ideas-test.ts` proves every one is green at the right size.
 */
const RICE_PLATES: string[][] = [
  ["ofada-rice", "ayamase", "eggs"],
  ["ofada-rice", "efo-riro", "fish"],
  ["ofada-rice", "garden-egg-sauce", "chicken"],
  ["brown-rice", "efo-riro", "chicken"],
  ["brown-rice", "garden-egg-sauce", "fish"],
  ["brown-rice", "tomato-stew", "turkey"],
];
const STEADY_PLATES: string[][] = [
  ["basmati-rice", "efo-riro", "fish"],
  ["rice-and-beans", "tomato-stew", "fish"],
  ["spaghetti", "tomato-stew", "chicken"],
  ["macaroni", "tomato-stew", "fish"],
  // Medium-GI since 2026-10-24 (founder, two sources: docs/EVIDENCE.md section 3).
  ["parboiled-rice", "tomato-stew", "chicken"],
];
const SIZE_PLATES_LUNCH: string[][] = [
  ["white-rice", "tomato-stew", "chicken"],
  ["white-rice", "efo-riro", "fish"],
  ["jollof-rice", "coleslaw", "chicken"],
  ["fried-rice", "coleslaw", "chicken"],
  ["coconut-rice", "coleslaw", "chicken"],
  ["roasted-yam", "pepper-sauce", "fish"],
  ["boiled-plantain-unripe", "efo-riro", "fish"],
  ["boiled-yam", "garden-egg-sauce", "fish"],
  // Founder, 2026-10-08: a plate that was yellow even at the right size turns
  // green with one more green food, when that food is really served with it.
  ["jollof-rice", "fish", "coleslaw"],
  ["yam-porridge", "fish", "ugu"],
  ["unripe-plantain-porridge", "fish", "ugu"],
];
const SIZE_PLATES_BREAKFAST: string[][] = [
  ["boiled-water-yam", "egg-sauce"],
  ["sweet-potato", "egg-sauce"],
  ["cocoyam", "egg-sauce"],
  // Pap, custard and eko with moi moi were here until 2026-10-26. They are
  // yellow even at the right size: pap measures 92, and beans or moi moi on
  // their own have no measured effect on a fast starch (docs/EVIDENCE.md §2,
  // founder chose this as dietitian's ruling). The blue card serves green only.
  ["golden-morn", "eggs"],
  ["weetabix", "groundnut"],
  ["masa", "miyan-taushe", "chicken"],
  ["boiled-yam", "garden-egg-sauce", "eggs"],
  ["boiled-plantain-unripe", "garden-egg-sauce", "eggs"],
  ["boiled-plantain-ripe", "garden-egg-sauce", "eggs"],
  ["whole-wheat-bread", "eggs", "moi-moi"],
];

/**
 * The traditional swallows (co-founder dietitian + founder, 2026-10-12). Every
 * swallow but oat swallow. All of them TOGETHER may be on the card 4 times in
 * 7 days (`SWALLOW_WEEKLY_LIMIT`): eba, amala, tuwo and fufu once each, or eba
 * four times, both use up the week. Each card says "About 4 times a week" to
 * match (`SWALLOW_GROUP` in scripts/frequency-numbers.mjs, keep in step).
 * Lunch AND dinner, unlike the other limited starches: in many homes,
 * especially in the north, the swallow is the evening meal.
 */
export const SWALLOW_IDS: ReadonlySet<string> = new Set([
  "garri-eba", "pounded-yam", "amala-yam", "amala-plantain", "fufu-akpu",
  "cocoyam-fufu", "lafun", "pupuru", "semovita", "wheat-swallow", "tuwo-shinkafa",
  "tuwo-masara", "tuwo-dawa", "acha", "starch-delta",
]);
export const SWALLOW_WEEKLY_LIMIT = 4;
/** The swallows that are already green at the normal plate (medium-GI). Acha joined 2026-10-24. */
const STEADY_SWALLOWS = new Set(["amala-plantain", "cocoyam-fufu", "acha"]);

/**
 * Each swallow with the soups it is really eaten with, always with fish or
 * chicken. Every plate is green in the engine with the swallow at its card's
 * size (one fist-size ball). The "Eat it with" line on each swallow's card
 * names these same soups (REAL_PAIRINGS in scripts/clear-instructions.mjs).
 */
const SWALLOW_PLATES: string[][] = [
  ["garri-eba", "efo-riro", "fish"],
  ["garri-eba", "edikang-ikong", "chicken"],
  ["garri-eba", "okra-soup", "fish"],
  ["garri-eba", "afang-soup", "fish"],
  ["pounded-yam", "egusi-soup", "fish"],
  ["pounded-yam", "vegetable-soup", "chicken"],
  ["pounded-yam", "edikang-ikong", "fish"],
  ["pounded-yam", "bitterleaf-soup", "chicken"],
  ["amala-yam", "ewedu", "gbegiri", "fish"],
  ["amala-yam", "efo-riro", "chicken"],
  ["amala-plantain", "efo-riro", "fish"],
  ["amala-plantain", "ewedu", "gbegiri", "chicken"],
  ["fufu-akpu", "okra-soup", "fish"],
  ["fufu-akpu", "oha-soup", "chicken"],
  ["fufu-akpu", "bitterleaf-soup", "fish"],
  ["cocoyam-fufu", "okra-soup", "fish"],
  ["cocoyam-fufu", "oha-soup", "chicken"],
  ["lafun", "ewedu", "fish"],
  ["lafun", "efo-riro", "chicken"],
  ["pupuru", "egusi-soup", "fish"],
  ["pupuru", "bitterleaf-soup", "chicken"],
  ["pupuru", "okra-soup", "fish"],
  ["semovita", "efo-riro", "chicken"],
  ["semovita", "okra-soup", "fish"],
  ["semovita", "edikang-ikong", "fish"],
  ["wheat-swallow", "vegetable-soup", "fish"],
  ["wheat-swallow", "okra-soup", "chicken"],
  ["tuwo-shinkafa", "miyan-kuka", "chicken"],
  ["tuwo-shinkafa", "miyan-taushe", "fish"],
  ["tuwo-shinkafa", "miyan-kubewa", "chicken"],
  ["tuwo-masara", "miyan-kubewa", "fish"],
  ["tuwo-masara", "miyan-kuka", "chicken"],
  ["tuwo-masara", "miyan-yakuwa", "fish"],
  ["tuwo-dawa", "miyan-kuka", "chicken"],
  ["tuwo-dawa", "miyan-kubewa", "fish"],
  ["acha", "miyan-kuka", "fish"],
  ["acha", "miyan-kubewa", "chicken"],
  ["acha", "okra-soup", "fish"],
  ["starch-delta", "banga-soup", "fish"],
  ["starch-delta", "owho-soup", "chicken"],
];

/**
 * Boiled unripe plantain (founder, 2026-11-07): low GI and green at its card's
 * size (scripts/evidence-gi.mjs), so it is no longer a Glufloat-size starch: not
 * scored at half, no 2-a-week size group, not one of the 7 fast-sugar meals. It
 * is held to its card's 4 a week by LOW_WEEKLY_LIMIT instead. Its two plates
 * stay where they are in SIZE_PLATES_LUNCH/BREAKFAST on purpose: moving them
 * would shift every later plate's index, and the blue card remembers what it
 * showed by index (gf_meal_shown), so people could see a repeat.
 */
const UNRIPE_PLANTAIN = "boiled-plantain-unripe";

/** The starch on each Glufloat-size plate: the foods that must be eaten at the card's size. */
export const GLUFLOAT_SIZE_STARCHES: ReadonlySet<string> = new Set([
  ...[...SIZE_PLATES_LUNCH, ...SIZE_PLATES_BREAKFAST].map((p) => p[0]).filter((id) => id !== UNRIPE_PLANTAIN),
  ...[...SWALLOW_IDS].filter((id) => !STEADY_SWALLOWS.has(id)),
]);
/** At most this many Glufloat-size plates (not swallows, they have their own count) eaten in 7 days. */
export const SIZE_GROUP_LIMIT = 2;

/** Foods a plate may hold only a set number of times in 7 days. */
const WEEKLY_PLATE_LIMIT: Record<string, number> = {
  ...Object.fromEntries([...RICE_PLATES, ...STEADY_PLATES].map((p) => [p[0], 3])),
  ...Object.fromEntries([...GLUFLOAT_SIZE_STARCHES].map((id) => [id, 2])),
  ...Object.fromEntries([...SWALLOW_IDS].map((id) => [id, SWALLOW_WEEKLY_LIMIT])),
};

/**
 * The dietitian's standing rule: at least two-thirds of a week's meals are
 * low-GI. A week is 21 meals, so at most 7 may hold a limited (moderate- or
 * high-GI) starch, all of them together. Every other plate is low-GI only
 * (`scripts/meal-ideas-test.ts` checks it), so this keeps 14 of 21 low.
 */
export const NON_LOW_GROUP_LIMIT = 7;

/** A starch that may only be on a blue-card plate a set number of times a week. */
export function isWeeklyLimited(id: string): boolean {
  return WEEKLY_PLATE_LIMIT[id] != null;
}

/**
 * Slow-sugar foods whose own card gives a weekly count (founder, 2026-10-12).
 * Oat swallow sat on 44 lunch and dinner plates and was served 7 to 9 times a
 * week while its card says 3, the "too much oat swallow" the dietitian saw.
 * Beans and ukwa are held to their cards' 4 so the same gap does not move onto
 * them. Kept apart from WEEKLY_PLATE_LIMIT on purpose: these are low-GI and
 * must NOT count toward the 7 fast/medium-sugar meals.
 */
const LOW_WEEKLY_LIMIT: Record<string, number> = {
  "oat-swallow": 3,
  // Its card says 4 a week (scripts/frequency-numbers.mjs), keep the two in step.
  [UNRIPE_PLANTAIN]: 4,
  "cooked-beans": 4,
  "beans-porridge": 4,
  ukwa: 4,
};

/**
 * Oat swallow (founder and co-founder dietitian, 2026-11-06). Everybody's card
 * still says 3 a week, but somebody on OAT_HIGH_NEED_TARGET kcal or more may have
 * it once a day: it is the heaviest slow-sugar plate, and without it their week
 * ran out of food. It is on at most ONE card a day for everyone, so "Try another
 * meal" never reads as if Glufloat is only oat swallow. Variety on that one card
 * comes from changing its soup and its protein (oatPlateWith).
 */
export const OAT_SWALLOW = "oat-swallow";
export const OAT_HIGH_NEED_TARGET = 2000;
export const OAT_HIGH_NEED_WEEKLY = 7;

/** skip: oat swallow has had its one card today. highNeed: see OAT_HIGH_NEED_TARGET. */
export type OatRules = { skip?: boolean; highNeed?: boolean };

/** A plate that would take a limited food, the Glufloat-size group, or the week's non-low-GI meals past its count. */
function overWeeklyLimit(ids: string[], weekCounts: Map<string, number>, highNeed = false): boolean {
  const lowLimit = (id: string) => (id === OAT_SWALLOW && highNeed ? OAT_HIGH_NEED_WEEKLY : LOW_WEEKLY_LIMIT[id]);
  if (ids.some((id) => LOW_WEEKLY_LIMIT[id] != null && (weekCounts.get(id) ?? 0) >= lowLimit(id))) return true;
  if (ids.some((id) => WEEKLY_PLATE_LIMIT[id] != null && (weekCounts.get(id) ?? 0) >= WEEKLY_PLATE_LIMIT[id])) return true;
  if (ids.some((id) => WEEKLY_PLATE_LIMIT[id] != null)) {
    let limited = 0;
    for (const id of Object.keys(WEEKLY_PLATE_LIMIT)) limited += weekCounts.get(id) ?? 0;
    if (limited >= NON_LOW_GROUP_LIMIT) return true;
  }
  if (ids.some((id) => GLUFLOAT_SIZE_STARCHES.has(id) && !SWALLOW_IDS.has(id))) {
    let group = 0;
    for (const id of GLUFLOAT_SIZE_STARCHES) if (!SWALLOW_IDS.has(id)) group += weekCounts.get(id) ?? 0;
    if (group >= SIZE_GROUP_LIMIT) return true;
  }
  if (ids.some((id) => SWALLOW_IDS.has(id))) {
    let group = 0;
    for (const id of SWALLOW_IDS) group += weekCounts.get(id) ?? 0;
    if (group >= SWALLOW_WEEKLY_LIMIT) return true;
  }
  return false;
}

/** Drops plates holding a traditional swallow the person did not tick. Never empties the list. */
/**
 * A dietitian's own rules for one patient (founder, 2026-10-13; stored on
 * hospital_patients, supabase/practice-rules-schema.sql). Only the app's own
 * suggestions follow them (the blue card and the extras); search and "Check
 * a meal" still show every food, like the condition filter above.
 */
export type PracticeRules = { avoid: string[]; prefer: string[] };

/** How many plates with her eat-more foods there must be before a day keeps to them. */
export const PREFER_MIN_PLATES = 3;

/**
 * Leave out: a plate holding any food she ticked leaves the rotation (never
 * emptied: if every plate has one, the list stays as it was).
 * Eat more: on about every other day (a fixed hash of the day, meal and
 * person, so it is stable while the day lasts), only plates holding one of
 * her eat-more foods are served, when at least PREFER_MIN_PLATES exist. A
 * nudge to the order alone would not do it: the day-stride walks every plate
 * over time whatever its score (see the calorie-target note in planForDay).
 * Everything else still applies: green only, My details, weekly limits.
 */
function applyPracticeRules<T extends { idea: { index: number } }>(
  rows: T[],
  list: string[][],
  rules: PracticeRules | null,
  dayKey: string,
): T[] {
  if (!rules) return rows;
  let out = rows;
  if (rules.avoid.length > 0) {
    const no = new Set(rules.avoid);
    const kept = out.filter((r) => !list[r.idea.index].some((id) => no.has(id)));
    if (kept.length > 0) out = kept;
  }
  if (rules.prefer.length > 0 && hash(`${dayKey}#prefer`) % 2 === 0) {
    const want = new Set(rules.prefer);
    const hits = out.filter((r) => list[r.idea.index].some((id) => want.has(id)));
    if (hits.length >= PREFER_MIN_PLATES) out = hits;
  }
  return out;
}

/** True for a food on the extras card (eaten on top of a meal, not as one). */
export function isExtraFood(id: string): boolean {
  return READY_TO_EAT_EXTRAS.some((c) => c.id === id);
}

/** Every food a dietitian can pick for her rules: what the blue card and the extras ever serve. */
export function practiceRuleFoodIds(): string[] {
  const ids = new Set<string>();
  for (const m of ["breakfast", "lunch", "dinner"] as NamedMeal[]) for (const plate of IDEAS[m]) for (const id of plate) ids.add(id);
  for (const c of READY_TO_EAT_EXTRAS) ids.add(c.id);
  return [...ids];
}

function filterBySwallows<T extends { idea: { index: number } }>(
  rows: T[],
  list: string[][],
  swallows: string[],
): T[] {
  if (swallows.length === 0) return rows;
  const eats = new Set(swallows);
  const kept = rows.filter((r) => !list[r.idea.index].some((id) => SWALLOW_IDS.has(id) && !eats.has(id)));
  return kept.length > 0 ? kept : rows;
}

/**
 * How "Check a meal" and the blue card score a food: a Glufloat-size starch at
 * the size on its card (the engine's "half"), everything else at its normal
 * size. The ONE place this is decided, so a plate built by hand gets the same
 * colour as the same plate on the blue card (founder, 2026-10-25: eba + soup +
 * fish was green on the blue card and yellow when built by hand).
 */
export function rightSizePortion(id: string): "half" | "normal" {
  return GLUFLOAT_SIZE_STARCHES.has(id) ? "half" : "normal";
}

/** The plain line that makes a Glufloat-size plate green: the starch at its card's size. */
export function rightSizeNote(foods: Food[]): string | undefined {
  return sizeNoteFor(foods);
}
function sizeNoteFor(foods: Food[]): string | undefined {
  const starch = foods.find((f) => GLUFLOAT_SIZE_STARCHES.has(f.id));
  if (!starch) return undefined;
  // The size, plus the sentence that pictures it when the card gives one
  // ("Two small pieces. Each is about the size of a matchbox (about 100g).").
  const parts = starch.portionGuidance.split(/(?<=\.)\s+/);
  let size = parts[0];
  if (parts[1] && /^(That is|Each is)/.test(parts[1])) size += ` ${parts[1]}`;
  const name =
    starch.id === "starch-delta" ? "Delta starch" : cleanFoodName(starch.name).replace(/\s*\([^)]*\)/g, "").toLowerCase();
  return `Eat only this much ${name}. ${size}`;
}

const LUNCH: string[][] = [
  ...soupPlates(0),
  ...RICE_PLATES,
  ...STEADY_PLATES,
  ...SIZE_PLATES_LUNCH,
  ...beansPlates(BEANS_PARTNERS),
  ["ukwa", "fish"],
  ...SWALLOW_PLATES,
];

/**
 * Dietitian rule: moderate-GI foods are fine at breakfast or lunch, but never
 * at dinner (low-GI only, so the last meal of the day carries the gentlest
 * overnight load). Checked against every food on the plate, not only the
 * starch — a moderate-GI soup or side is excluded too.
 */
function hasModerateGi(ids: string[]): boolean {
  return ids.some((id) => getFood(id)?.gi === "medium");
}

// Dinner leans lighter: pepper soup leads, the soup plates carry a different
// protein from lunch's, and the beans plates keep to the lighter partners.
const DINNER: string[][] = [
  ...pepperSoupPlates(),
  ...soupPlates(5),
  ...beansPlates(["fish", "eggs", "smoked-fish"]),
  ["ukwa", "smoked-fish"],
].filter((ids) => !hasModerateGi(ids)).concat(
  // The traditional swallows are the one exception to the low-GI dinner
  // (founder, 2026-10-12): green at the right size, and held to 4 a week.
  SWALLOW_PLATES,
);

const IDEAS: Record<NamedMeal, string[][]> = {
  breakfast: [...BREAKFAST, ...SIZE_PLATES_BREAKFAST],
  lunch: LUNCH,
  dinner: DINNER,
};

/** The raw plates, for the test script. */
export function ideasFor(meal: NamedMeal): string[][] {
  return IDEAS[meal];
}

/** The calorie total of a plate's ids (missing/renamed foods contribute 0). */
function planCaloriesOf(ids: string[]): number {
  return ids.reduce((s, id) => s + (getFood(id)?.calories ?? 0), 0);
}

/**
 * The single largest plate each meal category can serve, in calories — what
 * lib/tdee.ts's remainingMealCalorieTarget weights the per-meal split by, so
 * breakfast (structurally smaller) isn't assigned the same flat share as
 * lunch/dinner. This is a real portion-size ceiling, not a daily-target
 * ceiling — a target above what the 3 main meals can reach is closed instead
 * by suggestExtras() below, which sizes a real extra-food LIST to cover the
 * rest. Computed directly from IDEAS so this can never drift from the actual
 * meal-idea data — verified against data/foods.json in
 * scripts/calorie-ranking-test.ts.
 */
export const MEAL_MAX_CALORIES: Record<NamedMeal, number> = {
  breakfast: Math.max(...ideasFor("breakfast").map(planCaloriesOf)),
  lunch: Math.max(...ideasFor("lunch").map(planCaloriesOf)),
  dinner: Math.max(...ideasFor("dinner").map(planCaloriesOf)),
};

export interface MealIdea {
  foods: Food[];
  /** How to name each food cleanly on the card (no "Titus / Mackerel" lists). */
  names: string[];
  index: number;
  count: number;
  /** A protein in this plate scaled up to help close the meal's own
   *  calorie gap directly — only ever set by `planForDay` when a
   *  `calorieTargetForMeal` was given and `scaleMainProtein` found a real,
   *  safe amount to add. See that function's own doc. */
  scaledProtein?: ScaledProtein | null;
  /** A breakfast side (groundnut/avocado/plain yogurt/soy milk) scaled up
   *  the same way, for whatever of the meal's calorie gap is still left
   *  after `scaledProtein` — see `scaleMainSide`'s own doc. Only ever set
   *  by `planForDay` under the same conditions as `scaledProtein`. */
  scaledSide?: ScaledPortion | null;
  /** On a Glufloat-size plate: the line that keeps it green ("Keep the eba
   *  to the Glufloat size: one ball the size of your fist."). */
  sizeNote?: string;
  /** Set when the person swapped one food ("I don't have this"). `serving` is
   *  the countable size of the new food when it is not its card size. */
  swapped?: { from: Food; to: Food; serving: ScaledPortion | null };
  /** An oat swallow plate whose soup and/or protein the person changed (oatPlateWith). */
  changed?: OatChange;
}

/** The soup and protein a person picked on an oat swallow plate. */
export type OatChange = { soup?: string; protein?: string };

function resolve(meal: NamedMeal, index: number): MealIdea {
  const list = IDEAS[meal];
  const ids = list[index] ?? list[0];
  const foods = ids
    .map((id) => getFood(id))
    .filter((f): f is Food => Boolean(f));
  return {
    foods,
    names: foods.map((f) => cleanFoodName(f.name)),
    index,
    count: list.length,
    sizeNote: sizeNoteFor(foods),
  };
}

/**
 * The one true calorie total for a picked plate — its foods' own calories,
 * plus whatever `scaledProtein`/`scaledSide` added. Both
 * `lib/useTodaysCalories.ts` (sizing the extras gap) and
 * `components/TodaysMeal.tsx` (the kcal badge shown on the card) must use
 * this SAME function, never their own copy of the sum — two call sites
 * quietly diverging on how a plate's calories are totalled is the exact
 * class of bug already fixed once in this file's history (see CLAUDE.md's
 * "Portion/calorie review" section).
 */
export function mealIdeaCalories(idea: MealIdea): number {
  return (
    idea.foods.reduce((s, f) => s + (f.calories ?? 0), 0) +
    (idea.scaledProtein?.extraCalories ?? 0) +
    (idea.scaledSide?.extraCalories ?? 0) +
    (idea.swapped?.serving?.extraCalories ?? 0)
  );
}

/**
 * The one true carbohydrate total for a picked plate, the same shape and
 * same reasoning as `mealIdeaCalories` (see its own doc) — a plate's foods'
 * own `carbG`, plus whatever `scaledProtein`/`scaledSide` added by scaling
 * up a serving. This is the number that matters most for somebody dosing
 * insulin (carb counting), not the calorie total, so it is surfaced
 * alongside it everywhere a plate's calories are already shown.
 *
 * Rounded at the very end, not per-food: `calories` is always stored as a
 * whole number so summing it is exact, but `carbG` carries a decimal on
 * over half the foods (e.g. white-rice 25.2), and summing several real
 * decimals in JS floating point can land on something like
 * 30.799999999999997 — a real, confirmed case (White Rice + Green Beans),
 * not a hypothetical. Rounding only the final total (never an intermediate)
 * keeps this exact for the common case (one decimal food) and only ever
 * off by a fraction of a gram for the rare multi-decimal-food plate.
 */
export function mealIdeaCarbs(idea: MealIdea): number {
  return Math.round(
    idea.foods.reduce((s, f) => s + (f.carbG ?? 0), 0) +
      (idea.scaledProtein?.extraCarbG ?? 0) +
      (idea.scaledSide?.extraCarbG ?? 0) +
      (idea.swapped?.serving?.extraCarbG ?? 0),
  );
}

/**
 * The foods to hand to the meal builder / detail view when opening this
 * plate — the SAME foods as `idea.foods`, except any food that was scaled
 * up (`scaledProtein`/`scaledSide`) is swapped for a shallow clone whose
 * `portionGuidance` states the SCALED instruction instead of that food's
 * own normal size.
 *
 * Fixes a real, directly reported bug (2026-09-08, later the same day):
 * the blue card would say "A bigger fish serving today: about 159g,
 * instead of the usual 90g..." while tapping "View details" opened the
 * meal builder showing that same fish at its own unscaled `portionGuidance`
 * ("90g") — two different numbers for the exact same plate, in the same
 * session, which reads as broken and (worse) could genuinely lead someone
 * to eat less than the card told them their calorie goal needed.
 * `components/PortionVisual.tsx`'s `PortionMini`/`PortionVisual` render
 * `food.portionGuidance` directly with no separate override mechanism, so
 * swapping in a clone here needs no change to either component. This never
 * mutates the shared `Food` object from `data/foods.json` (only this
 * returned array's copy carries the override) and never changes that
 * food's own canonical `portionGuidance` shown anywhere else in the app —
 * same "additive note, not a change to the food's own size" rule
 * `scaleMainProtein`/`scaleMainSide` already follow on the blue card itself.
 */
export function mealIdeaFoodsForBuilder(idea: MealIdea): Food[] {
  const overrides = new Map<string, ScaledPortion>();
  if (idea.scaledProtein) overrides.set(idea.scaledProtein.food.id, idea.scaledProtein);
  if (idea.scaledSide) overrides.set(idea.scaledSide.food.id, idea.scaledSide);
  if (idea.swapped?.serving) overrides.set(idea.swapped.serving.food.id, idea.swapped.serving);
  // The starch of a Glufloat-size plate is scored at that size in "Check a
  // meal", because that is the size the blue card told them to eat.
  if (overrides.size === 0 && !idea.foods.some((f) => GLUFLOAT_SIZE_STARCHES.has(f.id))) return idea.foods;
  // The copy carries the bigger serving's calories and carbs too, not only
  // its words: "Check a meal" totals each food's own numbers, and showed
  // 686 kcal for a plate the blue card (and search) called 839 (2026-10-08).
  return idea.foods.map((f) => {
    const s = overrides.get(f.id);
    if (s) return { ...f, portionGuidance: s.instruction, calories: Math.round(s.calories), carbG: Math.round(s.carbG * 10) / 10, servingGrams: Math.round(s.grams) };
    return GLUFLOAT_SIZE_STARCHES.has(f.id) ? { ...f, gluFloatSize: true } : f;
  });
}

/** A small, stable hash so a day + an idea has one fixed pseudo-random order. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The whole-number day (in WAT, since dayKey is already a Nigerian date). */
function dayNumber(dayKey: string): number {
  return Math.floor(Date.parse(`${dayKey}T00:00:00Z`) / 86_400_000);
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * How far along the list one day moves.
 *
 * Stepping by 1 walks the list in order, so two people a day apart see the
 * neighbouring plate and a week looks like a run down a menu. Stepping by a
 * number that shares no factor with the list length still visits every plate
 * before repeating any, but jumps around while doing it.
 */
function stride(n: number): number {
  for (const s of [7, 5, 11, 3, 13, 2]) {
    if (s < n && gcd(s, n) === 1) return s;
  }
  return 1;
}

/**
 * The meal to show for a given day.
 *
 * Founder rules, all enforced here:
 *  - **It must change every day, and NEVER repeat day to day** ("avoid repeat at
 *    all cost"). The ideas are put in a stable order (freshest first, see below),
 *    then the DAY NUMBER steps along that order each day, so today and tomorrow
 *    can never be the same plate. `avoidIndexes` (the plates actually shown on
 *    the last few days, remembered on the device) is a second guard: if the step
 *    lands on one of them, we move on.
 *  - **It learns from what the person eats.** The stable order puts the ideas
 *    whose foods appear LEAST in their log first, so their usual plates drift to
 *    the back of the rotation. `liked` (foods they logged that came out GREEN)
 *    pulls a plate slightly back forward, so variety does not mean handing
 *    somebody food they have shown they do not want.
 *  - `offset` steps further for a "try another meal" tap.
 *  - `avoidIndexes` are plates not to land on: the last few days' plates, and
 *    the ones this person just pressed past. Both come from the device.
 *
 * Note what is NOT here: neither signal reshuffles the order from one day to the
 * next. `counts` and `liked` only move when the person logs a meal, and a skip
 * is handled as an avoid rather than a re-score. If either changed the order
 * daily, the stride could walk onto yesterday's plate, and the no-repeat rule is
 * the one that must not break.
 *
 * `bias` (Plus/Dietitian tier, and previewed during the 7-day trial) is an
 * optional GOAL/ACTIVITY tiebreak on top of the same stable order — see
 * lib/personalization.ts. It never changes which plates are eligible (every
 * idea here is already GREEN by construction) and it never touches the
 * no-repeat stride below; it only nudges the ORDER a little further, the same
 * way `liked` already does. Omitting it (the default) reproduces today's
 * behaviour exactly.
 *
 * `conditions` (free on every tier, same as the health-condition part of
 * `bias`) is the one thing here that is NOT just a reorder: when the person
 * has flagged hypertension, high cholesterol or kidney disease, any idea
 * whose protein carries its own comorbidity healthNote
 * (`CONDITION_EXCLUDED_PROTEIN_IDS`: beef, goat meat, pomo, shaki, stockfish,
 * smoked fish) is dropped from the rotation pool before scoring, rather than
 * merely nudged down the order — see `excludedProteinsFor` above for why
 * this is a hard exclusion and not a bias. Falls back to the unfiltered pool
 * if that would ever empty it (it does not today — fish, chicken, turkey
 * and snail all carry no healthNote and stay eligible). Omitting it (the
 * default, an empty array) reproduces today's behaviour exactly.
 *
 * `calorieTargetForMeal` (Plus/Dietitian tier, same gate as `bias`) works
 * differently from `bias`, on purpose: a plain scoring tiebreak was tried
 * first and did not work, because the day-stride below walks every position
 * in the sorted list over the month regardless of score, so a small nudge to
 * the order barely changed which plate a person actually got on a given day
 * — confirmed as a real bug (a person's 3 meals came nowhere near their daily
 * target). Instead, when a target is given, the ROTATION POOL itself is
 * narrowed first to the plates whose `calories` are closest to this meal's
 * share of the target (relative to the single best match available, so it
 * still narrows sensibly even when every plate falls short of a high
 * target), with a floor on how small that pool may get so real variety
 * survives. Least-eaten-first, the goal bias, and the day-stride/avoid-list
 * machinery then all run exactly as before, just over that narrower pool —
 * every existing guarantee (green-only, no-repeat, avoidIndexes respected)
 * still holds, only the SET of plates being rotated through changes.
 * Omitting it (the default) reproduces today's behaviour exactly.
 *
 * `personalKey` (added 2026-09-08, same gate as `bias`) fixes a real, direct
 * report: two different people, with genuinely different weight/goals/
 * activity, were getting the exact SAME plate on the same day — and the
 * SAME person, after changing their own weight, still got the same plate
 * too. Root cause, confirmed with real numbers: `pos` below was a function
 * of the DAY ONLY (`dayNumber(dayKey) * step + offset`) — `bias` only
 * reorders the pool's SORT ORDER, and for a narrow pool (especially once
 * `calorieTargetForMeal` has already trimmed it down) two different bias
 * vectors often produce the same RELATIVE ordering even though their
 * absolute scores differ, so the same fixed day-position can land on the
 * same entry for very different people. `personalKey` is a plain string the
 * caller builds from the person's own saved profile (sex/age/weight/height/
 * activity/goals/conditions — see `components/TodaysMeal.tsx` and
 * `lib/useTodaysCalories.ts`) and is folded into `pos` as an additive salt,
 * the same mechanism `offset` already uses for "try another meal": it never
 * changes the sort order (so green-only and avoidIndexes are unaffected),
 * it only shifts WHICH position in that ranked list this person's day lands
 * on — the stride-coprime property that guarantees full-cycle coverage
 * before any repeat holds for any additive constant, so a person's own
 * no-repeat guarantee is unaffected, and changing ANY saved detail (weight,
 * a goal, activity) changes their salt and therefore their plate,
 * immediately. Omitting it (the default, `""`) reproduces today's
 * behaviour exactly — `hash("")` is never computed, so this is a true
 * no-op for every existing caller (`scripts/meal-ideas-test.ts`,
 * `scripts/goal-ranking-test.ts`, `scripts/calorie-ranking-test.ts`) that
 * does not pass it.
 *
 * **Correction, 2026-09-08 (later the same day): "never changes the pool
 * membership" above stopped being true, on purpose, and for a real
 * reason.** With a calorie target active, `personalKey` now also jitters
 * WHICH plates count as close enough to reach the final rotation pool (see
 * the candidate/jitter block inside the calorie-target branch below) — a
 * genuinely reported bug (two very different real profiles landing on the
 * literal identical plate at every meal, all day) turned out to need this:
 * folding personalKey into `pos` alone was not enough, because the pool
 * those two profiles were choosing FROM was already identical. The
 * no-repeat and green-only guarantees are still untouched by this (jitter
 * only reorders among plates already close enough to be a good match) —
 * only the "membership never changes" claim needed updating.
 */
export function planForDay(
  meal: NamedMeal,
  dayKey: string,
  counts: Map<string, number>,
  offset = 0,
  avoidIndexes: number[] = [],
  liked: Map<string, number> = new Map(),
  bias: PlateAxes | null = null,
  calorieTargetForMeal: number | null = null,
  conditions: Condition[] = [],
  personalKey = "",
  weekCounts: Map<string, number> = new Map(),
  swallows: string[] = [],
  rules: PracticeRules | null = null,
  oat: OatRules = {},
  day: SameDayRules = {},
): MealIdea {
  const list = IDEAS[meal];
  const n = list.length;
  if (n === 0) return { foods: [], names: [], index: 0, count: 0 };

  // Stable order: least-eaten first, ties broken by a fixed per-idea hash (NOT
  // day-dependent, so the order only shifts when the person's eating changes).
  // A food they logged as green counts for a little less, so a plate they like
  // and that is good for them does not drift all the way to the back. A goal
  // bias, when present, nudges the same score by a bounded amount.
  const LIKED_DISCOUNT = 0.5;
  const GOAL_BIAS_WEIGHT = 2;
  const scored = list.map((_, i) => {
    const idea = resolve(meal, i);
    const eaten = idea.foods.reduce(
      (sum, f) =>
        sum +
        (counts.get(f.name) ?? 0) -
        LIKED_DISCOUNT * (liked.get(f.name) ?? 0),
      0,
    );
    const goalAdjust = bias ? GOAL_BIAS_WEIGHT * biasScore(idea.foods, bias) : 0;
    const planCalories = planCaloriesOf(list[i]);
    // Whether this plate actually HAS a food scaleMainProtein/scaleMainSide
    // can work with — used below (only when a calorie target is active) so
    // the rotation does not leave whether scaling ever fires to chance.
    const hasScalable = idea.foods.some(
      (f) => MAIN_PROTEIN_CONFIG[f.id] != null || MAIN_SIDE_CONFIG[f.id] != null,
    );
    // `diff` defaults to 0 here (no target given) so the pool has a uniform
    // shape whether or not the calorie-target narrowing below runs, and the
    // final sort's `diff` tiebreak (see below) is a no-op in that case.
    // How far the blue card's own bigger fish or chicken serving can lift this
    // plate (scaleMainProtein, up to double, never for kidney disease). Used
    // only by the "big enough" check below, so a lighter plate the scaler can
    // bring up to size (tuwo with miyan kuka, 2026-10-12) is not dropped.
    const scaleProtein = idea.foods.find((f) => MAIN_PROTEIN_CONFIG[f.id] != null);
    const headroom =
      scaleProtein && !conditions.includes("kidney_disease")
        ? (scaleProtein.calories ?? 0) * (MAIN_PROTEIN_MAX_MULTIPLIER - 1)
        : 0;
    return { idea, eaten: eaten + goalAdjust, tie: hash(`${meal}#${i}`), planCalories, diff: 0, hasScalable, headroom };
  });

  // A hard exclusion, not a reorder (see `excludedProteinsFor` above): drop
  // any idea whose protein is one that food's own `healthNote` already warns
  // this person about. Falls back to the unfiltered list if this would ever
  // empty it, so a rare edge case can never leave nothing to serve.
  let base = scored;
  const excluded = excludedProteinsFor(conditions, weekCounts);
  if (excluded.size > 0) {
    const safe = scored.filter(
      (s) => !s.idea.foods.some((f) => excluded.has(f.id)),
    );
    if (safe.length > 0) base = safe;
  }
  // "Which swallows do you eat?" (My details, free on every tier). A plate
  // with a traditional swallow the person did not tick leaves the rotation.
  // Nothing ticked means every swallow takes its turn. Oat swallow is never
  // in the list: it is always offered (founder, 2026-10-12).
  base = filterBySwallows(base, list, swallows);
  // A food with a weekly count (ofada and brown rice, 3 a week) leaves the
  // rotation once eaten that many times in 7 days.
  if (weekCounts.size > 0) {
    const within = base.filter((s) => !overWeeklyLimit(list[s.idea.index], weekCounts, oat.highNeed));
    if (within.length > 0) base = within;
  }
  // Oat swallow has had its one card today (see OAT_SWALLOW).
  if (oat.skip) {
    const noOat = base.filter((s) => !list[s.idea.index].includes(OAT_SWALLOW));
    if (noOat.length > 0) base = noOat;
  }
  // The patient's dietitian (Glufloat for dietitians, applyPracticeRules).
  base = applyPracticeRules(base, list, rules, `${dayKey}#${meal}#${personalKey}`);

  // The whole day planned at once (2026-12-18): the plate already shown for
  // this meal today is kept, as long as every safety rule above still allows
  // it. Only its sizes follow the calorie share.
  if (day.pin != null) {
    const kept = base.find((s) => s.idea.index === day.pin);
    if (kept) return finishPlate(kept.idea, kept.planCalories, calorieTargetForMeal, conditions);
  }
  // A starch already on another of today's plates is not offered again
  // (eba at lunch and eba at dinner, side by side on one card).
  if (day.avoidStarches && day.avoidStarches.size > 0) {
    const fresh = base.filter((s) => !list[s.idea.index].some((id) => day.avoidStarches!.has(id)));
    if (fresh.length > 0) base = fresh;
  }

  // A calorie target (Plus/Dietitian tier) is NOT a minor tiebreak added on
  // top of the full list — a tiebreak this small was getting lost entirely,
  // because the day-stride below walks every position in the sorted list
  // over time regardless of score, so on any given day the "closest match"
  // was barely more likely to be served than a distant one. Instead, narrow
  // the ROTATION POOL itself to the closest-matching plates first, then let
  // the existing least-eaten/goal-bias order and day-stride work exactly as
  // before, but only within that narrower pool. This keeps every existing
  // guarantee (still green, still no-repeat, still respects avoidIndexes) —
  // it only changes WHICH plates are in rotation, never how rotation works.
  let pool = base;
  if (calorieTargetForMeal && calorieTargetForMeal > 0) {
    // **Saturation guard, added 2026-09-18.** Once a target is FAR beyond
    // anything this meal can supply, "closest to target" degenerates into
    // "highest calories, full stop" — every plate falls short by nearly the
    // same huge margin, so ranking by distance-from-target becomes
    // TARGET-MAGNITUDE-INVARIANT (a 1,600kcal target and a 4,200kcal target,
    // both far past a 674kcal dinner ceiling, sort the same 33 dinner plates
    // into the identical order by raw calories alone). That means the
    // CANDIDATE_POOL/jitter/MIN_POOL machinery below — built and tuned for
    // real, moderately-demanding targets — was handing every such profile
    // the same fixed 6-plate pool, and `stride(6)` then gave only a 1-in-6
    // chance of avoiding an identical `pos` for any two of them. Confirmed
    // with a real simulation (5 distinct weight/goal/activity profiles, 14
    // days): several genuinely different profiles landed on the byte-
    // identical dinner plate on multiple real days.
    //
    // There is no real accuracy to protect once this far gone — every plate
    // is "equally bad" relative to the target — so instead of narrowing at
    // all, rotate over the FULL eligible pool. A much bigger `m` in the
    // stride/salt math below cuts the residual collision chance roughly in
    // proportion (1-in-6 becomes 1-in-20 to 1-in-33, meal depending),
    // without touching the tuned, tested narrowing path for any target that
    // is merely demanding rather than genuinely unreachable.
    const SATURATION_MULTIPLIER = 2.5;
    const mealCeiling = MEAL_MAX_CALORIES[meal];
    const saturated = mealCeiling > 0 && calorieTargetForMeal > SATURATION_MULTIPLIER * mealCeiling;
    if (saturated) {
      // **Changed 2026-10-08 (founder): the BIGGEST plates, still varied.**
      // Rotating over the full pool meant a 4,000kcal-a-day person was
      // served a 281kcal breakfast while 410kcal plates existed, so the day
      // fell further short than it had to. The pool is now the larger plates
      // only (SATURATED_POOL of them, biggest first, the same 6 the ordinary
      // path keeps as its MIN_POOL): still enough for the
      // stride below to rotate without repeating day to day, and every one
      // of them carries as much of the target as a real plate can.
      const SATURATED_POOL = Math.min(6, base.length);
      pool = [...base]
        .sort((a, b) => b.planCalories - a.planCalories)
        .slice(0, SATURATED_POOL)
        .map((s) => ({ ...s, diff: Math.abs(s.planCalories - calorieTargetForMeal) }));
    } else {
    // A small, bounded, per-person nudge to how close each plate LOOKS to
    // the target — added 2026-09-08 (later the same day), fixing a real,
    // directly reported bug the hard way, after two other attempts:
    //
    // 1. The original design had no personal variation in which plates
    //    counted as "closest" at all — for any target well above a meal's
    //    ceiling (routine, not an edge case), `band` collapses to
    //    `bestDiff + 40`, and the SAME small handful of plates (usually
    //    exactly `MIN_POOL`) qualified for every profile with a similarly
    //    large target. Two real profiles (3,469kcal and 4,340kcal/day)
    //    landed in the identical 6-plate pool with the identical internal
    //    order, so only `personalKey`'s hash-based position within that
    //    pool (`pos` below) could ever differ them — and `stride(6)` being
    //    a small fixed number meant it often didn't.
    // 2. Widening the floor itself (6 → 20) gave `pos` more room, but
    //    pulled in genuinely worse calorie matches — confirmed: it broke
    //    the 2,996kcal-target regression test this pool-narrowing feature
    //    exists to fix in the first place, a real accuracy regression.
    // 3. Folding `meal` into `personalKey`'s hash (see `salt` below) meant
    //    two people colliding on ONE meal no longer automatically collided
    //    on all three — better, but a 100-profile sweep still found 57
    //    whole-day collisions, because the underlying pool of 6 plates was
    //    still IDENTICAL for every demanding target, giving only 6 possible
    //    outcomes per meal (216 total daily combinations) regardless.
    //
    // The real fix has TWO stages, so jitter can add diversity without
    // ever importing a genuinely worse match:
    //
    // Stage 1 — find the CANDIDATE set using the food's REAL, un-jittered
    // distance from target: the `CANDIDATE_POOL` (12) closest plates. This
    // never varies by person — it is purely "which plates are actually
    // capable of being a good answer here."
    //
    // Stage 2 — ONLY within that already-good candidate set, add a small,
    // bounded, stable per-person jitter (±`JITTER_KCAL`) before picking the
    // final `MIN_POOL` (6) and their sort order. Because jitter can only
    // ever reorder among these 12 pre-qualified plates, it can never pull
    // in a plate that is actually far from the target — an early version
    // that jittered BEFORE narrowing to candidates measurably hurt real
    // calorie accuracy (the plate's own share of `mealShare` covered
    // dropped from ~48% to ~41% on average across a 63-meal sweep, because
    // a large enough jitter could and did promote a poorly-matching plate
    // over a well-matching one).
    //
    // **Honest result, measured, not assumed**: a 100-profile sweep (20
    // weights × 5 activity levels) went from 57 whole-day collisions
    // (before any of this — every demanding target used the SAME 6-plate
    // pool) to 2, and average plate coverage of `mealShare` recovered to
    // 45.4% (from 41% with one-stage jitter, close to the 48.5% un-jittered
    // baseline). Pushing `CANDIDATE_POOL`/`JITTER_KCAL` further was tried
    // and measured, not guessed: a wider candidate pool (16) reaches 0
    // collisions but costs more coverage (40.7%); a much larger jitter
    // (3,000) inside the same 12 candidates does WORSE on both counts (it
    // clips enough candidates to `diff = 0` that the tie-break, which does
    // not depend on `personalKey`, starts deciding ties again). 12
    // candidates and ±800kcal jitter is the measured best balance of the
    // combinations tried. The remaining ~2% is an honest residual, the same
    // kind of "statistically-expected occasional overlap, not a systematic
    // collision" already accepted elsewhere in this file for the extras
    // day-rotation — not claimed to be mathematically impossible.
    const CANDIDATE_POOL = Math.min(12, base.length);
    // A traditional swallow plate is measured at the size the blue card will
    // really serve: its fish or chicken can be doubled (scaleMainProtein), so
    // the lighter northern plates (tuwo or acha with miyan kuka, about 500kcal)
    // are not shut out for anyone with a calorie target (2026-10-12). Every
    // other plate is measured exactly as before.
    const reach = (s: (typeof base)[number]) =>
      list[s.idea.index].some((id) => SWALLOW_IDS.has(id)) && s.planCalories < calorieTargetForMeal
        ? Math.min(calorieTargetForMeal, s.planCalories + s.headroom)
        : s.planCalories;
    const rawDiff = base.map((s) => ({ ...s, diff: Math.abs(reach(s) - calorieTargetForMeal) }));
    const candidates = [...rawDiff].sort((a, b) => a.diff - b.diff).slice(0, CANDIDATE_POOL);

    const JITTER_KCAL = 800;
    const jitterFor = (idx: number) =>
      personalKey ? (hash(`${personalKey}#jitter#${meal}#${idx}`) % (2 * JITTER_KCAL + 1)) - JITTER_KCAL : 0;
    const withDiff = candidates.map((s, idx) => ({
      ...s,
      diff: Math.max(0, s.diff + jitterFor(idx)),
    }));
    const bestDiff = Math.min(...withDiff.map((s) => s.diff));
    // Anything within 15% of the target, OR within a stone's throw of the
    // single best match — relative to the BEST match, not the target itself,
    // so this still narrows correctly to "closest available" when the target
    // is above every plate's reach (a big, active, or muscle-building
    // person), rather than falling through to the full, mostly-irrelevant
    // list.
    const band = Math.max(calorieTargetForMeal * 0.15, bestDiff + 40);
    const close = withDiff.filter((s) => s.diff <= band);
    // Keep enough plates in rotation for real variety (never fewer than
    // this floor) even when the band above is stricter than that.
    const MIN_POOL = Math.min(6, candidates.length);
    pool =
      close.length >= MIN_POOL
        ? close
        : [...withDiff].sort((a, b) => a.diff - b.diff).slice(0, MIN_POOL);

    // **No plate smaller than the extras can make up (2026-10-12).** The
    // jitter above can let in a plate far below this meal's share. A sweep of
    // 96,000 simulated days found that on the days ending short, the plates
    // were about 200kcal smaller than the same person got with no personal
    // key, and the safe extras (60g of nuts a day, one coconut serving, fruit,
    // raw vegetables) had run out by dinner. So a plate may sit below the
    // share by at most a quarter of what the extras can safely give in a
    // whole day (measured: every day up to 2,500kcal now closes within
    // 100kcal, it was up to 354 short). The rotation still keeps MIN_POOL
    // plates for variety: the ones that pass first, then the biggest of the
    // rest.
    const minPlate = calorieTargetForMeal - extrasDaySupply(conditions) / 4;
    const bigEnough = (s: { planCalories: number; headroom: number }) => s.planCalories + s.headroom >= minPlate;
    const passing = pool.filter(bigEnough);
    if (passing.length >= MIN_POOL) {
      pool = passing;
    } else if (passing.length < pool.length) {
      // Too few pass: the ones that do, then the biggest of the rest. Biggest
      // first, NOT this person's jittered order: any jitter here brought most
      // of the shortfall back (measured). The cost: two different people now
      // share a day more often (32 of 100 in calorie-ranking-test, was 9).
      // One person whose weight changes still gets a different day (0.5%
      // identical, was 0.0%), which is the case the founder reported.
      const extraPassing = withDiff.filter((s) => bigEnough(s) && !passing.includes(s));
      const rest = withDiff.filter((s) => !bigEnough(s)).sort((a, b) => b.planCalories - a.planCalories);
      pool = [...passing, ...extraPassing, ...rest].slice(0, MIN_POOL);
    }
    }
  }

  // `eaten` (least-eaten-first, the variety/no-repeat guarantee) stays the
  // primary key, unchanged. When a calorie target is active, `hasScalable`
  // is the next key — direct founder feedback, 2026-09-08: the blue card
  // was not consistently covering "most" of a demanding target, traced to
  // the rotation sometimes landing on a plate with NO scalable protein/side
  // at all (only 5 of 11 SOUP_PROTEINS, and 5 of the 20 BREAKFAST plates,
  // are actually scalable), leaving scaleMainProtein/scaleMainSide's own
  // safe ceiling unused purely by chance. Preferring a scalable plate among
  // otherwise-equal candidates does not raise how much any single serving
  // may safely grow — that ceiling is unchanged — it only makes sure the
  // plate ACTUALLY USES the safe headroom it has, every time a calorie
  // target calls for it, rather than leaving it to which plate the
  // least-eaten order happens to reach first. `diff` (distance from this
  // meal's calorie target) is the tiebreak after that, ahead of the fixed
  // hash: when several pool members still tie, this biases toward the
  // plate closest to target rather than picking arbitrarily among them.
  pool.sort(
    (a, b) =>
      a.eaten - b.eaten ||
      (calorieTargetForMeal && calorieTargetForMeal > 0
        ? Number(b.hasScalable) - Number(a.hasScalable)
        : 0) ||
      a.diff - b.diff ||
      a.tie - b.tie,
  );

  const m = pool.length;
  const step = stride(m);
  // `meal` IS folded into the personalKey hash now, 2026-09-08 (later the
  // same day) — reversing the earlier reasoning here, which was about a
  // DIFFERENT concern (variety within one profile across meals, which
  // breakfast/lunch/dinner already get for free from using entirely
  // different IDEAS lists). The real, newly-found problem is CROSS-PROFILE
  // collision: `m` is still only up to 6 (`MIN_POOL` above), and the
  // candidate-jitter fix above already does most of the real work of
  // making different people land in genuinely different 6-plate pools —
  // but `stride(m)` is still a small, fixed number of possible remainders,
  // so two different people whose jittered pools DO happen to coincide can
  // still land on the same `pos` for one particular meal by chance.
  // Hashing `personalKey` together WITH `meal` (rather than personalKey
  // alone) means that when this does happen, it happens to at most ONE of
  // the day's three meals for those two people, not all three at once — it
  // no longer compounds into an identical whole day. Gated behind
  // `personalKey` being non-empty, exactly like before, so a caller that
  // omits it still reproduces today's behaviour exactly (`salt` stays 0).
  const salt = personalKey ? hash(`${personalKey}#${meal}`) : 0;
  let pos = (((dayNumber(dayKey) * step + offset + salt) % m) + m) % m;
  if (avoidIndexes.length > 0 && m > avoidIndexes.length) {
    let guard = 0;
    while (avoidIndexes.includes(pool[pos].idea.index) && guard < m) {
      pos = (pos + 1) % m;
      guard += 1;
    }
  }
  return finishPlate(pool[pos].idea, pool[pos].planCalories, calorieTargetForMeal, conditions);
}

/**
 * Same-day rules for `planForDay` (the day's three meals shown together).
 * `pin`: the plate index already shown for this meal today. `avoidStarches`:
 * starches on today's other plates.
 */
export type SameDayRules = { pin?: number | null; avoidStarches?: ReadonlySet<string> };

/** The bigger servings and the lean-meat size, on a chosen plate. */
function finishPlate(
  picked: MealIdea,
  planCalories: number,
  calorieTargetForMeal: number | null,
  conditions: Condition[],
): MealIdea {
  // Try to close part of this meal's own calorie gap directly within the
  // plate (a bigger, still-safe protein serving, then a bigger breakfast
  // side for whatever is still left) BEFORE extras — see scaleMainProtein's
  // and scaleMainSide's own docs for the safety reasoning and ceilings. Only
  // when a real target was given; null for every existing caller that omits
  // calorieTargetForMeal, which is the exact "omitting it reproduces
  // today's behaviour exactly" promise this whole feature is built on.
  // scaleMainSide runs against the RESIDUAL gap left after scaleMainProtein
  // so the two can never double-count the same shortfall — in practice they
  // never both find a match on the same plate today (the 5 scalable
  // proteins and the 4 scalable sides never appear together in one plate),
  // but the residual composition is correct either way, and safe if that
  // ever changes.
  if (calorieTargetForMeal && calorieTargetForMeal > 0) {
    const gap = Math.max(0, calorieTargetForMeal - planCalories);
    picked.scaledProtein = scaleMainProtein(picked.foods, gap, conditions);
    const residualGap = Math.max(0, gap - (picked.scaledProtein?.extraCalories ?? 0));
    picked.scaledSide = scaleMainSide(picked.foods, residualGap, conditions);
  }
  // Beef or goat meat for high blood pressure or high cholesterol: the
  // smaller, lean size, with or without a calorie target. Neither meat is
  // ever scaled up, so this never replaces a bigger serving.
  picked.scaledProtein = leanRedMeatServing(picked.foods, conditions) ?? picked.scaledProtein;
  return picked;
}

/**
 * Every blue-card plate that holds this food, by meal, for search ("one
 * voice", co-founder dietitian, 2026-10-08: what the blue card recommends is
 * what search shows). The SAME rules as `planForDay`, so a plate can never
 * read one way on the blue card and another way in search:
 * - only the plates in IDEAS, so every one is green, real and suits its meal
 *   (dinner already leaves out moderate-GI foods);
 * - a flagged condition drops the same proteins `planForDay` drops;
 * - with a calorie target for that meal, the plate is sized by the same
 *   `scaleMainProtein`/`scaleMainSide` the blue card uses, against the same
 *   gap (target minus the plate's own calories).
 * Closest to the target first; with no target, in the list's own order.
 */
export function platesWithFood(
  foodId: string,
  targets: Partial<Record<NamedMeal, number | null>> = {},
  conditions: Condition[] = [],
  weekCounts: Map<string, number> = new Map(),
  highNeed = false,
): Record<NamedMeal, MealIdea[]> {
  const out: Record<NamedMeal, MealIdea[]> = { breakfast: [], lunch: [], dinner: [] };
  for (const meal of ["breakfast", "lunch", "dinner"] as NamedMeal[]) {
    const target = targets[meal] ?? null;
    const hits: { idea: MealIdea; diff: number }[] = [];
    IDEAS[meal].forEach((ids, i) => {
      if (!ids.includes(foodId)) return;
      const idea = resolve(meal, i);
      const excluded = excludedProteinsFor(conditions, weekCounts);
      if (idea.foods.some((f) => excluded.has(f.id))) return;
      if (overWeeklyLimit(ids, weekCounts, highNeed)) return;
      if (target && target > 0) {
        const gap = Math.max(0, target - planCaloriesOf(ids));
        idea.scaledProtein = scaleMainProtein(idea.foods, gap, conditions);
        const residualGap = Math.max(0, gap - (idea.scaledProtein?.extraCalories ?? 0));
        idea.scaledSide = scaleMainSide(idea.foods, residualGap, conditions);
      }
      idea.scaledProtein = leanRedMeatServing(idea.foods, conditions) ?? idea.scaledProtein;
      hits.push({ idea, diff: target && target > 0 ? Math.abs(target - mealIdeaCalories(idea)) : 0 });
    });
    out[meal] = hits.sort((a, b) => a.diff - b.diff || a.idea.index - b.idea.index).map((h) => h.idea);
  }
  return out;
}

/** What a swap must respect: the same rules `planForDay` applies. */
export interface SwapContext {
  conditions?: Condition[];
  weekCounts?: Map<string, number>;
  swallows?: string[];
  rules?: PracticeRules | null;
  calorieTargetForMeal?: number | null;
  /** Oat swallow's one card today, and the higher weekly count (OatRules). */
  oat?: OatRules;
}

/** The approved swaps for one missing food on this plate that this person may have, in order.
 *  `index` is the blue-card plate it lands on, or -1 for a new plate (founder,
 *  2026-10-24: allowed when the whole plate still scores green). */
function swapsFor(meal: NamedMeal, idea: MealIdea, fromId: string, ctx: SwapContext): { swap: FoodSwap; index: number; ids: string[] }[] {
  const list = IDEAS[meal];
  const ids = list[idea.index] ?? [];
  if (!ids.includes(fromId)) return [];
  const conditions = ctx.conditions ?? [];
  const weekCounts = ctx.weekCounts ?? new Map<string, number>();
  const excluded = excludedProteinsFor(conditions, weekCounts);
  // Founder + dietitian (her row 17): with high blood pressure or high
  // cholesterol a swap may go AWAY from beef or goat meat, never into it.
  const noRedMeat = conditions.includes("hypertension") || conditions.includes("high_cholesterol");
  const avoid = new Set(ctx.rules?.avoid ?? []);
  const ticked = ctx.swallows ?? [];
  const key = (a: string[]) => [...a].sort().join("|");
  const out: { swap: FoodSwap; index: number; ids: string[] }[] = [];
  for (const swap of FOOD_SWAPS) {
    if (swap.from !== fromId) continue;
    if (excluded.has(swap.to) || avoid.has(swap.to)) continue;
    if (noRedMeat && LEAN_RED_MEAT_IDS.has(swap.to)) continue;
    if (SWALLOW_IDS.has(swap.to) && ticked.length > 0 && !ticked.includes(swap.to)) continue;
    if (ids.includes(swap.to)) continue;
    if (swap.to === OAT_SWALLOW && ctx.oat?.skip) continue;
    const target = ids.map((id) => (id === fromId ? swap.to : id));
    const index = list.findIndex((p) => key(p) === key(target));
    if (overWeeklyLimit(target, weekCounts, ctx.oat?.highNeed)) continue;
    if (index < 0) {
      // A new plate: dinner keeps to slow-sugar foods (swallows excepted, as
      // on the blue card), and the whole plate must score green the way the
      // card serves it.
      const to = getFood(swap.to);
      if (!to) continue;
      if (meal === "dinner" && to.gi !== "low" && !SWALLOW_IDS.has(swap.to)) continue;
      const items = target.map((id) => {
        const f = getFood(id)!;
        return { food: f, portion: rightSizePortion(id) };
      });
      if (scoreMeal(items).verdict !== "green") continue;
    }
    out.push({ swap, index, ids: target });
  }
  return out;
}

/** The foods on this plate that have a swap this person may use (to show the button only there). */
export function swappableFoods(meal: NamedMeal, idea: MealIdea, ctx: SwapContext = {}): Set<string> {
  const ids = new Set<string>();
  // One swap at a time (dietitian's answer): a swapped plate offers no more.
  if (idea.swapped) return ids;
  // An oat swallow plate: its soup and its protein can each be changed, as
  // often as the person likes. Once they have, the oat swallow itself stays.
  if (isOatPlate(idea)) {
    for (const f of idea.foods) if (oatNextChoice(idea, f.id, ctx)) ids.add(f.id);
    if (idea.changed) return ids;
  }
  for (const f of idea.foods) if (swapsFor(meal, idea, f.id, ctx).length > 0) ids.add(f.id);
  return ids;
}

/** "soup" or "protein" for a food an oat swallow plate can change, otherwise null. */
export function oatFoodKind(foodId: string): "soup" | "protein" | null {
  return SWALLOW_SOUPS.includes(foodId) ? "soup" : SOUP_PROTEINS.includes(foodId) ? "protein" : null;
}

/** A plate's food ids with a person's soup and protein applied. */
export function oatPlateIds(ids: string[], change: OatChange): string[] {
  return ids.map((id) => (oatFoodKind(id) === "soup" ? (change.soup ?? id) : oatFoodKind(id) === "protein" ? (change.protein ?? id) : id));
}

/** Oat swallow with a soup and a protein: the plate whose soup and protein can be changed. */
export function isOatPlate(idea: Pick<MealIdea, "foods">): boolean {
  const ids = idea.foods.map((f) => f.id);
  return ids.includes(OAT_SWALLOW) && ids.some((id) => SWALLOW_SOUPS.includes(id)) && ids.some((id) => SOUP_PROTEINS.includes(id));
}

/**
 * The next soup or protein for this food on an oat swallow plate, in a fixed
 * order, or null when this food is neither or nothing else is allowed. Only the
 * foods the blue card already serves with oat swallow, under the same rules:
 * a person's health conditions and a dietitian's left-out foods.
 */
export function oatNextChoice(idea: MealIdea, foodId: string, ctx: SwapContext = {}): string | null {
  const pool = SWALLOW_SOUPS.includes(foodId) ? SWALLOW_SOUPS : SOUP_PROTEINS.includes(foodId) ? SOUP_PROTEINS : null;
  if (!pool) return null;
  const excluded = excludedProteinsFor(ctx.conditions ?? [], ctx.weekCounts ?? new Map());
  const avoid = new Set(ctx.rules?.avoid ?? []);
  const at = pool.indexOf(foodId);
  for (let i = 1; i < pool.length; i++) {
    const id = pool[(at + i) % pool.length];
    if (excluded.has(id) || avoid.has(id) || !getFood(id)) continue;
    const ids = idea.foods.map((f) => (f.id === foodId ? id : f.id));
    const items = ids.map((x) => ({ food: getFood(x)!, portion: rightSizePortion(x) }));
    if (scoreMeal(items).verdict === "green") return id;
  }
  return null;
}

/**
 * An oat swallow plate with its soup and/or protein changed. It keeps the
 * plate's index, so "shown today" still points at the plate the card picked,
 * and it is sized for the calorie target exactly as the blue card would.
 */
export function oatPlateWith(idea: MealIdea, change: OatChange, ctx: SwapContext = {}): MealIdea {
  const conditions = ctx.conditions ?? [];
  const foods = idea.foods.map((f) => {
    const id = SWALLOW_SOUPS.includes(f.id) ? (change.soup ?? f.id) : SOUP_PROTEINS.includes(f.id) ? (change.protein ?? f.id) : f.id;
    return getFood(id) ?? f;
  });
  const next: MealIdea = { foods, names: foods.map((f) => cleanFoodName(f.name)), index: idea.index, count: idea.count, changed: change };
  const target = ctx.calorieTargetForMeal;
  if (target && target > 0) {
    const gap = Math.max(0, target - planCaloriesOf(foods.map((f) => f.id)));
    next.scaledProtein = scaleMainProtein(foods, gap, conditions);
    const residualGap = Math.max(0, gap - (next.scaledProtein?.extraCalories ?? 0));
    next.scaledSide = scaleMainSide(foods, residualGap, conditions);
  }
  next.scaledProtein = leanRedMeatServing(foods, conditions) ?? next.scaledProtein;
  return next;
}

/**
 * "I don't have this" (co-founder dietitian + founder, 2026-10-24): the plate
 * with one food swapped, or null when no approved swap fits this person (the
 * card then offers "Try another meal"). It uses only the dietitian's approved
 * pairs (lib/foodSwaps.ts). It lands on another blue-card plate when one
 * exists, otherwise on a new plate only if the whole plate scores green the
 * way the card serves it (founder, 2026-10-24: the button was missing on most
 * dinner plates). Either way it is checked with the same rules as `planForDay`:
 * condition exclusions, weekly limits, ticked swallows and a dietitian's
 * left-out foods. The new food is served at the countable size in
 * lib/foodSwaps.ts when it has one, otherwise at its own card size, and the
 * plate is then sized for the calorie target exactly as the blue card would.
 * `turn` steps through the options when there is more than one.
 */
export function swapInPlate(
  meal: NamedMeal,
  idea: MealIdea,
  fromId: string,
  ctx: SwapContext = {},
  turn = 0,
): MealIdea | null {
  if (idea.swapped) return null;
  const options = swapsFor(meal, idea, fromId, ctx);
  if (options.length === 0) return null;
  const { swap, index, ids } = options[((turn % options.length) + options.length) % options.length];
  const conditions = ctx.conditions ?? [];
  let next: MealIdea;
  if (index >= 0) {
    next = resolve(meal, index);
  } else {
    // A new plate keeps the original's index, so "shown today" and the
    // impression log still point at the plate the card picked.
    const foods = ids.map((id) => getFood(id)).filter((f): f is Food => Boolean(f));
    next = { foods, names: foods.map((f) => cleanFoodName(f.name)), index: idea.index, count: idea.count, sizeNote: sizeNoteFor(foods) };
  }
  const to = next.foods.find((f) => f.id === swap.to)!;
  const from = idea.foods.find((f) => f.id === fromId)!;
  let serving: ScaledPortion | null = null;
  // Health limits win: kidney disease never gets a bigger serving of a
  // body-building food, so it stays at its card size.
  const kidneyCap =
    conditions.includes("kidney_disease") && (to.proteinG ?? 0) >= PROTEIN_CAP_THRESHOLD_G && (swap.calories ?? 0) > (to.calories ?? 0);
  if (!kidneyCap && swap.grams && swap.instruction && swap.calories != null && swap.carbG != null) {
    serving = {
      food: to,
      name: cleanFoodName(to.name),
      grams: swap.grams,
      calories: swap.calories,
      extraCalories: swap.calories - (to.calories ?? 0),
      carbG: swap.carbG,
      extraCarbG: swap.carbG - (to.carbG ?? 0),
      instruction: swap.instruction,
    };
  }
  const target = ctx.calorieTargetForMeal;
  if (target && target > 0) {
    const gap = Math.max(0, target - planCaloriesOf(ids) - (serving?.extraCalories ?? 0));
    const foodsToScale = next.foods.filter((f) => f.id !== swap.to || !serving);
    next.scaledProtein = scaleMainProtein(foodsToScale, gap, conditions);
    const residualGap = Math.max(0, gap - (next.scaledProtein?.extraCalories ?? 0));
    next.scaledSide = scaleMainSide(foodsToScale, residualGap, conditions);
  }
  next.scaledProtein = leanRedMeatServing(next.foods, conditions) ?? next.scaledProtein;
  next.swapped = { from, to, serving };
  return next;
}

/**
 * A small, safe way to close the daily calorie gap — this is what makes
 * "calories remaining" reach exactly 0 by end of dinner for a realistic
 * target, no matter how large (founder instruction, 2026-08-31: "glufloat
 * must always meet the calorie needs of each user no matter the value... it
 * must not be capped" / "all recommended meals must add up at the end of the
 * day to meet each user calorie goals"). `lib/tdee.ts`'s `calorieTarget()` is
 * never capped, so the achievability guarantee lives here — but the SUPPLY
 * side is honestly bounded by how much of a real, safe snack a person can
 * actually eat at once (see `EXTRA_CANDIDATES` below), never by an arbitrary
 * ceiling on the target itself.
 *
 * **Redesigned 2026-08-31** after live QA on the extras card surfaced three
 * problems with the earlier fixed-preset design, and direct follow-up
 * instructions on how to fix them:
 *  1. "Try a different snack" only reshuffled the ORDER of the same 2-3
 *     fixed combos, so once a gap needed more than one item every option
 *     converged on an identical grouped result — clicking visibly did
 *     nothing. Root-caused directly against the code, not guessed.
 *  2. The old design repeated ONE small fixed serving to reach a bigger
 *     number ("Egusi × 2 ... that is this size, 2 times today"), which reads
 *     badly. Reversed on direct instruction: "do not be scared to increase
 *     the quantity they need to eat ... just ensure you do your research and
 *     be sure it is safe."
 *  3. The fixed presets could only get within a sanity-guard's worth of an
 *     arbitrary number, never exactly on it.
 *
 * The fix: each food is a CONTINUOUSLY SCALABLE real serving (a whole,
 * countable number of nuts/tablespoons/pieces — never a fraction), sized to
 * land exactly on the calorie gap, capped at a per-food SAFE MAXIMUM
 * single-sitting amount (`EXTRA_CANDIDATES.maxGrams`, researched and
 * documented in docs/EVIDENCE.md's extras section, pending dietitian
 * sign-off same as the weekly-frequency numbers). **A food is never repeated
 * within one recommendation** — if one food's safe maximum can't cover the
 * whole gap, the NEXT, DIFFERENT food in the pool closes the rest. This is
 * what makes "eat it once" and "hit the exact number" both true together.
 *
 * **Every candidate must be eaten AS IS, with no cooking step at snack
 * time** (direct instruction, 2026-09-01: "all snacks must be something
 * that must be consumed without cooking"). `fried-egg` (frying) and
 * `egusi-seed` (the melon seed is normally cooked into soup or actively
 * roasted, not bought ready-to-eat the way nuts are) were both dropped for
 * this reason — every remaining candidate is a nut, seed, spread, or
 * already-grilled meat a person can eat straight from the pack.
 *
 * **Only 2 choices per meal-time, not 3** (reversed from the earlier design
 * on direct instruction: "it is better to have 1-2 extras card each time of
 * the day because having 3 ... can be overwhelming"). "Try a different
 * snack" toggles between 2 genuinely different foods — verified by
 * scripts/calorie-ranking-test.ts, not just asserted.
 *
 * **Every food here is picked so it never also appears in BREAKFAST, LUNCH or
 * DINNER above**, and this is now enforced at RUNTIME (`EXCLUDED_FROM_EXTRAS`
 * below), not only by the two lists happening to be kept separate by hand. A
 * food cannot be both "your meal" and "something extra on the side" in the
 * same app — that is why eggs, fish, chicken, smoked fish, stockfish and
 * groundnut, which all show up in the meal templates, were dropped from this
 * list even though they used to be here.
 *
 * **Candidates are grouped by meal**, not one shared pool for the whole day,
 * so whatever shows during breakfast is something that actually belongs at
 * breakfast, and the same for lunch and dinner.
 */
interface ExtraCandidate {
  id: string;
  /**
   * Whether this food's serving may be scaled up past its base amount. Every
   * current candidate is scalable; the flag is kept for a future food whose
   * quantity should stay fixed regardless of the calorie gap (a past example
   * was egg count, capped for reasons unrelated to calories).
   */
  scalable: boolean;
  /** Whole real units the base serving is already described in. */
  baseUnits: number;
  /** The gram anchor for that base serving (matches the food's own portionGuidance). */
  baseGrams: number;
  /**
   * The safe single-sitting ceiling in grams. Nuts, seeds and nut butter use
   * roughly double the base serving (about 1-2oz / 28-56g is the standard
   * safe nut/seed range); coconut is kept to 1.5x for its higher saturated
   * fat; suya (lean grilled meat) allows "one or two sticks". Sourced and
   * documented in docs/EVIDENCE.md.
   */
  maxGrams: number;
  /** The exact line shown for a given (units, grams) — always a whole real amount. */
  describe: (units: number, grams: number) => string;
  /**
   * Keep to the base serving for a kidney_disease profile even though the
   * food has little body-building food in it. Used for the raw vegetables,
   * whose potassium (about 200mg a serving) adds up when the serving grows.
   */
  kidneyBaseOnly?: boolean;
  /**
   * The most times in any 7 days this food may be eaten, from its own card's
   * "About N times a week". Once the person has logged it that many times
   * (anywhere in the app, not only from this card), it is left out of the
   * snack card until the oldest of those falls out of the 7 days. Unset means
   * "every day", which is every other candidate.
   */
  weeklyLimit?: number;
}

/**
 * Every candidate here must clear FOUR bars, all direct instructions from
 * live QA on 2026-09-01:
 *  1. **Ready to eat as is, no cooking step at snack time** — `fried-egg`
 *     (frying) and `egusi-seed` (normally cooked into soup, or actively
 *     roasted) were removed.
 *  2. **Genuinely edible alone, by a person, with nothing added** — a
 *     narrower bar than #1: dry chia or flax seed, for instance, is not
 *     something eaten by the spoonful on its own (it is a soak-in-liquid or
 *     stir-into-food ingredient). This is WHY the multi-type "Seeds
 *     (pumpkin, sunflower, flax, chia)" entry was removed, not only because
 *     it named several kinds at once.
 *  3. **One specific, single, real food — never a blended category**
 *     ("is there any nut called mixed nuts?" / "what does mixed seeds
 *     mean? ... be specific with names of snacks"). "Mixed Nuts" was
 *     removed for this reason.
 *  4. **Easy to find in a Nigerian market, and cheap** ("only include
 *     snack that is edible, easy to find in the nigerian market and
 *     economically friendly"). `almond` was removed here — a real, safe,
 *     edible nut, but an imported supermarket item next to the others,
 *     which are all cheap, everyday market/roadside foods (the African
 *     walnut here is `asala`/`ukpa`, not the imported English walnut).
 *
 * All 4 bars were re-applied on the same day to widen the pool past the
 * first 6 survivors ("are these the only 7 snacks you could come up with?
 * ... find more edible and enjoyable snacks"), adding `bitter-kola` (chewed
 * raw, "every day" frequency, cheap and everywhere).
 *
 * **A fifth bar was added 2026-09-06, and it removed two foods that had
 * cleared the original four**: no candidate may be a PROCESSED meat,
 * following a reviewing dietitian's direct feedback ("suya is a highly
 * processed meat... you cannot recommend suya for somebody that is having
 * diabetes"). This is independent of blood sugar (suya and dambu nama are
 * both genuinely low-GI, meat-only foods) — processed meat carries its own,
 * separately established cardiovascular/type-2-diabetes risk regardless of
 * its glycaemic effect, which the GI-only verdict engine was never built to
 * weigh. `suya` (grilled but salted and cured in a spice/oil rub) and
 * `dambu-nama` (dried, salted, shredded beef) both fail this bar and were
 * removed entirely — not condition-gated, since the concern applies to
 * every person managing diabetes, not only those with a specific
 * comorbidity flagged (contrast with `CONDITION_EXCLUDED_PROTEIN_IDS`
 * above: organ/red meat and high-salt dried fish are all fine for blood
 * sugar, and stay offered by default, only excluded for the specific
 * conditions their own healthNote already names). `docs/EVIDENCE.md` §9
 * covers the research behind the remaining candidates and should be
 * updated with this removal if it is revisited.
 *
 * The rest of the "already considered and rejected" list, worth keeping:
 * `groundnut`, `plain-yogurt`, `soy-milk`, `avocado` are all real no-cook
 * snacks but already used inside a BREAKFAST plate above, so the
 * "never both a meal and an extra" rule excludes them; `ube` (African pear)
 * needs its own "softened" heating step, same as `egusi-seed`; `kola-nut`
 * and every green FRUIT (apple, guava, avocado, etc.) carry their own
 * weekly cap (not "every day"), so using them here would silently
 * contradict what their own card already says elsewhere in the app;
 * `sesame-seed` shares egusi's problem — its own pairing text says it is
 * "stirred into soups", not eaten alone.
 *
 * Nuts, nut butter and meat are not tied to a time of day the way a soup or
 * a swallow is, so the SAME pool is offered at every meal-time rather than
 * an arbitrary, thinner split per meal — more real foods in the pool also
 * means more genuine variety for "Try a different snack" and a better
 * chance of landing exactly on the calorie gap.
 */
const READY_TO_EAT_EXTRAS: ExtraCandidate[] = [
  {
    id: "walnut",
    scalable: true,
    baseUnits: 7,
    baseGrams: 30,
    maxGrams: 60,
    describe: (units, grams) => `About ${units} whole walnuts (${grams}g).`,
  },
  {
    id: "cashew-nut",
    scalable: true,
    baseUnits: 15,
    baseGrams: 30,
    maxGrams: 60,
    describe: (units, grams) => `About ${units} cashew nuts (${grams}g).`,
  },
  {
    id: "tiger-nut",
    scalable: true,
    baseUnits: 20,
    baseGrams: 30,
    maxGrams: 60,
    describe: (units, grams) => `About ${units} tiger nuts (${grams}g).`,
  },
  {
    id: "coconut",
    scalable: true,
    baseUnits: 3,
    baseGrams: 40,
    maxGrams: 60,
    describe: (units, grams) => `About ${units} small pieces (about ${grams}g).`,
  },
  {
    id: "peanut-butter",
    scalable: true,
    baseUnits: 1,
    baseGrams: 15,
    // Widened from 30g (2 tbsp) to 45g (3 tbsp) 2026-09-08, the one candidate
    // with genuine evidence-backed headroom — see docs/EVIDENCE.md §9 for why
    // the nut/seed candidates were checked and left unchanged (60g already
    // sits at a well-documented "large handful" figure, and the ADA exchange
    // list's own nut servings are far smaller than what this pool already
    // offers, so there was no honest basis to raise them further).
    maxGrams: 45,
    describe: (units, grams) => `About ${units} tablespoon${units === 1 ? "" : "s"} (about ${grams}g).`,
  },
  {
    id: "bitter-kola",
    scalable: true,
    baseUnits: 2,
    baseGrams: 15,
    // 3 seeds (docs/EVIDENCE.md §9: "~22g, about 3 seeds"), written exactly
    // since sizeExtra no longer rounds past a ceiling (2026-10-12).
    maxGrams: 22.5,
    describe: (units, grams) => `About ${units} seeds (about ${grams}g).`,
  },
  // Added 2026-10-07 (founder: the snack list was too short). Both pass all
  // five bars above: eaten raw and alone, one named food, cheap in any
  // Nigerian market, green with "every day" on their own cards, and in no
  // meal plate. Very little sugar or energy, so they mostly show as the
  // second item next to a nut. Ceilings: twice the card's own amount. See
  // docs/EVIDENCE.md §9.
  {
    id: "garden-egg",
    scalable: true,
    baseUnits: 3,
    baseGrams: 90,
    maxGrams: 180,
    kidneyBaseOnly: true,
    describe: (units, grams) => `About ${units} whole garden eggs (${grams}g).`,
  },
  {
    id: "cucumber",
    scalable: true,
    baseUnits: 1,
    baseGrams: 150,
    maxGrams: 300,
    kidneyBaseOnly: true,
    describe: (units, grams) =>
      units === 1 ? `One whole cucumber (${grams}g).` : `${units} whole cucumbers (${grams}g).`,
  },
  // Added 2026-10-07 on the founder's word, as the one exception to bar 5
  // ("every day" only): their cards say "About 3 times a week", so each
  // carries weeklyLimit 3 and drops out of the card once it has been eaten 3
  // times in 7 days. Never scaled: fruit is sugar, and the card's own size is
  // one small fruit. Both are cheap, eaten raw and alone, and in no meal plate.
  {
    id: "apple",
    scalable: false,
    baseUnits: 1,
    baseGrams: 120,
    maxGrams: 120,
    weeklyLimit: 3,
    describe: () => "One small apple, about 6.5cm across (120g).",
  },
  {
    id: "guava",
    scalable: false,
    baseUnits: 1,
    baseGrams: 55,
    maxGrams: 55,
    weeklyLimit: 3,
    describe: () => "One small guava (about 55g).",
  },
  // Added 2026-12-02 (founder: more than nuts on the extras card). These three
  // are also on breakfast plates, so they are left out of a meal's extras
  // whenever that meal's own plate already has them (PLATE_EXTRAS, the
  // plateIds argument of suggestExtras). Same base and ceiling as the blue
  // card's own bigger serving (MAIN_SIDE_CONFIG). Yogurt and avocado keep
  // their cards' weekly counts; groundnut shares the daily nut total.
  {
    id: "groundnut",
    scalable: true,
    baseUnits: 20,
    baseGrams: 30,
    maxGrams: 60,
    describe: (units, grams) => `About ${units} groundnuts (${grams}g).`,
  },
  {
    id: "plain-yogurt",
    scalable: true,
    baseUnits: 1,
    baseGrams: 150,
    maxGrams: 300,
    weeklyLimit: 4,
    describe: (units, grams) =>
      units <= 1
        ? `A little over half a cup of plain yogurt (${grams}g). Add no sugar.`
        : `A little over one cup of plain yogurt (${grams}g). Add no sugar.`,
  },
  {
    id: "avocado",
    scalable: true,
    baseUnits: 1,
    baseGrams: 75,
    maxGrams: 150,
    weeklyLimit: 3,
    describe: (units, grams) =>
      units <= 1 ? `Half of a medium avocado (${grams}g).` : `A whole avocado (${grams}g).`,
  },
];

/**
 * The order the day's rotation walks the pool in. The low-energy foods
 * (garden egg, cucumber, apple, guava, bitter kola) sit BETWEEN the nuts, not
 * together at the end: buildVariant() walks on from the day's starting food
 * until one can close the gap, so a run of low-energy foods at the end made
 * every day that started on one of them wrap round to walnut (found
 * 2026-10-07, when the fruit was added: 5 days in a row led with walnut).
 */
const EXTRA_ORDER = [
  "walnut",
  "garden-egg",
  "cashew-nut",
  "avocado",
  "apple",
  "tiger-nut",
  "cucumber",
  "groundnut",
  "coconut",
  "plain-yogurt",
  "guava",
  "peanut-butter",
  "bitter-kola",
];
const ORDERED_EXTRAS = [...READY_TO_EAT_EXTRAS].sort(
  (a, b) => EXTRA_ORDER.indexOf(a.id) - EXTRA_ORDER.indexOf(b.id),
);

const EXTRA_CANDIDATES: Record<NamedMeal, ExtraCandidate[]> = {
  breakfast: ORDERED_EXTRAS,
  lunch: ORDERED_EXTRAS,
  dinner: ORDERED_EXTRAS,
};

/**
 * The real runtime guard: no candidate id may ever be one that also appears
 * in a breakfast/lunch/dinner meal-idea plate. Computed once from `IDEAS`
 * itself, so it can never drift out of step with the meal templates above.
 */
/**
 * Foods that are both on breakfast plates and on the extras card
 * (2026-12-02). They are only left out of a meal's extras when that meal's
 * own plate already has them (suggestExtras' plateIds).
 */
export const PLATE_EXTRAS: ReadonlySet<string> = new Set(["groundnut", "plain-yogurt", "avocado"]);
const EXCLUDED_FROM_EXTRAS = new Set(
  Object.values(IDEAS)
    .flat()
    .flat()
    .filter((id) => !PLATE_EXTRAS.has(id)),
);

/** Nuts sit ahead of whichever meal they are shown next to. */
const PRE_MEAL_NUTS = new Set([
  "groundnut",
  "walnut",
  "cashew-nut",
  "tiger-nut",
  "coconut",
  "peanut-butter",
  "bitter-kola",
]);

const RAW_VEG_EXTRAS = new Set(["garden-egg", "cucumber"]);
const FRUIT_EXTRAS = new Set(["apple", "guava"]);
const WITH_MEAL_EXTRAS = new Set(["plain-yogurt", "avocado"]);

export const MEAL_WORD: Record<NamedMeal, string> = {
  breakfast: "breakfast",
  lunch: "lunch",
  dinner: "dinner",
};

/**
 * WHEN to eat each extra, not just what and how much.
 *
 * Nuts, seeds and nut butters are fat and body-building food with almost no
 * starch. Research on eating something fatty or body-building shortly ahead
 * of a carbohydrate meal (whey and nut "preload" studies) shows it slows the
 * stomach down, so the meal that follows pushes sugar up more slowly than it
 * would on its own — the same reason Glufloat always pairs a starch with
 * vegetables and body-building food, used here ahead of time instead of
 * alongside. Studies test this in a 15-to-30-minute window before the meal,
 * which is why the copy gives that range. Because each option now sits
 * inside its OWN meal's set, "your next meal" is named directly — a walnut
 * shown at breakfast says "before your breakfast", the same walnut idea
 * shown at dinner would say "before your dinner".
 *
 * Every line avoids the house-banned words (`COPYWRITING-PLAYBOOK.md` §0.1),
 * same as every other card: no "spike", no "protein", no "portion" — see
 * scripts/plain-words.mjs's audit list.
 *
 * Every remaining candidate is one of the pre-meal nuts/seeds/spread in
 * `PRE_MEAL_NUTS`, so that is the only branch left here since `suya` and
 * `dambu-nama` (the two candidates that used to need their own fixed
 * "eat this any time" line) were removed entirely — see the processed-meat
 * bar above `READY_TO_EAT_EXTRAS`.
 */
export function extraTimingFor(id: string, meal: NamedMeal): string {
  // One source of truth (2026-12-05): the same words as extraWhen.
  const t = extraWhen(id, meal);
  return t ? `${t.when}.${t.why ? ` ${t.why}` : ""}` : "";
}

/**
 * When to eat an extra (founder, 2026-12-05, Claude as senior dietitian).
 * Spread through the day, not piled onto the meal: at breakfast and lunch
 * most extras are eaten "any time before your next meal", with the old
 * before-the-meal timing kept as a tip (nuts and raw vegetables help a little
 * eaten first). Fruit stays with a meal, never on an empty stomach. Dinner's
 * extras stay at dinner: nothing is eaten after dinner (no bedtime snack).
 * `when` is the short label, `why` the tip or reason, `order` the order they
 * are eaten in.
 */
export function extraWhen(id: string, meal: NamedMeal): { when: string; why: string | null; order: number } | null {
  const w = MEAL_WORD[meal];
  const last = meal === "dinner";
  if (PRE_MEAL_NUTS.has(id)) {
    return last
      ? { when: `Before or with your ${w}`, why: `Best 30 minutes before your ${w}, if you can.`, order: 0 }
      : { when: "Any time before your next meal", why: `Best 30 minutes before your ${w}, if you can.`, order: 0 };
  }
  if (RAW_VEG_EXTRAS.has(id)) {
    return last
      ? { when: `Just before or with your ${w}`, why: "Vegetables first slow the sugar from the meal.", order: 1 }
      : { when: "Any time before your next meal", why: `Best just before your ${w}. Vegetables first slow the sugar from the meal.`, order: 1 };
  }
  if (FRUIT_EXTRAS.has(id)) {
    return { when: `With your ${w} or just after it`, why: "Not on an empty stomach.", order: 3 };
  }
  if (WITH_MEAL_EXTRAS.has(id)) {
    return last
      ? { when: `With your ${w}`, why: null, order: 2 }
      : { when: `With your ${w} or any time before your next meal`, why: null, order: 2 };
  }
  return null;
}

/** One real, exactly-sized serving of one food. */
export interface ExtraOption {
  food: Food;
  name: string;
  units: number;
  grams: number;
  calories: number;
  /** This exact serving's carbohydrate in grams, scaled by the same grams
   *  ratio as calories — the number that matters for insulin carb counting. */
  carbG: number;
  instruction: string;
}

/**
 * One real, complete way to close THIS meal's gap — every item in it is a
 * DIFFERENT food (never a repeat), together summing to (about) the gap it
 * was built for. A person eats everything in ONE variant, not a
 * pick-one-food-from-here-and-there mix across variants.
 */
export interface ExtraVariant {
  items: ExtraOption[];
  totalCalories: number;
  /** The whole variant's carbohydrate in grams, for insulin carb counting. */
  totalCarbG: number;
  /**
   * How many of `items`, counting from the start, are the typical 1-2
   * shown by default (`MAX_EXTRA_ITEMS`). Any further items are an
   * automatic top-up added only because the typical set could not close
   * the day's real calorie gap on its own — see `buildVariant()`. The UI
   * groups the display around this so a big-gap day still reads as
   * "your usual pick, plus a bit more to fully meet today's number" rather
   * than one undifferentiated pile.
   */
  coreCount: number;
}

export interface ExtraSuggestionSet {
  meal: NamedMeal;
  /** Set when this card is a snack between meals, not extras at a meal. */
  snack?: SnackTime;
  /**
   * Up to 2 real, independently-built ways to close this meal's gap. Each
   * variant closes the gap AS CLOSE AS a safe, at-most-2-item combination
   * honestly can — for most real gaps that is exactly the gap, but for a
   * genuinely demanding target (see `MAX_EXTRA_ITEMS`'s own doc) it may be
   * a real, honest shortfall rather than an exact match; it never becomes a
   * 3rd item to close the rest. This is what "Try a different snack"
   * cycles between: the whole variant swaps, never one item within it.
   */
  variants: ExtraVariant[];
}

/** How small a leftover gap has to be before there is nothing worth suggesting. */
const MIN_GAP_KCAL = 100;
const LAST_MEAL_MIN_GAP_KCAL = 50;

/** Below this, adding one more whole real serving is not worth the overshoot. */
const MIN_ADD_KCAL = 20;

/**
 * The number of distinct real foods a variant may EVER show — 2, per direct
 * instruction 2026-09-01 ("3 extra snacks in each green card ... can be
 * overwhelming for users" / "1-2 extras card to meet calorie intake daily
 * is required not 3"). This governs `coreCount` (see `ExtraVariant`) and
 * how `components/ExtraSuggestionCard.tsx` groups the display.
 *
 * **This went through three real designs, in order, and the third is the
 * current, binding one:**
 *
 * 1. **A hard 2-item stop (original).** Once a demanding target was
 *    reported to leave "calories remaining" stuck at a large, unexplained
 *    number, and two very different people were found producing identical
 *    extras (both saturating this same 2-item stop), a first fix tried an
 *    honest-shortfall message instead ("ask your dietitian") — rejected on
 *    direct instruction: Glufloat runs automated, and a human referral is
 *    reserved for the paid dietitian-chat tier, not a stand-in for the
 *    app's own job.
 * 2. **An automatic top-up past 2 items (2026-09-08).** `buildVariant()`
 *    was changed to keep adding more distinct real foods, each still
 *    capped at its own researched safe maximum, for as long as a real gap
 *    remained and the pool had an unused candidate — up to the WHOLE pool.
 *    This closed a demanding target's calories, but at the direct cost of
 *    the "less than 2" instruction: a real 3,000+kcal/day target, tested
 *    live the same day, still produced 3 extras.
 * 3. **A true hard cap of 2, current (2026-09-08, later the same day),
 *    direct founder instruction, non-negotiable: "keep extras to less than
 *    2 and preferably nothing... as long as it is safe based on thorough
 *    research about the blue card meals recommendations."** `buildVariant()`
 *    now NEVER returns more than 2 items — for a gap 2 safe items honestly
 *    cannot reach, it returns the closest 1-or-2-item combination and
 *    accepts a real shortfall, the same trade-off this file already
 *    accepts for a `kidney_disease` profile and for a genuinely extreme
 *    (50,000kcal) target. `scaleMainProtein` and `scaleMainSide` (see their
 *    own docs) close a meaningful part of a meal's gap from the PLATE
 *    itself, before extras are even considered, which is what keeps this
 *    shortfall from being the common case — but it is not, and was never
 *    going to be, a way to make it disappear entirely: the same safety
 *    ceilings that make plate-scaling and extras safe also bound how much
 *    of a genuinely large gap either one can ever close alone.
 */
export const MAX_EXTRA_ITEMS = 2;

/**
 * One whole real serving of `candidate`, scaled to land as close as possible
 * to `targetKcal` without exceeding its own safe maximum. Never a fraction —
 * always a whole countable unit (nuts, tablespoons, pieces). A non-scalable
 * candidate always returns its fixed base serving instead (see the
 * `scalable` field's own doc).
 */
function sizeExtra(candidate: ExtraCandidate, food: Food, targetKcal: number): ExtraOption {
  const baseKcal = food.calories ?? 0;
  const baseCarb = food.carbG ?? 0;
  if (!candidate.scalable) {
    return {
      food,
      name: cleanFoodName(food.name),
      units: candidate.baseUnits,
      grams: candidate.baseGrams,
      calories: baseKcal,
      carbG: baseCarb,
      instruction: candidate.describe(candidate.baseUnits, candidate.baseGrams),
    };
  }
  const kcalPerUnit = baseKcal / candidate.baseUnits;
  const gramsPerUnit = candidate.baseGrams / candidate.baseUnits;
  // The most whole units that stay within maxGrams. It used to ROUND to the nearest unit, which went past the
  // ceiling: 26g of nut room left became 2 tablespoons (30g) of peanut
  // butter, and coconut's 60g ceiling became 67g (fixed 2026-10-12). A daily
  // cap (dailyCapped) can leave less room than one normal serving: then fewer
  // whole units, at least one.
  const fit = Math.floor(candidate.maxGrams / gramsPerUnit + 1e-9);
  const maxUnits =
    candidate.maxGrams < candidate.baseGrams ? Math.max(1, fit) : Math.max(candidate.baseUnits, fit);
  const cappedTarget = Math.min(targetKcal, maxUnits * kcalPerUnit);
  const units = Math.max(1, Math.min(maxUnits, Math.round(cappedTarget / kcalPerUnit)));
  const grams = Math.round(units * gramsPerUnit);
  const calories = Math.round(units * kcalPerUnit);
  const carbG = Math.round((baseCarb * grams) / candidate.baseGrams);
  return { food, name: cleanFoodName(food.name), units, grams, calories, carbG, instruction: candidate.describe(units, grams) };
}

/**
 * How close (in kcal) a combination must land to `targetKcal` to count as
 * "close enough" without needing a further item. Scales with the size of
 * the gap (whole-unit rounding noise is proportionally bigger for a small
 * ask than a large one) but never drops below a flat floor. `0.12` was
 * picked to match the ±60kcal tolerance already proven workable for a
 * typical 500kcal gap (`scripts/calorie-ranking-test.ts`).
 */
function acceptableDiff(targetKcal: number): number {
  return Math.max(40, targetKcal * 0.12);
}

/**
 * Builds one variant of AT MOST `MAX_EXTRA_ITEMS` (2) distinct foods from
 * `pool` — a HARD cap, not a soft target. Direct founder instruction, live
 * test feedback 2026-09-08 (a real 3,000+kcal/day target still produced 3
 * extras): an earlier version of this function fell back to a greedy
 * multi-item top-up once no 1-or-2-item combination landed within a close
 * margin of the gap, which is exactly what let a demanding target add a
 * 3rd item. There is no fallback past 2 any more — for a gap 2 safe items
 * genuinely cannot reach, this returns the CLOSEST achievable 1-or-2-item
 * combination and accepts the real shortfall, the same trade-off already
 * accepted elsewhere in this file for a kidney_disease profile and for a
 * genuinely extreme (50,000kcal) target: an honest partial answer beats
 * silently adding a 3rd food.
 *
 * Walks the pool in rotation order from `startIdx` (so which food(s) lead
 * still varies day to day and meal to meal) looking for a single item, then
 * a pair, within `acceptableDiff` of `targetKcal` — returning the first one
 * found, so rotation is respected whenever more than one option would do.
 * If nothing gets that close, it falls back to whichever single item or
 * pair (search across the WHOLE pool, not just the rotation order) lands
 * CLOSEST overall, so a demanding gap still gets the best 2-item answer the
 * pool can honestly give, never a worse one for the sake of rotation.
 */
function buildVariant(
  pool: { candidate: ExtraCandidate; food: Food }[],
  startIdx: number,
  targetKcal: number,
  nutLeft = Infinity,
): ExtraVariant {
  const n = pool.length;
  const margin = acceptableDiff(targetKcal);
  let bestSingle: ExtraOption | null = null;
  let bestSingleDiff = Infinity;

  // The day's leading food comes first (founder, 2026-12-02: "more options
  // than just nuts"). Before this, a nut alone usually landed closest, so the
  // card was one nut nearly every day and yogurt, avocado, garden egg and the
  // rest almost never showed. Now the leading food is used on its own if it
  // is close enough, or with the one second food that brings the pair within
  // the SAME margin as always. If neither works, the search below runs as
  // before, so the calorie closure is unchanged.
  {
    const lead = sizeExtra(pool[startIdx % n].candidate, pool[startIdx % n].food, targetKcal);
    if (Math.abs(lead.calories - targetKcal) <= margin) return finishVariant([lead]);
    const left = targetKcal - lead.calories;
    if (left >= MIN_ADD_KCAL) {
      let pick: ExtraOption[] | null = null;
      let pickDiff = Infinity;
      for (let j = 0; j < n; j++) {
        if (j === startIdx % n) continue;
        let second = pool[j].candidate;
        if (NUT_GROUP.has(pool[startIdx % n].candidate.id) && NUT_GROUP.has(second.id)) {
          const room = nutLeft - lead.grams;
          if (room < second.baseGrams / second.baseUnits) continue;
          if (room < second.maxGrams) second = { ...second, maxGrams: room };
        }
        const sizedSecond = sizeExtra(second, pool[j].food, left);
        const diff = Math.abs(lead.calories + sizedSecond.calories - targetKcal);
        if (diff <= margin && diff < pickDiff) {
          pickDiff = diff;
          pick = [lead, sizedSecond];
        }
      }
      if (pick) return finishVariant(pick);
    }
  }

  for (let step = 0; step < n; step++) {
    const i = (startIdx + step) % n;
    const sized = sizeExtra(pool[i].candidate, pool[i].food, targetKcal);
    const diff = Math.abs(sized.calories - targetKcal);
    if (diff <= margin) return finishVariant([sized]);
    if (diff < bestSingleDiff) {
      bestSingleDiff = diff;
      bestSingle = sized;
    }
  }

  let bestPair: ExtraOption[] | null = null;
  let bestPairDiff = Infinity;
  for (let step = 0; step < n; step++) {
    const i = (startIdx + step) % n;
    const sizedFirst = sizeExtra(pool[i].candidate, pool[i].food, targetKcal);
    const left = targetKcal - sizedFirst.calories;
    // A left this small means the first item alone already lands close to
    // (or past) the target — adding a second, forced-to-1-unit item here
    // would only make the total WORSE, not closer. Skip pairing from this
    // first candidate entirely; its solo result is already tracked above.
    if (left < MIN_ADD_KCAL) continue;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      // Two nuts on one card share what is left of the day's nut total.
      let second = pool[j].candidate;
      if (NUT_GROUP.has(pool[i].candidate.id) && NUT_GROUP.has(second.id)) {
        const room = nutLeft - sizedFirst.grams;
        if (room < second.baseGrams / second.baseUnits) continue;
        if (room < second.maxGrams) second = { ...second, maxGrams: room };
      }
      const sizedSecond = sizeExtra(second, pool[j].food, left);
      const total = sizedFirst.calories + sizedSecond.calories;
      const diff = Math.abs(total - targetKcal);
      if (diff <= margin) return finishVariant([sizedFirst, sizedSecond]);
      if (diff < bestPairDiff) {
        bestPairDiff = diff;
        bestPair = [sizedFirst, sizedSecond];
      }
    }
  }

  // Nothing landed within the margin — take whichever of the best single or
  // best pair honestly gets closer, never more than 2 items either way.
  //
  // (Investigated 2026-09-18 whether `startIdx` should also influence this
  // fallback, since it is otherwise a fully deterministic, exhaustive
  // best-of-the-whole-pool search with no dependence on where the walk
  // started. Left as-is: `scripts/calorie-ranking-test.ts` deliberately
  // asserts that a gap beyond the pool's 2-item reach converges on the
  // SAME real ceiling regardless of the exact (over-large) target — e.g. a
  // 900kcal ask must land on the identical total a 100,000kcal ask does,
  // for the same starting point. A tolerance-based near-best pick was
  // tried and broke that invariant. This convergence at a genuinely
  // unreachable gap is intentional, documented behaviour, not the bug —
  // see that test's own comments.)
  if (bestPair && (!bestSingle || bestPairDiff <= bestSingleDiff)) return finishVariant(bestPair);
  return finishVariant(bestSingle ? [bestSingle] : []);
}

function finishVariant(items: ExtraOption[]): ExtraVariant {
  return {
    items,
    totalCalories: items.reduce((s, o) => s + o.calories, 0),
    // Rounded for the same reason mealIdeaCarbs() is — an item's own carbG
    // can carry a decimal, and summing two real decimals in JS floating
    // point can produce visible noise (e.g. 30.799999999999997).
    totalCarbG: Math.round(items.reduce((s, o) => s + o.carbG, 0)),
    coreCount: Math.min(MAX_EXTRA_ITEMS, items.length),
  };
}

/**
 * Kidney disease caps daily protein at 0.6-0.8g/kg/day (lib/tdee.ts's
 * `proteinCapG`, NKF KDOQI guidance) — a real restriction, not a preference,
 * and for a small person that budget can be as tight as 30-40g for the WHOLE
 * day. A single scaled-up snack must never quietly eat deep into it. So for a
 * kidney_disease profile, any extra candidate carrying a meaningful amount of
 * protein in its OWN base serving (cashew nut, walnut, peanut butter — all at
 * or above this threshold; tiger nut, coconut and bitter kola sit well under
 * it) is capped at exactly its base serving here: it may never be scaled up
 * past the normal amount already shown on that food's own card, no matter how
 * large the calorie gap is. This can leave a kidney_disease profile's gap
 * honestly a little short on a demanding target — the same deliberate
 * trade-off already accepted for `MAX_EXTRA_ITEMS` above (a safety-driven cap
 * on the pool, not a bug to chase). It never blocks a food outright and never
 * shows a gram number to the person (the dietitian's rule that nobody sees a
 * remaining protein/carb/fat figure, only calories, is untouched) — it only
 * bounds how far one serving can scale.
 */
const PROTEIN_CAP_THRESHOLD_G = 3;

/** `candidate`, or a copy capped to its own base serving when a kidney_disease
 * profile should not be offered more than that food's normal amount. */
function guardedCandidate(candidate: ExtraCandidate, food: Food, capProtein: boolean): ExtraCandidate {
  if (!capProtein) return candidate;
  if (candidate.kidneyBaseOnly) return { ...candidate, maxGrams: candidate.baseGrams };
  if ((food.proteinG ?? 0) < PROTEIN_CAP_THRESHOLD_G) return candidate;
  return { ...candidate, maxGrams: candidate.baseGrams };
}

/**
 * A DAILY cap on every extra, not just a per-sitting one (2026-10-11, the
 * founder asked "is this too much to eat in a day?" and the answer was yes:
 * the per-sitting caps let the same person eat 60g of walnuts at dinner and
 * 60g of cashews at bedtime, 120g of nuts in one evening).
 *
 *  - Each extra's own `maxGrams` is now the most of it in a whole day,
 *    counting what was already eaten today and what is already on today's
 *    cards.
 *  - All nuts and nut butter share ONE daily total, NUT_DAILY_MAX_G, groundnut
 *    on a breakfast plate included. 30g a day is the usual advice and 60g is
 *    the top of what the nut studies used (docs/EVIDENCE.md section 9). It was
 *    60g until the founder raised it to 90g on 2026-11-06, after a 10-day sweep
 *    showed higher targets falling short. 90g is past what the studies tested,
 *    so it is a ceiling, never the aim. Signed off by the co-founder dietitian.
 *
 * The cost, accepted: very high calorie targets end the day shorter, because
 * nuts were the main way extras closed a big gap.
 */
export const NUT_GROUP: ReadonlySet<string> = new Set([
  "walnut",
  "cashew-nut",
  "tiger-nut",
  "peanut-butter",
  "groundnut",
]);
export const NUT_DAILY_MAX_G = 90;

/** A serving's normal grams, for turning a saved "normal" / "less:0.5" size into grams. */
function baseGramsFor(id: string): number | null {
  const extra = READY_TO_EAT_EXTRAS.find((c) => c.id === id);
  if (extra) return extra.baseGrams;
  return MAIN_SIDE_CONFIG[id]?.baseGrams ?? null;
}

/**
 * Grams of each extra-type food already eaten today, from today's saved meals
 * (their `food_ids` and `sizes`, lib/history.ts todaysFoodSizes). A size is
 * either grams ("60g", what the extras card and the blue card save) or a
 * word ("normal", "less:0.5", "more:2", old "half"/"large") times the
 * food's normal grams. Foods that are not extras or a breakfast side are
 * skipped: no cap reads them.
 */
export function gramsEatenToday(rows: { foodIds: string[]; sizes: string[] }[]): Map<string, number> {
  const used = new Map<string, number>();
  for (const r of rows) {
    r.foodIds.forEach((id, i) => {
      const size = (r.sizes[i] ?? "normal").trim();
      const g = /^(\d+(\.\d+)?)g$/.exec(size);
      let grams: number | null = g ? Number(g[1]) : null;
      if (grams === null) {
        const base = baseGramsFor(id);
        if (base === null) return;
        const m = /^(less|more):(\d+(\.\d+)?)$/.exec(size);
        const factor = m ? Number(m[2]) : size === "half" ? 0.5 : size === "large" ? 1.5 : 1;
        grams = base * factor;
      }
      used.set(id, (used.get(id) ?? 0) + grams);
    });
  }
  return used;
}

/** Nut grams in a map of grams by food. */
function nutGrams(used: ReadonlyMap<string, number>): number {
  let total = 0;
  for (const [id, g] of used) if (NUT_GROUP.has(id)) total += g;
  return total;
}

/** `candidate` with its ceiling lowered to what today still allows, or null if nothing is left. */
function dailyCapped(
  candidate: ExtraCandidate,
  used: ReadonlyMap<string, number>,
  nutLeft: number,
): ExtraCandidate | null {
  let room = candidate.maxGrams - (used.get(candidate.id) ?? 0);
  if (NUT_GROUP.has(candidate.id)) room = Math.min(room, nutLeft);
  if (room >= candidate.maxGrams) return candidate;
  if (!candidate.scalable) return room >= candidate.baseGrams ? candidate : null;
  if (room < candidate.baseGrams / candidate.baseUnits) return null;
  return { ...candidate, maxGrams: room };
}

/**
 * 2 real, swappable ways to close THIS meal's own share of today's calorie
 * gap — each one a real, exactly-sized, NEVER-repeated food (or two, only
 * when one food's safe maximum is not enough on its own). Which pair of
 * foods leads is rotated by day, so a returning person does not always see
 * the same one; "Try a different snack" then swaps to the other within a
 * visit. Returns null below a small threshold (100kcal) or once nothing in
 * the pool can be resolved (a food renamed or removed — should not happen,
 * never throws).
 *
 * `conditions` (optional, default none) is the same free-on-every-tier signal
 * `planForDay` already takes — see `guardedCandidate` above for what it does
 * here. Omitting it reproduces today's behaviour exactly.
 *
 * `personalKey` (optional, default `""`) is the same personal salt
 * `planForDay` takes (see its own doc) — folded into which candidate a
 * variant starts from, so two different people (or the same person after a
 * real profile change) do not always land on the same starting food purely
 * because they happened to check on the same day. Omitting it changes
 * nothing about this specific behaviour (see the next paragraph for what
 * DOES always change now).
 *
 * **`meal` is folded into the starting position too, unconditionally, since
 * 2026-09-08 — a real, directly reported bug: because `dayStart` used to
 * depend only on the day, the SAME food (e.g. "Walnut") was the first thing
 * recommended at breakfast, lunch AND dinner on the same day for the same
 * person, every time — the exact "too many of the same snack" complaint.**
 * Unlike `personalKey`, this is NOT behind a default-off parameter: it
 * changes `dayStart` for every caller, including ones that pass no
 * `personalKey`, because the bug itself had nothing to do with
 * personalization — it hit anyone seeing extras more than once a day. No
 * existing guarantee depends on the OLD specific day-to-food mapping (every
 * test here checks properties — variety across days, no repeats, safe
 * grams — never one exact food on one exact day), so this is safe to change
 * unconditionally.
 */
export function suggestExtras(
  remainingKcal: number,
  dayKey: string,
  meal: NamedMeal,
  conditions: Condition[] = [],
  personalKey = "",
  weekCounts: Map<string, number> = new Map(),
  snack?: SnackTime,
  excludeIds: ReadonlySet<string> = new Set(),
  usedToday: ReadonlyMap<string, number> = new Map(),
  /** Foods the patient's dietitian left out (PracticeRules.avoid). A hard rule: no fallback brings them back. */
  leftOut: ReadonlySet<string> = new Set(),
  /** Foods on THIS meal's own plate: a PLATE_EXTRAS food there is not offered again as an extra. */
  plateIds: ReadonlySet<string> = new Set(),
): ExtraSuggestionSet | null {
  // Dinner is the last chance of the day (there is no snack after it), so a
  // smaller gap still gets a card there instead of leaving the day short
  // (2026-10-08).
  const minGap = meal === "dinner" && !snack ? LAST_MEAL_MIN_GAP_KCAL : MIN_GAP_KCAL;
  if (!remainingKcal || remainingKcal < minGap) return null;
  const capProtein = conditions.includes("kidney_disease");
  const nutLeft = NUT_DAILY_MAX_G - nutGrams(usedToday);
  // A snack leaves out the foods already on that meal's extras card, so the
  // person is not handed walnuts twice in one morning. If that would leave
  // fewer than 2 foods, the full list is used instead.
  const allowed = EXTRA_CANDIDATES[meal].filter((c) => !leftOut.has(c.id) && !plateIds.has(c.id));
  const excluded = allowed.filter((c) => !excludeIds.has(c.id));
  const source = excluded.length >= 2 ? excluded : allowed;
  const pool = source
    .filter((candidate) => !EXCLUDED_FROM_EXTRAS.has(candidate.id))
    // A food with a weekly limit already reached is left out (weeklyLimit).
    .filter((candidate) => !candidate.weeklyLimit || (weekCounts.get(candidate.id) ?? 0) < candidate.weeklyLimit)
    .map((candidate) => ({ candidate, food: getFood(candidate.id) }))
    .filter((p): p is { candidate: ExtraCandidate; food: Food } => p.food != null)
    .map((p) => ({ candidate: guardedCandidate(p.candidate, p.food, capProtein), food: p.food }))
    // What today still allows of each food, and of nuts together (NUT_GROUP).
    .map((p) => ({ candidate: dailyCapped(p.candidate, usedToday, nutLeft), food: p.food }))
    .filter((p): p is { candidate: ExtraCandidate; food: Food } => p.candidate != null);
  if (pool.length === 0) return null;

  // At most 2 variants (fewer only if the pool itself is smaller). Which
  // food(s) lead rotates by day (dayNumber(dayKey) picks the starting
  // index), salted per-person the same way planForDay's `pos` is, AND
  // per-meal (hash(meal), unconditional — see this function's own doc for
  // the real bug this fixes: breakfast/lunch/dinner used to all start from
  // the same food on the same day).
  const n = pool.length;
  const salt = (personalKey ? hash(personalKey) : 0) + hash(snack ? `${meal}#${snack}` : meal);
  const dayStart = (((dayNumber(dayKey) + salt) % n) + n) % n;
  const numVariants = Math.min(2, n);
  const first = buildVariant(pool, dayStart, remainingKcal, nutLeft);
  const variants: ExtraVariant[] = [first];

  if (numVariants === 2) {
    const firstIds = compositionKey(first);
    // Walk forward through starting indices (never excluding foods
    // outright — see buildVariant's own doc for why) until the resulting
    // SET genuinely differs from the first variant's, so "Try a different
    // snack" always shows a real change whenever the pool has more than 2
    // foods to draw from. Falls back to the immediate next index (today's
    // old behaviour) only if every rotation truly converges — a pool of 2,
    // or a gap so large it needs the entire pool either way.
    let second = buildVariant(pool, (dayStart + 1) % n, remainingKcal, nutLeft);
    for (let step = 2; step <= n - 1 && compositionKey(second) === firstIds; step++) {
      second = buildVariant(pool, (dayStart + step) % n, remainingKcal, nutLeft);
    }
    // A bigger gap made every starting point land on the same best pair, so
    // "Show me other snacks instead" changed nothing (founder, 2026-12-05).
    // Then build the second choice from the OTHER foods, and use it when it
    // comes about as close to the gap as the first (never more than one
    // acceptable margin further away). Otherwise the identical choice stays,
    // so the calories are never traded away for variety.
    if (compositionKey(second) === firstIds) {
      const firstSet = new Set(first.items.map((o) => o.food.id));
      const others = pool.filter((p) => !firstSet.has(p.candidate.id));
      if (others.length > 0) {
        const alt = buildVariant(others, dayStart % others.length, remainingKcal, nutLeft);
        const firstMiss = Math.abs(first.totalCalories - remainingKcal);
        const altMiss = Math.abs(alt.totalCalories - remainingKcal);
        if (altMiss <= firstMiss + acceptableDiff(remainingKcal)) second = alt;
      }
    }
    variants.push(second);
  }
  return snack ? { meal, snack, variants } : { meal, variants };
}

/** The set of food ids in a variant, order-independent, for a same/different check. */
function compositionKey(variant: ExtraVariant): string {
  return variant.items.map((o) => o.food.id).sort().join(",");
}

/* ------------------------------------------------------------------------- */
/* Snack times for very high calorie targets (founder, 2026-10-08).           */
/* ------------------------------------------------------------------------- */

/**
 * The two snacks between meals. For people with diabetes who need a lot of
 * energy, three meals plus two snacks is the usual advice: it spreads the
 * sugar across the day instead of loading each meal. They only appear when
 * three meals and their extras cannot hold the person's target (see
 * `mealShareFor`), so an ordinary day is unchanged. Each snack is still 1 or 2
 * foods, from the same safe, ready-to-eat list as the extras card.
 */
export type SnackTime = "mid-morning" | "afternoon";

/**
 * Which snack follows which meal. There was a bedtime snack (2026-10-08)
 * for the rare very high targets; it was removed on 2026-12-05 (see below).
 */
export const SNACK_AFTER: Record<NamedMeal, SnackTime | null> = {
  breakfast: "mid-morning",
  lunch: "afternoon",
  // No bedtime snack (founder, 2026-12-05): nothing is eaten after dinner,
  // because late eating raises the next morning's sugar. Its share moved to
  // the meals and snacks before it (budgetShare).
  dinner: null,
};

export const SNACK_COPY: Record<SnackTime, { title: string; when: string }> = {
  "mid-morning": {
    title: "Your mid-morning snack",
    when: "Eat this at about 10am, between breakfast and lunch.",
  },
  afternoon: {
    title: "Your afternoon snack",
    when: "Eat this at about 3pm, between lunch and dinner.",
  },
};

/**
 * The most one extras card (or one snack) can safely give: its two biggest
 * foods, each at its own safe single-sitting maximum, for this person (the
 * kidney_disease cap included).
 */
export function extrasSafeCapacity(conditions: Condition[] = []): number {
  const capProtein = conditions.includes("kidney_disease");
  const kcal = EXTRA_CANDIDATES.breakfast
    .filter((c) => !EXCLUDED_FROM_EXTRAS.has(c.id) && !c.weeklyLimit)
    .map((c) => ({ c, food: getFood(c.id) }))
    .filter((p): p is { c: ExtraCandidate; food: Food } => p.food != null)
    .map((p) => sizeExtra(guardedCandidate(p.c, p.food, capProtein), p.food, 1e9).calories)
    .sort((a, b) => b - a);
  return (kcal[0] ?? 0) + (kcal[1] ?? 0);
}

/**
 * What the safe extras can give in ONE whole day, at most: every extra at its
 * own daily ceiling, with all nuts together held to NUT_DAILY_MAX_G (counted
 * at the most energy-dense nut, so this is an upper bound). Fruit with a
 * weekly limit is left out. Used by planForDay to keep plates big enough
 * that the extras can close the rest.
 */
export function extrasDaySupply(conditions: Condition[] = []): number {
  const capProtein = conditions.includes("kidney_disease");
  let other = 0;
  let nutKcalPerG = 0;
  for (const c of EXTRA_CANDIDATES.breakfast) {
    if (EXCLUDED_FROM_EXTRAS.has(c.id) || c.weeklyLimit) continue;
    const food = getFood(c.id);
    if (!food) continue;
    const sized = sizeExtra(guardedCandidate(c, food, capProtein), food, 1e9);
    if (NUT_GROUP.has(c.id)) nutKcalPerG = Math.max(nutKcalPerG, sized.calories / sized.grams);
    else other += sized.calories;
  }
  return Math.round(other + nutKcalPerG * NUT_DAILY_MAX_G);
}

/**
 * THIS meal's share of what is left of today's target. The ONE place it is
 * worked out: components/TodaysMeal.tsx (which plate) and
 * lib/useTodaysCalories.ts (the extras and snacks) both call it, so the two
 * cards can never be sized against different numbers.
 *
 * An ordinary target is split evenly across the meals left (founder,
 * 2026-08-31: "evenly split"), exactly as before. Only when an even share is
 * more than a meal and its extras can hold does the split lean on capacity:
 * each meal then also has a snack after it, and the share follows what each
 * meal, its extras and its snack can really supply.
 */
export function mealShareFor(
  dailyTarget: number,
  eatenToday: number,
  mealPattern: NamedMeal[],
  meal: NamedMeal,
  conditions: Condition[] = [],
  /** What was eaten at THIS meal so far (part of eatenToday). */
  eatenThisMeal = 0,
): number {
  const byBudget = budgetShare(dailyTarget, eatenToday, mealPattern, meal, conditions);
  // A bigger earlier meal never makes this one smaller (co-founder dietitian,
  // 2026-10-23: do not cut the next meal to make up for a big one; it can
  // drop the sugar too low on insulin or glibenclamide-type tablets). The
  // floor is this meal's share on a day that went to plan, less what has
  // already been eaten at this meal. A smaller earlier meal is still made up
  // (byBudget is then the bigger), and a day that goes to plan is unchanged.
  const floor = plannedMealShare(dailyTarget, mealPattern, meal, conditions) - eatenThisMeal;
  return Math.max(byBudget, Math.round(floor), 0);
}

/**
 * This meal's share on a day that goes exactly to plan: each meal before it
 * eaten at its own share. Same split as mealShareFor, so a normal day agrees.
 */
export function plannedMealShare(
  dailyTarget: number,
  mealPattern: NamedMeal[],
  meal: NamedMeal,
  conditions: Condition[] = [],
): number {
  const order: NamedMeal[] = ["breakfast", "lunch", "dinner"];
  const idx = order.indexOf(meal);
  let eaten = 0;
  for (const m of order) {
    if (order.indexOf(m) >= idx) break;
    if (!mealPattern.includes(m)) continue;
    eaten += budgetShare(dailyTarget, eaten, mealPattern, m, conditions);
  }
  return budgetShare(dailyTarget, eaten, mealPattern, meal, conditions);
}

/** This meal's share of what is left of the target, by the budget alone. */
function budgetShare(
  dailyTarget: number,
  eatenToday: number,
  mealPattern: NamedMeal[],
  meal: NamedMeal,
  conditions: Condition[],
): number {
  const order: NamedMeal[] = ["breakfast", "lunch", "dinner"];
  const idx = order.indexOf(meal);
  const left = mealPattern.filter((m) => order.indexOf(m) >= idx);
  const remaining = left.length > 0 ? left : [meal];
  const budget = Math.max(0, dailyTarget - eatenToday);
  const cap = extrasSafeCapacity(conditions);
  const even = budget / remaining.length;
  if (remaining.every((m) => even <= MEAL_MAX_CALORIES[m] + cap)) {
    return remainingMealCalorieTarget(dailyTarget, eatenToday, mealPattern, meal);
  }
  const weights: Partial<Record<NamedMeal, number>> = {};
  for (const m of remaining) {
    // Its extras card, plus a snack after it when that meal has one (dinner has none).
    weights[m] = MEAL_MAX_CALORIES[m] + cap * (SNACK_AFTER[m] ? 2 : 1);
  }
  return remainingMealCalorieTarget(dailyTarget, eatenToday, mealPattern, meal, weights);
}

/**
 * What is still planned for the rest of today: this meal's share (less what
 * was eaten at it) plus each later meal's planned share. Equal to the target
 * minus what was eaten on a day that went to plan; bigger after a big meal,
 * because later meals keep their normal size.
 */
export function stillPlannedToday(
  dailyTarget: number,
  eatenToday: number,
  mealPattern: NamedMeal[],
  meal: NamedMeal,
  conditions: Condition[] = [],
  eatenThisMeal = 0,
): number {
  const order: NamedMeal[] = ["breakfast", "lunch", "dinner"];
  const idx = order.indexOf(meal);
  let total = mealShareFor(dailyTarget, eatenToday, mealPattern, meal, conditions, eatenThisMeal);
  let eaten = eatenToday + total;
  for (const m of order) {
    if (order.indexOf(m) <= idx || !mealPattern.includes(m)) continue;
    const share = mealShareFor(dailyTarget, eaten, mealPattern, m, conditions);
    total += share;
    eaten += share;
  }
  return Math.round(total);
}

/**
 * The snack after this meal, when the meal's extras card cannot close its
 * share on its own. `extras` is that meal's card: the snack is sized for what
 * its first choice leaves, and leaves out the foods already on it.
 */
export function suggestSnack(
  meal: NamedMeal,
  extrasGap: number,
  extras: ExtraSuggestionSet | null,
  dayKey: string,
  conditions: Condition[] = [],
  personalKey = "",
  weekCounts: Map<string, number> = new Map(),
  usedToday: ReadonlyMap<string, number> = new Map(),
  /** Foods the patient's dietitian left out (PracticeRules.avoid). */
  alsoExclude: ReadonlySet<string> = new Set(),
  /** Foods on this meal's own plate (see suggestExtras). */
  plateIds: ReadonlySet<string> = new Set(),
): ExtraSuggestionSet | null {
  const snack = SNACK_AFTER[meal];
  if (!snack) return null;
  const covered = extras ? extras.variants[0].totalCalories : 0;
  const left = extrasGap - covered;
  if (left < MIN_GAP_KCAL) return null;
  const onCard = new Set(extras ? extras.variants.flatMap((v) => v.items.map((o) => o.food.id)) : []);
  // Never a food that is on the meal's extras card (founder, 2026-10-11).
  // The snack is only about 3 hours after the extras, and each food's safe
  // amount is for one sitting, so the same walnuts twice in an evening is
  // double the safe amount; it also reads as a glitch. If the other foods
  // cannot reach the number, the snack gives the closest it safely can and
  // the day ends a little short. This replaced the 2026-10-08 fallback that
  // reused the card's foods to meet the target first.
  // What is on the meal's card counts as eaten today (the most of each food
  // any variant offers), so the snack never takes the day past a daily cap.
  const used = new Map(usedToday);
  if (extras) {
    const most = new Map<string, number>();
    for (const v of extras.variants) for (const o of v.items) most.set(o.food.id, Math.max(most.get(o.food.id) ?? 0, o.grams));
    for (const [id, g] of most) used.set(id, (used.get(id) ?? 0) + g);
  }
  // Her left-out foods never come back as the snack either.
  return suggestExtras(left, dayKey, meal, conditions, personalKey, weekCounts, snack, onCard, used, alsoExclude, plateIds);
}
