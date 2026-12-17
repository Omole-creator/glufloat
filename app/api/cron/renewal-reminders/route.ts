import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { adminOrJob } from "@/lib/jobAuth";
import { isInternalEmail } from "@/lib/internalAccounts";
import { PHONE_LOGIN_DOMAIN } from "@/lib/phoneLogin";
import { sendEmail } from "@/lib/notify";
import { SITE_URL } from "@/lib/site";
import { isDueForReminder, reminderEmail, reminderKey } from "@/lib/renewalReminder";

export const dynamic = "force-dynamic";

/**
 * "Your plan ends in 3 days" (founder, 2026-12-17). Run once a day by Vercel
 * Cron (vercel.json, 07:00 UTC = 8am Lagos), which sends
 * `Authorization: Bearer <CRON_SECRET>`. The admin (cookie) or a Glufloat job
 * (x-outreach-secret) may also call it; `?dry=1` lists who is due without
 * sending anything, and `?dry=1&on=2026-12-23` asks about another day
 * (8am Lagos that day). `on` is ignored unless it is a dry run.
 *
 * Who: a paid Glufloat plan (amount above 0, so the free grants are left out)
 * ending on the Lagos day 3 days from today. Never our own accounts, never a
 * phone-only account (no real inbox), never somebody a hospital or dietitian
 * covers right now (their access does not hang on this plan).
 */
function isCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization");
  if (!secret || !given) return false;
  const a = Buffer.from(`Bearer ${secret}`);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!isCron(request) && !(await adminOrJob(request))) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const params = new URL(request.url).searchParams;
  const dry = params.get("dry") === "1";
  const on = params.get("on");
  const onMs = dry && on && /^\d{4}-\d{2}-\d{2}$/.test(on) ? Date.parse(`${on}T07:00:00Z`) : NaN;
  const now = Number.isFinite(onMs) ? onMs : Date.now();
  const db = createAdminClient();

  // Ends from now to 5 days out; the exact Lagos day is checked below.
  const { data: subs, error } = await db
    .from("subscriptions")
    .select("user_id,tier,amount,current_period_end,status")
    .gt("current_period_end", new Date(now).toISOString())
    .lt("current_period_end", new Date(now + 5 * 86_400_000).toISOString())
    .gt("amount", 0);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const due = (subs ?? []).filter((s) => s.user_id && isDueForReminder(s.current_period_end, now));
  if (!due.length) return NextResponse.json({ due: 0, sent: 0, results: [] });

  const ids = due.map((s) => s.user_id as string);
  const [{ data: profiles }, { data: covered }] = await Promise.all([
    db.from("profiles").select("id,name,email").in("id", ids),
    db
      .from("hospital_patients")
      .select("user_id,hospitals(kind,status)")
      .in("user_id", ids)
      .eq("status", "active"),
  ]);
  const coveredIds = new Set(
    (covered ?? [])
      .filter((r) => {
        const h = r.hospitals as unknown as { kind?: string; status?: string } | null;
        // A doctor's patient pays Glufloat themselves, so they still need it.
        return h && h.kind !== "doctor" && (h.status === "active" || h.status === "pilot");
      })
      .map((r) => r.user_id as string),
  );

  const results: { user: string; ok: boolean; detail: string }[] = [];
  for (const s of due) {
    const p = (profiles ?? []).find((x) => x.id === s.user_id);
    const email = (p?.email ?? "").trim();
    const masked = email.replace(/^(.{2}).*@/, "$1***@");
    if (!email || isInternalEmail(email) || email.toLowerCase().endsWith(`@${PHONE_LOGIN_DOMAIN}`)) {
      results.push({ user: masked || "no email", ok: false, detail: "Skipped: no real inbox, or our own account." });
      continue;
    }
    if (coveredIds.has(s.user_id as string)) {
      results.push({ user: masked, ok: false, detail: "Skipped: covered by a hospital or dietitian." });
      continue;
    }
    if (dry) {
      results.push({ user: masked, ok: true, detail: `Due (${s.tier}). Not sent: dry run.` });
      continue;
    }
    const mail = reminderEmail({ name: p?.name ?? null, tier: s.tier, periodEndIso: s.current_period_end, appUrl: `${SITE_URL}/app` });
    const key = await reminderKey(s.user_id as string, s.current_period_end);
    const r = await sendEmail(email, mail.subject, mail.html, mail.text, "renewal-reminder", key);
    results.push({ user: masked, ok: r.ok, detail: r.detail });
  }
  return NextResponse.json({ due: due.length, sent: results.filter((r) => r.ok && !dry).length, dry, results });
}
