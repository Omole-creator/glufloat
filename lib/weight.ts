import { MAX_ASKS, ASK_AGAIN_DAYS, askHeightAgain } from "./height";

/**
 * "I don't know my weight" in My details (founder, 2026-12-28), the same idea
 * as the height estimate (lib/height.ts): pick the picture that looks most like
 * you. The weight is the BMI formula turned round, for the height given:
 * weight = BMI x height in metres x height in metres. Pure.
 * Test: npx tsx scripts/weight-test.ts
 */
export type WeightGuess = "slim" | "average" | "big" | "very_big";
export const WEIGHT_GUESSES: { value: WeightGuess; label: string }[] = [
  { value: "slim", label: "Slim" },
  { value: "average", label: "Average" },
  { value: "big", label: "Big" },
  { value: "very_big", label: "Very big" },
];

/** The BMI each picture stands for: a house choice awaiting the dietitian. */
export const GUESS_BMI: Record<WeightGuess, number> = { slim: 21, average: 25, big: 30, very_big: 36 };

export const MIN_KG = 20;
export const MAX_KG = 300;

export function guessKg(heightCm: number, guess: WeightGuess): number {
  const m = heightCm / 100;
  return Math.min(MAX_KG, Math.max(MIN_KG, Math.round(GUESS_BMI[guess] * m * m)));
}

export const weightGuessOf = (heightCm: number | null, kg: number | null): WeightGuess | null =>
  heightCm == null ? null : (WEIGHT_GUESSES.find((g) => guessKg(heightCm, g.value) === kg)?.value ?? null);

/** Ask for the real weight again after two weeks, at most three times, like height. */
export const askWeightAgain = askHeightAgain;
export { ASK_AGAIN_DAYS, MAX_ASKS };
