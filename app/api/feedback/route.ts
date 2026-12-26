import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sessionUser } from "@/lib/hospitalServer";
import { ENDED_REASONS, FEEDBACK_MAX, PAID_ASK_DAYS, PAID_QUESTION, PAID_REASON, isEndedReason } from "@/lib/feedback";
import { FOUNDER_INBOX, sendEmail } from "@/lib/notify";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAILED = "This did not send. Please check your internet and try again.";

/** GET: { askPaid } when this person paid in the last week and has never answered the after-payment question. */
export async function GET() {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ askPaid: false });
  const admin = createAdminClient();
  const [paid, answered] = await Promise.all([
    admin
      .from("payments")
      .select("reference")
      .eq("user_id", user.id)
      .eq("status", "success")
      .gte("paid_at", new Date(Date.now() - PAID_ASK_DAYS * 86_400_000).toISOString())
      .limit(1),
    admin.from("member_feedback").select("id").eq("user_id", user.id).eq("reason", PAID_REASON).limit(1),
  ]);
  // A failed read never asks: asking twice is worse than not asking.
  return NextResponse.json({ askPaid: !paid.error && !answered.error && !!paid.data?.length && !answered.data?.length });
}

/** The table could not take it (not made yet, or the database is down): email it to us, so nothing said is lost. */
async function emailInstead(words: string, from: string | null): Promise<boolean> {
  const line = `${words}\n\nFrom: ${from ?? "someone who was not logged in"}`;
  const html = `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
  return (await sendEmail(FOUNDER_INBOX, "Glufloat feedback", html, line, "feedback")).ok;
}

/**
 * POST { text, about? }: the feedback box in the app (must be signed in).
 *   about "paid" is the answer to the after-payment question.
 * POST { reason, id? }: a one-tap answer from the "access has ended" email,
 *   signed in or not. Answers { id }, so changing the answer keeps one row.
 * POST { id, text }: a few words added to that answer, within a day.
 */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { text?: unknown; reason?: unknown; id?: unknown; about?: unknown };
  const text = typeof b.text === "string" ? b.text.trim().slice(0, FEEDBACK_MAX) : "";
  const id = typeof b.id === "string" && UUID.test(b.id) ? b.id : null;
  const reason = isEndedReason(b.reason) ? b.reason : null;
  const user = await sessionUser();
  const admin = createAdminClient();
  const t = admin.from("member_feedback");

  if (id && (text || reason)) {
    const { data, error } = await t
      .update({ ...(text ? { body: text } : {}), ...(reason ? { reason } : {}) })
      .eq("id", id)
      .eq("kind", "ended")
      .gte("created_at", new Date(Date.now() - 86_400_000).toISOString())
      .select("id");
    if (error) return NextResponse.json({ error: FAILED }, { status: 503 });
    if (data?.length) return NextResponse.json({ ok: true, id });
    if (!reason) return NextResponse.json({ error: FAILED }, { status: 409 });
  }
  if (reason) {
    const { data, error } = await t.insert({ user_id: user?.id ?? null, kind: "ended", reason, body: text || null }).select("id").single();
    if (error)
      return (await emailInstead(`${ENDED_REASONS[reason]}${text ? `\n${text}` : ""}`, user?.email ?? null))
        ? NextResponse.json({ ok: true, id: null })
        : NextResponse.json({ error: FAILED }, { status: 503 });
    return NextResponse.json({ ok: true, id: data.id });
  }
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const paid = b.about === "paid";
  if (!text) return NextResponse.json({ error: "Please type your feedback first." }, { status: 400 });
  const { error } = await t.insert({ user_id: user.id, kind: "feedback", reason: paid ? PAID_REASON : null, body: text });
  if (error && !(await emailInstead(paid ? `${PAID_QUESTION}\n${text}` : text, user.email))) return NextResponse.json({ error: FAILED }, { status: 503 });
  return NextResponse.json({ ok: true });
}
