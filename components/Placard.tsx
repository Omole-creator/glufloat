"use client";

import { useEffect, useRef, useState } from "react";
import { localDayKey } from "@/lib/mealtime";

/** TodaysMeal says this when somebody opens one of the day's meals. */
export const MEAL_OPENED = "glufloat:meal-opened";
const DAY_KEY = "gf_placard_seen";

/**
 * The smiling woman with a board, between the blue meal card and the green
 * sugar card (founder, 2026-12-28). She stands BEHIND the green card, part of
 * the page and never a pop-up. She comes up once a day, for everybody, only
 * after a meal is opened; once she has been on the screen, opening Glufloat
 * again the same day does not show her. The words are the founder's. Never call her our dietitian.
 */
export default function Placard({ endsToday, onChoosePlan }: { endsToday: boolean; onChoosePlan: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const opened = () => {
      try {
        if (localStorage.getItem(DAY_KEY) === localDayKey()) return;
      } catch {
        /* storage blocked: she shows again on the next visit */
      }
      setShow(true);
    };
    window.addEventListener(MEAL_OPENED, opened);
    return () => window.removeEventListener(MEAL_OPENED, opened);
  }, []);
  // An open meal is tall, so she starts below the screen. Only being looked at
  // uses up the day, or somebody who never scrolled down would miss her.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show || !box.current) return;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        try {
          localStorage.setItem(DAY_KEY, localDayKey());
        } catch {
          /* storage blocked */
        }
        seen.disconnect();
      },
      { threshold: 0.6 },
    );
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [show]);
  if (!show) return null;

  const words = "absolute left-[41px] top-[177px] flex h-[104px] w-[176px] items-center justify-center px-2 text-center text-[14px] font-bold leading-[1.3] text-[#0d3568]";
  return (
    <div ref={box} id="placard" className="placard-in relative mx-auto -mb-3 h-[290px] w-[250px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/img/placard-woman.webp"
        alt="A smiling woman in a white coat, holding up a board"
        width={250}
        height={290}
        className="absolute inset-0 h-[290px] w-[250px]"
      />
      {endsToday ? (
        <button type="button" onClick={onChoosePlan} className={words}>
          <span>
            Next week&apos;s meals are ready too. <span className="text-brand underline underline-offset-2">Choose a plan</span> to see them.
          </span>
        </button>
      ) : (
        <p className={words}>Tomorrow&apos;s meals are ready too. Come back in the morning to see them.</p>
      )}
    </div>
  );
}
