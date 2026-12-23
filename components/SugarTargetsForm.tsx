"use client";

import { useEffect, useState } from "react";
import { Check, Target } from "lucide-react";
import { STANDARD, parseTarget, type SugarTargets, type TargetKind } from "@/lib/sugarTargets";
import { saveTargets, useSugarTargets } from "@/lib/sugarTargetsStore";
import { showToast } from "./Toast";

type Choice = "standard" | "doctor" | null;

const QUESTION: Record<TargetKind, { title: string; help?: string; label: string; hint: string }> = {
  before: {
    title: "What is your target blood sugar level before meals?",
    label: "80 to 130 mg/dL (4.4 to 7.2 mmol/L)",
    hint: "80-130 or 4.4-7.2",
  },
  after: {
    title: "What is your target blood sugar level after meals?",
    help: "Measured 1 to 2 hours after you start eating.",
    label: "Below 180 mg/dL (10 mmol/L)",
    hint: "100-180 or 5.6-10",
  },
};

/**
 * "Set Your Blood Sugar Targets" (founder's wording, 2026-12-23). Shown by
 * itself right after My details is saved, once on Today to somebody who filled
 * My details in earlier, and any time from "More". Nothing is picked for them.
 */
export default function SugarTargetsForm({ onDone, onSkip }: { onDone?: () => void; onSkip?: () => void }) {
  const { targets, ready } = useSugarTargets();
  const [choice, setChoice] = useState<Record<TargetKind, Choice>>({ before: null, after: null });
  const [typed, setTyped] = useState<Record<TargetKind, string>>({ before: "", after: "" });
  const [problem, setProblem] = useState<Partial<Record<TargetKind | "save", string>>>({});
  const [busy, setBusy] = useState(false);

  // Coming back to change it: their last answer is already picked.
  useEffect(() => {
    if (!targets) return;
    const back = (k: TargetKind) => {
      const r = targets[k];
      return !r.doctor ? "" : r.low === null ? `${r.high}` : `${r.low}-${r.high}`;
    };
    setChoice({ before: targets.before.doctor ? "doctor" : "standard", after: targets.after.doctor ? "doctor" : "standard" });
    setTyped({ before: back("before"), after: back("after") });
  }, [targets]);

  if (!ready) return null;

  const save = async () => {
    const found: Partial<Record<TargetKind | "save", string>> = {};
    const out = {} as SugarTargets;
    for (const k of ["before", "after"] as TargetKind[]) {
      if (choice[k] === null) found[k] = "Pick one of the two.";
      else if (choice[k] === "standard") out[k] = STANDARD[k];
      else {
        const r = parseTarget(typed[k], k);
        if (r.ok) out[k] = { low: r.low, high: r.high, doctor: true };
        else found[k] = r.problem;
      }
    }
    setProblem(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const ok = await saveTargets(out);
    setBusy(false);
    if (!ok) return setProblem({ save: "This did not save. Check your internet and try again." });
    showToast("Saved");
    onDone?.();
  };

  const option = (k: TargetKind, value: "standard" | "doctor", title: string, sub: string) => {
    const on = choice[k] === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => {
          setChoice((c) => ({ ...c, [k]: value }));
          setProblem((p) => ({ ...p, [k]: undefined }));
        }}
        className={`flex w-full items-start gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition-colors ${
          on ? "border-brand bg-brand/5" : "border-line bg-white hover:border-brand/40"
        }`}
      >
        <span
          aria-hidden
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-brand bg-brand" : "border-line"}`}
        >
          {on && <Check className="h-3 w-3 text-white" strokeWidth={3.5} />}
        </span>
        <span>
          <span className="block text-sm font-bold text-ink">{title}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">{sub}</span>
        </span>
      </button>
    );
  };

  const question = (k: TargetKind) => {
    const q = QUESTION[k];
    const parsed = choice[k] === "doctor" && typed[k].trim() ? parseTarget(typed[k], k) : null;
    return (
      <div role="radiogroup" aria-labelledby={`target-${k}`}>
        <h3 id={`target-${k}`} className="font-display text-base font-semibold leading-snug text-ink">
          {q.title}
        </h3>
        {q.help && <p className="mt-0.5 text-xs text-ink-soft">{q.help}</p>}
        <div className="mt-3 space-y-2">
          {option(k, "standard", q.label, "Recommended target for most adults with diabetes")}
          {option(k, "doctor", "My doctor gave me a different target", "I'll enter my doctor's recommended range.")}
        </div>
        {choice[k] === "doctor" && (
          <div className="step-in mt-3">
            <label htmlFor={`target-${k}-range`} className="block text-sm font-semibold text-ink">
              Enter your doctor&apos;s target range <span className="font-normal text-ink-soft">({k} meals)</span>
            </label>
            <input
              id={`target-${k}-range`}
              value={typed[k]}
              onChange={(e) => {
                setTyped((t) => ({ ...t, [k]: e.target.value }));
                setProblem((p) => ({ ...p, [k]: undefined }));
              }}
              placeholder={q.hint}
              autoComplete="off"
              className="mt-1.5 w-full rounded-2xl border-2 border-line bg-white px-4 py-3 text-lg font-semibold text-ink outline-none transition-colors placeholder:font-normal placeholder:text-ink-soft/50 focus:border-brand"
            />
            {parsed?.ok && <p className="mt-1.5 text-sm text-ink-soft">{parsed.echo}</p>}
          </div>
        )}
        {problem[k] && <p className="mt-2 text-sm font-semibold text-verdict-red">{problem[k]}</p>}
      </div>
    );
  };

  return (
    <section
      id="sugar-targets"
      aria-label="Blood sugar targets"
      className="scroll-mt-28 overflow-hidden rounded-[28px] bg-white shadow-[0_18px_44px_-24px_rgba(12,42,71,0.5)] ring-1 ring-line"
    >
      <header className="flex items-start gap-3 bg-brand px-5 py-5 text-white">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/25">
          <Target className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold leading-tight">Set Your Blood Sugar Targets</h2>
          <p className="mt-1 text-sm text-white/85">Select the target that applies to you. You can change it anytime.</p>
        </div>
      </header>
      <div className="space-y-6 p-5">
        {question("before")}
        {question("after")}
        <p className="text-xs text-ink-soft">Please confirm your targets with your doctor.</p>
        {problem.save && <p className="text-sm font-semibold text-verdict-red">{problem.save}</p>}
        <div>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="w-full rounded-full bg-leaf px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-leaf-deep disabled:opacity-50"
          >
            {busy ? "Saving..." : "Save my targets"}
          </button>
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="mt-1 w-full rounded-full py-3 text-sm font-semibold text-ink-soft transition-colors hover:text-ink"
            >
              Not now
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
