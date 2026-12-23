"use client";

import { useEffect, useState } from "react";
import { ClipboardList, ThumbsUp, UtensilsCrossed } from "lucide-react";
import { INTAKE_CHANGED, savedMealDays } from "@/lib/history";
import { localDayKey } from "@/lib/mealtime";
import { weeklyGoal, type WeeklyGoal as Goal } from "@/lib/weeklyGoal";

const meals = (n: number) => `${n} ${n === 1 ? "meal" : "meals"}`;

/**
 * This week's goal (founder, 2026-12-23): 3 saved meals, then 5, 7 and 10,
 * week by week (lib/weeklyGoal.ts). No streak to lose, and the reward is a
 * real one: how many days of meals the doctor's report now holds.
 */
export default function WeeklyGoal() {
  const [g, setG] = useState<Goal | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      void savedMealDays().then((rows) => {
        if (live && rows) setG(weeklyGoal(rows, localDayKey()));
      });
    load();
    window.addEventListener(INTAKE_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(INTAKE_CHANGED, load);
    };
  }, []);
  if (!g) return null;
  const Icon = g.reached ? ThumbsUp : UtensilsCrossed;
  return (
    <section aria-label="This week's goal" className="rounded-3xl bg-white p-4 shadow-[0_10px_34px_-18px_rgba(12,42,71,0.3)] ring-1 ring-ink/[0.05]">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${g.reached ? "green-burst bg-leaf text-white" : "bg-brand/10 text-brand"}`}>
          <Icon className="h-5 w-5" strokeWidth={2.3} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">
            {g.reached ? `Well done! You saved ${meals(g.count)} this week.` : `This week's goal: save ${meals(g.goal)}`}
          </p>
          <p className="text-xs text-ink-soft">
            {g.reached ? `Next week's goal: save ${meals(g.next)}.` : `You have saved ${g.count} of ${g.goal}.`}
          </p>
        </div>
      </div>
      <div className="mt-3 flex gap-1" aria-hidden>
        {Array.from({ length: g.goal }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < g.count ? "bg-leaf" : "bg-mist"}`} />
        ))}
      </div>
      {g.daysThisMonth > 0 && (
        <p className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-xs font-semibold text-ink">
          <ClipboardList className="h-4 w-4 shrink-0 text-brand" aria-hidden />
          Your doctor&apos;s report now has {g.daysThisMonth} {g.daysThisMonth === 1 ? "day" : "days"} of meals.
        </p>
      )}
    </section>
  );
}
