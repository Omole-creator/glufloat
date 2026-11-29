import type { Food, MealItem } from "./types";
import { isSweetDrink as sweetDrink } from "./sweetDrink";

/**
 * Salt and the seasoning cube are used every day, and the limit on them is the
 * AMOUNT, not the number of days. `portionGuidance` carries that amount.
 *
 * They are yellow, so without this they fall through to `weeklyFallback` and the
 * card tells people to eat salt "About 2 times a week", which means nothing.
 *
 * This mirrors `DAILY_BUT_LIMITED` in `scripts/frequency-numbers.mjs`, which is
 * the write side. The two must always list the same ids.
 */
const DAILY_BUT_LIMITED = new Set(["salt", "seasoning-cube"]);

/**
 * Foods that may safely be eaten every day. Per dietician guidance: if a food
 * carries any form of sugar or starch, it is NOT a daily food, even when it is
 * green. So "every day" is reserved for sugar-free foods only: non-starchy
 * vegetables, green vegetable soups, plain proteins, healthy fats and
 * condiments, and plain water or unsweetened low-GI drinks. Everything else
 * (legumes, fruit, tubers, dairy, sweets, grains) is capped to a weekly count.
 */
function canBeEveryday(food: Food): boolean {
  if (DAILY_BUT_LIMITED.has(food.id)) return true;
  if (food.baseVerdict !== "green") return false;
  if (food.role === "vegetable" || food.role === "soup") return true;
  if (
    food.role === "protein" ||
    food.role === "fat" ||
    food.role === "condiment"
  ) {
    return true;
  }
  if (food.role === "drink" && food.gi === "low") return true; // water, unsweetened
  return false;
}

/**
 * Oat swallow for somebody on 2,000kcal or more (founder, 2026-11-06): their card
 * says what the blue card really serves them, one number and never a range.
 * Everybody else keeps the 3 a week stored on the food.
 */
export function withOatFrequency(food: Food, highNeed: boolean): Food {
  return highNeed && food.id === "oat-swallow" ? { ...food, frequency: "About 1 time a day." } : food;
}

/** A specific weekly answer for a food that may not be daily. Never vague. */
function weeklyFallback(food: Food): number {
  if (food.baseVerdict === "green") return 4;
  if (food.baseVerdict === "yellow") return 2;
  return 0; // once a month
}

/**
 * How often, as a number you can compare.
 *   tier 0 never | 1 only for a sugar crash | 2 once a month
 *   tier 3 weekly, `perWeek` times | 4 every day
 *
 * `scripts/frequency-numbers.mjs` writes one of five exact sentences into
 * `food.frequency`, so this normally just reads the number back out. The looser
 * branches below are the net for a food added later by hand.
 */
export function freqRank(food: Food): { tier: number; perWeek: number } {
  // A sweet drink or pure sweet food locks a meal red in verdictEngine, and
  // nothing on the plate can fix it. The frequency must never disagree.
  const isSweetDrink = sweetDrink(food);
  const isSweetFood = food.role === "sugar";

  const f = food.frequency.toLowerCase();

  if (f.startsWith("never, except") || f.includes("hypo") || f.includes("emergency")) {
    return { tier: 1, perWeek: 0 };
  }
  if (f.startsWith("never")) return { tier: 0, perWeek: 0 };
  if (f.includes("a month") || f.includes("rare") || f.includes("treat")) {
    return { tier: 2, perWeek: 0 };
  }

  if (f.includes("1 time a day")) return { tier: 3, perWeek: 7 };

  const perWeek = f.match(/(\d+)\s*times?\s*a\s*week/);
  if (perWeek) return { tier: 3, perWeek: Number(perWeek[1]) };

  if (f.includes("every day") || f.includes("daily")) {
    if (canBeEveryday(food)) return { tier: 4, perWeek: 7 };
    const n = weeklyFallback(food);
    return n === 0 ? { tier: 2, perWeek: 0 } : { tier: 3, perWeek: n };
  }

  if (isSweetDrink || isSweetFood) return { tier: 0, perWeek: 0 };

  const n = weeklyFallback(food);
  return n === 0 ? { tier: 2, perWeek: 0 } : { tier: 3, perWeek: n };
}

