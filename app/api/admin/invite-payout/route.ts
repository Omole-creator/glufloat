import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";
import { isReady, type InviteEarningRow } from "@/lib/inviteEarnings";

export const dynamic = "force-dynamic";

/**
 * POST { userId, ids }: record that a member's invite money was sent to their
 * bank (invite-earnings-schema.sql). By id, never "everything owed": an
 * earning that turns 14 days old after the page loaded stays owed for the
 * next payment instead of being marked paid with no money sent. Only unpaid
 * earnings at least 14 days old are stamped, and only once.
 */
export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { userId?: unknown; ids?: unknown };
  const userId = String(body.userId ?? "");
  const ids = Array.isArray(body.ids)
    ? body.ids.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0).slice(0, 2000)
    : [];
  if (!userId || ids.length === 0) return NextResponse.json({ error: "Nothing to pay." }, { status: 400 });

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("invite_earnings")
    .select("id,amount_kobo,created_at,paid_at")
    .in("id", ids)
    .eq("referrer_user_id", userId)
    .is("paid_at", null);
  if (error) return NextResponse.json({ error: "This did not work. Please try again." }, { status: 503 });
  const due = ((rows ?? []) as InviteEarningRow[]).filter((r) => isReady(r));
  if (due.length === 0) return NextResponse.json({ error: "This was already marked as paid." }, { status: 409 });

  const { data: stamped, error: upErr } = await admin
    .from("invite_earnings")
    .update({ paid_at: new Date().toISOString(), paid_by: "admin" })
    .in(
      "id",
      due.map((r) => r.id),
    )
    .is("paid_at", null)
    .select("amount_kobo");
  if (upErr) return NextResponse.json({ error: "This did not save. Please try again." }, { status: 503 });
  const total = (stamped ?? []).reduce((n, r) => n + Number(r.amount_kobo), 0);
  if (total <= 0) return NextResponse.json({ error: "This was already marked as paid." }, { status: 409 });
  return NextResponse.json({ ok: true, amount: total });
}
