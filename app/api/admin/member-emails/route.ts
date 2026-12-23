import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";
import { setEmailsPaused } from "@/lib/memberEmailsServer";

export const dynamic = "force-dynamic";

/** Pause or restart the automatic member emails, from /admin/email. */
export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { paused?: unknown };
  if (typeof b.paused !== "boolean") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const ok = await setEmailsPaused(createAdminClient(), b.paused);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "This did not save." }, { status: 500 });
}
