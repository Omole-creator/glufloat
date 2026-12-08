import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sessionUser } from "@/lib/hospitalServer";
import { emrHospitalOk } from "@/lib/emrServer";

export const dynamic = "force-dynamic";

/**
 * The patient's own yes or no to their hospital's records system reading their
 * Glufloat record (emr-schema.sql, #46). Asked only of a hospital patient whose
 * hospital has an EMR connection switched on (a live key). Nothing goes
 * through /api/fhir until the answer is "yes", and "no" can be given any time.
 *
 * Any failure (no #46 yet, no hospital) answers "nothing to ask", so the
 * patient's app is never blocked by this.
 */

type Row = { id: string; emr_share: "yes" | "no" | null; hospitals: { id: string; name: string; status: string; access_until: string | null; kind: string | null } | null };

async function findRow(uid: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("hospital_patients")
    .select("id,emr_share,hospitals(id,name,status,access_until,kind)")
    .eq("user_id", uid)
    .eq("status", "active");
  if (error) return { admin, row: null };
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.hospitals && emrHospitalOk(r.hospitals));
  for (const r of rows) {
    const { count, error: kErr } = await admin
      .from("emr_keys")
      .select("id", { count: "exact", head: true })
      .eq("hospital_id", r.hospitals!.id)
      .is("revoked_at", null);
    if (!kErr && (count ?? 0) > 0) return { admin, row: r };
  }
  return { admin, row: null };
}

export async function GET() {
  const none = NextResponse.json({ ask: null }, { headers: { "Cache-Control": "no-store" } });
  const user = await sessionUser();
  if (!user) return none;
  try {
    const { row } = await findRow(user.id);
    if (!row) return none;
    return NextResponse.json(
      { ask: { hospitalName: row.hospitals!.name, share: row.emr_share ?? null } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return none;
  }
}

export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const answer = body.answer === "yes" ? "yes" : body.answer === "no" ? "no" : null;
  if (!answer) return NextResponse.json({ error: "Answer yes or no." }, { status: 400 });
  const { admin, row } = await findRow(user.id).catch(() => ({ admin: null, row: null }));
  if (!admin || !row) return NextResponse.json({ error: "There is nothing to answer right now." }, { status: 404 });
  const { error } = await admin
    .from("hospital_patients")
    .update({ emr_share: answer, emr_share_at: new Date().toISOString() })
    .eq("id", row.id);
  if (error) return NextResponse.json({ error: "This did not save. Please try again." }, { status: 503 });
  return NextResponse.json({ ok: true, share: answer });
}
