import { createAdminClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/adminFetch";
import { isInternalEmail } from "@/lib/internalAccounts";
import type { ExpenseRow, IncomeRow, LoanMoveRow } from "@/lib/financeConfig";
import type { FinanceInput } from "@/lib/finance";

/**
 * Everything the finance screens need, read once, with our own test and demo
 * accounts left out exactly as on the dashboard.
 *
 * `ready` is false until supabase/finance-schema.sql has been run. The money
 * that comes from Paystack still shows; the typed-in ledgers read as empty and
 * the forms stay off, rather than the page breaking.
 */
export async function loadFinance(): Promise<{ input: FinanceInput; ready: boolean }> {
  const admin = createAdminClient();
  const [profiles, subs, payments, commissions, payouts, expenses, income, loans, careFees, carePayouts, creatorFees, creatorPayouts, inviteFees, prizes] = await Promise.all([
    fetchAll<{ id: string; email: string }>(() => admin.from("profiles").select("id,email")),
    fetchAll<{ user_id: string; status: string; current_period_end: string | null; amount: number | null }>(
      () => admin.from("subscriptions").select("user_id,status,current_period_end,amount"),
    ),
    fetchAll<{ user_id: string | null; email: string | null; amount: number; status: string; paid_at: string | null }>(
      () => admin.from("payments").select("user_id,email,amount,status,paid_at"),
    ),
    fetchAll<{ user_id: string | null; amount: number; earned_at: string }>(() =>
      admin.from("commissions").select("user_id,amount,earned_at"),
    ),
    fetchAll<{ amount: number; paid_at: string }>(() => admin.from("payouts").select("amount,paid_at")),
    fetchAll<ExpenseRow>(() =>
      admin
        .from("finance_expenses")
        .select("id,spent_on,amount,category,description,vendor,paid_by")
        .order("spent_on", { ascending: false }),
    ),
    fetchAll<IncomeRow>(() =>
      admin
        .from("finance_income")
        .select("id,received_on,amount,kind,source,note")
        .order("received_on", { ascending: false }),
    ),
    fetchAll<LoanMoveRow>(() =>
      admin
        .from("founder_loan_moves")
        .select("id,founder,kind,happened_on,amount,note")
        .order("happened_on", { ascending: false }),
    ),
    // Care fees to Glufloat doctors, field agents and advisors
    // (supabase/doctors-schema.sql). A cost, exactly like a partner
    // commission. Empty until that SQL runs.
    fetchAll<{ patient_user_id: string | null; amount: number; earned_at: string }>(() =>
      admin.from("clinician_earnings").select("patient_user_id,amount,earned_at"),
    ),
    fetchAll<{ amount: number; created_at: string; status: string }>(() => admin.from("earning_payouts").select("amount,created_at,status")),
    // Creator partners' shares (supabase/creator-partners-schema.sql). A cost
    // like every commission. Empty until that SQL runs.
    fetchAll<{ user_id: string | null; amount: number; earned_at: string }>(() => admin.from("creator_earnings").select("user_id,amount,earned_at")),
    fetchAll<{ amount: number; created_at: string }>(() => admin.from("creator_payouts").select("amount,created_at")),
    // Invite money to members (supabase/invite-earnings-schema.sql), in kobo
    // like every amount here. A cost when earned; paid when paid_at is set.
    // Empty until that SQL runs.
    fetchAll<{ referred_user_id: string | null; amount_kobo: number; created_at: string; paid_at: string | null }>(() =>
      admin.from("invite_earnings").select("referred_user_id,amount_kobo,created_at,paid_at"),
    ),
    // Cash rewards paid to members (supabase/rewards-schema.sql). A cost on the
    // day it is paid: until then Glufloat may still refuse it.
    fetchAll<{ amount_kobo: number; decided_at: string }>(() =>
      admin.from("reward_claims").select("amount_kobo,decided_at").eq("status", "paid").eq("prize", "cash"),
    ),
  ]);

  const internal = new Set(profiles.rows.filter((p) => isInternalEmail(p.email)).map((p) => p.id));
  const real = (uid: string | null | undefined) => !uid || !internal.has(uid);

  const input: FinanceInput = {
    payments: payments.rows
      .filter((p) => p.status === "success" && p.paid_at && real(p.user_id) && !isInternalEmail(p.email))
      .map((p) => ({
        at: new Date(p.paid_at as string).getTime(),
        amount: p.amount || 0,
        payer: p.user_id ?? (p.email ?? "").toLowerCase(),
      })),
    subs: subs.rows
      .filter((s) => real(s.user_id))
      .map((s) => ({
        status: s.status,
        end: s.current_period_end ? new Date(s.current_period_end).getTime() : null,
        amount: s.amount,
      })),
    commissions: [
      ...commissions.rows.filter((c) => real(c.user_id)).map((c) => ({ at: new Date(c.earned_at).getTime(), amount: c.amount })),
      ...careFees.rows.filter((c) => real(c.patient_user_id)).map((c) => ({ at: new Date(c.earned_at).getTime(), amount: Number(c.amount) })),
      ...creatorFees.rows.filter((c) => real(c.user_id)).map((c) => ({ at: new Date(c.earned_at).getTime(), amount: Number(c.amount) })),
      ...inviteFees.rows.filter((c) => real(c.referred_user_id)).map((c) => ({ at: new Date(c.created_at).getTime(), amount: Number(c.amount_kobo) })),
      ...prizes.rows.map((c) => ({ at: new Date(c.decided_at).getTime(), amount: Number(c.amount_kobo) })),
    ],
    payouts: [
      ...payouts.rows.map((p) => ({ at: new Date(p.paid_at).getTime(), amount: p.amount })),
      ...carePayouts.rows.filter((p) => p.status === "paid").map((p) => ({ at: new Date(p.created_at).getTime(), amount: Number(p.amount) })),
      ...creatorPayouts.rows.map((p) => ({ at: new Date(p.created_at).getTime(), amount: Number(p.amount) })),
      ...inviteFees.rows.filter((p) => p.paid_at).map((p) => ({ at: new Date(p.paid_at as string).getTime(), amount: Number(p.amount_kobo) })),
      ...prizes.rows.map((c) => ({ at: new Date(c.decided_at).getTime(), amount: Number(c.amount_kobo) })),
    ],
    expenses: expenses.rows,
    income: income.rows,
    loans: loans.rows,
    now: Date.now(),
  };
  return { input, ready: expenses.ok && income.ok && loans.ok };
}
