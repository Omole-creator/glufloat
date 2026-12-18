"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import PhoneFrame from "./PhoneFrame";

/**
 * "How Glufloat Fits Into Your Day" as a phone walkthrough (founder,
 * 2026-12-18, after gamms.app): numbered steps beside a phone that shows the
 * real Glufloat screen for each step, moving on by itself. Every picture is a
 * screenshot of the app (public/img/app-screens/), never a drawing.
 *
 * It describes what the app hands you, never the food method (no sizes or
 * how-often), per CLAUDE.md. Testing stays optional, and step 3 says so.
 * With "reduce motion" on, it does not move by itself; the steps still work.
 */

type Step = { title: string; text: string; frames: { src: string; alt: string }[] };

const STEPS: Step[] = [
  {
    title: "Plan your day",
    text: "Each morning Glufloat picks your breakfast, lunch and dinner. Open any meal and choose it.",
    frames: [
      { src: "/img/app-screens/day-meals.jpg", alt: "Glufloat's Today's meals card with breakfast, lunch and dinner, each with a Tap to open button" },
      { src: "/img/app-screens/day-choose.jpg", alt: "Dinner opened on Glufloat, showing eba, okra soup and fish, with the Chosen button" },
    ],
  },
  {
    title: "Keep your plan in one place",
    text: "The meals you chose wait in Planned meals, ready when it is time to eat.",
    frames: [{ src: "/img/app-screens/day-planned.jpg", alt: "Glufloat's Planned meals page listing the day's chosen breakfast and lunch, both saved" }],
  },
  {
    title: "Test, then eat",
    text: "If you have a strip, type the number on your meter before the first bite. Testing is always up to you.",
    frames: [{ src: "/img/app-screens/day-test.jpg", alt: "Glufloat asking for the sugar test before eating, with 118 typed in" }],
  },
  {
    title: "See what the meal did",
    text: "Two hours later, see your sugar before and after the meal, side by side.",
    frames: [{ src: "/img/app-screens/day-result.jpg", alt: "Glufloat's Meal test complete card: 116 before eating, 158 two hours after" }],
  },
];

const FRAME_MS = 2600;

export default function DayWalkthrough() {
  const [step, setStep] = useState(0);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      const frames = STEPS[step].frames.length;
      if (frame + 1 < frames) setFrame(frame + 1);
      else {
        setFrame(0);
        setStep((s) => (s + 1) % STEPS.length);
      }
    }, FRAME_MS + (STEPS[step].frames.length === 1 ? 1600 : 0));
    return () => clearTimeout(t);
  }, [playing, step, frame]);

  const go = (i: number) => {
    setStep(i);
    setFrame(0);
  };

  const all = STEPS.flatMap((s, si) => s.frames.map((f, fi) => ({ ...f, on: si === step && fi === frame })));

  return (
    <div className="mt-14 grid items-center gap-10 lg:grid-cols-[1fr_auto_1fr] lg:gap-14">
      {/* The steps. On a phone they sit under the phone. */}
      <div className="order-2 lg:order-1">
        <ol className="space-y-3">
          {STEPS.map((s, i) => {
            const on = i === step;
            return (
              <li key={s.title}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={on ? "step" : undefined}
                  className={`group w-full rounded-[22px] px-5 py-4 text-left transition-all duration-300 ${
                    on
                      ? "bg-brand text-white shadow-[0_18px_40px_-20px_rgba(27,95,170,0.9)]"
                      : "bg-white text-ink ring-1 ring-ink/[0.07] hover:ring-brand/30"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={`font-display text-sm font-bold ${on ? "text-white/70" : "text-brand"}`}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="font-display text-lg font-bold">{s.title}</span>
                  </span>
                  <span
                    className={`grid transition-all duration-300 ${on ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                  >
                    <span className="overflow-hidden pl-8 text-[15px] leading-relaxed text-white/85">{s.text}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="mt-4 inline-flex items-center gap-2 border-b border-ink/30 pb-0.5 text-sm font-semibold text-ink"
        >
          {playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
          {playing ? "Pause the walkthrough" : "Play the walkthrough"}
        </button>
      </div>

      {/* The phone: every screen stacked, the current one shown. */}
      <div className="order-1 lg:order-2">
        <PhoneFrame>
          {all.map((f) => (
            <Image
              key={f.src}
              src={f.src}
              alt={f.alt}
              fill
              sizes="300px"
              className={`object-cover object-top transition-opacity duration-500 ${f.on ? "opacity-100" : "opacity-0"}`}
              aria-hidden={!f.on}
            />
          ))}
        </PhoneFrame>
        {/* Where we are, as dots, under the phone. */}
        <div className="mt-5 flex justify-center gap-2" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s.title} className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-6 bg-brand" : "w-1.5 bg-ink/20"}`} />
          ))}
        </div>
      </div>

      {/* The photo, blended with the words (gamms.app style): a real moment,
          with the line the app opens with. */}
      <div className="order-3">
        <div className="relative overflow-hidden rounded-[28px] shadow-[0_30px_60px_-34px_rgba(11,46,92,0.6)]">
          <Image
            src="/img/family-meal.jpg"
            alt="An older couple laughing together over a meal of grilled chicken, brown rice, fish and vegetables"
            width={700}
            height={900}
            className="h-[22rem] w-full object-cover lg:h-[30rem]"
          />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#0b2e5c] via-[#0b2e5c]/45 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow">
              <span className="h-2 w-2 rounded-full bg-verdict-green" /> Good to eat · Picked for you
            </span>
            <p className="mt-3 font-display text-2xl font-bold leading-tight text-white">
              Eat the food you love, the right way.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
