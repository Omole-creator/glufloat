import { MessageSquareText } from "lucide-react";
import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";
import { whatsappNumber } from "@/lib/hospitalServer";
import { isInternalEmail } from "@/lib/internalAccounts";
import { ENDED_REASONS, PAID_QUESTION, PAID_REASON, isEndedReason, type EndedReason } from "@/lib/feedback";
import AdminLogin from "../AdminLogin";
import AdminShell from "../AdminShell";
import AdminCard from "../AdminCard";
import BarList from "../BarList";
import FeedbackActions from "./FeedbackActions";

export const dynamic = "force-dynamic";

type Row = { id: string; user_id: string | null; kind: "feedback" | "ended"; reason: string | null; body: string | null; created_at: string; done_at: string | null };
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

export default async function FeedbackPage() {
  if (!(await isAdmin())) return <AdminLogin />;
  const admin = createAdminClient();
  const icon = <MessageSquareText className="h-5 w-5" />;
  const { data, error } = await admin.from("member_feedback").select("*").order("created_at", { ascending: false }).limit(500);
  if (error)
    return (
      <AdminShell title="Feedback" icon={icon}>
        <p className="mt-6 rounded-2xl border border-[#e3e9f1] bg-white p-5 text-sm text-ink-soft">Waiting for the database update (feedback-invites-schema.sql).</p>
      </AdminShell>
    );
  const all = (data ?? []) as Row[];
  const ids = [...new Set(all.map((r) => r.user_id).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await admin.from("profiles").select("id,name,email,phone").in("id", ids) : { data: [] };
  const by = new Map((people ?? []).map((p) => [p.id as string, p as { name: string | null; email: string | null; phone: string | null }]));
  const rows = all.filter((r) => !isInternalEmail(by.get(r.user_id ?? "")?.email ?? null));
  const ended = rows.filter((r) => r.kind === "ended");
  const card = (r: Row) => {
    const p = by.get(r.user_id ?? "");
    const who = p?.name || p?.email || "Someone who was not logged in";
    const wa = p?.phone ? whatsappNumber(p.phone) : null;
    return (
      <li key={r.id} className={`py-4 ${r.done_at ? "opacity-60" : ""}`}>
        <p className="text-sm font-bold text-ink">
          {who} {r.done_at && <span className="font-semibold text-leaf-deep">· Done</span>}
        </p>
        <p className="mt-0.5 text-xs text-ink-soft">
          {when(r.created_at)}
          {p?.email && <> · {p.email}</>}
          {wa && <> · <a className="font-semibold text-brand underline" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}
        </p>
        {isEndedReason(r.reason) && <p className="mt-2 text-sm font-semibold text-ink">{ENDED_REASONS[r.reason]}</p>}
        {r.body && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{r.body}</p>}
        <FeedbackActions id={r.id} done={!!r.done_at} who={who} />
      </li>
    );
  };
  const list = (items: Row[], empty: string) =>
    items.length ? <ul className="divide-y divide-[#e3e9f1]">{[...items].sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at)).map(card)}</ul> : <p className="text-sm text-ink-soft">{empty}</p>;
  return (
    <AdminShell title="Feedback" icon={icon} subtitle="What members tell us. Newest first, done ones last.">
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <AdminCard title="From the feedback box">{list(rows.filter((r) => r.kind === "feedback" && r.reason !== PAID_REASON), "No feedback yet.")}</AdminCard>
        <div className="space-y-4">
          <AdminCard title={PAID_QUESTION} sub="Asked once, right after somebody pays">
            {list(rows.filter((r) => r.reason === PAID_REASON), "No answers yet.")}
          </AdminCard>
          <AdminCard title="Why they have not subscribed" sub="One-tap answers from the access has ended email">
            <BarList
              rows={(Object.keys(ENDED_REASONS) as EndedReason[]).map((k) => ({ label: ENDED_REASONS[k], value: ended.filter((r) => r.reason === k).length })).filter((r) => r.value > 0)}
              empty="No answers yet."
            />
          </AdminCard>
          {ended.length > 0 && <AdminCard title="Each answer">{list(ended, "")}</AdminCard>}
        </div>
      </div>
    </AdminShell>
  );
}
