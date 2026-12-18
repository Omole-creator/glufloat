"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import PhoneFrame from "./PhoneFrame";

/**
 * The doctor's report being made, in a phone (founder, 2026-12-18): the real
 * report screen, a tap on its real "Save the PDF" button, then the real PDF
 * sliding up and appearing top to bottom. All three are screenshots of the app and of the
 * PDF it made (public/img/app-screens/). The PDF picture leaves out the
 * meal rows on purpose (it joins the parts above and below them): they list
 * portion sizes, and the home page never teaches the food method (CLAUDE.md).
 *
 * With "reduce motion" on, it rests on the PDF and does not move.
 */

type Phase = "screen" | "tap" | "pdf";
const CAPTION: Record<Phase, string> = {
  screen: "1. Open your report",
  tap: "2. Tap Save the PDF",
  pdf: "3. Send it to your doctor",
};
// "Save the PDF" sits at this height of the screenshot (report-screen.jpg).
const BUTTON_TOP = "50.4%";

export default function ReportPhone() {
  const [phase, setPhase] = useState<Phase>("screen");
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStill(true);
      setPhase("pdf");
      return;
    }
    const next: Record<Phase, [Phase, number]> = { screen: ["tap", 2600], tap: ["pdf", 1100], pdf: ["screen", 7600] };
    let cur: Phase = "screen";
    let t: ReturnType<typeof setTimeout>;
    const run = () => {
      const [n, ms] = next[cur];
      t = setTimeout(() => {
        cur = n;
        setPhase(n);
        run();
      }, ms);
    };
    run();
    return () => clearTimeout(t);
  }, []);

  return (
    <div>
      <PhoneFrame>
        <Image
          src="/img/app-screens/report-screen.jpg"
          alt="Glufloat's report screen: Your report for December, with Send to my doctor on WhatsApp, Save the PDF, and the month's counts"
          fill
          sizes="300px"
          className="object-cover object-top"
        />
        {/* The tap on "Save the PDF". */}
        <span
          aria-hidden
          style={{ top: BUTTON_TOP }}
          className={`pointer-events-none absolute left-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand/35 ring-4 ring-brand/30 transition-all duration-500 ${
            phase === "tap" ? "scale-100 opacity-100" : "scale-50 opacity-0"
          }`}
        />
        {/* The PDF slides up, then appears top to bottom, as if being made. */}
        <div
          className={`absolute inset-0 flex flex-col justify-center bg-[#e7ecf3] px-2 transition-transform duration-700 ease-out ${
            phase === "pdf" ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <div
            className="relative w-full overflow-hidden rounded-md bg-white shadow-[0_12px_28px_-14px_rgba(11,46,92,0.55)]"
            style={{
              aspectRatio: "760 / 1253",
              clipPath: phase === "pdf" ? "inset(0 0 0% 0)" : "inset(0 0 100% 0)",
              transition: still ? "none" : phase === "pdf" ? "clip-path 2600ms ease-in-out 700ms" : "none",
            }}
          >
            <Image
              src="/img/app-screens/report-pdf-page.jpg"
              alt="The PDF Glufloat makes for the doctor: meals logged, meals with both tests, sugar tests, latest HbA1c, what the tests show, and graphs of sugar tests and weight"
              fill
              sizes="300px"
              className="object-cover object-top"
            />
          </div>
        </div>
      </PhoneFrame>
      <p aria-live="off" className="mt-5 text-center text-sm font-bold text-brand">
        {CAPTION[phase]}
      </p>
    </div>
  );
}
