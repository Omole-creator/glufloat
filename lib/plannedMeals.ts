"use client";

/**
 * The meals a person CHOSE for a day ("Choose this meal" on the blue card),
 * shown in the "Planned meals" tab. Kept on the account (planned_meals,
 * supabase/planned-meals-schema.sql #47), so every phone shows the same plan.
 * A copy is kept on the phone too: it is what is used when the account cannot
 * be reached, or before the SQL has been run.
 *
 * The day is the Nigerian day (localDayKey): at midnight the list starts
 * empty for the new day, by itself.
 *
 * Choosing never records a meal as eaten. Only "I ate this meal" does that.
 */
import { createClient } from "@/lib/supabase/client";
import { currentUser } from "@/lib/authUser";
import { forget, shared } from "@/lib/readCache";
import { restoreSwap, type StoredSwap } from "./mealSwapMemory";
import { writeShown } from "./mealRotationMemory";
import type { NamedMeal } from "./mealtime";

export type PlannedRecord = {
  meal: NamedMeal;
  plateIndex: number;
  foodIds: string[];
  swap: StoredSwap | null;
};

export const PLANNED_CHANGED = "gf-planned-changed";
const PLANNED = "planned:";
const LOCAL_KEY = "gf_meal_planned";
const MEALS: NamedMeal[] = ["breakfast", "lunch", "dinner"];

type Local = { day: string; records: PlannedRecord[] };

function readLocal(day: string): PlannedRecord[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null") as Local | null;
    return v && v.day === day && Array.isArray(v.records) ? v.records : [];
  } catch {
    return [];
  }
}

function writeLocal(day: string, records: PlannedRecord[]): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ day, records }));
  } catch {
    /* ignore */
  }
}

function isMeal(v: unknown): v is NamedMeal {
  return v === "breakfast" || v === "lunch" || v === "dinner";
}

async function readFresh(day: string): Promise<PlannedRecord[]> {
  try {
    const user = await currentUser();
    if (!user) return readLocal(day);
    const { data, error } = await createClient()
      .from("planned_meals")
      .select("meal,plate_index,food_ids,swap")
      .eq("user_id", user.id)
      .eq("day", day);
    if (error) return readLocal(day);
    const records: PlannedRecord[] = (data ?? [])
      .filter((r) => isMeal(r.meal))
      .map((r) => ({
        meal: r.meal as NamedMeal,
        plateIndex: Number(r.plate_index),
        foodIds: Array.isArray(r.food_ids) ? (r.food_ids as string[]) : [],
        swap: (r.swap as StoredSwap | null) ?? null,
      }));
    writeLocal(day, records);
    return records;
  } catch {
    return readLocal(day);
  }
}

/** Today's chosen meals, in meal order. */
export async function readPlanned(day: string): Promise<PlannedRecord[]> {
  const list = await shared(`${PLANNED}${day}`, () => readFresh(day));
  return MEALS.map((m) => list.find((r) => r.meal === m)).filter((r): r is PlannedRecord => !!r);
}

/**
 * Put the account's chosen plates (and their swaps) on this phone's own
 * rotation memory, so the blue card here plans the same plates as the phone
 * they were chosen on. Called before the day is planned.
 */
export async function syncPlannedToPhone(day: string): Promise<PlannedRecord[]> {
  const list = await readPlanned(day);
  for (const r of list) {
    writeShown(r.meal, day, r.plateIndex);
    restoreSwap(r.meal, r.swap);
  }
  return list;
}

function changed(day: string) {
  forget(`${PLANNED}${day}`);
  window.dispatchEvent(new Event(PLANNED_CHANGED));
}

/** Choose a meal (or save a change to one already chosen). */
export async function choosePlanned(day: string, rec: PlannedRecord): Promise<void> {
  // The phone copy first; the page is told once the account has it, so no
  // read in between can bring back the list from before.
  writeLocal(day, [...readLocal(day).filter((r) => r.meal !== rec.meal), rec]);
  try {
    const user = await currentUser();
    if (!user) return changed(day);
    await createClient().from("planned_meals").upsert(
      {
        user_id: user.id,
        day,
        meal: rec.meal,
        plate_index: rec.plateIndex,
        food_ids: rec.foodIds,
        swap: rec.swap,
        chosen_at: new Date().toISOString(),
      },
      { onConflict: "user_id,day,meal" },
    );
  } catch {
    /* kept on the phone */
  }
  changed(day);
}

/** Take a meal off the day's plan. */
export async function unchoosePlanned(day: string, meal: NamedMeal): Promise<void> {
  writeLocal(day, readLocal(day).filter((r) => r.meal !== meal));
  try {
    const user = await currentUser();
    if (!user) return changed(day);
    await createClient().from("planned_meals").delete().eq("user_id", user.id).eq("day", day).eq("meal", meal);
  } catch {
    /* kept on the phone */
  }
  changed(day);
}
