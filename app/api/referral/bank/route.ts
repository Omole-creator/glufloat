import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { proveEmail } from "@/lib/emailProof";
import { listBanks, resolveAccount } from "@/lib/paystackBanks";

export const dynamic = "force-dynamic";

/** The banks, for the form's list. */
export async function GET() {
  return NextResponse.json({ banks: await listBanks() });
}

/**
 * A member saves the bank account their invite money is paid to
 * (invite-earnings-schema.sql). Their own account only: identity comes from
 * the session. Paystack reads the name on the account before it is saved, so
 * a typo is caught now, not when money is sent.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  // Only somebody we have money for (founder, 2027-01-02): they won the cash,
  // are owed invite money, or are changing an account they already saved.
  const admin = createAdminClient();
  const [won, owed, had] = await Promise.all([
    admin.from("reward_claims").select("id").eq("user_id", user.id).eq("prize", "cash").neq("status", "refused").limit(1),
    admin.from("invite_earnings").select("id").eq("referrer_user_id", user.id).limit(1),
    admin.from("user_bank_accounts").select("user_id").eq("user_id", user.id).limit(1),
  ]);
  if (![won, owed, had].some((r) => r.data?.length)) {
    const broken = [won, owed, had].some((r) => r.error);
    return NextResponse.json(
      { error: broken ? "This did not save. Please try again." : "You can add your bank details when you win a cash reward." },
      { status: broken ? 503 : 403 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const bankCode = String(body.bankCode ?? "").trim();
  const accountNumber = String(body.accountNumber ?? "").replace(/\D/g, "");
  const bank = (await listBanks()).find((b) => b.code === bankCode);
  if (!bank) return NextResponse.json({ error: "Please choose your bank." }, { status: 400 });
  const r = await resolveAccount(accountNumber, bankCode);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });

  // A code to their email first (founder, 2027-01-02): fake accounts stop here.
  const proof = await proveEmail(admin, user, { code: body.emailCode, resend: body.resend });
  if (!proof.ok) return NextResponse.json(proof.body, { status: proof.status });

  const { error } = await admin
    .from("user_bank_accounts")
    .upsert(
      {
        user_id: user.id,
        bank_name: bank.name,
        bank_code: bank.code,
        account_number: accountNumber,
        account_name: r.name,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  if (error) return NextResponse.json({ error: "This is not ready yet. Please try again later." }, { status: 503 });
  return NextResponse.json({ ok: true, accountName: r.name });
}
