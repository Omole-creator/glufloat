/**
 * The /admin numbers for sugar targets and the weekly goal (founder,
 * 2026-12-23). Pure: npx tsx scripts/target-stats-test.ts
 *
 * "Inside target" uses each person's target as it is today and the app's own
 * rule (lib/sugarTargets.ts inTarget), so it counts exactly the tests that
 * would show a thumbs up.
 */
import { currentMeal, localDayKey } from "./mealtime";
import { cleanTargets, inTarget } from "./sugarTargets";
import { goalWeeks, mondayOf, type SavedMeal } from "./weeklyGoal";

export interface TargetRow { id: string; sugar_targets: unknown }
export interface TestRow {
  user_id: string;
  mgdl: number;
  context: string | null;
  taken_at: string;
  meal_check_id: number | null;
  meal_checks: { checked_at: string; started_at?: string | null } | null;
}
export interface MealRow { user_id: string; checked_at: string; meal?: string | null }

export function targetStats(
  rows: TargetRow[],
  tests: TestRow[],
  meals: MealRow[],
  skippedIds: Iterable<string>,
  inRange: (iso: string) => boolean,
  now: Date,
) {
  const targets = new Map(rows.map((r) => [r.id, cleanTargets(r.sugar_targets)] as const).filter(([, t]) => t));
  let doctor = 0;
  for (const t of targets.values()) if (t!.before.doctor || t!.after.doctor) doctor++;

  const beforeOf = new Map<number, number>();
  for (const t of tests) if (t.context === "before_meal" && t.meal_check_id !== null) beforeOf.set(t.meal_check_id, t.mgdl);
  let compared = 0;
  let inside = 0;
  const insidePeople = new Set<string>();
  for (const t of tests) {
    if (!inRange(t.taken_at)) continue;
    const kind = t.context === "before_meal" ? "before" : t.meal_checks ? "after" : null;
    if (!kind) continue;
    const start = t.meal_checks ? Date.parse(t.meal_checks.started_at ?? t.meal_checks.checked_at) : NaN;
    const hit = inTarget(t.mgdl, kind, targets.get(t.user_id) ?? null, {
      minutesAfter: kind === "after" ? Math.round((Date.parse(t.taken_at) - start) / 60000) : null,
      beforeMgdl: t.meal_check_id !== null ? beforeOf.get(t.meal_check_id) : null,
    });
    if (hit === null) continue;
    compared++;
    if (hit) {
      inside++;
      insidePeople.add(t.user_id);
    }
  }

  const byPerson = new Map<string, SavedMeal[]>();
  for (const m of meals) {
    const when = new Date(m.checked_at);
    const list = byPerson.get(m.user_id) ?? [];
    list.push({ day: localDayKey(when), meal: m.meal || currentMeal(when) });
    byPerson.set(m.user_id, list);
  }
  const thisWeek = mondayOf(localDayKey(now));
  let savingThisWeek = 0;
  let metThisWeek = 0;
  let goalsMet = 0;
  const metPeople = new Set<string>();
  for (const [uid, list] of byPerson) {
    for (const w of goalWeeks(list)) {
      if (w.week === thisWeek) {
        savingThisWeek++;
        if (w.reached) metThisWeek++;
      }
      if (w.reached && inRange(`${w.week}T12:00:00+01:00`)) {
        goalsMet++;
        metPeople.add(uid);
      }
    }
  }
  return {
    withTargets: targets.size,
    doctor,
    skipped: [...new Set(skippedIds)].filter((id) => !targets.has(id)).length,
    compared,
    inside,
    insidePeople: insidePeople.size,
    savingThisWeek,
    metThisWeek,
    goalsMet,
    metPeople: metPeople.size,
  };
}
