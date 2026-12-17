/**
 * The "your plan ends in 3 days" email (founder, 2026-12-17). Payment is a
 * one-time Paystack page, so nothing renews by itself: a paying member whose
 * month ran out on 9 December lapsed with no reminder but the in-app banner,
 * which only shows to somebody who happens to open the app.
 *
 * Pure: who is due, and the words. The daily route
 * (app/api/cron/renewal-reminders) reads the database and sends.
 * Test: npx tsx scripts/renewal-reminder-test.ts
 */
import type { Tier } from "@/lib/pricing";

export const REMINDER_DAYS_BEFORE = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const WAT_MS = 60 * 60 * 1000;

/** The Lagos calendar day of a moment, "2026-12-26". */
export function lagosDay(ms: number): string {
  return new Date(ms + WAT_MS).toISOString().slice(0, 10);
}

/**
 * Due today if the plan ends on the Lagos day exactly 3 days from today.
 * Matching a calendar day, not a 72-hour window, is what makes a once-a-day
 * job send each person one email: every end date matches on one day only.
 */
export function isDueForReminder(periodEndIso: string, nowMs: number): boolean {
  const end = new Date(periodEndIso).getTime();
  if (!Number.isFinite(end) || end <= nowMs) return false;
  return lagosDay(lastMoment(end)) === lagosDay(nowMs + REMINDER_DAYS_BEFORE * DAY_MS);
}

/**
 * The last moment they still have Glufloat. A plan that ends at exactly
 * midnight Lagos time ends as that day starts, so their last day is the one
 * before: the email names that day, and counts its 3 days from it.
 */
function lastMoment(endMs: number): number {
  return endMs - 1;
}

const PLAN_NAME: Record<Tier, string> = {
  basic: "Glufloat Basic",
  plus: "Glufloat Plus",
  dietitian: "Glufloat Premium",
};

export function planName(tier: string | null | undefined): string {
  return PLAN_NAME[(tier ?? "basic") as Tier] ?? "Glufloat";
}

function longDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Lagos",
  });
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export function reminderEmail(args: { name: string | null; tier: string | null; periodEndIso: string; appUrl: string }) {
  const first = (args.name ?? "").trim().split(/\s+/)[0] || "there";
  const plan = planName(args.tier);
  const when = longDate(lastMoment(new Date(args.periodEndIso).getTime()));
  const subject = `Your ${plan} plan ends in 3 days`;
  const lines = [
    `Your ${plan} plan ends on ${when}. That is your last day.`,
    "Renew before then to keep getting your meals for each day.",
    "Any days you still have are added to your new month, so you lose nothing by renewing early.",
  ];
  const text = [
    `Hello ${first},`,
    "",
    ...lines,
    "",
    `Renew here: ${args.appUrl}`,
    'Open Glufloat and tap "Renew" at the top of the screen.',
    "",
    "Glufloat",
  ].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;color:#0c2a47;max-width:560px">
<div style="background:#1b5faa;color:#fff;padding:18px 22px;border-radius:14px 14px 0 0;font-size:20px;font-weight:bold">Glufloat</div>
<div style="border:1px solid #e3e9f1;border-top:0;border-radius:0 0 14px 14px;padding:22px">
<p style="margin:0 0 12px;font-size:16px">Hello ${esc(first)},</p>
${lines.map((l) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5">${esc(l)}</p>`).join("\n")}
<p style="margin:6px 0 18px"><a href="${esc(args.appUrl)}" style="background:#3e9b4f;color:#fff;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:16px">Renew my plan</a></p>
<p style="margin:0;font-size:14px;color:#5a6b80;line-height:1.5">Open Glufloat and tap "Renew" at the top of the screen.</p>
</div></div>`;
  return { subject, html, text };
}

/**
 * A fixed key for one person and one end date, shaped like the ULID keys
 * Mailyte already accepts from lib/directEmail.ts. If the job runs twice on
 * one day, Mailyte answers the second send with the first instead of emailing
 * again.
 */
export async function reminderKey(userId: string, periodEndIso: string): Promise<string> {
  const chars = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const data = new TextEncoder().encode(`renewal:${userId}:${lagosDay(lastMoment(new Date(periodEndIso).getTime()))}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  let out = "";
  for (let i = 0; i < 26; i++) out += chars[hash[i] % 32];
  return out;
}
