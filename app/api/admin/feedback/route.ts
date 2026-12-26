import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** PATCH { id, done } marks one answered or not. DELETE { id } removes it for good. */
async function run(request: Request, remove: boolean) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const { id, done } = (await request.json().catch(() => ({}))) as { id?: unknown; done?: unknown };
  if (typeof id !== "string") return NextResponse.json({ error: "Nothing chosen." }, { status: 400 });
  const t = createAdminClient().from("member_feedback");
  const { error } = remove ? await t.delete().eq("id", id) : await t.update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  return error ? NextResponse.json({ error: "This did not save. Please try again." }, { status: 503 }) : NextResponse.json({ ok: true });
}
export const PATCH = (r: Request) => run(r, false);
export const DELETE = (r: Request) => run(r, true);
