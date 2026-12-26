import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sessionUser } from "@/lib/hospitalServer";
import { ENDED_REASONS, FEEDBACK_MAX, isEndedReason } from "@/lib/feedback";
import { FOUNDER_INBOX, sendEmail } from "@/lib/notify";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAILED = "This did not send. Please check your internet and try again.";

/** The table could not take it (not made yet, or the database is down): email it to us, so nothing said is lost. */
async function emailInstead(words: string, from: string | null): Promise<boolean> {
  const line = `${words}\n\nFrom: ${from ?? "someone who was not logged in"}`;
  const html = `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
  return (await sendEmail(FOUNDER_INBOX, "Glufloat feedback", html, line, "feedback")).ok;
}

/**
 * POST { text }: the feedback box in the app (must be signed in).
 * POST { reason, id? }: a one-tap answer from the "access has ended" email,
 *   signed in or not. Answers { id }, so changing the answer keeps one row.
 * POST { id, text }: a few words added to that answer, within a day.
 */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { text?: unknown; reason?: unknown; id?: unknown };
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
  if (!text) return NextResponse.json({ error: "Please type your feedback first." }, { status: 400 });
  const { error } = await t.insert({ user_id: user.id, kind: "feedback", body: text });
  if (error && !(await emailInstead(text, user.email))) return NextResponse.json({ error: FAILED }, { status: 503 });
  return NextResponse.json({ ok: true });
}
