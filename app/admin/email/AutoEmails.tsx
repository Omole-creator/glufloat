import FoldCard from "@/components/FoldCard";
import { createAdminClient } from "@/lib/supabase/server";
import { KIND_LABEL, MEMBER_EMAIL_KINDS, exampleSubject } from "@/lib/memberEmails";
import { emailsPaused } from "@/lib/memberEmailsServer";
import { lagosDay } from "@/lib/renewalReminder";
import PauseButton from "./PauseButton";

/** The emails that go by themselves at 7am: on or paused, and how many went. */
export default async function AutoEmails() {
  const db = createAdminClient();
  const week = lagosDay(new Date().getTime() - 6 * 86_400_000);
  const paused = await emailsPaused(db).catch(() => false);
  const { data, error } = await db.from("member_emails").select("day,kind").gte("day", week).limit(5000);
  // "milestone:2" counts under "milestone".
  const rows = ((data ?? []) as { day: string; kind: string }[]).map((r) => ({ ...r, kind: r.kind.split(":")[0] }));
  const today = lagosDay(new Date().getTime());
  return (
    <FoldCard
      className="mt-4"
      title="Automatic emails"
      sub="Sent at 7am to patients and family members."
      meta={error ? "Waiting for the database update" : paused ? "Paused" : "On"}
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft">
            <th className="py-2 pr-3">Email</th>
            <th className="px-3 py-2 text-right">Today</th>
            <th className="py-2 pl-3 text-right">7 days</th>
          </tr>
        </thead>
        <tbody>
          {MEMBER_EMAIL_KINDS.map((k) => (
            <tr key={k} className="border-b border-line last:border-0">
              <td className="py-3 pr-3">
                <span className="block font-semibold text-ink">{KIND_LABEL[k]}</span>
                <span className="block text-xs text-ink-soft">{exampleSubject(k)}</span>
              </td>
              <td className="px-3 py-3 text-right font-bold text-ink">{rows.filter((r) => r.kind === k && r.day === today).length}</td>
              <td className="py-3 pl-3 text-right font-bold text-ink">{rows.filter((r) => r.kind === k).length}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <PauseButton paused={paused} />
    </FoldCard>
  );
}
