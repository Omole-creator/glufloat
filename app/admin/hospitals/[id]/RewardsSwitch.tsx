"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Whether this hospital's patients can win prizes. Off: they never see the offer, and keep points and levels. */
export default function RewardsSwitch({ hospitalId, on, pilot }: { hospitalId: string; on: boolean; pilot: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    setBusy(true);
    const r = await fetch("/api/admin/hospitals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: hospitalId, action: "rewards", on: !on }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) alert(j.error ?? "This did not save.");
    router.refresh();
  };
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e3e9f1] bg-white p-5 sm:p-6">
      <div>
        <h2 className="font-display text-lg font-bold text-ink">Prizes for patients</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {!on ? "Off. Patients see points and levels, never the ₦20,000." : pilot ? "On, from the day this hospital starts paying." : "On. Patients can win the ₦20,000 and first place."}
        </p>
      </div>
      <button type="button" onClick={flip} disabled={busy} className="rounded-full border border-line px-4 py-2 text-sm font-bold text-ink hover:border-brand disabled:opacity-50">
        {on ? "Switch off" : "Switch on"}
      </button>
    </section>
  );
}
