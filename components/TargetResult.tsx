"use client";

import { ThumbsUp } from "lucide-react";
import { useSugarTargets } from "@/lib/sugarTargetsStore";
import { WELL_DONE, inTarget, outLine, rangeInline, type TargetKind } from "@/lib/sugarTargets";

/** "Your target before meals: 80 to 130 mg/dL (...)", beside the box they type in. */
export function TargetLine({ kind, className = "" }: { kind: TargetKind; className?: string }) {
  const { targets } = useSugarTargets();
  if (!targets) return null;
  return (
    <p className={`text-sm text-ink-soft ${className}`}>
      Your target {kind} meals: <strong className="font-semibold text-ink">{rangeInline(targets[kind])}</strong>
    </p>
  );
}

/**
 * After a test is saved: a thumbs up when it is inside the target they chose,
 * or their target said back, plainly. No red, no thumbs down, never "high" or
 * "low" (lib/sugarTargets.ts). Nothing at all under 70: the safety line speaks.
 */
export default function TargetResult({
  mgdl,
  kind,
  minutesAfter,
  beforeMgdl,
  className = "",
}: {
  mgdl: number;
  kind: TargetKind;
  minutesAfter?: number | null;
  beforeMgdl?: number | null;
  className?: string;
}) {
  const { targets } = useSugarTargets();
  const hit = inTarget(mgdl, kind, targets, { minutesAfter, beforeMgdl });
  if (hit === null || !targets) return null;
  if (!hit) return <p className={`rounded-2xl bg-mist px-4 py-3 text-sm text-ink ${className}`}>{outLine(kind, targets)}</p>;
  return (
    <p className={`flex items-center gap-3 rounded-2xl bg-leaf/10 px-4 py-3 text-sm font-bold text-ink ring-1 ring-inset ring-leaf/25 ${className}`}>
      <span aria-hidden className="green-burst flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-leaf text-white">
        <ThumbsUp className="h-5 w-5" strokeWidth={2.4} />
      </span>
      {WELL_DONE}
    </p>
  );
}
