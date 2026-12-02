"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Gift } from "lucide-react";
import { nairaText } from "@/lib/inviteEarnings";

export type InvitePayoutRow = {
  userId: string;
  name: string;
  email: string;
  phone: string;
  bank: { bankName: string; accountNumber: string; accountName: string } | null;
  ready: number;
  waiting: number;
  paid: number;
  payable: boolean;
  readyIds: number[];
};

/**
 * Members owed money for inviting friends (lib/inviteEarnings.ts). Shown on
 * the Users page, at the founder's request. Each row has the member's own
 * bank details; send the money, then press "Mark as paid".
 */
export default function InvitePayouts({ rows }: { rows: InvitePayoutRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Record<string, string>>({});

  const pay = async (r: InvitePayoutRow) => {
    if (!confirm(`Mark ${nairaText(r.ready)} as paid to ${r.name || r.email}? Only do this after the money has been sent.`)) return;
    setBusy(r.userId);
    const res = await fetch("/api/admin/invite-payout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: r.userId, ids: r.readyIds }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(null);
    setMsg((m) => ({ ...m, [r.userId]: res.ok ? `Marked ${nairaText(j.amount ?? 0)} as paid.` : (j.error ?? "This did not work.") }));
    if (res.ok) router.refresh();
  };

  const toPay = rows.filter((r) => r.payable);
  return (
    <section className="mt-6 rounded-2xl border border-[#e3e9f1] bg-white">
      <div className="flex items-center gap-2 border-b border-[#eef2f7] px-5 py-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-leaf/10 text-leaf-deep">
          <Gift className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-ink">Invite money to pay</h2>
          <p className="text-xs text-ink-soft">
            {toPay.length} to pay now · ₦1,000 or more, 14 days old
          </p>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-4 text-sm text-ink-soft">Nobody has earned invite money yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs text-ink-soft">
              <tr className="border-b border-[#eef2f7]">
                <th className="px-5 py-2.5 font-semibold">Member</th>
                <th className="px-3 py-2.5 font-semibold">Bank</th>
                <th className="px-3 py-2.5 font-semibold">Ready</th>
                <th className="px-3 py-2.5 font-semibold">Waiting</th>
                <th className="px-3 py-2.5 font-semibold">Paid</th>
                <th className="px-5 py-2.5 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.userId} className="border-b border-[#eef2f7] align-top last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-ink">{r.name || "No name"}</p>
                    <p className="text-xs text-ink-soft">{r.email}</p>
                    {r.phone && <p className="text-xs text-ink-soft">{r.phone}</p>}
                  </td>
                  <td className="px-3 py-3">
                    {r.bank ? (
                      <>
                        <p className="font-semibold text-ink">{r.bank.accountName}</p>
                        <p className="text-xs text-ink-soft">
                          {r.bank.bankName} · {r.bank.accountNumber}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs font-semibold text-verdict-red">No bank details yet</p>
                    )}
                  </td>
                  <td className="px-3 py-3 font-semibold text-ink">{nairaText(r.ready)}</td>
                  <td className="px-3 py-3 text-ink-soft">{nairaText(r.waiting)}</td>
                  <td className="px-3 py-3 text-ink-soft">{nairaText(r.paid)}</td>
                  <td className="px-5 py-3 text-right">
                    {r.payable && r.bank ? (
                      <button
                        onClick={() => void pay(r)}
                        disabled={busy === r.userId}
                        className="rounded-full bg-leaf px-4 py-2 text-xs font-bold text-white hover:bg-leaf-deep disabled:opacity-50"
                      >
                        {busy === r.userId ? "Saving..." : "Mark as paid"}
                      </button>
                    ) : (
                      <span className="text-xs text-ink-soft">{r.payable ? "Waiting for bank details" : "Not yet"}</span>
                    )}
                    {msg[r.userId] && <p className="mt-1 text-xs font-semibold text-ink">{msg[r.userId]}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
