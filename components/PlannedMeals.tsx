"use client";

import { useCallback, useEffect, useState } from "react";
import { Sunrise, Sun, Moon, Check, Utensils, CalendarCheck, Wheat, Flame, Trash2 } from "lucide-react";
import FoodIcon from "./FoodIcon";
import MealDetailsSheet from "./MealDetailsSheet";
import { loadDayEnv } from "@/lib/dayPlanEnv";
import { planMealToday, mealWhen, scaledGrams, scaledKcal, DAY_PLAN_CHANGED } from "@/lib/dayPlan";
import { syncPlannedToPhone, unchoosePlanned, PLANNED_CHANGED } from "@/lib/plannedMeals";
import { mealIdeaCalories, mealIdeaCarbs, mealIdeaFoodsForBuilder, type MealIdea } from "@/lib/nextMeal";
import { INTAKE_CHANGED } from "@/lib/history";
import { SWAP_CHANGED } from "@/lib/mealSwapMemory";
import { PERSONALIZATION_CHANGED } from "@/lib/personalizationProfile";
import { logImpression, rememberSuggested } from "@/lib/mealImpressions";
import { trackUsage } from "@/lib/usage";
import { cleanFoodName } from "@/lib/foodName";
import { localDayKey, type NamedMeal } from "@/lib/mealtime";
import type { Food } from "@/lib/types";

const ICON = { breakfast: Sunrise, lunch: Sun, dinner: Moon } as const;
const LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" } as const;

type Row = { meal: NamedMeal; idea: MealIdea; calTarget: number | null };

/**
 * "Planned meals" (founder, 2026-12-18): only the meals the person chose with
 * "Choose this meal" on Today's meals, with their foods and numbers, each
 * opening on its own details screen. On a chosen meal whose time has come and
 * that is not saved yet, one green line leads to saving it with a sugar test.
 * The list is for the Nigerian day: at midnight it starts empty for the new day.
 *
 * Each plate is planned by the SAME function as the blue card
 * (lib/dayPlan.ts planMealToday), from the chosen plate kept on the account,
 * so the two can never show a different meal or a different size.
 */
