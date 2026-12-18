/**
 * The /admin numbers for "Choose this meal" and Planned meals (2026-12-18).
 * Pure, so `npx tsx scripts/planned-stats-test.ts` proves every count.
 *
 * A chosen meal counts as EATEN when the same person saved a meal on the same
 * Nigerian day that was for that meal (its meal slot), or that holds at least
 * half of the chosen plate's foods (a meal saved at a different time of day).
 * A meal of only extras never counts.
 */
import { localDayKey, type NamedMeal } from "./mealtime";

export type PlannedRow = { user_id: string; day: string; meal: string; food_ids: string[] | null };
export type CheckRow = { user_id: string; checked_at: string; meal?: string | null; food_ids: string[] | null };

export interface PlannedStats {
  people: number;
  chosen: number;
  byMeal: Record<NamedMeal, number>;
  eaten: number;
  /** Person-days with all three meals chosen. */
  wholeDays: number;
}

export function plannedStats(planned: PlannedRow[], checks: CheckRow[], isExtra: (id: string) => boolean = () => false): PlannedStats {
  const byMeal: Record<NamedMeal, number> = { breakfast: 0, lunch: 0, dinner: 0 };
  const people = new Set<string>();
  const perDay = new Map<string, number>();
  for (const p of planned) {
    people.add(p.user_id);
    if (p.meal === "breakfast" || p.meal === "lunch" || p.meal === "dinner") byMeal[p.meal]++;
    const k = `${p.user_id}|${p.day}`;
    perDay.set(k, (perDay.get(k) ?? 0) + 1);
  }
  // Saved meals by person and day, real foods only.
  const saved = new Map<string, CheckRow[]>();
  for (const c of checks) {
    const ids = (c.food_ids ?? []).filter((id) => !isExtra(id));
    if ((c.food_ids ?? []).length > 0 && ids.length === 0) continue;
    const k = `${c.user_id}|${localDayKey(new Date(c.checked_at))}`;
    const list = saved.get(k) ?? [];
    list.push(c);
    saved.set(k, list);
  }
  let eaten = 0;
  for (const p of planned) {
    const list = saved.get(`${p.user_id}|${p.day}`) ?? [];
    const plate = new Set(p.food_ids ?? []);
    const hit = list.some((c) => {
      if (c.meal && c.meal === p.meal) return true;
      if (plate.size === 0) return false;
      const overlap = (c.food_ids ?? []).filter((id) => plate.has(id)).length;
      return overlap * 2 >= plate.size;
    });
    if (hit) eaten++;
  }
  let wholeDays = 0;
  for (const n of perDay.values()) if (n >= 3) wholeDays++;
  return { people: people.size, chosen: planned.length, byMeal, eaten, wholeDays };
}
