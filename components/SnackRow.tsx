"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, Apple, ArrowLeftRight, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Droplet, Pointer } from "lucide-react";
import FoodIcon from "./FoodIcon";
import { MeasureChips } from "./MeasurePhoto";
import { showToast } from "./Toast";
import { useTodaysCalories } from "@/lib/useTodaysCalories";
import { changeSnack } from "@/lib/daySnacks";
import { snackTip, type ExtraOption } from "@/lib/nextMeal";
import { foodPhotoFor, servingPhotoFor } from "@/lib/foodPhotos";
import { openMeasureGuide } from "@/lib/measures";
import { INTAKE_CHANGED, saveCheck } from "@/lib/history";
import { READINGS_CHANGED } from "@/lib/glucoseLog";
import { activeMealTest } from "@/lib/mealTestLog";
import { dueAt, timeLabel } from "@/lib/mealResponse";
import { scoreMeal } from "@/lib/verdictEngine";
import { trackUsage } from "@/lib/usage";
import { getFood } from "@/lib/search";

/** While a 2-hour sugar test is running, the snacks wait for the 2-hour mark,
 *  so the test shows the meal and not the snack (founder, 2026-12-05). */
function useTestWait(show: boolean): Date | null {
  const [until, setUntil] = useState<Date | null>(null);
  useEffect(() => {
    if (!show) return;
    let live = true;
    const check = () =>
      activeMealTest()
        .then((a) => {
          if (!live) return;
          const due = a && a.test.started && !a.test.after ? dueAt(a.test.mealTime) : null;
          setUntil(due && due.getTime() > Date.now() ? due : null);
        })
        .catch(() => live && setUntil(null));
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
  return until;
}

function SnackCard({ item, dayKey, noOther, float, delay }: { item: ExtraOption; dayKey: string; noOther: boolean; float: boolean; delay: number }) {
  const [saving, setSaving] = useState(false);
  // A photo of exactly this serving when there is one (a whole avocado).
  const exact = servingPhotoFor(item.food.id, item.grams);
  const usualPhoto = foodPhotoFor(item.food.id);
  const photo = exact ?? usualPhoto;
  const right = !!exact || getFood(item.food.id)?.portionGuidance === item.instruction;
  const note = !exact && item.grams < 300 ? usualPhoto?.note : undefined;

  const save = async () => {
    if (saving) return;
    setSaving(true);
    // The serving can be bigger than the food's usual one, so its own
    // calories and grams are saved, never the card's.
    const { verdict } = scoreMeal([{ food: item.food, portion: "normal" }]);
    const ok = await saveCheck("meal", item.food.name, verdict, item.calories, {
      foodIds: [item.food.id],
      sizes: [`${Math.round(item.grams)}g`],
    });
    setSaving(false);
    if (ok === null) return showToast("This did not save. Check your connection.");
    void trackUsage("meal_logged");
    showToast("Saved");
  };

  return (
    <article
      className={`${float ? "snack-float" : ""} flex h-full flex-col overflow-hidden rounded-3xl bg-white text-ink shadow-[0_18px_34px_-18px_rgba(0,0,0,0.65)]`}
      style={float ? { animationDelay: `${delay}ms` } : undefined}
    >
      {/* The picture takes any spare height, so cards of different lengths have no empty middle. */}
      <div className="relative min-h-48 flex-1 bg-mint">
        {photo ? (
          <button
            type="button"
            aria-label={`See how much ${item.name} to eat, full size`}
            onClick={() =>
              openMeasureGuide({
                photo: photo.photo,
                alt: photo.alt,
                title: item.name,
                size: right ? "The right amount" : "The usual size",
                how: note ? `${item.instruction} ${note}` : right ? item.instruction : `${item.instruction} The picture shows the usual size.`,
              })
            }
            className="absolute inset-0"
          >
            <Image src={photo.photo} alt="" fill sizes="280px" className="object-cover" unoptimized={photo.photo.endsWith(".svg")} />
            <span aria-hidden className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-brand/90 px-2 py-1 text-[11px] font-bold text-white">
              <Pointer className="h-3 w-3" strokeWidth={2.4} /> Tap to see
            </span>
          </button>
        ) : (
          <span className="absolute inset-0 grid place-items-center">
            <FoodIcon food={item.food} tone="green" />
          </span>
        )}
      </div>

      {/* The picture holds more than this serving: said right under it. */}
      {note && <p className="bg-mint px-4 py-2 text-xs font-bold leading-snug text-ink">{note}</p>}

      <div className="p-4">
        <h4 className="font-display text-xl font-bold leading-tight">{item.name}</h4>
        <p className="mt-1 text-[15px] leading-snug text-ink-soft">{item.instruction}</p>
        <MeasureChips text={item.instruction} forFood={item.name} className="mt-2" />
        <p className="mt-2.5 text-sm font-semibold text-ink-soft">
          <span className="font-display text-base font-bold text-ink">{Math.round(item.carbG)}g</span> carbs
          <span className="mx-1.5 text-line">|</span>
          <span className="font-display text-base font-bold text-ink">{item.calories}</span> kcal
        </p>
        <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold leading-snug text-leaf-deep">
          <Clock className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2.4} aria-hidden />
          {snackTip(item.food.id)}
        </p>
        {item.food.healthNote && (
          <p className="mt-2.5 flex gap-1.5 rounded-xl bg-verdict-red/[0.07] px-2.5 py-2 text-xs leading-snug ring-1 ring-inset ring-verdict-red/15">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-verdict-red" strokeWidth={2.4} aria-hidden />
            {item.food.healthNote.replace("shown below", "shown above")}
          </p>
        )}
        <div className="pt-4">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            aria-label={`Click to save ${item.name}`}
            className="cta-pulse flex w-full items-center justify-center gap-2 rounded-2xl bg-leaf px-4 py-3.5 text-base font-bold text-white transition-transform active:scale-[0.99] disabled:opacity-70"
          >
            Click to save
            <span aria-hidden className="tap-bob">
              <Pointer className="h-4 w-4" strokeWidth={2.4} />
            </span>
          </button>
          {noOther ? (
            <p role="status" className="mt-2.5 text-center text-sm font-semibold leading-snug text-ink-soft">
              This is the only safe snack left for you today.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => changeSnack(dayKey, item.food.id)}
              aria-label={`Change this option: ${item.name}`}
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-bold text-brand hover:bg-mist"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden /> Change this option
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * The Snack row, under dinner (founder, 2026-12-25). Snacks used to sit inside
 * the meal of right now; now the whole day's are here in one place, eaten one
 * at a time whenever it suits. Together with the meals they make up the day's
 * calorie target (lib/daySnacks.ts). Each is saved on its own, so the record
 * shows what was eaten and when. More than one: the cards float side by side
 * and swipe. Renders nothing when the meals already reach the target.
 */
export default function SnackRow({ show, open, onToggle }: { show: boolean; open: boolean; onToggle: () => void }) {
  const { snacks } = useTodaysCalories(show);
  const waitUntil = useTestWait(show);
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  // A changed snack stays in view in the same place; only a different number of
  // snacks (one was saved) goes back to the first card.
  const count = snacks?.items.length ?? 0;
  useEffect(() => {
    setAt(0);
    track.current?.scrollTo({ left: 0 });
  }, [count]);

  if (!snacks || (snacks.items.length === 0 && snacks.eaten.length === 0)) return null;
  const { items, eaten } = snacks;
  const many = items.length > 1;
  const done = items.length === 0;
  const kcal = items.reduce((s, o) => s + o.calories, 0);

  const cards = () => [...(track.current?.children ?? [])] as HTMLElement[];
  const onScroll = () => {
    const t = track.current;
    if (!t) return;
    const lefts = cards().map((c) => Math.abs(c.offsetLeft - t.offsetLeft - t.scrollLeft));
    const end = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
    setAt(end ? lefts.length - 1 : lefts.indexOf(Math.min(...lefts)));
  };
  const go = (i: number) => {
    const t = track.current;
    const c = cards()[i];
    if (t && c) t.scrollTo({ left: c.offsetLeft - t.offsetLeft, behavior: "smooth" });
  };

  return (
    <div
      id="snack-row"
      className={`overflow-hidden rounded-3xl ring-1 ring-inset transition-colors ${open ? "bg-white/[0.09] ring-white/25" : "bg-white/[0.06] ring-white/15"}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={done ? "Snack, all saved for today" : "Snack, eat anytime"}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-3.5 py-3.5 text-left sm:px-5"
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-inset ring-white/25">
          <Apple className="h-5 w-5" strokeWidth={2.2} aria-hidden />
          {done && (
            <span aria-hidden className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-leaf text-white ring-2 ring-[#134b85]">
              <Check className="h-3 w-3" strokeWidth={3.5} />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-display text-xl font-bold text-white">Snack</span>
            <span aria-hidden className="whitespace-nowrap rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white/90">
              Eat anytime
            </span>
          </span>
          {!open && (
            <span className="mt-1 block truncate text-sm text-white/75">
              {done ? "All saved for today" : `${items.map((o) => o.name).join(", ")} · ${kcal} kcal`}
            </span>
          )}
        </span>
        {open ? (
          <ChevronDown aria-hidden className="h-5 w-5 shrink-0 rotate-180 text-white/70" />
        ) : (
          <span aria-hidden className="flex shrink-0 items-center rounded-full bg-leaf px-3 py-1.5 text-xs font-bold text-white">
            Tap to open
          </span>
        )}
      </button>

      {open && (
        <div className="pb-5 pt-1">
          <div className="px-3.5 sm:px-5">
            {!done && (
              <p className="text-sm leading-relaxed text-white/85">
                {many
                  ? "Eat these at different times, any time up to dinner. Save each one when you eat it."
                  : "Eat this any time up to dinner. Save it when you eat it."}
              </p>
            )}
            {waitUntil && !done && (
              <p className="mt-3 flex items-start gap-2 rounded-2xl bg-white/10 px-3 py-2.5 text-sm font-semibold leading-snug text-white ring-1 ring-inset ring-white/20">
                <Droplet className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden />
                You are doing a 2-hour sugar test. Eat your snack after {timeLabel(waitUntil.toISOString())}.
              </p>
            )}
            {eaten.length > 0 && (
              <ul aria-label="Snacks saved today" className="mt-3 flex flex-wrap gap-1.5">
                {eaten.map((e, i) => (
                  <li key={`${e.id}${i}`} className="flex items-center gap-1 rounded-full bg-leaf/90 px-2.5 py-1 text-xs font-bold text-white">
                    <Check className="h-3 w-3" strokeWidth={3.5} aria-hidden /> {e.name}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!done && (
            <div
              ref={track}
              onScroll={onScroll}
              className={`mt-2 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-3.5 px-3.5 pb-6 pt-3 [scrollbar-width:none] sm:scroll-px-5 sm:px-5 [&::-webkit-scrollbar]:hidden ${many ? "" : "justify-center"}`}
            >
              {items.map((o, i) => (
                <div key={i} className={`shrink-0 snap-start ${many ? "w-[82%] sm:w-[17rem]" : "w-full max-w-sm"}`}>
                  <SnackCard key={o.food.id} item={o} dayKey={snacks.dayKey} noOther={snacks.noOther === o.food.id} float={many} delay={i * 450} />
                </div>
              ))}
            </div>
          )}

          {many && (
            <div className="flex items-center justify-center gap-4 px-3.5 text-white">
              <button type="button" aria-label="The snack before" disabled={at === 0} onClick={() => go(at - 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15 ring-1 ring-inset ring-white/30 disabled:opacity-35">
                <ChevronLeft className="h-5 w-5" strokeWidth={2.6} aria-hidden />
              </button>
              <p aria-live="polite" className="min-w-24 text-center text-sm font-bold">
                Snack {at + 1} of {items.length}
              </p>
              <button type="button" aria-label="The next snack" disabled={at >= items.length - 1} onClick={() => go(at + 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15 ring-1 ring-inset ring-white/30 disabled:opacity-35">
                <ChevronRight className="h-5 w-5" strokeWidth={2.6} aria-hidden />
              </button>
            </div>
          )}

          <p className="mx-3.5 mt-4 rounded-2xl bg-black/15 px-3 py-3 text-center text-sm font-semibold text-white/85 sm:mx-5">
            Meals {snacks.mealsKcal.toLocaleString("en-GB")} + snacks {snacks.snacksKcal.toLocaleString("en-GB")} ={" "}
            <span className="font-display text-base font-bold text-white">{(snacks.mealsKcal + snacks.snacksKcal).toLocaleString("en-GB")} kcal today</span>
          </p>
        </div>
      )}
    </div>
  );
}
