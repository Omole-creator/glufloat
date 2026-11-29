import type { Food } from "./types";

/**
 * Alcohol. Mirrors ALCOHOL in scripts/frequency-numbers.mjs; keep the two in step.
 * Local gin is a red drink with no sugar, so "sweet drink, drink water" is the
 * wrong thing to say about it.
 */
const ALCOHOL_IDS = new Set(["beer", "pito", "palm-wine", "local-gin"]);

/**
 * A sweet drink: a high-GI drink, or any red drink that is not alcohol.
 *
 * It used to be "a high-GI drink" alone. The dietitian's GI review
 * (2026-11-29) moved flavoured milk and sugarcane juice to medium, because
 * sucrose itself measures 65. They are still glasses of added sugar, so they must
 * keep the engine's sweet-drink lock, the "Never" frequency and the follow-up
 * line. The colour, not the band, carries that.
 */
export function isSweetDrink(food: Food): boolean {
  if (food.role !== "drink") return false;
  if (food.gi === "high") return true;
  return food.baseVerdict === "red" && !ALCOHOL_IDS.has(food.id);
}
