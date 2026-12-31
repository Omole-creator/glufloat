/**
 * The automatic emails to patients and family members (founder, 2026-12-23).
 * Pure: who gets which email this morning, and the words. The daily job
 * (app/api/cron/member-emails) reads the database and sends.
 *
 *   ready        meals are ready                 every morning, My details done
 *   details      fill in My details              every morning, not done yet
 *   away         not opened for 3 days           replaces that morning's email
 *   ended        free week or plan has ended     once, the first morning after
 *   ended_family the same, worded for family
 *   ended_again  one short reminder 14 days on, then nothing more
 *
 * Added 2026-12-31 (they replace that morning's ordinary email, and go to
 * phones with meal reminders on too, because a reminder never says these):
 *   friend_joined  a friend signed up, no meal saved yet, 72 hours not over
 *   milestone      a new milestone, once each
 *   friend_saved   a friend counted, once per friend
 *   unsaved        opened a meal yesterday and has never saved one, once ever
 * Milestone and friend_saved wait up to 7 days for a free morning. The friend
 * is never named: it would tell somebody who uses a diabetes app.
 *
 * At most ONE email a day per person. Never health professionals, hospital or
 * practice staff, or anybody who has not said who they are. Nothing on a day
 * the "3 days left" email goes (lib/renewalReminder.ts), and no morning email
 * to somebody whose phone already gets meal reminders.
 *
 * The words were approved by the founder. Change them only on their say.
 * Test: npx tsx scripts/member-emails-test.ts
 */
import { ENDED_REASONS, TELL_US_PATH } from "./feedback";
import { GOAL_POINTS, LEVEL_POINTS, POINTS, REWARD_NAIRA } from "./points";
import { lagosDay, planDue, trialDaysLeft, trialDue, trialLastDay } from "./renewalReminder";
import { detailsMissing, type DetailFields } from "./detailsDone";

export type MemberEmailKind = "ready" | "details" | "away" | "ended" | "ended_family" | "ended_again" | "friend_joined" | "milestone" | "friend_saved" | "unsaved";
export const MEMBER_EMAIL_KINDS: MemberEmailKind[] = ["ready", "details", "away", "ended", "ended_family", "ended_again", "friend_joined", "milestone", "friend_saved", "unsaved"];

export const KIND_LABEL: Record<MemberEmailKind, string> = {
  ready: "Meals are ready",
  details: "Fill in My details",
  away: "Not seen for 3 days",
  ended: "Access has ended",
  ended_family: "Access has ended (family)",
  ended_again: "Access has ended, second reminder",
  friend_joined: "Their friend signed up",
  milestone: "Milestone reached",
  friend_saved: "Their friend saved a first meal",
  unsaved: "Opened a meal, never saved one",
};

export const AWAY_DAYS = 3;
export const SECOND_REMINDER_DAYS = 14;
/** How long milestone and friend_saved may wait for a free morning. */
export const WAIT_DAYS = 7;
const DAY_MS = 86_400_000;

export interface MemberState {
  userType: string | null;
  /** Works at a hospital or practice on Glufloat. */
  staff: boolean;
  /** A hospital or dietitian covers them right now. */
  covered: boolean;
  /** A dietitian's patient whose time with her ended: they pay her, not Glufloat. */
  practiceLapsed: boolean;
  trialStart: string | null;
  subEnd: string | null;
  subTier: string | null;
  subAmount: number | null;
  details: DetailFields;
  /** Nigerian day they last opened the app, YYYY-MM-DD. */
  lastOpenDay: string | null;
  /** This person's phone already gets meal reminders. */
  hasPush: boolean;
  /** Access-ended emails already sent to them. */
  endedSent: { kind: MemberEmailKind; sentAt: string }[];
  /** Points, only when this person earns them (lib/rewardsServer.ts). */
  points: {
    level: number;
    levelAt: string | null;
    levelPoints: number;
    /** Can win the cash prize. */
    prizes: boolean;
    /** When friends who can still count joined. */
    waiting: string[];
    /** Friends who counted: when they joined, and when they saved a meal. */
    saved: { joined: string; at: string }[];
  } | null;
  /** Opened a meal yesterday (Nigerian day), and has never saved one. */
  openedNotSaved: boolean;
  /** The four above already sent, as stored: "milestone:2", "friend_saved:<joined>". */
  onceSent: { kind: string; sentAt: string }[];
}

