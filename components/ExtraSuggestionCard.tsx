"use client";

import { useState } from "react";
import { AlertTriangle, Apple, Clock, Droplet, Plus, Pointer, RefreshCw } from "lucide-react";
import { timeLabel } from "@/lib/mealResponse";
import FoodIcon from "@/components/FoodIcon";
import { foodPhotoFor } from "@/lib/foodPhotos";
import { extraTimingFor, extraWhen, MEAL_WORD, SNACK_COPY, type ExtraSuggestionSet, type ExtraOption } from "@/lib/nextMeal";
import type { NamedMeal } from "@/lib/mealtime";
import { saveCheck } from "@/lib/history";
import { trackUsage } from "@/lib/usage";
import { scoreMeal } from "@/lib/verdictEngine";
import { showToast } from "@/components/Toast";
import { FoodPhotoButton, MeasureChips } from "@/components/MeasurePhoto";

/** One food's row — shared between the typical set and any automatic top-up. */
function ExtraRow({ item, meal, snack, hideTiming }: { item: ExtraOption; meal: NamedMeal; snack: boolean; hideTiming?: boolean }) {
  const timing = !snack && !hideTiming ? extraTimingFor(item.food.id, meal) : null;
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        {/* The food's own photo (founder, 2026-10-10), same as its search card.
            Handed this serving's words, so a bigger serving than the card's
            usual one opens as "The usual size". A food with no photo shows
            its picture chip instead. */}
        {foodPhotoFor(item.food.id) ? (
          <FoodPhotoButton food={{ ...item.food, portionGuidance: item.instruction }} size="sm" />
        ) : (
          <FoodIcon food={item.food} tone="green" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="font-display text-base font-bold leading-snug text-ink">{item.name}</p>
            <p className="shrink-0 text-right font-display text-sm font-bold leading-tight text-leaf-deep">
              {item.carbG}g carbs
              <span className="block text-xs font-semibold text-ink-soft">{item.calories} kcal</span>
            </p>
          </div>
          {/* Above the size on purpose: the note says "keep to the size shown below". */}
          {item.food.healthNote && (
            <p className="mt-2 flex gap-1.5 rounded-lg bg-verdict-red/[0.07] px-2.5 py-1.5 text-xs leading-snug text-ink ring-1 ring-inset ring-verdict-red/15">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-verdict-red" strokeWidth={2.4} aria-hidden />
              {item.food.healthNote}
            </p>
          )}
          <p className="mt-1 text-sm leading-snug text-ink-soft">{item.instruction}</p>
          <MeasureChips text={item.instruction} forFood={item.name} className="mt-2" />
          {timing && (
            <p className="mt-2 inline-flex items-start gap-1.5 rounded-lg bg-leaf/10 px-2.5 py-1.5 text-xs font-semibold leading-snug text-leaf-deep">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
              {timing}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * A real, recordable card — not a buried sentence — for closing THIS meal's
 * own share of today's calorie gap. Deliberately GREEN, never the deep blue
 * TodaysMeal uses, so the two are never confused: blue is "the meal for
 * right now", green is "extra, on top of it". Each food gets the same real
 * direction a meal card would (its own exact instruction), not just a name
 * and a calorie count.
 *
 * `set.variants` holds 2 real, independently-complete ways to close this
 * meal's gap. Each item is a DIFFERENT real food, sized to a whole,
 * countable amount — never the same food repeated ("× 2 ... this size, 2
 * times today" was confusing and reversed on direct instruction). "Try a
 * different snack" swaps the WHOLE variant, never one item within it.
 * "I ate this too" logs every item in the currently-shown variant, together,
 * as one entry.
 *
 * **A variant is usually 1-2 items (`variant.coreCount`), but can hold more**
 * (2026-09-08: automated calorie closure, direct instruction — "do what is
 * best to always ensure they meet the calorie intake daily", no dietitian
 * referral). Past `coreCount`, `lib/nextMeal.ts`'s `buildVariant()` keeps
 * adding more real, distinct, safely-capped food only because the typical
 * set alone could not reach the day's real need — rare in practice (most
 * gaps still close within 1-2 items, unchanged). Items beyond `coreCount`
 * render under a small "to fully meet today's number" divider, so a bigger
 * day still reads as "your usual pick, plus a little more" rather than one
 * undifferentiated pile.
 *
 * **Stays loggable after a tap — it never disables itself** (the app must
 * always meet a person's real calorie need, never cap it — lib/tdee.ts). If
 * the day's numbers genuinely call for it again later (real intake moved
 * the gap), the card simply appears again; nothing here silently blocks a
 * second, real log.
 */
export default function ExtraSuggestionCard({
  set,
  onLogged,
  embedded = false,
  mealCalories,
  eatenToday,
  waitUntil,
}: {
  set: ExtraSuggestionSet;
  /** Inside the blue meal card (TodaysExtras, 2026-12-05): EmbeddedExtras below. */
  embedded?: boolean;
  /** The blue card's own kcal, for the "meal + these = all" line (embedded only). */
  mealCalories?: number;
  /** Calories logged today, for a snack card's "eaten today + this snack" line. */
  eatenToday?: number | null;
  /** A 2-hour sugar test is running until then: the snack waits. */
  waitUntil?: Date | null;
  /** Called after "I ate this too" saves (TodaysExtras then shows the snack). */
  onLogged?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const variant = set.variants[index % set.variants.length];
  // When every food shares the same "eat this before your meal" line, say it
  // once under the heading instead of under each food (2026-10-25: the same
  // sentence twice made the card look busy).
  const timings = set.snack ? [] : variant.items.map((o) => extraTimingFor(o.food.id, set.meal));
  const sharedTiming =
    timings.length > 1 && timings[0] && timings.every((t) => t === timings[0]) ? timings[0] : null;

  const tryAnother = () => {
    setIndex((i) => (i + 1) % set.variants.length);
  };

  const logEaten = () => {
    const allFoods = variant.items.map((o) => o.food);
    const label = allFoods.map((f) => f.name).join(", ");
    // Computed fresh through the real engine rather than assumed — every
    // combination this pool can produce scores green today
    // (scripts/calorie-ranking-test.ts checks this), but the record should
    // never silently hardcode a verdict it did not actually check.
    const { verdict } = scoreMeal(allFoods.map((food) => ({ food, portion: "normal" as const })));
    // This variant can be a SCALED serving past a food's normal amount (e.g.
    // 60g of cashew nuts, not the base 30g) — pass the exact already-computed
    // total so caloriesEatenToday() credits what was really eaten instead of
    // re-deriving it from the food's flat base calories and under-counting.
    // See supabase/meal-calories-schema.sql.
    void saveCheck("meal", label, verdict, variant.totalCalories, {
      foodIds: variant.items.map((o) => o.food.id),
      sizes: variant.items.map((o) => `${Math.round(o.grams)}g`),
    });
    void trackUsage("meal_logged");
    showToast("Added to your food");
    onLogged?.();
  };

  if (embedded) {
    return (
      <EmbeddedExtras
        set={set}
        variantIndex={index}
        onTryAnother={tryAnother}
        onEaten={logEaten}
        mealCalories={mealCalories}
        eatenToday={eatenToday}
        waitUntil={waitUntil}
      />
    );
  }

  return (
    /* Redesigned 2026-10-25 with the same words: a white card with a green
       head (green = an extra on top of the blue meal card), one row per food,
       the total as large numbers and one full-width button. */
    <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_20px_50px_-26px_rgba(30,90,45,0.55)] ring-1 ring-leaf/20">
      <div className="relative overflow-hidden bg-gradient-to-br from-leaf to-leaf-deep px-4 py-4 text-white sm:px-5">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-white/15 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 ring-1 ring-inset ring-white/30">
            <Apple className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-bold leading-snug sm:text-lg">
              {set.snack ? SNACK_COPY[set.snack].title : "Eat this to make up your calorie intake today"}
            </p>
            {set.snack && (
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-white/85">
                <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                {SNACK_COPY[set.snack].when}
              </p>
            )}
          </div>
        </div>
        {sharedTiming && (
          <p className="relative mt-3 flex items-start gap-1.5 text-xs font-semibold leading-snug text-white/90">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            {sharedTiming}
          </p>
        )}
        {set.variants.length > 1 && (
          <button
            type="button"
            onClick={tryAnother}
            className="relative mt-3 flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-inset ring-white/30 transition-colors hover:bg-white hover:text-leaf-deep"
          >
            <RefreshCw className="h-3.5 w-3.5" /> {set.snack ? "Try another snack" : "Try a different snack"}
          </button>
        )}
      </div>

      <ul className="divide-y divide-line">
        {variant.items.slice(0, variant.coreCount).map((item) => (
          <ExtraRow key={item.food.id} item={item} meal={set.meal} snack={!!set.snack} hideTiming={!!sharedTiming} />
        ))}
      </ul>

      {variant.items.length > variant.coreCount && (
        <>
          <p className="border-t border-line bg-mint/60 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-leaf-deep">
            To fully meet today's number
          </p>
          <ul className="divide-y divide-line">
            {variant.items.slice(variant.coreCount).map((item) => (
              <ExtraRow key={item.food.id} item={item} meal={set.meal} snack={!!set.snack} hideTiming={!!sharedTiming} />
            ))}
          </ul>
        </>
      )}

      <div className="space-y-3 border-t border-line bg-mint/40 px-4 py-4 sm:px-5">
        <p className="text-sm font-semibold text-ink-soft">
          Total: <span className="font-display text-xl font-bold text-ink">{variant.totalCarbG}g carbs</span>{" "}
          <span className="text-ink-soft">({variant.totalCalories} kcal)</span>
        </p>
        <button
          type="button"
          onClick={logEaten}
          className="cta-pulse flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-leaf to-leaf-deep px-4 py-3.5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <Plus className="h-4 w-4" strokeWidth={3} /> {set.snack ? "I ate my snack" : "I ate this too"}
          <span aria-hidden className="tap-bob">
            <Pointer className="h-4 w-4" strokeWidth={2.4} />
          </span>
        </button>
      </div>
    </div>
  );
}

/**
 * The extras inside the blue meal card (2026-12-05). Built so nobody reads it
 * as "the meal OR these": the button above already says "Eat this too, on top
 * of your <meal>", the heading says "as well as", the foods are joined by a
 * plus sign, each food carries one short "when" label instead of a green box,
 * and the foot adds the meal and the extras into one number. Fewer boxes than
 * the old card, not more.
 */
function EmbeddedExtras({
  set,
  variantIndex,
  onTryAnother,
  onEaten,
  mealCalories,
  eatenToday,
  waitUntil,
}: {
  set: ExtraSuggestionSet;
  variantIndex: number;
  onTryAnother: () => void;
  onEaten: () => void;
  mealCalories?: number;
  eatenToday?: number | null;
  waitUntil?: Date | null;
}) {
  const variant = set.variants[variantIndex % set.variants.length];
  const meal = MEAL_WORD[set.meal];
  const snack = !!set.snack;
  // In the order they are eaten: before the meal first.
  const items = snack
    ? variant.items
    : [...variant.items].sort(
        (a, b) => (extraWhen(a.food.id, set.meal)?.order ?? 9) - (extraWhen(b.food.id, set.meal)?.order ?? 9),
      );
  const whens = snack ? [] : items.map((o) => extraWhen(o.food.id, set.meal));
  const shared = whens.length > 1 && whens[0] && whens.every((w) => w?.when === whens[0]!.when) ? whens[0] : null;
  const both = items.length > 1;
  const heading = snack
    ? SNACK_COPY[set.snack!].title
    : both
      ? "These snacks help you meet your calorie needs."
      : "This snack helps you meet your calorie needs.";
  // Every card adds up (founder, 2026-12-05): the meal's snacks add to the
  // blue card's meal; a snack for later (mid-morning, afternoon, bedtime)
  // adds to what is already eaten today.
  const sum: { base: number; baseLabel: string; totalLabel: string } | null = snack
    ? typeof eatenToday === "number"
      ? { base: eatenToday, baseLabel: "Eaten today", totalLabel: "kcal today" }
      : null
    : typeof mealCalories === "number" && mealCalories > 0
      ? { base: mealCalories, baseLabel: `Your ${meal}`, totalLabel: "kcal in all" }
      : null;

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-[0_14px_30px_-16px_rgba(0,0,0,0.5)]">
      <div className="px-4 pb-1 pt-4 sm:px-5">
        <p className="font-display text-base font-bold leading-snug text-ink">{heading}</p>
        {snack && (
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-leaf-deep">
            <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            {SNACK_COPY[set.snack!].when}
          </p>
        )}
        {shared && (
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-leaf-deep">
            <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            {shared.when}
          </p>
        )}
      </div>

      <ul className="px-4 sm:px-5">
        {items.map((item, i) => {
          const w = whens[i];
          return (
            <li key={item.food.id} className={i > 0 ? "relative mt-3 border-t border-line pt-4" : "pt-3"}>
              {i > 0 && (
                <span
                  aria-hidden
                  className="absolute -top-3 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full bg-leaf text-white ring-4 ring-white"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
              )}
              {w && !shared && (
                <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-leaf/10 px-2.5 py-1 text-[11px] font-bold text-leaf-deep">
                  <Clock className="h-3 w-3 shrink-0" strokeWidth={2.6} />
                  {w.when}
                </p>
              )}
              <div className="flex items-start gap-3">
                {foodPhotoFor(item.food.id) ? (
                  <FoodPhotoButton food={{ ...item.food, portionGuidance: item.instruction }} size="sm" />
                ) : (
                  <FoodIcon food={item.food} tone="green" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-base font-bold leading-snug text-ink">{item.name}</p>
                    <p className="shrink-0 text-right font-display text-sm font-bold leading-tight text-leaf-deep">
                      {item.carbG}g carbs
                      <span className="block text-xs font-semibold text-ink-soft">{item.calories} kcal</span>
                    </p>
                  </div>
                  {item.food.healthNote && (
                    <p className="mt-2 flex gap-1.5 rounded-lg bg-verdict-red/[0.07] px-2.5 py-1.5 text-xs leading-snug text-ink ring-1 ring-inset ring-verdict-red/15">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-verdict-red" strokeWidth={2.4} aria-hidden />
                      {item.food.healthNote}
                    </p>
                  )}
                  <p className="mt-1 text-sm leading-snug text-ink-soft">{item.instruction}</p>
                  <MeasureChips text={item.instruction} forFood={item.name} className="mt-2" />
                  {w?.why && !shared && <p className="mt-1.5 text-xs leading-snug text-ink-soft/90">{w.why}</p>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {shared?.why && <p className="px-4 pt-2 text-xs leading-snug text-ink-soft/90 sm:px-5">{shared.why}</p>}

      <div className="mt-4 space-y-3 border-t border-line bg-mint/40 px-4 py-4 sm:px-5">
        {sum ? (
          <div>
            <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5 text-center">
              <p className="rounded-xl bg-white px-1.5 py-2 ring-1 ring-line">
                <span className="block font-display text-base font-bold leading-none text-ink">{sum.base.toLocaleString("en-GB")}</span>
                <span className="mt-1 block text-[11px] font-semibold text-ink-soft">{sum.baseLabel}</span>
              </p>
              <span aria-hidden className="font-display text-lg font-bold text-ink-soft">+</span>
              <p className="rounded-xl bg-white px-1.5 py-2 ring-1 ring-line">
                <span className="block font-display text-base font-bold leading-none text-ink">{variant.totalCalories.toLocaleString("en-GB")}</span>
                <span className="mt-1 block text-[11px] font-semibold text-ink-soft">{both ? "These" : "This"}</span>
              </p>
              <span aria-hidden className="font-display text-lg font-bold text-ink-soft">=</span>
              <p className="rounded-xl bg-leaf px-1.5 py-2 text-white">
                <span className="block font-display text-base font-bold leading-none">{(sum.base + variant.totalCalories).toLocaleString("en-GB")}</span>
                <span className="mt-1 block text-[11px] font-semibold text-white/85">{sum.totalLabel}</span>
              </p>
            </div>
            <p className="mt-2 text-center text-xs font-semibold text-ink-soft">
              {both ? "These add" : "This adds"} {variant.totalCarbG}g carbs{snack ? "" : ` to your ${meal}`}.
            </p>
          </div>
        ) : (
          <p className="text-sm font-semibold text-ink-soft">
            Total: <span className="font-display text-xl font-bold text-ink">{variant.totalCarbG}g carbs</span>{" "}
            <span className="text-ink-soft">({variant.totalCalories} kcal)</span>
          </p>
        )}
        {waitUntil && (
          <p className="flex items-start gap-2 rounded-xl bg-brand/[0.07] px-3 py-2.5 text-sm font-semibold leading-snug text-brand-deep ring-1 ring-inset ring-brand/15">
            <Droplet className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden />
            You are doing a 2-hour sugar test. Eat your snack after {timeLabel(waitUntil.toISOString())}.
          </p>
        )}
        <button
          type="button"
          onClick={onEaten}
          className="cta-pulse flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-leaf to-leaf-deep px-4 py-3.5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <Plus className="h-4 w-4" strokeWidth={3} /> {snack ? "I ate my snack" : "I ate this too"}
          <span aria-hidden className="tap-bob">
            <Pointer className="h-4 w-4" strokeWidth={2.4} />
          </span>
        </button>
        {set.variants.length > 1 && (
          <button
            type="button"
            onClick={onTryAnother}
            className="flex w-full items-center justify-center gap-1.5 py-1 text-xs font-bold text-leaf-deep underline decoration-leaf/40 underline-offset-4 hover:decoration-leaf"
          >
            <RefreshCw className="h-3.5 w-3.5" /> {snack ? "Try another snack" : "Show me other snacks instead"}
          </button>
        )}
      </div>
    </div>
  );
}
