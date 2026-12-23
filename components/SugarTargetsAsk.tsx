"use client";

import { useEffect, useState } from "react";
import { PERSONALIZATION_CHANGED, readPersonalizationProfile } from "@/lib/personalizationProfile";
import { detailsMissing } from "@/lib/detailsDone";
import { markTargetsAsked, targetsAsked, useSugarTargets } from "@/lib/sugarTargetsStore";
import { trackUsage } from "@/lib/usage";
import SugarTargetsForm from "./SugarTargetsForm";

/**
 * The sugar-target question on Today, once, for somebody who filled in My
 * details before the question existed (founder, 2026-12-23). New people meet
 * it on My details instead, straight after they save.
 */
export default function SugarTargetsAsk({ personalize, onDone }: { personalize: boolean; onDone?: () => void }) {
  const { targets, ready } = useSugarTargets();
  const [due, setDue] = useState(false);

  useEffect(() => {
    if (targetsAsked()) return;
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
        void trackUsage("targets_skipped");
        markTargetsAsked();
        setDue(false);
        onDone?.();
      }}
    />
  );
}