/** Turns the rank into the sentence the user reads. */
function say(food: Food, rank: { tier: number; perWeek: number }): string {
  const verb = food.role === "drink" ? "drink" : "eat";
  if (rank.tier === 0) return `Best not to ${verb} this at all`;
  if (rank.tier === 1) return "Only if your sugar drops too low";
  if (rank.tier === 2) return "About 1 time a month";
  if (rank.tier === 4) return `You can ${verb} this every day`;
  if (rank.perWeek === 7) return "About 1 time a day";
  if (rank.perWeek === 1) return "About 1 time a week";
  return `About ${rank.perWeek} times a week`;
}

/** A clear, countable answer for one food. */
export function plainFrequency(food: Food): string {
  return say(food, freqRank(food));
}

/** Is a stricter than b? */
function stricter(a: { tier: number; perWeek: number }, b: { tier: number; perWeek: number }) {
  return a.tier !== b.tier ? a.tier < b.tier : a.perWeek < b.perWeek;
}

/** "about 2 times a week", "every day", "about 1 time a month", "at all". */
function howOftenPhrase(rank: { tier: number; perWeek: number }): string {
  if (rank.tier === 0) return "not at all";
  if (rank.tier === 1) return "only if your sugar drops too low";
  if (rank.tier === 2) return "about 1 time a month";
  if (rank.tier === 4) return "every day";
  if (rank.perWeek === 7) return "about 1 time a day";
  if (rank.perWeek === 1) return "about 1 time a week";
  return `about ${rank.perWeek} times a week`;
}

/**
 * How often two or more foods may be had TOGETHER, as a phrase ("about 1 time
 * a month"): the strictest one decides, the same rule as a plate. Used for
 * "kunu with one date blended in" (dietitian, 2026-10-12), so the count
 * follows the date and kunu cards and can never drift from them.
 */
export function togetherFrequency(foods: Food[]): string {
  const worst = foods.reduce((w, f) => (stricter(freqRank(f), freqRank(w)) ? f : w));
  return howOftenPhrase(freqRank(worst));
}

/**
 * One answer for the whole plate: the strictest food on it decides.
 *
 * `reason` must say what the food is holding the meal back *from*, in a real
 * number. "The white rice is what holds it back" tells nobody anything; "the
 * white rice is the reason, without it you could eat the rest about 4 times a
 * week" does. We get that number by re-scoring the plate with the strictest
 * food taken off it.
 */
export function mealFrequency(
  items: MealItem[],
  stacked = false,
): { text: string; reason: string | null } | null {
  if (items.length === 0) return null;

  const worstItem = items.reduce((worst, i) =>
    stricter(freqRank(i.food), freqRank(worst.food)) ? i : worst,
  );
  const strictest = worstItem.food;
  const rank = freqRank(strictest);

  // A plate the engine turned red because foods were piled together (two
  // starches, two sugar-raising yellows, three yellows: verdictEngine.ts,
  // 2026-10-08) must not say "2 times a week" under "Better to skip". As a
  // pile it gets the red-food count, about once a month; the reason says how
  // often the meal can be eaten once only one of them stays.
  if (stacked && rank.tier >= 3) {
    return {
      text: "Eaten together like this, about 1 time a month.",
      reason: `Keep only one of them, and you can eat this meal ${howOftenPhrase(rank)}.`,
    };
  }

  const text =
    rank.tier === 1
      ? "Only eat this meal if your sugar drops too low."
      : rank.tier === 0
        ? "Best not to eat this meal at all."
        : `You can eat this meal ${howOftenPhrase(rank)}.`;

  // Nothing to blame when the whole plate is a daily plate, or when the meal is
  // one food and its own card already says the same thing.
  if (items.length === 1 || rank.tier === 4) return { text, reason: null };

  const rest = items.filter((i) => i.food.id !== strictest.id);
  if (rest.length === 0) return { text, reason: null };

  const restRank = rest
    .map((i) => freqRank(i.food))
    .reduce((worst, r) => (stricter(r, worst) ? r : worst));

  // If the rest is no better, no single food is to blame.
  if (!stricter(rank, restRank)) return { text, reason: null };

  const reason =
    rank.tier === 0
      ? `The ${strictest.name} is the reason. Nothing else on the plate can make it safe.`
      : `The ${strictest.name} is the reason. Without it, you could eat the rest ${howOftenPhrase(restRank)}.`;

  return { text, reason };
}
