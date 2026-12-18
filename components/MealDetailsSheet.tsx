"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Sunrise, Sun, Moon } from "lucide-react";
import MealBuilder from "./MealBuilder";
import type { Food } from "@/lib/types";
import type { NamedMeal } from "@/lib/mealtime";

const ICON = { breakfast: Sunrise, lunch: Sun, dinner: Moon } as const;
const TITLE = { breakfast: "Your breakfast", lunch: "Your lunch", dinner: "Your dinner" } as const;

/**
 * "View details" on a blue-card meal (founder, 2026-12-18): the meal opens on
 * its own screen, over Today, instead of sending the person to "Check a meal".
 * It shows the same answer "Check a meal" would (colour, how much of each, how
 * often, notes, "I ate this meal" with the sugar test), without the add-a-food
 * box. Full screen on a phone, a panel from the right on a computer.
 * Rendered through a portal: an animated card would pin a fixed child to itself.
 */
export default function MealDetailsSheet({
  meal,
  foods,
  onClose,
}: {
  meal: NamedMeal;
  /** mealIdeaFoodsForBuilder(idea): the plate with today's sizes. */
  foods: Food[] | null;
  onClose: () => void;
}) {
  const open = !!foods && foods.length > 0;

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      // The save sheet on top closes itself first.
      if (e.key === "Escape" && !document.querySelector("[data-start-meal-sheet]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  const Icon = ICON[meal];

  return createPortal(
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-label={`${TITLE[meal]}: details`}>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 hidden bg-ink/40 md:block" />
      <div className="sheet-in relative flex h-full w-full flex-col bg-[#F4F7FB] md:max-w-xl md:shadow-2xl">
        <div className="flex items-center gap-3 bg-gradient-to-r from-[#0d3568] to-[#1b5faa] px-4 py-3.5 text-white sm:px-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-inset ring-white/25">
            <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden />
          </span>
          <p className="min-w-0 flex-1 font-display text-xl font-bold">{TITLE[meal]}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close meal details"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
          >
            <X className="h-5 w-5" strokeWidth={2.4} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-4 sm:px-6">
          <MealBuilder initialFoods={foods} detailsOnly />
        </div>
      </div>
    </div>,
    document.body,
  );
}
