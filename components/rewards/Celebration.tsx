"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarCheck, Flame, Star, Trophy, type LucideIcon } from "lucide-react";
import { ACTIVE_DAYS_A_WEEK, LEVEL_POINTS } from "@/lib/points";
import { POINTS_GAINED, WELL_DONE, type WellDone } from "@/lib/rewardsStore";
import { usedTurn } from "@/lib/popupTurn";
import BigFlame from "./BigFlame";
import ShareStreak from "./ShareStreak";
import { showToast } from "../Toast";

const points = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

function words(w: WellDone): { icon: LucideIcon; title: string; text: string } {
  const { now, gained } = w;
  if (w.kind === "goal")
    return {
      icon: Trophy,
      title: "You did it! 1,000 points!",
      text: now.prizes ? "You have won ₦10,000. Open My progress to see what happens next." : "That is a big achievement. Keep it up.",
    };
  if (w.kind === "level")
    return { icon: Star, title: `You reached Milestone ${now.level}!`, text: `You reach Milestone ${now.level + 1} when you earn ${LEVEL_POINTS} more points.` };
  if (w.kind === "week")
    return { icon: CalendarCheck, title: "A full week. Well done!", text: "You were active on 5 days this week. That is how good habits are made." };
  if (now.streak === 2) return { icon: Flame, title: "Day 2! You came back.", text: `You earned ${points(gained)}. Coming back is the hardest part, and you did it.` };
  return { icon: Flame, title: "Well done!", text: `You earned ${points(gained)}.` };
}

/**
 * "Well done": a full screen for the first points of a day, a full week, a new
 * level or 1,000 points, and a small message for anything else. It waits until
 * the meal sheet is closed, so it never covers a sugar test being typed.
 */
export default function Celebration({ onProgress }: { onProgress: () => void }) {
  const [show, setShow] = useState<WellDone | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const busy = () => !!document.querySelector("[data-start-meal-sheet]");
    const later = (run: () => void) => {
      clearInterval(timer);
      timer = setInterval(() => {
        if (busy()) return;
        clearInterval(timer);
        run();
      }, 500);
    };
    const big = (e: Event) => later(() => {
        usedTurn("welldone");
        setShow((e as CustomEvent<WellDone>).detail);
      });
    const small = (e: Event) => later(() => showToast(`You earned ${points((e as CustomEvent<number>).detail)}`));
    window.addEventListener(WELL_DONE, big);
    window.addEventListener(POINTS_GAINED, small);
    return () => {
      clearInterval(timer);
      window.removeEventListener(WELL_DONE, big);
      window.removeEventListener(POINTS_GAINED, small);
    };
  }, []);

  useEffect(() => {
    if (!show) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    button.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && setShow(null);
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", key);
    };
  }, [show]);

  if (!show) return null;
  const { icon: Icon, title, text } = words(show);
  const { now } = show;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="well-done-title"
      className="fixed inset-0 z-[110] flex flex-col overflow-y-auto bg-gradient-to-b from-[#2f8a42] to-[#1d5c2b] px-6 pb-8 pt-10 text-white"
    >
      <div className="m-auto w-full max-w-sm text-center">
        {show.kind === "day" ? (
          <BigFlame lit className="green-burst mx-auto h-48 w-auto" />
        ) : (
        <span className="green-burst mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-white text-leaf-deep">
          <Icon className="h-14 w-14" strokeWidth={2} aria-hidden />
        </span>
        )}
        <h2 id="well-done-title" className="mt-8 font-display text-3xl font-bold leading-tight">
          {title}
        </h2>
        <p className="mt-3 text-base leading-relaxed">{text}</p>
        <dl className="mt-8 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/15 px-3 py-4">
            <dt className="text-sm font-semibold">Your points</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{(now.round?.points ?? 0).toLocaleString()}</dd>
          </div>
          <div className="rounded-2xl bg-white/15 px-3 py-4">
            <dt className="text-sm font-semibold">Your streak</dt>
            <dd className="mt-1 font-display text-2xl font-bold">{days(now.streak)}</dd>
          </div>
        </dl>
      </div>
      <div className="mx-auto w-full max-w-sm shrink-0 space-y-2 pt-8">
        <button ref={button} type="button" onClick={() => setShow(null)} className="w-full rounded-full bg-white py-4 text-base font-bold text-leaf-deep">
          Continue
        </button>
        {/* Big moments only, and never a streak too short to be proud of. */}
        {show.kind !== "day" && now.streak >= ACTIVE_DAYS_A_WEEK && <ShareStreak streak={now.streak} look="button" />}
        <button
          type="button"
          onClick={() => {
            setShow(null);
            onProgress();
          }}
          className="w-full rounded-full py-3 text-base font-bold text-white ring-2 ring-inset ring-white/50"
        >
          See my progress
        </button>
      </div>
    </div>,
    document.body,
  );
}
