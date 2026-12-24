import type { SupabaseClient } from "@supabase/supabase-js";
import { earnCreatorFee } from "@/lib/creatorsServer";
import { hospitalLive } from "@/lib/hospitalPlans";
import { dietitianShareKobo, isPatientPays, nextPaidUntil, priceFor } from "@/lib/patientPays";
import { payingPatients } from "@/lib/patientPaysServer";
import { TIER_AMOUNTS, type Tier } from "@/lib/pricing";
import { upsertSubscription } from "@/lib/subscriptionWrite";

const MONTH = 30 * 86_400_000;

/**
 * 30 free days, and the usual share to whoever brought the person: a creator
 * or pharmacy on the plan's monthly price, a dietitian her share of her own
 * price. A hospital's patient gets nothing added here: the hospital is paid by
 * hand (founder, 2026-12-24).
 */
export async function giveMonth(admin: SupabaseClient, uid: string, claimId: string): Promise<string | null> {
  const reference = `reward:${claimId}`;
  const now = new Date();
  const { data: rows, error } = await admin.from("hospital_patients").select("*,hospitals(*)").eq("user_id", uid).in("status", ["active", "paused"]);
  if (error) return "Could not read their account. Try again.";
  const cover = (rows ?? []).find((r) => r.hospitals && r.hospitals.kind !== "doctor" && hospitalLive(r.hospitals));

  if (cover && isPatientPays(cover.hospitals)) {
    const amount = priceFor(cover.hospitals, cover) * 100;
    const share = dietitianShareKobo(amount, (await payingPatients(admin, cover.hospital_id, now.toISOString(), uid)) + 1);
    const { error: e } = await admin
      .from("hospital_patients")
      .update({ paid_until: nextPaidUntil(cover).toISOString(), status: "active", paused_left_ms: null })
      .eq("id", cover.id);
    if (e) return "Could not add the days. Try again.";
    if (share > 0)
      await admin.from("clinician_earnings").upsert(
        {
          reference,
          kind: "dietitian",
          hospital_id: cover.hospital_id,
          source_hospital_id: cover.hospital_id,
          patient_user_id: uid,
          payment_amount: amount,
          rate: Math.round((share / amount) * 10_000) / 10_000,
          amount: share,
          earned_at: now.toISOString(),
        },
        { onConflict: "reference,kind", ignoreDuplicates: true },
      );
    return null;
  }
  if (cover) return null; // the hospital is paid by hand

  const { data: sub, error: subErr } = await admin.from("subscriptions").select("*").eq("user_id", uid).maybeSingle();
  if (subErr) return "Could not read their plan. Try again.";
  const end = sub?.current_period_end ? Date.parse(sub.current_period_end) : 0;
  const live = !!sub && (sub.status === "active" || sub.status === "non-renewing") && end > now.getTime();
  const tier = (sub?.tier as Tier) ?? "plus"; // somebody still on the free week keeps what it gives
  if (live) {
    const { error: e } = await admin
      .from("subscriptions")
      .update({ current_period_end: new Date(end + MONTH).toISOString(), updated_at: now.toISOString() })
      .eq("user_id", uid);
    if (e) return "Could not add the days. Try again.";
  } else {
    // amount 0: a gift is never counted as a paying customer.
    await upsertSubscription(admin, {
      user_id: uid,
      status: "active",
      current_period_end: new Date(now.getTime() + MONTH).toISOString(),
      amount: 0,
      tier,
      updated_at: now.toISOString(),
    });
  }
  await earnCreatorFee(admin, { uid, reference, amount: TIER_AMOUNTS[tier], paidAt: now.toISOString() });
  return null;
}
