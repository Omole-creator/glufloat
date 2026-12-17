import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { adminOrJob } from "@/lib/jobAuth";
import { isInternalEmail } from "@/lib/internalAccounts";
import { PHONE_LOGIN_DOMAIN } from "@/lib/phoneLogin";
import { sendEmail } from "@/lib/notify";
import { SITE_URL } from "@/lib/site";
import {
  lagosDay,
  planDue,
  planLastDay,
  planReminderEmail,
  reminderKey,
  trialDue,
  trialReminderEmail,
} from "@/lib/renewalReminder";

export const dynamic = "force-dynamic";

/**
 * "3 days left" emails (founder, 2026-12-17), for paid plans AND the free
 * trial. Run once a day by Vercel Cron (vercel.json, 07:00 UTC = 8am Lagos),
 * which sends `Authorization: Bearer <CRON_SECRET>`. The admin (cookie) or a
 * Glufloat job (x-outreach-secret) may also call it; `?dry=1` lists who is
 * due without sending anything, and `?dry=1&on=2026-12-23` asks about another
 * day (8am Lagos that day). `on` is ignored unless it is a dry run.
 *
 * Plan: a paid Glufloat plan (amount above 0, so the free grants are left out)
 * on the day its banner reads "ends in 3 days".
 * Trial: the free trial on the day its badge reads "3 days left", and only for
 * somebody with no live paid plan (a payer is "subscribed", not on trial).
 * Never our own accounts, never a phone-only account (no real inbox), never
 * somebody a hospital or dietitian covers right now.
 */
function isCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization");
  if (!secret || !given) return false;
  const a = Buffer.from(`Bearer ${secret}`);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Due = { kind: "plan" | "trial"; userId: string; tier?: string | null; periodEnd?: string; trialStart?: string };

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
  const DAY = 86_400_000;

  const [subsRes, trialsRes, liveRes] = await Promise.all([
    db
      .from("subscriptions")
      .select("user_id,tier,amount,current_period_end")
      .gt("current_period_end", new Date(now).toISOString())
      .lt("current_period_end", new Date(now + 6 * DAY).toISOString())
      .gt("amount", 0),
    db
      .from("profiles")
      .select("id,trial_start")
      .gt("trial_start", new Date(now - 9 * DAY).toISOString())
      .lt("trial_start", new Date(now).toISOString()),
    db.from("subscriptions").select("user_id").gt("current_period_end", new Date(now).toISOString()),
  ]);
  const err = subsRes.error ?? trialsRes.error ?? liveRes.error;
  if (err) return NextResponse.json({ error: err.message }, { status: 500 });

  const paying = new Set((liveRes.data ?? []).map((r) => r.user_id as string));
  const due: Due[] = [
    ...(subsRes.data ?? [])
      .filter((s) => s.user_id && planDue(s.current_period_end, now))
      .map((s) => ({ kind: "plan" as const, userId: s.user_id as string, tier: s.tier, periodEnd: s.current_period_end })),
    ...(trialsRes.data ?? [])
      .filter((p) => p.trial_start && !paying.has(p.id) && trialDue(p.trial_start, now))
      .map((p) => ({ kind: "trial" as const, userId: p.id as string, trialStart: p.trial_start as string })),
  ];
  if (!due.length) return NextResponse.json({ due: 0, sent: 0, results: [] });

  const ids = [...new Set(due.map((d) => d.userId))];
  const [{ data: profiles }, { data: covered }] = await Promise.all([
    db.from("profiles").select("id,name,email").in("id", ids),
    db.from("hospital_patients").select("user_id,hospitals(kind,status)").in("user_id", ids).eq("status", "active"),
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

  const appUrl = `${SITE_URL}/app`;
  const results: { kind: string; user: string; ok: boolean; detail: string }[] = [];
  for (const d of due) {
    const p = (profiles ?? []).find((x) => x.id === d.userId);
    const email = (p?.email ?? "").trim();
    const masked = email.replace(/^(.{2}).*@/, "$1***@");
    const push = (ok: boolean, detail: string) => results.push({ kind: d.kind, user: masked || "no email", ok, detail });
    if (!email || isInternalEmail(email) || email.toLowerCase().endsWith(`@${PHONE_LOGIN_DOMAIN}`)) {
      push(false, "Skipped: no real inbox, or our own account.");
      continue;
    }
    if (coveredIds.has(d.userId)) {
      push(false, "Skipped: covered by a hospital or dietitian.");
      continue;
    }
    if (dry) {
      push(true, `Due${d.tier ? ` (${d.tier})` : ""}. Not sent: dry run.`);
      continue;
    }
    const mail =
      d.kind === "plan"
        ? planReminderEmail({ name: p?.name ?? null, tier: d.tier ?? null, periodEndIso: d.periodEnd!, appUrl })
        : trialReminderEmail({ name: p?.name ?? null, trialStartIso: d.trialStart!, appUrl });
    const day = lagosDay(d.kind === "plan" ? planLastDay(d.periodEnd!) : new Date(d.trialStart!).getTime());
    const key = await reminderKey(d.kind, d.userId, day);
    const r = await sendEmail(email, mail.subject, mail.html, mail.text, `${d.kind}-reminder`, key);
    push(r.ok, r.detail);
  }
  return NextResponse.json({ due: due.length, sent: results.filter((r) => r.ok && !dry).length, dry, results });
}
