"use client";

import { useEffect, useState } from "react";
import { ClipboardList, ThumbsUp, UtensilsCrossed } from "lucide-react";
import { INTAKE_CHANGED, savedMealDays } from "@/lib/history";
import { localDayKey } from "@/lib/mealtime";
import { useSugarTargets } from "@/lib/sugarTargetsStore";
import { percentDone, weeklyGoal, type WeeklyGoal as Goal } from "@/lib/weeklyGoal";

const meals = (n: number) => `${n} ${n === 1 ? "meal" : "meals"}`;

/**
 * This week's goal (founder, 2026-12-23): 3 saved meals, then 5, 7 and 10,
 * week by week (lib/weeklyGoal.ts). No streak to lose, and the reward is a
 * real one: how many days of meals the doctor's report now holds.
 *
 * All green, and mounted twice on Today (founder, 2026-12-23): `top` shows once
 * the sugar-target questions are saved OR skipped, so either moves this card to
 * the top of the page; until then the `below` one shows. Never both.
 */
export default function WeeklyGoal({ place }: { place: "top" | "below" }) {
  const { targets, ready, asked } = useSugarTargets();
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
  if (!g || !ready || (place === "top") !== (!!targets || asked)) return null;
  const Icon = g.reached ? ThumbsUp : UtensilsCrossed;
  return (
    <section
      id="weekly-goal"
      aria-label="This week's goal"
      className="verdict-pop scroll-mt-24 rounded-3xl bg-gradient-to-br from-[#2f8a42] to-[#256f35] p-4 text-white shadow-[0_16px_38px_-22px_rgba(37,111,53,0.9)]"
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${g.reached ? "green-burst bg-white text-leaf-deep" : "bg-white/20"}`}>
          <Icon className="h-5 w-5" strokeWidth={2.3} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">
            {g.reached ? `Well done! You saved ${meals(g.count)} this week.` : `This Week's Goal: Save ${g.goal} Meals`}
          </p>
          <p className="text-xs">
            {g.reached ? `Next week's goal: save ${meals(g.next)}.` : `You have saved ${g.count} of ${g.goal}.`}
          </p>
        </div>
        <p className="shrink-0 text-right leading-tight">
          <span className="block font-display text-xl font-bold">{percentDone(g.count, g.goal)}</span>
          <span className="block text-[11px] font-semibold">complete</span>
        </p>
      </div>
      <div className="mt-3 flex gap-1" aria-hidden>
        {Array.from({ length: g.goal }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < g.count ? "bg-white" : "bg-white/25"}`} />
        ))}
      </div>
      {g.daysThisMonth > 0 && (
        <p className="mt-3 flex items-center gap-2 border-t border-white/25 pt-3 text-xs font-semibold">
          <ClipboardList className="h-4 w-4 shrink-0" aria-hidden />
          Your doctor&apos;s report now has {g.daysThisMonth} {g.daysThisMonth === 1 ? "day" : "days"} of meals.
        </p>
      )}
    </section>
  );
}
