"use client";

import { useEffect, useState } from "react";
import { PERSONALIZATION_CHANGED, readPersonalizationProfile } from "@/lib/personalizationProfile";
import { detailsMissing } from "@/lib/detailsDone";
import { useSugarTargets } from "@/lib/sugarTargetsStore";
import SugarTargetsForm from "./SugarTargetsForm";

export const TARGETS_ASKED_KEY = "gf_sugar_targets_asked";

/**
 * The sugar-target question on Today, once, for somebody who filled in My
 * details before the question existed (founder, 2026-12-23). New people meet
 * it on My details instead, straight after they save.
 */
export default function SugarTargetsAsk({ personalize, onDone }: { personalize: boolean; onDone?: () => void }) {
  const { targets, ready } = useSugarTargets();
  const [due, setDue] = useState(false);

  useEffect(() => {
    let asked = false;
    try {
      asked = localStorage.getItem(TARGETS_ASKED_KEY) === "1";
    } catch {
      /* storage blocked: ask */
    }
    if (asked) return;
    // Read once on opening: a save made now is met on My details itself.
    void readPersonalizationProfile().then((p) => setDue(!detailsMissing(p, personalize)));
    const off = () => setDue(false);
    window.addEventListener(PERSONALIZATION_CHANGED, off);
    return () => window.removeEventListener(PERSONALIZATION_CHANGED, off);
  }, [personalize]);

  if (!due || !ready || targets) return null;
  return (
    <SugarTargetsForm
      onDone={onDone}
      onSkip={() => {
        try {
          localStorage.setItem(TARGETS_ASKED_KEY, "1");
        } catch {
          /* it will ask again */
        }
        setDue(false);
      }}
    />
  );
}
