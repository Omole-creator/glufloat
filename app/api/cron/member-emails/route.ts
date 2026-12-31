import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { adminOrJob } from "@/lib/jobAuth";
import { FOUNDER_INBOX } from "@/lib/notify";
import { SITE_URL } from "@/lib/site";
import { lagosDay } from "@/lib/renewalReminder";
import { KIND_LABEL, MEMBER_EMAIL_KINDS, composeMemberEmail, type MemberEmailKind } from "@/lib/memberEmails";
import { dueMemberEmails, emailsPaused, type DueEmail } from "@/lib/memberEmailsServer";
import {
  NAME_TAG,
  UNSUB_HREF,
  clearAutoLists,
  createCampaign,
  deleteCampaign,
  deleteList,
  emailHtml,
  listSenders,
  mailyteConfigured,
  makeAutoList,
  preflight,
  sendCampaign,
  testSend,
} from "@/lib/mailyte";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const FROM = "care@glufloat.com";
/** The first morning they go out (released the day before, founder 2026-12-23). */
const FIRST_DAY = "2026-12-24";

function isCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization");
  if (!secret || !given) return false;
  const a = Buffer.from(`Bearer ${secret}`);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

function email(kind: MemberEmailKind, extra: boolean) {
  const m = composeMemberEmail(kind, SITE_URL, NAME_TAG, extra);
  return {
    subject: m.subject,
    html: emailHtml(m.subject, m.body),
    text: `${m.text}\n\n--\nGlufloat. www.glufloat.com\nStop these emails: ${UNSUB_HREF}`,
  };
}

/**
 * The automatic emails to patients and family members (lib/memberEmails.ts),
 * once a day at 7am Lagos (vercel.json, 06:00 UTC).
 *
 * They go through Mailyte CAMPAIGNS, not `POST /messages`: Mailyte keeps
 * marketing and receipts apart, and campaigns carry the "Stop these emails"
 * handling. One campaign per kind of email, to a list made for that morning.
 *
 * Each person's row in `member_emails` is written BEFORE sending, and its
 * primary key (person, day) is the lock: a second run the same day finds
 * nobody left. If a send fails, those rows are taken back.
 *
 * Admin or a Glufloat job may call it with:
 *   ?dry=1   who would get what now. Sends and writes nothing.
 *   ?test=1  one copy of every email, only to our own inbox.
 * A real send is the scheduler's alone.
 */
