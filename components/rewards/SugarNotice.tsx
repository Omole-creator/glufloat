"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ShieldCheck } from "lucide-react";
import { useRewards } from "@/lib/rewardsStore";
import { usedTurn } from "@/lib/popupTurn";

const KEY = "gf_sugar_notice";
const MONTH = 30 * 86_400_000;

/**
 * Asks for true sugar numbers, when a person is about to record one: the first
 * time, then at most once a month (founder's own words, 2026-12-24; weekly until 2026-12-29).
 */
export default function SugarNotice({ when }: { when: boolean }) {
  const { on } = useRewards();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!when || !on) return;
    try {
      if (Date.now() - Number(localStorage.getItem(KEY) || 0) < MONTH) return;
    } catch {
      return; // it could not be remembered, so it would show every time
    }
    usedTurn("sugar-notice");
    setShow(true);
  }, [when, on]);

  if (!show) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="sugar-notice-title" className="fixed inset-0 z-[115] flex items-center justify-center overflow-y-auto bg-ink/55 p-4">
      <div className="verdict-pop m-auto w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
          <ShieldCheck className="h-6 w-6" aria-hidden />
        </span>
        <h2 id="sugar-notice-title" className="mt-4 font-display text-xl font-bold text-ink">
          Important Notice
        </h2>
        <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-ink">
          <p>Please ensure that every blood glucose reading you enter on Glufloat is accurate and reflects your actual test result.</p>
          <p>
            Entering false or manipulated readings affects the accuracy of your glucose records and health reports. It may also affect the
            quality of information shared with your healthcare professional.
          </p>
          <p>Repeated submission of false readings may result in disqualification from the Glufloat rewards programme.</p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={() => {
            try {
              localStorage.setItem(KEY, String(Date.now()));
            } catch {
              /* shown again next time */
            }
            setShow(false);
          }}
          className="mt-5 w-full rounded-full bg-brand py-4 text-base font-bold text-white hover:bg-brand-deep"
        >
          I understand
        </button>
      </div>
    </div>,
    document.body,
  );
}
