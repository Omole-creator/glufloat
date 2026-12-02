import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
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

  const body = await request.json().catch(() => ({}));
  const bankCode = String(body.bankCode ?? "").trim();
  const accountNumber = String(body.accountNumber ?? "").replace(/\D/g, "");
  const bank = (await listBanks()).find((b) => b.code === bankCode);
  if (!bank) return NextResponse.json({ error: "Please choose your bank." }, { status: 400 });
  const r = await resolveAccount(accountNumber, bankCode);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });

  const { error } = await createAdminClient()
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
