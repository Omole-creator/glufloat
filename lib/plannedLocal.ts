import type { NamedMeal } from "./mealtime";
import type { StoredSwap } from "./mealSwapMemory";

/**
 * The phone's own copy of the meals chosen for a day (lib/plannedMeals.ts keeps
 * the account's). In its own small file so lib/dayPlan.ts can ask what was
 * chosen without loading anything that talks to the account.
 */
export type PlannedRecord = {
  meal: NamedMeal;
  plateIndex: number;
  /** The foods as chosen, with any "Change" already in them. */
  foodIds: string[];
  swap: StoredSwap | null;
};

const LOCAL_KEY = "gf_meal_planned";
type Local = { day: string; records: PlannedRecord[] };

export function readLocal(day: string): PlannedRecord[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null") as Local | null;
    return v && v.day === day && Array.isArray(v.records) ? v.records : [];
  } catch {
    return [];
  }
}

export function writeLocal(day: string, records: PlannedRecord[]): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ day, records }));
  } catch {
    /* ignore */
  }
}
