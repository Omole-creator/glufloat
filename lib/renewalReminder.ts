/**
 * The "3 days left" emails (founder, 2026-12-17). Payment is a one-time
 * Paystack page, so nothing renews by itself, and the free trial ends with no
 * card on file: a paying member whose month ran out on 9 December lapsed with
 * no reminder but the in-app banner, which only shows to somebody who happens
 * to open the app.
 *
 * Two emails, each on the day the APP shows "3 days":
 *   plan   a paid Glufloat plan, when its banner reads "ends in 3 days"
 *          (lib/account.ts: ceil of the time left, in whole days)
 *   trial  the 7-day free trial, when the badge reads "Free trial: 3 days
 *          left" (TRIAL_DAYS minus Lagos calendar days since it started)
 *
 * Pure: who is due, and the words. The daily route
 * (app/api/cron/renewal-reminders) reads the database and sends.
 * Test: npx tsx scripts/renewal-reminder-test.ts
 */
import type { Tier } from "@/lib/pricing";
import { TRIAL_DAYS } from "@/lib/trial";

export const REMINDER_DAYS_LEFT = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const WAT_MS = 60 * 60 * 1000;

/** The Lagos calendar day of a moment, "2026-12-26". */
export function lagosDay(ms: number): string {
  return new Date(ms + WAT_MS).toISOString().slice(0, 10);
}

/**
 * The job's own moment for a run: 8am Lagos on the day it runs. The job is
 * scheduled for 8am but Vercel may start it up to an hour late; counting from
 * a fixed hour means a late start can never move anybody to a different day,
 * so each person matches on exactly one day.
 */
export function runMoment(nowMs: number): number {
  return Date.parse(`${lagosDay(nowMs)}T07:00:00Z`);
}

/** Days left on a paid plan, the way the app's banner counts them. */
export function planDaysLeft(periodEndIso: string, atMs: number): number {
  const end = new Date(periodEndIso).getTime();
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, Math.ceil((end - atMs) / DAY_MS));
}

/** Days left on the free trial, the way the app's badge counts them. */
export function trialDaysLeft(trialStartIso: string, atMs: number): number {
  const start = new Date(trialStartIso).getTime();
  if (!Number.isFinite(start)) return 0;
  const days = Math.round((Date.parse(lagosDay(atMs)) - Date.parse(lagosDay(start))) / DAY_MS);
  return TRIAL_DAYS - Math.max(0, days);
}

export function planDue(periodEndIso: string, nowMs: number): boolean {
  return planDaysLeft(periodEndIso, runMoment(nowMs)) === REMINDER_DAYS_LEFT;
}

export function trialDue(trialStartIso: string, nowMs: number): boolean {
  return trialDaysLeft(trialStartIso, runMoment(nowMs)) === REMINDER_DAYS_LEFT;
}

/**
 * The last day they still have Glufloat. A plan that ends at exactly midnight
 * Lagos time ends as that day starts, so the day before is the last one. The
 * trial's last free day is its 7th calendar day.
 */
export function planLastDay(periodEndIso: string): number {
  return new Date(periodEndIso).getTime() - 1;
}
export function trialLastDay(trialStartIso: string): number {
  // Same rule as trialEndMs in lib/paymentGrant.ts (kept apart: that file reads
  // the database): midnight Lagos at the start of the trial's 8th day.
  const start = new Date(trialStartIso).getTime();
  const startDay = Math.floor((start + WAT_MS) / DAY_MS) * DAY_MS - WAT_MS;
  return startDay + TRIAL_DAYS * DAY_MS - 1;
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

function compose(args: { name: string | null; subject: string; lines: string[]; button: string; hint: string; appUrl: string }) {
  const first = (args.name ?? "").trim().split(/\s+/)[0] || "there";
  const text = [
    `Hello ${first},`,
    "",
    ...args.lines,
    "",
    `${args.button}: ${args.appUrl}`,
    args.hint,
    "",
    "Glufloat",
  ].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;color:#0c2a47;max-width:560px">
<div style="background:#1b5faa;color:#fff;padding:18px 22px;border-radius:14px 14px 0 0;font-size:20px;font-weight:bold">Glufloat</div>
<div style="border:1px solid #e3e9f1;border-top:0;border-radius:0 0 14px 14px;padding:22px">
<p style="margin:0 0 12px;font-size:16px">Hello ${esc(first)},</p>
${args.lines.map((l) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5">${esc(l)}</p>`).join("\n")}
<p style="margin:6px 0 18px"><a href="${esc(args.appUrl)}" style="background:#3e9b4f;color:#fff;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:16px">${esc(args.button)}</a></p>
<p style="margin:0;font-size:14px;color:#5a6b80;line-height:1.5">${esc(args.hint)}</p>
</div></div>`;
  return { subject: args.subject, html, text };
}

export function planReminderEmail(args: { name: string | null; tier: string | null; periodEndIso: string; appUrl: string }) {
  const plan = planName(args.tier);
  return compose({
    name: args.name,
    subject: `Your ${plan} plan ends in 3 days`,
    lines: [
      `Your ${plan} plan ends in 3 days. Your last day is ${longDate(planLastDay(args.periodEndIso))}.`,
      "Renew before then to keep getting your meals for each day.",
      "Any days you still have are added to your new month, so you lose nothing by renewing early.",
    ],
    button: "Renew my plan",
    hint: 'Open Glufloat and tap "Renew" at the top of the screen.',
    appUrl: args.appUrl,
  });
}

export function trialReminderEmail(args: { name: string | null; trialStartIso: string; appUrl: string }) {
  return compose({
    name: args.name,
    subject: "Your Glufloat free trial ends in 3 days",
    lines: [
      `Your free trial ends in 3 days. Your last free day is ${longDate(trialLastDay(args.trialStartIso))}.`,
      "To keep getting your meals for each day, choose a plan.",
      "If you pay now, your free days stay. Your paid days start after them.",
    ],
    button: "Choose my plan",
    hint: "Open Glufloat to choose your plan.",
    appUrl: args.appUrl,
  });
}

/**
 * A fixed key for one email to one person, shaped like the ULID keys Mailyte
 * already accepts from lib/directEmail.ts. If the job runs twice on one day,
 * Mailyte answers the second send with the first instead of emailing again.
 */
export async function reminderKey(kind: "plan" | "trial", userId: string, day: string): Promise<string> {
  const chars = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const data = new TextEncoder().encode(`reminder:${kind}:${userId}:${day}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  let out = "";
  for (let i = 0; i < 26; i++) out += chars[hash[i] % 32];
  return out;
}