export interface MemberEmailPick {
  kind: MemberEmailKind;
  /** What goes in member_emails, so each milestone and friend is written about once. */
  stored: string;
  /** Include the email's extra line (MemberEmail.extra). */
  extra: boolean;
  /** Filled in per person, as Mailyte contact fields. */
  vars: Record<string, string>;
}

/** The email for this morning with everything needed to send it. */
export function memberEmailPick(p: MemberState, nowMs: number): MemberEmailPick | null {
  const kind = memberEmailFor(p, nowMs);
  if (!kind) return null;
  const pts = p.points;
  const pick: MemberEmailPick = { kind, stored: kind, extra: false, vars: {} };
  if (kind === "milestone" && pts) {
    const left = LEVEL_POINTS - pts.levelPoints;
    pick.stored = `milestone:${pts.level}`;
    pick.vars = { milestone: String(pts.level), next_milestone: String(pts.level + 1), points_left: `${left} more ${left === 1 ? "point" : "points"}` };
  }
  if (kind === "friend_saved" && pts) {
    pick.stored = friendKey(nextSaved(p, nowMs)!);
    pick.extra = pts.prizes;
  }
  if (kind === "unsaved") pick.extra = !!pts;
  return pick;
}

const friendKey = (f: { joined: string }) => `friend_saved:${new Date(f.joined).toISOString()}`;
const recent = (at: string, nowMs: number) => nowMs - Date.parse(at) < WAIT_DAYS * DAY_MS;
const nextSaved = (p: MemberState, nowMs: number) =>
  p.points?.saved
    .filter((f) => recent(f.at, nowMs) && !p.onceSent.some((e) => e.kind === friendKey(f)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];

function onceEmail(p: MemberState, nowMs: number): MemberEmailKind | null {
  const pts = p.points;
  if (pts?.level && pts.levelAt && recent(pts.levelAt, nowMs)) {
    const told = Math.max(0, ...p.onceSent.filter((e) => e.kind.startsWith("milestone:")).map((e) => Number(e.kind.slice(10)) || 0));
    if (pts.level > told) return "milestone";
  }
  if (nextSaved(p, nowMs)) return "friend_saved";
  if (p.openedNotSaved && !p.onceSent.some((e) => e.kind === "unsaved")) return "unsaved";
  return null;
}

/** A friend joined since the last time we wrote about one. */
const friendJustJoined = (p: MemberState) =>
  !!p.points?.waiting.some((at) => !p.onceSent.some((e) => e.kind === "friend_joined" && Date.parse(e.sentAt) >= Date.parse(at)));

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export function memberEmailFor(p: MemberState, nowMs: number): MemberEmailKind | null {
  if (p.staff || (p.userType !== "diabetic" && p.userType !== "caregiver")) return null;
  const subEndMs = p.subEnd ? Date.parse(p.subEnd) : 0;
  const paying = subEndMs > nowMs;
  const onTrial = !!p.trialStart && trialDaysLeft(p.trialStart, nowMs) > 0;

  if (p.covered || paying || onTrial) {
    const planMail = !p.covered && paying && (p.subAmount ?? 0) > 0 && planDue(p.subEnd!, nowMs);
    const trialMail = !p.covered && !paying && onTrial && trialDue(p.trialStart!, nowMs);
    if (planMail || trialMail) return null;
    if (friendJustJoined(p)) return "friend_joined";
    if (p.lastOpenDay && daysBetween(p.lastOpenDay, lagosDay(nowMs)) === AWAY_DAYS) return "away";
    const once = onceEmail(p, nowMs);
    if (once) return once;
    if (p.hasPush) return null;
    const personalize = p.covered || (paying ? p.subTier === "plus" || p.subTier === "dietitian" : true);
    return detailsMissing(p.details, personalize) ? "details" : "ready";
  }

  if (p.practiceLapsed) return null;
  // Signed up but never started the free week: nothing has ended.
  if (!p.trialStart && !subEndMs) return null;
  const endedAt = Math.max(subEndMs, p.trialStart ? trialLastDay(p.trialStart) : 0);
  const since = p.endedSent.filter((e) => Date.parse(e.sentAt) >= endedAt);
  if (since.length === 0) return p.userType === "caregiver" ? "ended_family" : "ended";
  if (since.some((e) => e.kind === "ended_again")) return null;
  const first = Math.min(...since.map((e) => Date.parse(e.sentAt)));
  return daysBetween(lagosDay(first), lagosDay(nowMs)) >= SECOND_REMINDER_DAYS ? "ended_again" : null;
}

export interface MemberEmail {
  subject: string;
  /** Paragraphs before the button. `{name}` becomes the person's first name. */
  before: string[];
  button: string;
  path: string;
  after: string[];
  /** One-tap answers under the button (lib/feedback.ts). */
  askWhy?: boolean;
  /** One more line just above the button, only for the people it is true for. */
  extra?: string;
}

const ENDED_REST = {
  button: "Choose a plan",
  path: "/app",
  askWhy: true,
  after: ["You can also reply to this email. We read every reply.", "Omole from Glufloat"],
};

export const MEMBER_EMAILS: Record<MemberEmailKind, MemberEmail> = {
  ready: {
    subject: "Your meals for today are ready",
    before: ["Good morning {name},", "Your breakfast, lunch and dinner for today are ready."],
    button: "See my meals",
    path: "/app",
    after: [],
  },
  details: {
    subject: "Your meals are waiting for you",
    before: ["Good morning {name},", "Fill in \u201cMy details\u201d so Glufloat can pick your breakfast, lunch and dinner."],
    button: "Fill in My details",
    path: "/app?details=1",
    after: [],
  },
  away: {
    subject: "We haven\u2019t seen you for 3 days",
    before: [
      "Hello {name}, we haven\u2019t seen you for 3 days. What could be the problem?",
      "Reply to this email and tell us. We read every reply.",
      "Your breakfast, lunch and dinner are still here when you need them.",
    ],
    button: "Go to my dashboard",
    path: "/app",
    after: [],
  },
  ended: {
    subject: "Still yet to decide this?",
    before: [
      "Hello {name},",
      "Still yet to decide if you should subscribe or not? We totally understand.",
      "You see, diabetes is already costing you a lot. You buy medicines, pay for test strips, and then still have to visit the hospital, where you pay to see your doctor. It\u2019s a lot.",
      "And after all that, you still get home and ask, \u201cWhat can I eat today?\u201d",
      "That is the part Glufloat takes off your mind. It recommends your breakfast, lunch and dinner, shows you how much to eat, and keeps a food and sugar report for your doctor.",
      "It starts from \u20a61,500 a month. That is \u20a650 a day.",
      "Your saved record is still there, waiting for you.",
    ],
    ...ENDED_REST,
  },
  ended_family: {
    subject: "Still yet to decide this?",
    before: [
      "Hello {name},",
      "Still yet to decide if you should subscribe or not? We totally understand.",
      "You see, diabetes is already costing your family a lot. You buy medicines, pay for test strips, and then still have to pay for hospital visits. It\u2019s a lot.",
      "And after all that, you still ask, \u201cWhat can they eat today?\u201d",
      "That is the part Glufloat takes off your mind. It recommends breakfast, lunch and dinner, shows you how much to eat, and keeps a food and sugar report for the doctor.",
      "It starts from \u20a61,500 a month. That is \u20a650 a day.",
      "Your saved record is still there, waiting for you.",
    ],
    ...ENDED_REST,
  },
  ended_again: {
    subject: "Your record is still here",
    before: [
      "Hello {name},",
      "Your Glufloat record is still saved. Whenever you are ready, choose a plan and your meals will be there.",
    ],
    button: "Choose a plan",
    path: "/app",
    after: [],
  },
  friend_joined: {
    subject: "Your friend just joined Glufloat",
    before: [
      "Hi {name},",
      "Good news. A friend you invited has joined Glufloat.",
      `You get ${POINTS.friend} points when your friend saves a first meal within 72 hours of joining.`,
      "Send your friend a message today. Ask them to open their meals, pick one, and save it when they eat it.",
      "Do you know someone else who needs help with what to eat? Invite them too.",
    ],
    button: "Invite another friend",
    path: "/app?invite=1",
    after: [],
  },
  milestone: {
    subject: "You reached Milestone {milestone}{comma_name}!",
    before: [
      "Hi {name},",
      "Congratulations! You have completed Milestone {milestone} on Glufloat.",
      "You got here one meal and one test at a time. Well done.",
      "You need {points_left} to reach Milestone {next_milestone}. Your next meal is a good place to start.",
    ],
    button: "See my meals for today",
    path: "/app",
    after: [],
  },
  friend_saved: {
    subject: `You just got ${POINTS.friend} points`,
    before: [
      "Hi {name},",
      `Your friend saved a first meal on Glufloat, so you got ${POINTS.friend} points.`,
      "Thank you for sharing Glufloat with someone you care about.",
      `You get ${POINTS.friend} points for every friend who joins and saves a meal within 72 hours. There is no limit.`,
    ],
    extra: `Reach ${GOAL_POINTS.toLocaleString("en-US")} points in your 30 days and you win \u20a6${REWARD_NAIRA.toLocaleString("en-US")}.`,
    button: "Invite another friend",
    path: "/app?invite=1",
    after: [],
  },
  unsaved: {
    subject: "You forgot one small step",
    before: [
      "Hi {name},",
      "You opened a meal on Glufloat, but you did not save it.",
      "When you eat a meal, save it. It takes a few seconds:",
      "1. Open today\u2019s meals and tap the meal you are eating.",
      "2. Tap \u201cView details\u201d.",
      "3. Tap \u201cClick to save\u201d.",
      "Your saved meals go into a report you can show your doctor.",
    ],
    extra: `You also get ${POINTS.meal} points for each meal, up to 3 meals a day.`,
    button: "Open today\u2019s meals",
    path: "/app",
    after: [],
  },
};

/** Per-person words, as Mailyte contact fields (lib/mailyte.ts, makeAutoList). */
const FIELDS = ["milestone", "next_milestone", "points_left", "comma_name"];
const fill = (s: string, nameTag: string) =>
  FIELDS.reduce((t, f) => t.split(`{${f}}`).join(`{{ ${f} | default('') }}`), s.split("{name}").join(nameTag));

/** The subject as an example, for the admin list. */
export const exampleSubject = (kind: MemberEmailKind) =>
  MEMBER_EMAILS[kind].subject.replace("{milestone}", "2").replace("{comma_name}", ", Ada");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const ASK_WHY = "Not ready? Tap what is holding you back:";
const whyLinks = (siteUrl: string) => Object.entries(ENDED_REASONS).map(([k, label]) => ({ label, url: `${siteUrl}${TELL_US_PATH}?why=${k}` }));
const askWhyHtml = (siteUrl: string) =>
  `<p style="margin:0 0 10px;font-weight:bold">${ASK_WHY}</p>\n` +
  whyLinks(siteUrl)
    .map((w) => `<p style="margin:0 0 8px"><a href="${w.url}" style="display:block;border:1px solid #c9d6e5;border-radius:12px;padding:12px 16px;color:#1b5faa;text-decoration:none;font-weight:bold">${esc(w.label)}</a></p>`)
    .join("\n") +
  `\n<p style="margin:0 0 14px"></p>`;

/** The message itself (lib/mailyte.ts puts the frame and the stop link round it). */
export function composeMemberEmail(kind: MemberEmailKind, siteUrl: string, nameTag: string, extra = false): { subject: string; body: string; text: string } {
  const e = MEMBER_EMAILS[kind];
  const before = extra && e.extra ? [...e.before, e.extra] : e.before;
  const url = `${siteUrl}${e.path}`;
  const para = (s: string) => `<p style="margin:0 0 14px">${fill(esc(s), nameTag)}</p>`;
  const body =
    before.map(para).join("\n") +
    `\n<p style="margin:22px 0"><a href="${url}" style="display:inline-block;background:#3e9b4f;color:#ffffff;padding:14px 26px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(e.button)}</a></p>\n` +
    (e.askWhy ? askWhyHtml(siteUrl) + "\n" : "") +
    e.after.map(para).join("\n");
  const text = fill([...before, `${e.button}: ${url}`, ...(e.askWhy ? [ASK_WHY, ...whyLinks(siteUrl).map((w) => `${w.label}: ${w.url}`)] : []), ...e.after].join("\n\n"), nameTag);
  return { subject: fill(e.subject, nameTag), body, text };
}
