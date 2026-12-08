import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";
import { emrReady, hashEmrKey, newEmrKey } from "@/lib/emrServer";

export const dynamic = "force-dynamic";

/**
 * Glufloat admin's keys for a hospital's records-system (EMR) connection
 * (emr-schema.sql, #46). Only Glufloat makes keys; the hospital's IT is sent one.
 *
 *   GET    ?hospital=<id>            the keys (never the key itself) + recent reads
 *   POST   { hospitalId, name }      a new key, shown ONCE in the reply
 *   PATCH  { id, action: "off" | "on" | "rename", name? }
 *   DELETE { id }                    remove a key (its log lines stay)
 */

async function guard() {
  if (!(await isAdmin())) return null;
  const admin = createAdminClient();
  return admin;
}

export async function GET(request: Request) {
  const admin = await guard();
  if (!admin) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  if (!(await emrReady(admin))) return NextResponse.json({ ready: false, keys: [], log: [] });
  const hid = new URL(request.url).searchParams.get("hospital") ?? "";
  const [{ data: keys }, { data: log }] = await Promise.all([
    admin.from("emr_keys").select("id,name,key_hint,created_at,revoked_at,last_used_at").eq("hospital_id", hid).order("created_at"),
    admin.from("emr_access_log").select("resource,status,at").eq("hospital_id", hid).order("at", { ascending: false }).limit(15),
  ]);
  return NextResponse.json({ ready: true, keys: keys ?? [], log: log ?? [] });
}

export async function POST(request: Request) {
  const admin = await guard();
  if (!admin) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  if (!(await emrReady(admin))) return NextResponse.json({ error: "Run emr-schema.sql (#46) in Supabase first." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const hospitalId = String(body.hospitalId ?? "");
  const name = String(body.name ?? "").trim().slice(0, 80);
  if (!name) return NextResponse.json({ error: "Give the key a name, e.g. \"Eko Hospital test system\"." }, { status: 400 });
  const { data: h } = await admin.from("hospitals").select("id,kind").eq("id", hospitalId).maybeSingle();
  if (!h) return NextResponse.json({ error: "No such hospital." }, { status: 404 });
  if ((h.kind ?? "hospital") !== "hospital") return NextResponse.json({ error: "Only hospitals can connect a records system." }, { status: 400 });
  const key = newEmrKey();
  const { data, error } = await admin
    .from("emr_keys")
    .insert({ hospital_id: hospitalId, name, key_hash: hashEmrKey(key), key_hint: key.slice(-4) })
    .select("id,name,key_hint,created_at,revoked_at,last_used_at")
    .single();
  if (error) return NextResponse.json({ error: "The key was not made. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true, key, row: data });
}

export async function PATCH(request: Request) {
  const admin = await guard();
  if (!admin) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const id = String(body.id ?? "");
  const action = String(body.action ?? "");
  let update: Record<string, unknown>;
  if (action === "off") update = { revoked_at: new Date().toISOString() };
  else if (action === "on") update = { revoked_at: null };
  else if (action === "rename") {
    const name = String(body.name ?? "").trim().slice(0, 80);
    if (!name) return NextResponse.json({ error: "Type a name." }, { status: 400 });
    update = { name };
  } else return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const { data, error } = await admin
    .from("emr_keys")
    .update(update)
    .eq("id", id)
    .select("id,name,key_hint,created_at,revoked_at,last_used_at")
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: "No such key." }, { status: 404 });
  return NextResponse.json({ ok: true, row: data });
}

export async function DELETE(request: Request) {
  const admin = await guard();
  if (!admin) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const { error } = await admin.from("emr_keys").delete().eq("id", String(body.id ?? ""));
  if (error) return NextResponse.json({ error: "Could not delete it." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
