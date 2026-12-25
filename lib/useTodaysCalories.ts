"use client";

import { useCallback, useEffect, useState } from "react";
import { INTAKE_CHANGED } from "@/lib/history";
import { PERSONALIZATION_CHANGED } from "@/lib/personalizationProfile";
import { DAY_PLAN_CHANGED } from "@/lib/dayPlan";
import { loadDayEnv } from "@/lib/dayPlanEnv";
import { SWAP_CHANGED } from "@/lib/mealSwapMemory";
import { SNACKS_CHANGED, snacksForDay, type TodaysSnacks } from "@/lib/daySnacks";

export interface TodaysCalories {
  target: number | null;
  remaining: number | null;
  /**
   * True after a bigger meal earlier today: the meals left keep their normal
   * size, so `remaining` is what is still PLANNED, not target minus eaten
   * (co-founder dietitian, 2026-10-23). Also true once the day is past its
   * target. The tile then says so, never an "over" number.
   */
  overPlan: boolean;
  /** Today's snacks (lib/daySnacks.ts), null until the day is planned. */
  snacks: TodaysSnacks | null;
}

/** With dinner under way and no snack left to eat, a leftover under this reads as 0. */
const DAY_END_FLOOR = 200;

const NOTHING: TodaysCalories = { target: null, remaining: null, overPlan: false, snacks: null };

/**
 * The one place "calories left today" and the day's snacks are worked out,
 * read by the calorie tile and by the Snack row, so they never disagree. Both
 * use the plates the blue card shows (planMealToday, kept plates and swaps
 * included).
 *
 * Nothing until `show` is true and sex, age, weight, height and activity are
 * all filled in. Refreshes when a meal is saved, the plates or snacks change,
 * My details is saved, and every minute.
 */
export function useTodaysCalories(show: boolean): TodaysCalories {
  const [state, setState] = useState<TodaysCalories>(NOTHING);

  const refresh = useCallback(async () => {
    if (!show) return setState(NOTHING);
    const env = await loadDayEnv(true);
    const target = env.dailyTarget;
    if (!target) return setState(NOTHING);
    const eaten = Math.round(env.rows.reduce((s, r) => s + r.calories, 0));
    const { pendingKcal, snacks } = snacksForDay(env);
    const left = Math.max(0, target - eaten);
    const overPlan = pendingKcal > left + 1 || eaten > target;
    const planned = overPlan ? pendingKcal : left;
    const over = env.clockMeal === "dinner" && planned < DAY_END_FLOOR && !snacks?.items.length;
    setState({ target, remaining: over ? 0 : Math.round(planned), overPlan, snacks });
  }, [show]);

  useEffect(() => {
    const again = () => void refresh();
    again();
    const events = [INTAKE_CHANGED, PERSONALIZATION_CHANGED, SWAP_CHANGED, DAY_PLAN_CHANGED, SNACKS_CHANGED];
    for (const e of events) window.addEventListener(e, again);
    const id = setInterval(again, 60_000);
    return () => {
      for (const e of events) window.removeEventListener(e, again);
      clearInterval(id);
    };
  }, [refresh]);

  return state;
}
