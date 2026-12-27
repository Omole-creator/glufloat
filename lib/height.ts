import type { Sex } from "./tdee";

/**
 * Height in My details (founder, 2026-12-27): one box that takes cm or feet,
 * and "I don't know my height" with a close guess to start from. Pure.
 * Test: npx tsx scripts/height-test.ts
 */
export const HEIGHT_HINT = "165 or 5'5";
/** Below this it is a typing slip ("57" for 5'7), not an adult's height. */
const MIN_CM = 100;
const MAX_CM = 250;

const feetToCm = (feet: number, inches: number) => Math.round((feet * 12 + inches) * 2.54);

/**
 * What they typed, in cm, or null while it is not a height yet. "5.7" is read
 * as 5 foot 7, because that is how most people here write it; "1.65" is metres.
 */
export function parseHeight(text: string): number | null {
  const t = text
    .toLowerCase()
    .replace(/[‘’′`´]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/,/g, ".")
    .replace(/\s+/g, " ")
    .trim();
  const fit = (cm: number) => (cm >= MIN_CM && cm <= MAX_CM ? cm : null);

  const cm = t.match(/^(\d{3}(?:\.\d+)?) ?(?:cm)?$/);
  if (cm) return fit(Math.round(Number(cm[1])));
  const m = t.match(/^([12]\.\d{1,2}) ?(?:m|metres?|meters?)?$/);
  if (m) return fit(Math.round(Number(m[1]) * 100));
  const ft = t.match(/^([3-8]) ?(?:'|ft\.?|feet|foot|\.|-| ) ?(?:(\d{1,2})(?: ?(?:"|''|in|ins|inch|inches)\.?)?)?$/);
  if (!ft) return null;
  const inches = Number(ft[2] ?? 0);
  return inches > 11 ? null : fit(feetToCm(Number(ft[1]), inches));
}

export type HeightGuess = "short" | "average" | "tall";
export const HEIGHT_GUESSES: { value: HeightGuess; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "average", label: "Average" },
  { value: "tall", label: "Tall" },
];

/**
 * Average: published figures for Nigeria (women about 156 to 158cm, men about
 * 166 to 172cm). Short and tall are 8cm either side, a house choice awaiting
 * the dietitian.
 */
export const GUESS_CM: Record<Sex, Record<HeightGuess, number>> = {
  female: { short: 150, average: 158, tall: 166 },
  male: { short: 160, average: 168, tall: 176 },
};
export const GUESS_FEET: Record<Sex, Record<HeightGuess, string>> = {
  female: { short: "4'11", average: "5'2", tall: "5'5" },
  male: { short: "5'3", average: "5'6", tall: "5'9" },
};

export const guessOf = (sex: Sex, cm: number | null): HeightGuess | null =>
  HEIGHT_GUESSES.find((g) => GUESS_CM[sex][g.value] === cm)?.value ?? null;

/** Ask for the real height again after two weeks, at most three times. */
export const ASK_AGAIN_DAYS = 14;
export const MAX_ASKS = 3;
export function askHeightAgain(estimatedAt: string | null, asks: { count: number; last: number }, now: number): boolean {
  if (!estimatedAt || asks.count >= MAX_ASKS) return false;
  return now - Math.max(Date.parse(estimatedAt), asks.last) >= ASK_AGAIN_DAYS * 86_400_000;
}
