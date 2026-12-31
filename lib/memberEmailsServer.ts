import type { SupabaseClient } from "@supabase/supabase-js";
import { isInternalEmail } from "./internalAccounts";
import { isPhoneLoginEmail } from "./phoneLogin";
import { fetchAll } from "./adminFetch";
import { hospitalLive } from "./hospitalPlans";
import { isPatientPays } from "./patientPays";
import type { HospitalRow } from "./hospitalServer";
import { lagosDay } from "./renewalReminder";
import { loadPoints, prizeRights, rewardSettings, rewardsFor } from "./rewardsServer";
import { memberEmailPick, type MemberEmailKind, type MemberEmailPick, type MemberState } from "./memberEmails";

/** Pausing the automatic emails from /admin/email (`app_settings`). */
const PAUSE_KEY = "member_emails_paused";

export async function emailsPaused(db: SupabaseClient): Promise<boolean> {
  const { data, error } = await db.from("app_settings").select("value").eq("key", PAUSE_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.value === true;
}

export async function setEmailsPaused(db: SupabaseClient, paused: boolean): Promise<boolean> {
  const { error } = await db
    .from("app_settings")
    .upsert({ key: PAUSE_KEY, value: paused, updated_at: new Date().toISOString() });
  return !error;
}

export interface DueEmail extends MemberEmailPick {
  userId: string;
  email: string;
  name: string | null;
  who: string;
}

type Row = Record<string, unknown>;

/** Every row (lib/adminFetch.ts pages past 1,000), or a thrown error. */
async function all(name: string, make: Parameters<typeof fetchAll<Row>>[0]): Promise<Row[]> {
  const { rows, ok } = await fetchAll<Row>(make);
  if (!ok) throw new Error(`Could not read ${name}.`);
  return rows;
}

/**
 * Everybody's points for the milestone and friend emails. Null when the
 * rewards are off or could not be read: those emails then wait for another
 * morning and the ordinary ones still go.
 */
async function pointsFor(db: SupabaseClient) {
  try {
    const start = rewardsFor(await rewardSettings(db), null)?.start;
    if (!start) return null;
    const [people, rights] = await Promise.all([loadPoints(db, start), prizeRights(db)]);
    return (id: string): MemberState["points"] => {
      const p = people.get(id);
      if (!p?.owns) return null;
      const { level, levelAt, levelPoints } = p.state;
      return { level, levelAt, levelPoints, prizes: rights(id).allowed, waiting: p.waiting, saved: p.friends.map(({ joined, at }) => ({ joined, at })) };
    };
  } catch (e) {
    console.error("member-emails: points not read", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Everybody who gets an email this morning, and which one. Throws on any
 * failed read: a missing answer could turn into the wrong email to somebody.
 */
export async function dueMemberEmails(db: SupabaseClient, nowMs: number): Promise<{ due: DueEmail[]; considered: number }> {
  const since = new Date(nowMs - 10 * 86_400_000).toISOString();
  const [profiles, subs, staff, patients, opens, pushes, sent, looks, savers, points] = await Promise.all([
    all("profiles", () =>
      db
        .from("profiles")
        .select("id,email,name,user_type,trial_start,sex,age_years,weight_kg,height_cm,activity_level,med_doses_per_day,nut_allergies")
        .in("user_type", ["diabetic", "caregiver"])
        .order("id"),
    ),
    all("subscriptions", () => db.from("subscriptions").select("user_id,tier,amount,current_period_end").order("user_id")),
    all("hospital_staff", () => db.from("hospital_staff").select("user_id").order("user_id")),
    all("hospital_patients", () => db.from("hospital_patients").select("*,hospitals(*)").not("user_id", "is", null).order("id")),
    all("usage_events", () => db.from("usage_events").select("user_id,created_at").eq("event", "app_open").gte("created_at", since).order("created_at")),
    all("push_subscriptions", () => db.from("push_subscriptions").select("user_id").order("user_id")),
    all("member_emails", () => db.from("member_emails").select("user_id,day,kind,sent_at").not("kind", "in", "(ready,details,away)").order("day").order("user_id")),
    all("usage_events", () =>
      db.from("usage_events").select("user_id,created_at").eq("event", "check_this_meal").gte("created_at", new Date(nowMs - 2 * 86_400_000).toISOString()).order("created_at"),
    ),
    all("meal_checks", () => db.from("meal_checks").select("user_id").order("id")),
    pointsFor(db),
  ]);

  const subOf = new Map(subs.map((s) => [s.user_id as string, s]));
  const staffIds = new Set(staff.map((s) => s.user_id as string));
  const pushIds = new Set(pushes.map((s) => s.user_id as string));
  const lastOpen = new Map<string, string>();
  for (const o of opens) lastOpen.set(o.user_id as string, lagosDay(Date.parse(o.created_at as string)));

  const yesterday = lagosDay(nowMs - 86_400_000);
  const openedYesterday = new Set(looks.filter((o) => lagosDay(Date.parse(o.created_at as string)) === yesterday).map((o) => o.user_id as string));
  const saved = new Set(savers.map((m) => m.user_id as string));

  const covered = new Set<string>();
  const practice = new Set<string>();
  for (const p of patients) {
    // The same rules as hospitalStatusFor (lib/hospitalServer.ts). A doctor's
    // patient, a waiting one or a removed one pays Glufloat themselves.
    const h = p.hospitals as HospitalRow | null;
    if (!h || h.kind === "doctor" || !hospitalLive(h) || (p.status !== "active" && p.status !== "paused")) continue;
    const uid = p.user_id as string;
    const paidUp = !!p.paid_until && Date.parse(p.paid_until as string) > nowMs;
    if (p.status === "active" && (!isPatientPays(h) || paidUp)) covered.add(uid);
    else if (isPatientPays(h)) practice.add(uid);
  }

  const due: DueEmail[] = [];
  let considered = 0;
  for (const p of profiles) {
    const id = p.id as string;
    const email = String(p.email ?? "").trim().toLowerCase();
    if (!email || isInternalEmail(email) || isPhoneLoginEmail(email)) continue;
    considered += 1;
    const sub = subOf.get(id);
    const num = (v: unknown) => (v == null ? null : Number(v));
    const state: MemberState = {
      userType: (p.user_type as string | null) ?? null,
      staff: staffIds.has(id),
      covered: covered.has(id),
      // A hospital's or dietitian's patient without cover: that is between
      // them, so "Choose a plan" would be the wrong thing to send.
      practiceLapsed: practice.has(id) && !covered.has(id),
      trialStart: (p.trial_start as string | null) ?? null,
      subEnd: (sub?.current_period_end as string | null) ?? null,
      subTier: (sub?.tier as string | null) ?? "basic",
      subAmount: num(sub?.amount),
      details: {
        sex: (p.sex as string | null) ?? null,
        ageYears: num(p.age_years),
        weightKg: num(p.weight_kg),
        heightCm: num(p.height_cm),
        activityLevel: (p.activity_level as string | null) ?? null,
        medDosesPerDay: num(p.med_doses_per_day),
        nutAllergies: (p.nut_allergies as string[] | null) ?? null,
      },
      lastOpenDay: lastOpen.get(id) ?? null,
      hasPush: pushIds.has(id),
      endedSent: sent
        .filter((e) => e.user_id === id && String(e.kind).startsWith("ended"))
        .map((e) => ({ kind: e.kind as MemberEmailKind, sentAt: e.sent_at as string })),
      points: points?.(id) ?? null,
      openedNotSaved: openedYesterday.has(id) && !saved.has(id),
      onceSent: sent
        .filter((e) => e.user_id === id && !String(e.kind).startsWith("ended"))
        .map((e) => ({ kind: e.kind as string, sentAt: e.sent_at as string })),
    };
    const pick = memberEmailPick(state, nowMs);
    if (pick) due.push({ userId: id, email, name: (p.name as string | null) ?? null, who: state.userType!, ...pick });
  }
  return { due, considered };
}
