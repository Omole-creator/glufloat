"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Whether this hospital's patients can win prizes. Only this switch changes it:
 * never the free pilot starting or ending (founder, 2026-12-24).
 */
export default function RewardsSwitch({ hospitalId, on }: { hospitalId: string; on: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    setBusy(true);
    const r = await fetch("/api/admin/hospitals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: hospitalId, action: "rewards", on: !on }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) alert(j?.error ?? "This did not save.");
    router.refresh();
  };
  return (
    <section className="flex items-center justify-between gap-4 rounded-2xl border border-[#e3e9f1] bg-white p-5 sm:p-6">
      <div>
        <h2 className="font-display text-lg font-bold text-ink">Patients can win prizes</h2>
        <p className="mt-1 text-sm text-ink-soft">{on ? "They see the ₦20,000 and can win it." : "They do not see the ₦20,000 and cannot win it."}</p>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label="Patients can win prizes" onClick={flip} disabled={busy} className="flex shrink-0 items-center gap-2.5 disabled:opacity-50">
        <span className={`text-sm font-bold ${on ? "text-leaf-deep" : "text-ink-soft"}`}>{on ? "ON" : "OFF"}</span>
        <span className={`flex h-8 w-14 items-center rounded-full p-1 transition-colors ${on ? "justify-end bg-leaf" : "justify-start bg-[#c5ced9]"}`}>
          <span className="h-6 w-6 rounded-full bg-white shadow" />
        </span>
      </button>
    </section>
  );
}