export default function PlannedMeals({
  personalize,
  active,
  onGoToday,
}: {
  personalize: boolean;
  /** This tab is open: read again, so a meal chosen a moment ago is here. */
  active: boolean;
  onGoToday: () => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  /** The foods of every meal saved as eaten today. */
  const [eaten, setEaten] = useState<string[][]>([]);
  const [clock, setClock] = useState<NamedMeal>("breakfast");
  const [dayKey, setDayKey] = useState("");
  const [details, setDetails] = useState<{ meal: NamedMeal; foods: Food[] } | null>(null);
  // "Remove" asks once before taking a meal off the plan.
  const [removing, setRemoving] = useState<NamedMeal | null>(null);
  const remove = (m: NamedMeal) => {
    setRemoving(null);
    setRows((list) => (list ? list.filter((r) => r.meal !== m) : list));
    void unchoosePlanned(dayKey, m);
  };

  const load = useCallback(async () => {
    const dk = localDayKey();
    const planned = await syncPlannedToPhone(dk);
    const env = await loadDayEnv(personalize);
    setDayKey(dk);
    setClock(env.clockMeal);
    setEaten(env.rows.map((r) => r.foodIds));
    setRows(
      planned.map((r) => {
        // The plate they chose, with its own swap, even if Today's meals is
        // now showing another one ("Try another meal" only browses).
        const pm = planMealToday(env, r.meal, 0, r);
        return { meal: r.meal, idea: pm.idea, calTarget: pm.calTarget };
      }),
    );
  }, [personalize]);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  useEffect(() => {
    const again = () => void load();
    for (const e of [PLANNED_CHANGED, INTAKE_CHANGED, SWAP_CHANGED, DAY_PLAN_CHANGED, PERSONALIZATION_CHANGED]) {
      window.addEventListener(e, again);
    }
    // The new day at midnight, and a meal's time coming round.
    const id = setInterval(again, 60_000);
    void load();
    return () => {
      for (const e of [PLANNED_CHANGED, INTAKE_CHANGED, SWAP_CHANGED, DAY_PLAN_CHANGED, PERSONALIZATION_CHANGED]) {
        window.removeEventListener(e, again);
      }
      clearInterval(id);
    };
  }, [load]);

  const open = (r: Row, eatingNow: boolean) => {
    void trackUsage(eatingNow ? "eating_now_tap" : "check_this_meal");
    const plate = { meal: r.meal, dayKey, plateIndex: r.idea.index, foodIds: r.idea.foods.map((f) => f.id), calorieTarget: r.calTarget };
    logImpression(plate, "details");
    rememberSuggested(plate, scaledGrams(r.idea), scaledKcal(r.idea));
    setDetails({ meal: r.meal, foods: mealIdeaFoodsForBuilder(r.idea) });
  };

  return (
    <section aria-label="Planned meals" className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_10px_22px_-12px_rgba(27,95,170,0.9)]">
          <CalendarCheck className="h-5 w-5" strokeWidth={2.2} aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-2xl font-bold leading-tight text-ink">My Planned Meals Today</h2>
          <p className="text-sm text-ink-soft">The meals you chose for today.</p>
        </div>
      </div>

      {rows !== null && rows.length === 0 && (
        <div className="rounded-[28px] bg-white px-6 py-9 text-center shadow-[0_18px_40px_-26px_rgba(12,42,71,0.45)] ring-1 ring-line">
          <p className="mx-auto max-w-xs text-base leading-relaxed text-ink">
            Breakfast, lunch and dinner chosen daily will appear here.
          </p>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink-soft">
            Tap &quot;Choose this meal&quot; on Today&apos;s meals.
          </p>
          <button
            type="button"
            onClick={onGoToday}
            className="mt-5 rounded-full bg-leaf px-5 py-3 text-sm font-bold text-white transition-transform hover:-translate-y-0.5"
          >
            Go to Today&apos;s meals
          </button>
        </div>
      )}

      {rows?.map((r) => {
        const Icon = ICON[r.meal];
        const w = mealWhen(r.meal, clock);
        // "Saved" is for THIS plate only. It used to mean any meal saved at that
        // meal-time, so a chosen lunch could say Saved, with no way to remove it,
        // because of a different food eaten earlier (founder, 2026-12-29).
        const done = eaten.some((ids) => r.idea.foods.every((f) => ids.includes(f.id)));
        const eatNow = w === "now" && !done;
        return (
          <article
            key={r.meal}
            className={`relative isolate overflow-hidden rounded-[28px] bg-gradient-to-b from-[#0d3568] via-[#134b85] to-[#1b5faa] text-white shadow-[0_24px_50px_-24px_rgba(12,42,71,0.65)] ${eatNow ? "ring-2 ring-leaf" : ""}`}
          >
            <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5 sm:px-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-inset ring-white/25">
                <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden />
              </span>
              <h3 className="min-w-0 flex-1 font-display text-lg font-bold text-white">{LABEL[r.meal]}</h3>
              <button
                type="button"
                onClick={() => setRemoving(r.meal)}
                aria-label={`Remove ${r.meal} from my planned meals`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-verdict-red text-white shadow-sm transition-transform hover:scale-105"
              >
                <Trash2 className="h-4.5 w-4.5" strokeWidth={2.2} />
              </button>
              {done ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-leaf px-2.5 py-1 text-xs font-bold text-white">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> Saved
                </span>
              ) : (
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    w === "now" ? "bg-leaf text-white" : "bg-white/15 text-white/85"
                  }`}
                >
                  {w === "now" ? "Now" : w === "later" ? "Later today" : "Earlier today"}
                </span>
              )}
            </header>
            {removing === r.meal && (
              <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/20 px-4 py-3 sm:px-5">
                <p className="basis-full text-sm font-semibold leading-relaxed text-white">
                  Remove this {r.meal} from your planned meals?
                  {done && " It stays in your report as a meal you ate."}
                </p>
                <button type="button" onClick={() => remove(r.meal)} className="rounded-full bg-verdict-red px-4 py-2 text-sm font-bold text-white">
                  Yes, remove it
                </button>
                <button type="button" onClick={() => setRemoving(null)} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-brand-deep">
                  No, keep it
                </button>
              </div>
            )}
            <ul className="divide-y divide-white/10">
              {r.idea.foods.map((f, i) => (
                <li key={f.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <FoodIcon food={f} size="sm" tone="dark" />
                  <span className="min-w-0 flex-1 text-base font-semibold text-white">{r.idea.names[i] ?? cleanFoodName(f.name)}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-5 bg-black/10 px-4 py-2.5 text-sm font-semibold text-white/85 sm:px-5">
              <span className="inline-flex items-center gap-1.5">
                <Wheat className="h-4 w-4 text-white/55" aria-hidden /> {mealIdeaCarbs(r.idea)}g carbs
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-white/55" aria-hidden /> {mealIdeaCalories(r.idea)} kcal
              </span>
            </div>
            <div className="px-4 pb-4 pt-3 sm:px-5">
              {eatNow ? (
                <button
                  type="button"
                  onClick={() => open(r, true)}
                  className="cta-pulse flex w-full items-center justify-center gap-2 rounded-2xl bg-leaf px-4 py-3.5 text-base font-bold text-white"
                >
                  <Utensils className="h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
                  Eating now? Save it and test your sugar.
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => open(r, false)}
                  aria-label={`View details of your ${r.meal}`}
                  className="w-full rounded-2xl bg-leaf px-4 py-3 text-base font-bold text-white shadow-[0_10px_22px_-12px_rgba(62,155,79,0.9)] transition-transform hover:-translate-y-0.5"
                >
                  View details
                </button>
              )}
            </div>
          </article>
        );
      })}

      <MealDetailsSheet meal={details?.meal ?? "breakfast"} foods={details?.foods ?? null} onClose={() => setDetails(null)} />
    </section>
  );
}
