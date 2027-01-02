import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isPhoneLoginEmail } from "./phoneLogin";
import { sendEmail } from "./notify";

/**
 * Proof that a member owns their email (founder, 2027-01-02): a 6-digit code,
 * asked ONLY when they want to receive a reward, never at sign-up. Kept in
 * email_proofs, which only the server can read or write. Server only.
 */
const LIVES_MS = 15 * 60000;
const WAIT_MS = 60000;
const SENDS_A_DAY = 5;
const TRIES = 5;

type Row = { email: string; code_hash: string | null; expires_at: string | null; tries: number; sent_at: string | null; sends: number; verified_at: string | null };
export type ProofAnswer = { ok: true } | { ok: false; status: number; body: { error?: string; needCode?: true; email?: string } };

const hash = (uid: string, code: string) => createHash("sha256").update(`${uid}|${code}`).digest("hex");
const missing = (code: string | undefined) => code === "42P01" || code === "PGRST205";

/**
 * Carry on when the email is proven. Otherwise a code is sent (or the one they
 * typed is checked), and the caller hands the answer to the screen.
 * A phone-only account has no inbox, so it passes: /admin/rewards says so, and
 * every prize is approved by hand.
 */
export async function proveEmail(
  admin: SupabaseClient,
  user: { id: string; email?: string | null },
  input: { code?: unknown; resend?: unknown },
  send: typeof sendEmail = sendEmail,
  now = Date.now(),
): Promise<ProofAnswer> {
  const email = (user.email ?? "").trim().toLowerCase();
  if (!email || isPhoneLoginEmail(email)) return { ok: true };
  const { data, error } = await admin.from("email_proofs").select("*").eq("user_id", user.id).maybeSingle();
  // Before the SQL has run, rewards work as they did.
  if (error) return missing(error.code) ? { ok: true } : { ok: false, status: 503, body: { error: "This did not save. Please try again." } };
  // A changed email has to be proven again.
  const row = data && (data as Row).email === email ? (data as Row) : null;
  if (row?.verified_at) return { ok: true };

  const ask = (status: number, error?: string): ProofAnswer => ({ ok: false, status, body: { needCode: true, email, ...(error ? { error } : {}) } });
  const live = !!row?.code_hash && !!row.expires_at && new Date(row.expires_at).getTime() > now;
  const typed = String(input.code ?? "").replace(/\D/g, "");

  if (typed && !input.resend) {
    if (!row || !live) return ask(400, "That code is too old. Tap Send a new code.");
    if (row.tries >= TRIES) return ask(429, "Too many tries. Tap Send a new code.");
    // Count the try first, and only once, so guesses sent together cannot all get in.
    const { data: counted } = await admin
      .from("email_proofs")
      .update({ tries: row.tries + 1 })
      .eq("user_id", user.id)
      .eq("tries", row.tries)
      .eq("code_hash", row.code_hash)
      .select("user_id");
    if (!counted?.length) return ask(409, "Please try that code again.");
    if (!timingSafeEqual(Buffer.from(hash(user.id, typed)), Buffer.from(row.code_hash as string))) return ask(400, "That code is not right. Please check your email.");
    const { error: e } = await admin
      .from("email_proofs")
      .update({ verified_at: new Date(now).toISOString(), code_hash: null })
      .eq("user_id", user.id);
    return e ? { ok: false, status: 503, body: { error: "This did not save. Please try again." } } : { ok: true };
  }

  const last = data ? (data as Row).sent_at : null;
  const since = last ? now - new Date(last).getTime() : Infinity;
  if (since < WAIT_MS) return input.resend || !live ? ask(429, "Please wait one minute, then ask for a new code.") : ask(200);
  // A code they already have still works: do not send another unless asked.
  if (live && !input.resend) return ask(200);
  const sends = since < 86400000 ? (data as Row).sends : 0;
  if (sends >= SENDS_A_DAY) return ask(429, "We have sent enough codes for today. Please try again tomorrow.");

  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  const { error: e } = await admin.from("email_proofs").upsert({
    user_id: user.id,
    email,
    code_hash: hash(user.id, code),
    expires_at: new Date(now + LIVES_MS).toISOString(),
    tries: 0,
    sent_at: new Date(now).toISOString(),
    sends: sends + 1,
    verified_at: null,
  });
  if (e) return { ok: false, status: 503, body: { error: "This did not save. Please try again." } };
  const html = `<div style="font-family:Arial,sans-serif;color:#0c2a47;max-width:480px">
<p style="font-size:16px;margin:0 0 12px">Your Glufloat code is:</p>
<p style="font-size:34px;font-weight:bold;letter-spacing:6px;color:#1b5faa;margin:0 0 12px">${code}</p>
<p style="font-size:15px;line-height:1.5;margin:0">Type it in Glufloat to get your reward. It works for 15 minutes. Do not give it to anybody. We will never ask you for it.</p>
</div>`;
  const sent = await send(
    email,
    "Your Glufloat code",
    html,
    `Your Glufloat code is ${code}\n\nType it in Glufloat to get your reward. It works for 15 minutes. Do not give it to anybody. We will never ask you for it.`,
    "email-code",
  );
  if (!sent.ok) {
    // Nothing went, so let them ask again straight away.
    await admin.from("email_proofs").update({ sent_at: null, code_hash: null }).eq("user_id", user.id);
    return { ok: false, status: 503, body: { error: "We could not send your code just now. Please try again in a few minutes." } };
  }
  return ask(200);
}
