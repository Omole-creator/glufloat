import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hospitalLive } from "@/lib/hospitalPlans";
import type { HospitalRow } from "@/lib/hospitalServer";
import { patientHba1cs, patientMonth, patientProfile, patientReadings, patientWeights } from "@/lib/patientRecord";

/**
 * The server side of the hospital records-system (EMR) link
 * (supabase/emr-schema.sql, #46). Keys, who may be read, and the access log.
 * The FHIR shapes are in lib/fhir.ts; the door is app/api/fhir/[...path].
 *
 * Three locks, all checked on every request:
 *  1. a live, not-switched-off key, whose SHA-256 we stored (the key itself
 *     is shown once, when it is made, and never kept);
 *  2. a hospital (kind "hospital") whose Glufloat plan is open;
 *  3. only that hospital's patients who are active AND said yes to sharing
 *     (hospital_patients.emr_share = 'yes').
 */

export const EMR_KEY_PREFIX = "gfemr_";

export function hashEmrKey(key: string): string {
  return createHash("sha256").update(key.trim()).digest("hex");
}

/** A new secret key: "gfemr_" then 40 random letters and numbers. */
export function newEmrKey(): string {
  return EMR_KEY_PREFIX + randomBytes(48).toString("base64url").replace(/[-_]/g, "").slice(0, 40);
}

export type EmrKeyRow = {
  id: string;
  hospital_id: string;
  name: string;
  key_hint: string;
  created_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
};

/** Has the database been given #46 yet? */
export async function emrReady(admin: SupabaseClient): Promise<boolean> {
  const { error } = await admin.from("emr_keys").select("id").limit(1);
  return !error;
}

/** A hospital may hand out records through the door only if it is a hospital and open. */
export function emrHospitalOk(h: { status: string; access_until: string | null; kind?: string | null }): boolean {
  return (h.kind ?? "hospital") === "hospital" && hospitalLive(h);
}

export type EmrAuth = { key: EmrKeyRow; hospital: HospitalRow };

/** Read the key from "Authorization: Bearer <key>". Null = refuse. */
export async function authEmrRequest(admin: SupabaseClient, request: Request): Promise<EmrAuth | "closed" | null> {
  const header = request.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!m || !m[1].startsWith(EMR_KEY_PREFIX)) return null;
  const { data, error } = await admin
    .from("emr_keys")
    .select("id,hospital_id,name,key_hint,created_at,revoked_at,last_used_at,hospitals(*)")
    .eq("key_hash", hashEmrKey(m[1]))
    .maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as EmrKeyRow & { hospitals: HospitalRow | null };
  if (row.revoked_at || !row.hospitals) return null;
  if (!emrHospitalOk(row.hospitals)) return "closed";
  const { hospitals, ...key } = row;
  return { key, hospital: hospitals };
}

export type SharedPatient = {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  joined_at: string | null;
  hospital_number: string | null;
};

/** This hospital's patients who are active and said yes. Optional filters by id or hospital number. */
export async function sharedPatients(
  admin: SupabaseClient,
  hospitalId: string,
  by?: { id?: string; hospitalNumber?: string },
): Promise<SharedPatient[]> {
  let q = admin
    .from("hospital_patients")
    .select("id,user_id,name,phone,joined_at,hospital_number")
    .eq("hospital_id", hospitalId)
    .eq("status", "active")
    .eq("emr_share", "yes")
    .not("user_id", "is", null);
  if (by?.id) q = q.eq("id", by.id);
  if (by?.hospitalNumber) q = q.eq("hospital_number", by.hospitalNumber);
  const { data, error } = await q.order("joined_at", { ascending: true }).limit(1000);
  if (error) return [];
  return (data ?? []) as SharedPatient[];
}

/** One patient's record in a window, shaped the way the clinician report shapes it. */
export async function readPatientRecord(admin: SupabaseClient, uid: string, from: Date, to: Date) {
  const now = new Date();
  const [profile, month, weights, hba1cs, last90] = await Promise.all([
    patientProfile(admin, uid),
    patientMonth(admin, uid, from, to),
    patientWeights(admin, uid),
    patientHba1cs(admin, uid),
    // The dashboard's "Sugar tests, last 90 days" (tests, average, lowest,
    // highest), always the 90 days up to now, whatever window was asked for.
    patientReadings(admin, uid, 90),
  ]);
  const inWindow = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= from.getTime() && t < to.getTime();
  };
  return {
    profile,
    meals: month.items,
    loose: month.loose,
    weights: weights.filter((w) => inWindow(w.at)),
    hba1cs: hba1cs.filter((h) => inWindow(`${h.testedOn}T12:00:00Z`)),
    last90,
    now,
  };
}

/** Write one line to the access log and stamp the key. Never throws. */
export async function logEmrAccess(
  admin: SupabaseClient,
  auth: EmrAuth,
  resource: string,
  status: number,
  patientRowId: string | null,
): Promise<void> {
  try {
    await Promise.all([
      admin.from("emr_access_log").insert({
        key_id: auth.key.id,
        hospital_id: auth.hospital.id,
        patient_row_id: patientRowId,
        resource: resource.slice(0, 200),
        status,
      }),
      admin.from("emr_keys").update({ last_used_at: new Date().toISOString() }).eq("id", auth.key.id),
    ]);
  } catch {
    // A failed log line must never fail the request.
  }
}
