"use client";

import { useEffect, useRef, useState } from "react";
import { Apple, Check, ChevronDown } from "lucide-react";
import { useTodaysCalories } from "@/lib/useTodaysCalories";
import { localDayKey } from "@/lib/mealtime";
import { INTAKE_CHANGED } from "@/lib/history";
import { READINGS_CHANGED } from "@/lib/glucoseLog";
import { activeMealTest } from "@/lib/mealTestLog";
import { dueAt } from "@/lib/mealResponse";
import { MEAL_WORD, SNACK_COPY, type ExtraSuggestionSet, type SnackTime } from "@/lib/nextMeal";
import ExtraSuggestionCard from "@/components/ExtraSuggestionCard";

/**
 * The green extras card, on its own, so it can sit exactly where the founder
 * wants it — directly under the blue `TodaysMeal` card (2026-08-30
 * instruction) — rather than bundled inside `DashboardSnapshot`'s tile row.
 * Renders nothing when there is no gap worth suggesting (see
 * `lib/useTodaysCalories.ts` / `suggestExtras`).
 *
 * **This used to also show a plain-text line when `shortByKcal` (a real
 * leftover once the best extras variant is already at its own capped
 * maximum) was meaningful — removed 2026-09-08, direct instruction: "the
 * honest messaging is not good for glufloat as it is meant to be automated
 * without help except they want to speak with a dietician in the premium
 * offer... do what is best to always ensure they meet the calorie intake
 * daily."** Glufloat runs automated; a human referral is what the paid
 * dietitian-chat tier is for, not a stand-in for the app's own job. The
 * real fix now lives in `lib/nextMeal.ts`'s `buildVariant()`, which keeps
 * adding more real, distinct, safely-capped food past the typical 1-2 items
 * for as long as a genuine gap remains, closing nearly every realistic
 * target automatically (measured: even a demanding 6,000kcal/day target now
 * closes within 17kcal, see `scripts/calorie-ranking-test.ts`). `shortByKcal`
 * is still computed by `useTodaysCalories` (harmless, may be useful later)
 * but is no longer read here — a genuinely unclosable gap (an extreme target
 * past what even the whole real food pool can safely supply) is left quiet
 * rather than naming a shortfall with nowhere automated to send it.
 */
// The meal whose extras were eaten today ("<day>:<meal>"), so a reload keeps
// showing the snack instead of the extras card again.
const DONE_KEY = "gf_extras_done";

const SNACK_WORD: Record<SnackTime, string> = {
  "mid-morning": "mid-morning",
  afternoon: "afternoon",
};

/**
 * ONE green card under the blue meal card, never two (founder, 2026-10-11).
 *
 * On a very high target there is both the meal's extras and a snack for
 * later (mid-morning, afternoon or bedtime). Showing both at once read as two
 * cards of the same thing. So the extras card shows first, and the moment the
 * person taps "I ate this too" it is replaced by the snack card, with a line
 * saying what it is for, and scrolled into view so it is not missed. The snack
 * shown is the one worked out at that moment (what is left after the extras),
 * held so a refresh of the numbers cannot swap it out from under them.
 */
