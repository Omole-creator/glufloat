"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

function useSend() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const r = await fetch("/api/admin/rewards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) alert(j?.error ?? "That did not work. Please try again.");
    router.refresh();
  };
  return { busy, send };
}

export function RewardsPower({ on }: { on: boolean }) {
  const { busy, send } = useSend();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        if (confirm(on ? "Hide points and prizes from every member? Nothing they earned is lost." : "Show points and prizes to every member now?"))
          void send({ action: "switch", on: !on });
      }}
      className={`rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-50 ${on ? "border border-line text-ink hover:border-brand" : "bg-leaf text-white hover:bg-leaf-deep"}`}
    >
      {busy ? "..." : on ? "Switch off" : "Switch on for everyone"}
    </button>
  );
}

export function ClaimActions({ id, name, status, prize, give }: { id: string; name: string; status: string; prize: string; give: string }) {
  const { busy, send } = useSend();
  const quiet = "rounded-full border border-line px-4 py-2 text-xs font-bold text-ink hover:border-brand disabled:opacity-50";
  if (status !== "waiting")
    return prize === "free_month" && status === "paid" ? null : (
      <button type="button" disabled={busy} className={quiet} aria-label={`Undo for ${name}`} onClick={() => confirm("Put this back to waiting?") && void send({ action: "undo", id })}>
        Undo
      </button>
    );
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        disabled={busy}
        aria-label={`${give} ${name}`}
        onClick={() => confirm(prize === "free_month" ? `Add 30 free days for ${name}?` : `Have you sent it to ${name}?`) && void send({ action: "paid", id })}
        className="rounded-full bg-leaf px-4 py-2 text-xs font-bold text-white hover:bg-leaf-deep disabled:opacity-50"
      >
        {busy ? "..." : give}
      </button>
      <button
        type="button"
        disabled={busy}
        className={quiet}
        aria-label={`Refuse ${name}`}
        onClick={() => {
          const reason = prompt("Why? The person will see this.");
          if (reason?.trim()) void send({ action: "refuse", id, reason });
        }}
      >
        Refuse
      </button>
    </div>
  );
}

export function DeleteBank({ userId, name }: { userId: string; name: string }) {
  const { busy, send } = useSend();
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`Delete bank details for ${name}`}
      className="rounded-full border border-line px-4 py-2 text-xs font-bold text-verdict-red hover:border-verdict-red disabled:opacity-50"
      onClick={() => confirm(`Delete the bank details for ${name}? They can type them again.`) && void send({ action: "bank_delete", userId })}
    >
      {busy ? "..." : "Delete"}
    </button>
  );
}
