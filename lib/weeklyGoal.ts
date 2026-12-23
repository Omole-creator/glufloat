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

/** "33.3%" for 1 of 3, "20%" for 1 of 5, never past "100%". */
export function percentDone(count: number, goal: number): string {
  return `${Math.round(Math.min(1, count / goal) * 1000) / 10}%`;
}

/** Monday of the week a day falls in. */
export function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Every week with a saved meal, oldest first: that week's goal and whether it was met (also /admin). */
export function goalWeeks(meals: SavedMeal[]): { week: string; goal: number; count: number; reached: boolean }[] {
  const perWeek = new Map<string, Set<string>>();
  for (const m of meals) {
    const w = mondayOf(m.day);
    if (!perWeek.has(w)) perWeek.set(w, new Set());
    perWeek.get(w)!.add(`${m.day}:${m.meal}`);
  }
  let level = 0;
  return [...perWeek.keys()].sort().map((week) => {
    const goal = GOAL_STEPS[level];
    const count = perWeek.get(week)!.size;
    const reached = count >= goal;
    if (reached && level < GOAL_STEPS.length - 1) level += 1;
    return { week, goal, count, reached };
  });
}

export function weeklyGoal(meals: SavedMeal[], today: string): WeeklyGoal {
  const month = today.slice(0, 7);
  const thisWeek = mondayOf(today);
  const weeks = goalWeeks(meals);
  const before = weeks.filter((w) => w.week < thisWeek);
  // Each met goal moves up one step; a missed one, or an empty week, stays.
  const level = Math.min(before.filter((w) => w.reached).length, GOAL_STEPS.length - 1);
  const goal = GOAL_STEPS[level];
  const count = weeks.find((w) => w.week === thisWeek)?.count ?? 0;
  return {
    goal,
    count,
    reached: count >= goal,
    next: GOAL_STEPS[Math.min(level + 1, GOAL_STEPS.length - 1)],
    daysThisMonth: new Set(meals.filter((m) => m.day.slice(0, 7) === month).map((m) => m.day)).size,
  };
}