export default function TodaysExtras({ show, mealCalories }: { show: boolean; mealCalories?: number }) {
  const { extra, snack, eatenToday } = useTodaysCalories(show);
  const [held, setHeld] = useState<ExtraSuggestionSet | null>(null);
  const [justSwitched, setJustSwitched] = useState(false);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  // Folded inside the blue meal card until they ask for it (founder,
  // 2026-12-05: the separate green card under the blue one made Today hard to
  // follow). Opens on its own once they have eaten the extras, so the snack
  // that replaces it is not hidden.
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // While a 2-hour sugar test is running, the snack waits until the 2 hours
  // are up (founder, 2026-12-05), so the test shows the meal, not the snack.
  // Counted from the meal, so a test they never record changes nothing: the
  // wait simply ends at the 2-hour mark.
  const [waitUntil, setWaitUntil] = useState<Date | null>(null);
  useEffect(() => {
    if (!show) return;
    let live = true;
    const check = () =>
      activeMealTest()
        .then((a) => {
          if (!live) return;
          const until = a && a.test.started && !a.test.after ? dueAt(a.test.mealTime) : null;
          setWaitUntil(until && until.getTime() > Date.now() ? until : null);
        })
        .catch(() => live && setWaitUntil(null));
    void check();
    window.addEventListener(INTAKE_CHANGED, check);
    window.addEventListener(READINGS_CHANGED, check);
    const id = setInterval(check, 60_000);
    return () => {
      live = false;
      window.removeEventListener(INTAKE_CHANGED, check);
      window.removeEventListener(READINGS_CHANGED, check);
      clearInterval(id);
    };
  }, [show]);

  useEffect(() => {
    try {
      setDoneKey(localStorage.getItem(DONE_KEY));
    } catch {
      /* storage blocked: start from the extras card */
    }
  }, []);

  useEffect(() => {
    if (justSwitched) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [justSwitched]);

  const meal = extra?.meal ?? snack?.meal ?? null;
  const key = meal ? `${localDayKey()}:${meal}` : null;
  const extrasEaten = !!key && doneKey === key;

  const onExtrasEaten = () => {
    if (!key) return;
    try {
      localStorage.setItem(DONE_KEY, key);
    } catch {
      /* the snack still shows for this visit */
    }
    setHeld(snack);
    setDoneKey(key);
    setJustSwitched(true);
    setOpen(true);
  };

  const snackToShow = held ?? snack;
  const showExtras = !extrasEaten && !!extra;
  const set = showExtras ? extra : snackToShow;
  if (!set) return null;

  // "Too", "on top of": nobody may read the extras as the meal OR these
  // (founder, 2026-12-05).
  // Founder's words (2026-12-05), with the meal of the moment and one or
  // more foods ("this snack" / "these snacks").
  const many = (set.variants[0]?.items.length ?? 1) > 1;
  const label = set.snack
    ? `See your ${SNACK_WORD[set.snack]} snack`
    : `Add ${many ? "these snacks" : "this snack"} to your ${MEAL_WORD[set.meal]}`;
  // Breakfast and lunch snacks spread through the day (founder, 2026-12-05);
  // dinner's stay with dinner, since nothing is eaten after it.
  const sub = set.snack
    ? SNACK_COPY[set.snack].when
    : set.meal === "dinner"
      ? `Enjoy ${many ? "these snacks" : "this snack"} with your ${MEAL_WORD[set.meal]}`
      : "Eat any time before your next meal";

  return (
    <div className="mt-4 border-t border-white/15 pt-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="todays-extras-panel"
        className="flex w-full items-center gap-3 rounded-2xl bg-white/[0.08] p-3 text-left ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/[0.14]"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-leaf text-white shadow-[0_8px_18px_-8px_rgba(62,155,79,0.9)]">
          <Apple className="h-5 w-5" strokeWidth={2.2} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-bold leading-snug text-white">{label}</span>
          <span className="mt-0.5 block text-xs font-semibold text-white/70">{sub}</span>
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10">
          <ChevronDown
            className={`h-4.5 w-4.5 text-white transition-transform duration-300 ${open ? "rotate-180" : ""}`}
            strokeWidth={2.6}
            aria-hidden
          />
        </span>
      </button>

      <div
        id="todays-extras-panel"
        ref={panelRef}
        inert={!open}
        aria-hidden={!open}
        className={`grid scroll-mt-24 transition-[grid-template-rows,opacity] duration-300 ease-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-2 pt-3">
            {justSwitched && set.snack && (
              <p className="fade-in flex items-center gap-2 rounded-2xl bg-leaf px-4 py-3 text-sm font-semibold text-white">
                <Check className="h-4 w-4 shrink-0" strokeWidth={3} />
                Saved. Here is what to eat at {SNACK_WORD[set.snack]}.
              </p>
            )}
            {showExtras ? (
              <ExtraSuggestionCard key="extras" set={set} onLogged={onExtrasEaten} embedded mealCalories={mealCalories} waitUntil={waitUntil} />
            ) : (
              <ExtraSuggestionCard key="snack" set={set} embedded eatenToday={eatenToday} waitUntil={waitUntil} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
