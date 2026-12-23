/**
 * The weekly goal (founder, 2026-12-23): save 3 meals in the first week, then
 * 5, then 7, then 10 every week. A missed goal stays the same the next week;
 * it never drops and nothing is "lost". Worked out from the saved meals
 * themselves, so there is nothing to store and every phone agrees.
 *
 * A meal is one meal-time on one day: a snack saved beside lunch, or lunch
 * saved in two parts, is still one lunch.
 * Pure. Test: npx tsx scripts/weekly-goal-test.ts
 */
export const GOAL_STEPS = [3, 5, 7, 10] as const;

export interface SavedMeal {
  /** Nigerian calendar day, YYYY-MM-DD. */
  day: string;
  meal: string;
}

export interface WeeklyGoal {
  goal: number;
  count: number;
  reached: boolean;
  /** The goal that follows once this one is reached. */
  next: number;
  /** Days with a saved meal this calendar month: what the doctor's report holds. */
  daysThisMonth: number;
}

/** Monday of the week a day falls in. */
export function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function weeklyGoal(meals: SavedMeal[], today: string): WeeklyGoal {
  const perWeek = new Map<string, Set<string>>();
  const monthDays = new Set<string>();
  for (const m of meals) {
    const w = mondayOf(m.day);
    if (!perWeek.has(w)) perWeek.set(w, new Set());
    perWeek.get(w)!.add(`${m.day}:${m.meal}`);
    if (m.day.slice(0, 7) === today.slice(0, 7)) monthDays.add(m.day);
  }
  const thisWeek = mondayOf(today);
  let level = 0;
  for (const w of [...perWeek.keys()].sort()) {
    if (w >= thisWeek) break;
    if (perWeek.get(w)!.size >= GOAL_STEPS[level] && level < GOAL_STEPS.length - 1) level += 1;
  }
  const count = perWeek.get(thisWeek)?.size ?? 0;
  const goal = GOAL_STEPS[level];
  return {
    goal,
    count,
    reached: count >= goal,
    next: GOAL_STEPS[Math.min(level + 1, GOAL_STEPS.length - 1)],
    daysThisMonth: monthDays.size,
  };
}