export async function GET(request: Request) {
  const cron = isCron(request);
  if (!cron && !(await adminOrJob(request))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const dry = params.get("dry") === "1";
  const test = params.get("test") === "1";
  if (!cron && !dry && !test) return NextResponse.json({ error: "Add ?dry=1 or ?test=1." }, { status: 400 });

  const db = createAdminClient();
  const now = Date.now();
  const today = lagosDay(now);

  if (test) {
    if (!mailyteConfigured()) return NextResponse.json({ error: "Mailyte is not connected." }, { status: 400 });
    const sender = (await listSenders()).find((s) => s.email.toLowerCase() === FROM && s.verified);
    if (!sender) return NextResponse.json({ error: `${FROM} is not a verified sender.` }, { status: 500 });
    const list = await makeAutoList(today, "test", [{ email: FOUNDER_INBOX, name: "Omole", who: "unset", vars: { milestone: "2", next_milestone: "3", points_left: "287 more points" } }]);
    const results: Record<string, unknown> = {};
    try {
      for (const kind of MEMBER_EMAIL_KINDS) {
        let id = "";
        try {
          const m = email(kind, true);
          id = await createCampaign({ senderId: sender.id, ...m, subject: `[Test] ${m.subject}`, listIds: [list.id] });
          const check = await preflight(id);
          const r = await testSend(id, [FOUNDER_INBOX]);
          results[kind] = { sent: r.sent, problems: r.problems, sendable: check.sendable, blockers: check.blockers, recipients: check.recipients, stopLink: check.hasUnsub };
        } catch (e) {
          results[kind] = { error: e instanceof Error ? e.message : "failed" };
        }
        if (id) await deleteCampaign(id);
      }
    } finally {
      await deleteList(list.id);
    }
    return NextResponse.json({ test: true, to: FOUNDER_INBOX, results });
  }

  if (cron && today < FIRST_DAY) return NextResponse.json({ day: today, sent: 0, starts: FIRST_DAY });

  let due: DueEmail[];
  let considered = 0;
  try {
    if (cron && (await emailsPaused(db))) return NextResponse.json({ paused: true, sent: 0 });
    ({ due, considered } = await dueMemberEmails(db, now));
  } catch (e) {
    // Includes "member_emails is not there yet": nothing goes out until #48 runs.
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not read the database.", sent: 0 }, { status: 503 });
  }
  const counts = Object.fromEntries(MEMBER_EMAIL_KINDS.map((k) => [KIND_LABEL[k], due.filter((d) => d.kind === k).length]));
  if (dry) {
    return NextResponse.json({
      dry: true,
      day: today,
      considered,
      due: due.length,
      counts,
      people: due.map((d) => ({ kind: d.stored, user: d.email.replace(/^(.{2}).*@/, "$1***@") })),
    });
  }

  if (!due.length) return NextResponse.json({ day: today, sent: 0, counts });
  if (!mailyteConfigured()) return NextResponse.json({ error: "Mailyte is not connected.", sent: 0 }, { status: 500 });
  const results: { kind: string; sent: number; detail: string }[] = [];
  try {
    const sender = (await listSenders()).find((s) => s.email.toLowerCase() === FROM && s.verified);
    if (!sender) throw new Error(`${FROM} is not a verified sender.`);
    // One campaign per email, and one more for the people who get its extra line.
    for (const [kind, extra] of MEMBER_EMAIL_KINDS.flatMap((k) => [[k, false], [k, true]] as const)) {
      const wanted = due.filter((d) => d.kind === kind && d.extra === extra);
      if (!wanted.length) continue;
      // The lock: only the rows this run really inserted come back.
      const { data: got, error } = await db
        .from("member_emails")
        .upsert(wanted.map((d) => ({ user_id: d.userId, day: today, kind: d.stored })), { onConflict: "user_id,day", ignoreDuplicates: true })
        .select("user_id");
      if (error) {
        results.push({ kind, sent: 0, detail: error.message });
        continue;
      }
      const mine = new Set((got ?? []).map((r) => r.user_id as string));
      const people = wanted.filter((d) => mine.has(d.userId));
      if (!people.length) continue;
      const release = async (ids: string[]) => {
        if (ids.length) await db.from("member_emails").delete().eq("day", today).in("user_id", ids);
      };
      let campaign = "";
      let sending = false;
      try {
        const list = await makeAutoList(today, kind, people);
        await release(people.filter((p) => list.failed.includes(p.email)).map((p) => p.userId));
        campaign = await createCampaign({ senderId: sender.id, ...email(kind, extra), listIds: [list.id] });
        const check = await preflight(campaign);
        if (check.recipients > people.length) throw new Error("The list holds more people than it should.");
        if (!check.sendable) throw new Error(check.blockers.map((b) => b.message).join(" ") || "Mailyte would not send it.");
        // From here a lost answer may still have sent it, so the rows stay.
        sending = true;
        await sendCampaign(campaign);
        results.push({ kind, sent: check.recipients, detail: "Sent." });
      } catch (e) {
        if (!sending) {
          await release(people.map((p) => p.userId));
          if (campaign) await deleteCampaign(campaign);
        }
        results.push({ kind, sent: 0, detail: e instanceof Error ? e.message : "failed" });
      }
    }
    await clearAutoLists(lagosDay(now - 5 * 86_400_000));
  } catch (e) {
    results.push({ kind: "all", sent: 0, detail: e instanceof Error ? e.message : "failed" });
  }
  console.log("member-emails", today, JSON.stringify(results));
  return NextResponse.json({ day: today, sent: results.reduce((n, r) => n + r.sent, 0), counts, results });
}
