import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";
import { giveMonth } from "@/lib/rewardPrizes";
import { listBanks, resolveAccount } from "@/lib/paystackBanks";
import { forgetBoard, rewardSettings, saveRewardSettings } from "@/lib/rewardsServer";

export const dynamic = "force-dynamic";
const MONTH = 30 * 86_400_000;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

type Claim = { id: string; user_id: string | null; prize: string; status: string; choice: string | null };

/** POST { action: "switch", on } | { action: "paid" | "undo", id } | { action: "refuse", id, reason }
 *  | { action: "bank", userId, bankCode, accountNumber } | { action: "bank_delete", userId }. */
export async function POST(request: Request) {
  if (!(await isAdmin())) return bad("Not allowed", 401);
  const body = await request.json().catch(() => ({}));
  const admin = createAdminClient();

  if (body.action === "switch") {
    const s = await rewardSettings(admin);
    if (!s) return bad("Run rewards-schema.sql in Supabase first.", 503);
    // Points count from the first time it is switched on, and keep that date after.
    const ok = await saveRewardSettings(admin, { on: body.on === true, start: s.start ?? (body.on === true ? new Date().toISOString() : null) });
    forgetBoard();
    return ok ? NextResponse.json({ ok: true }) : bad("This did not save. Try again.", 503);
  }

  // A member's own bank details, corrected or removed by hand.
  if (body.action === "bank_delete") {
    const { error } = await admin.from("user_bank_accounts").delete().eq("user_id", String(body.userId ?? ""));
    return error ? bad("This did not delete. Try again.", 503) : NextResponse.json({ ok: true });
  }
  if (body.action === "bank") {
    const bank = (await listBanks()).find((b) => b.code === String(body.bankCode ?? ""));
    if (!bank) return bad("Please choose the bank.");
    const accountNumber = String(body.accountNumber ?? "").replace(/\D/g, "");
    const r = await resolveAccount(accountNumber, bank.code);
    if (!r.ok) return bad(r.error);
    const { data: done } = await admin
      .from("user_bank_accounts")
      .update({ bank_name: bank.name, bank_code: bank.code, account_number: accountNumber, account_name: r.name, updated_at: new Date().toISOString() })
      .eq("user_id", String(body.userId ?? ""))
      .select("user_id");
    return done?.length ? NextResponse.json({ ok: true, accountName: r.name }) : bad("This did not save. Try again.", 503);
  }

  const { data } = await admin.from("reward_claims").select("id,user_id,prize,status,choice").eq("id", String(body.id ?? "")).maybeSingle();
  const claim = data as Claim | null;
  if (!claim) return bad("That prize was not found.", 404);
  const move = async (from: string, to: Record<string, unknown>) => {
    const { data: done } = await admin.from("reward_claims").update(to).eq("id", claim.id).eq("status", from).select("id");
    return !!done?.length;
  };
  const now = new Date().toISOString();

  if (body.action === "refuse") {
    const reason = String(body.reason ?? "").trim().slice(0, 300);
    if (!reason) return bad("Type the reason. The person sees it.");
    return (await move("waiting", { status: "refused", reason, decided_at: now })) ? NextResponse.json({ ok: true }) : bad("This was already decided.", 409);
  }
  if (body.action === "undo") {
    if (claim.prize === "free_month" && claim.status === "paid") return bad("The 30 days were already added. Change them on the person's account.", 409);
    return (await move(claim.status, { status: "waiting", reason: null, decided_at: null, paid_account: null }))
      ? NextResponse.json({ ok: true })
      : bad("This changed while you were looking. Reload the page.", 409);
  }
  if (body.action === "paid") {
    if (!claim.user_id) return bad("This account was deleted.", 409);
    if (claim.status !== "waiting") return bad("This was already decided.", 409);
    let account: string | null = null;
    if (claim.prize === "cash") {
      const { data: bank } = await admin.from("user_bank_accounts").select("account_number,bank_name").eq("user_id", claim.user_id).maybeSingle();
      if (!bank?.account_number) return bad("They have not given a bank account yet.", 409);
      account = `${bank.bank_name}:${bank.account_number}`;
      // One bank account wins the cash once in 30 days.
      const { data: same } = await admin
        .from("reward_claims")
        .select("id")
        .eq("status", "paid")
        .eq("paid_account", account)
        .gte("decided_at", new Date(Date.now() - MONTH).toISOString())
        .limit(1);
      if (same?.length) return bad("This bank account was already paid a reward in the last 30 days.", 409);
    }
    if (claim.prize === "meter" && !claim.choice) return bad("They have not picked a meter or strips yet.", 409);
    // Taken first, so two clicks can never give two months.
    if (!(await move("waiting", { status: "paid", decided_at: now, paid_account: account }))) return bad("This was already decided.", 409);
    if (claim.prize === "free_month") {
      const problem = await giveMonth(admin, claim.user_id, claim.id);
      if (problem) {
        await move("paid", { status: "waiting", decided_at: null });
        return bad(problem, 503);
      }
    }
    return NextResponse.json({ ok: true });
  }
  return bad("Unknown action.");
}
