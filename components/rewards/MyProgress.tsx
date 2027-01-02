"use client";

import { useEffect, useState } from "react";
import { Banknote, CalendarHeart, Check, Droplet, Gift, Trophy } from "lucide-react";
import BankDetailsForm, { type BankOption } from "../BankDetailsForm";
import EmailCodeBox from "../EmailCodeBox";
import { showToast } from "../Toast";
import BigFlame from "./BigFlame";
import ShareStreak from "./ShareStreak";
import { ACTIVE_DAYS_A_WEEK, FRIEND_HOURS, GOAL_POINTS, LEVEL_POINTS, POINTS, REWARD_NAIRA, ROUND_DAYS, TESTS_A_WEEK, streakLine } from "@/lib/points";
import { localDayKey } from "@/lib/mealtime";
import { loadRewards, useRewards, type RewardClaim, type Rewards } from "@/lib/rewardsStore";

const card = "rounded-[28px] bg-white p-5 shadow-[0_14px_40px_-24px_rgba(12,42,71,0.45)] ring-1 ring-line sm:p-6";
/** The two solid cards at the top. */
const tile = "rounded-[28px] p-5 text-white shadow-[0_20px_44px_-26px_rgba(11,46,92,0.8)] sm:p-7";
const h2 = "font-display text-xl font-bold text-ink";
const cash = `₦${REWARD_NAIRA.toLocaleString()}`;
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

/** How far to 1,000, drawn round a cup. */
function Ring({ value }: { value: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const done = Math.min(1, value / GOAL_POINTS);
  return (
    <div className="relative h-28 w-28 shrink-0" aria-hidden>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="11" />
        {done > 0 && <circle cx="50" cy="50" r={r} fill="none" stroke="#5fd07a" strokeWidth="11" strokeLinecap="round" strokeDasharray={`${c * done} ${c}`} />}
      </svg>
      <Trophy className="absolute inset-0 m-auto h-9 w-9" strokeWidth={1.8} />
    </div>
  );
}

/** One way to earn: what to do, how many points, and how far they are. */
function Way({ n, title, sub, points, done, of, when }: { n: number; title: string; sub: string; points: number; done?: number; of?: number; when?: string }) {
  return (
    <li className="flex gap-3.5 rounded-[20px] bg-white p-4 shadow-[0_8px_22px_-14px_rgba(12,42,71,0.5)] ring-1 ring-line transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_32px_-16px_rgba(27,95,170,0.65)] hover:ring-brand active:-translate-y-1 active:ring-brand motion-reduce:transform-none">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center number-float rounded-full bg-brand font-display text-xl font-bold text-white" style={{ animationDelay: `${n * 0.3}s` }} aria-hidden>
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="font-display text-[17px] font-bold leading-snug text-ink">{title}</p>
          <p className="shrink-0 font-display text-[17px] font-bold leading-snug text-leaf-deep">+{points}</p>
        </div>
        <p className="mt-1 text-[15px] leading-snug text-ink-soft">{sub}</p>
        {of !== undefined && done !== undefined && (
          <div className="mt-3 flex items-center gap-3">
            <div className="flex flex-1 gap-1" aria-hidden>
              {Array.from({ length: of }, (_, i) => (
                <span key={i} className={`h-2 flex-1 rounded-full ${i < done ? "bg-leaf" : "bg-line"}`} />
              ))}
            </div>
            <span className="shrink-0 text-sm font-semibold text-ink">
              {Math.min(done, of)} of {of} {when}
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

/** What happened to each prize they won, and what we need from them to send it. */
function Prize({ claim, hasBank }: { claim: RewardClaim; hasBank: boolean }) {
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [choice, setChoice] = useState<"meter" | "strips" | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const waiting = claim.status === "waiting";
  const needBank = waiting && claim.prize === "cash" && !hasBank;
  const needPick = waiting && claim.prize === "meter" && !claim.choice;

  useEffect(() => {
    if (!needBank) return;
    void fetch("/api/referral/bank")
      .then((r) => r.json())
      .then((j) => setBanks(Array.isArray(j?.banks) ? j.banks : []))
      .catch(() => {});
  }, [needBank]);

  const [codeTo, setCodeTo] = useState("");
  const [emailCode, setEmailCode] = useState("");

  const send = async (resend = false) => {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/rewards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "prize", id: claim.id, choice, phone, address, ...(codeTo ? { emailCode, resend } : {}) }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (j?.needCode) {
      setCodeTo(j.email ?? "your email");
      if (resend) setEmailCode("");
      return setErr(j.error ?? "");
    }
    if (!r?.ok) return setErr(j?.error ?? "This did not save. Please try again.");
    showToast("Saved");
    void loadRewards();
  };

  const won = claim.kind === "cash" ? `You reached 1,000 points and won ${cash}` : `You came first in ${monthName(claim.period)}`;
  const line =
    claim.status === "paid"
      ? claim.prize === "cash"
        ? `We have sent ${cash} to your bank account.`
        : claim.prize === "meter"
          ? `We have sent your ${claim.choice === "strips" ? "test strips" : "glucometer"}.`
          : "Your 30 free days have been added."
      : claim.status === "refused"
        ? `We could not give this prize. ${claim.reason ?? ""}`
        : claim.prize === "cash"
          ? `We check every winner first, then send ${cash} to your bank account within 7 days.`
          : claim.prize === "meter"
            ? claim.choice
              ? `We are getting your ${claim.choice === "strips" ? "test strips" : "glucometer"} ready. We will call you.`
              : "Pick your prize and tell us where to send it."
            : "Your prize is 30 free days on Glufloat. We will add them within 7 days.";

  const field = "mt-1 w-full rounded-2xl border-2 border-line bg-white px-4 py-3 text-base text-ink outline-none focus:border-brand";
  return (
    <section aria-label="Your prize" className="space-y-3">
      <div className="rounded-[28px] bg-gradient-to-br from-[#124A8C] to-[#0B2E5C] p-5 text-white">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
            <Trophy className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <p className="font-display text-lg font-bold leading-snug">{won}</p>
            <p className="mt-1 text-[15px] leading-relaxed">{line}</p>
          </div>
        </div>
      </div>
      {needBank && banks.length > 0 && (
        <BankDetailsForm
          banks={banks}
          endpoint="/api/referral/bank"
          title={`Where we send your ${cash}`}
          saved={{ bankName: null, accountShown: null, accountName: null }}
          onSaved={() => void loadRewards()}
        />
      )}
      {needPick && (
        <div className={card}>
          <div className="grid grid-cols-2 gap-2">
            {(["meter", "strips"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={choice === c}
                onClick={() => setChoice(c)}
                className={`rounded-2xl border-2 px-3 py-4 text-[15px] font-bold ${choice === c ? "border-leaf bg-leaf/10 text-leaf-deep" : "border-line text-ink"}`}
              >
                {c === "meter" ? "A glucometer" : "Test strips"}
              </button>
            ))}
          </div>
          <label className="mt-4 block text-sm font-semibold text-ink">
            Your phone number
            <input className={field} inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className="mt-3 block text-sm font-semibold text-ink">
            Your address, with your town and state
            <textarea className={field} rows={3} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          {codeTo && (
            <div className="mt-4">
              <EmailCodeBox email={codeTo} code={emailCode} onCode={setEmailCode} onResend={() => void send(true)} busy={busy} />
            </div>
          )}
          {err && <p className="mt-2 text-sm font-semibold text-verdict-red">{err}</p>}
          <button type="button" onClick={() => void send()} disabled={busy || !choice || (!!codeTo && emailCode.length !== 6)} className="mt-4 w-full rounded-full bg-leaf py-4 text-base font-bold text-white hover:bg-leaf-deep disabled:opacity-50">
            {busy ? "Saving..." : "Send my prize here"}
          </button>
        </div>
      )}
    </section>
  );
}

/** At the foot, only once they have saved an account: a place to change it. */
function SavedBankBox({ bank }: { bank: NonNullable<Rewards["bank"]> }) {
  const [banks, setBanks] = useState<BankOption[]>([]);
  useEffect(() => {
    void fetch("/api/referral/bank")
      .then((r) => r.json())
      .then((j) => setBanks(Array.isArray(j?.banks) ? j.banks : []))
      .catch(() => {});
  }, []);
  return <BankDetailsForm banks={banks} endpoint="/api/referral/bank" title="Where we send your rewards" saved={bank} onSaved={() => void loadRewards()} />;
}

/** Everything there is to win. Only for people who can win it (r.prizes). Words are the founder's. */
function Prizes() {
  const goal = GOAL_POINTS.toLocaleString();
  const rows = [
    { icon: <Droplet className="h-6 w-6" />, what: "A glucometer or test strips", how: `Have the most points this month. Winner must have at least ${goal} points.` },
    { icon: <CalendarHeart className="h-6 w-6" />, what: "30 days free", how: "When you come first again the second time." },
  ];
  return (
    <section aria-label="What you can win" className={card}>
      <h2 className={h2}>What you can win</h2>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-[20px] bg-leaf/10 p-5">
        <div>
          <p className="font-display text-4xl font-bold leading-none tracking-tight text-leaf-deep">{cash}</p>
          <p className="mt-2 text-[15px] leading-snug text-ink">
            Get {goal} points in {ROUND_DAYS} days.
          </p>
        </div>
        <Banknote className="h-12 w-12 shrink-0 text-leaf" strokeWidth={1.6} aria-hidden />
      </div>
      <ul className="mt-1 divide-y divide-line">
        {rows.map((p) => (
          <li key={p.what} className="flex gap-3.5 py-4 last:pb-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand/[0.08] text-brand" aria-hidden>
              {p.icon}
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[17px] font-bold leading-snug text-ink">{p.what}</span>
              <span className="mt-1 block text-[15px] leading-snug text-ink-soft">{p.how}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const MEDAL = ["bg-[#f5b800] text-[#4a3500]", "bg-[#c3ccd6] text-[#2b3642]", "bg-[#d8915b] text-[#43210a]"];

function Board({ r }: { r: Rewards }) {
  const [busy, setBusy] = useState(false);
  if (!r.board) return null;
  const hide = async () => {
    setBusy(true);
    const ok = await fetch("/api/rewards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "hide", hidden: !r.hidden }),
    }).then((x) => x.ok, () => false);
    if (ok) await loadRewards();
    else showToast("This did not save. Try again.");
    setBusy(false);
  };
  return (
    <section aria-label="Leaderboard" className={card}>
      <h2 className={h2}>Points in {monthName(localDayKey().slice(0, 7))}</h2>
      <ol className="mt-3">
        {r.board.map((b, i) => (
          <li key={i} className={`flex items-center gap-3 py-3 ${b.me ? "-mx-2 rounded-2xl bg-brand px-2 text-white" : "border-b border-line text-ink"}`}>
            <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-2 font-display text-[15px] font-bold ${MEDAL[b.place - 1] ?? (b.me ? "bg-white/20" : "bg-mist")}`}>
              {b.place}
            </span>
            <span className="min-w-0 flex-1 truncate text-base font-semibold">{b.name}</span>
            <span className="shrink-0 font-display text-base font-bold tabular-nums">{b.points.toLocaleString()}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={hide} disabled={busy} className="mt-3 py-1 text-sm font-semibold text-ink-soft underline underline-offset-4">
        {r.hidden ? "Show my name on this list" : "Hide me from this list"}
      </button>
    </section>
  );
}

/**
 * My progress (founder, 2026-12-29): points first, then the streak, how to
 * earn, prizes, milestone, and the month's list. The two top cards
 * take their shape from 21st.dev's "Learning Streak Tracker"
 * (21st.dev/@codeandchill/components/ardeo-streak) in Glufloat's blue and
 * green. Orange is spent on one thing only, the flame.
 */
export default function MyProgress({ onInvite }: { onInvite: () => void }) {
  const { data: r } = useRewards();
  useEffect(() => void loadRewards(), []);
  if (!r) return <section className={`${card} text-[15px] text-ink-soft`}>Getting your points...</section>;
  if (r.blocked)
    return (
      <section className={card}>
        <h2 className={h2}>This account does not earn points</h2>
        <p className="mt-2 text-base leading-relaxed text-ink-soft">
          Another account on this phone already earns points. Only one account can earn on each phone. You can still use everything else.
        </p>
      </section>
    );

  const points = r.round?.points ?? 0;
  const left = GOAL_POINTS - points;
  const today = localDayKey();
  const week = r.week;
  const toGo = week ? ACTIVE_DAYS_A_WEEK - week.active : 0;
  const next = r.level + 1;
  return (
    <div className="space-y-4">
      {(r.claims ?? []).filter((c, i) => c.status === "waiting" || i === 0).map((c) => <Prize key={c.id} claim={c} hasBank={!!r.hasBank} />)}

      <section aria-label="My points" className={`${tile} bg-[#0b2e5c]`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-white/80">My points</p>
            <p className="mt-1 font-display text-[64px] font-bold leading-none tracking-[-0.04em] tabular-nums">{points.toLocaleString()}</p>
            <p className="mt-1.5 text-[15px] font-semibold text-white/80">of {GOAL_POINTS.toLocaleString()} points</p>
          </div>
          <Ring value={points} />
        </div>
        <p className="mt-5 border-t border-white/15 pt-4 font-display text-xl font-bold leading-snug">
          {left <= 0 ? (r.prizes ? `You won ${cash}!` : "You did it!") : `${left.toLocaleString()} more points to ${r.prizes ? `win ${cash}` : "your goal"}`}
        </p>
        <p className="mt-1.5 text-[15px] leading-snug text-white/80">
          Your points restart every {ROUND_DAYS} days.{r.round && ` Next: ${longDay(r.round.restartDay)}.`}
        </p>
      </section>

      <section aria-label="My streak" className={`${tile} relative bg-leaf-deep`}>
        {r.streak >= 7 && <ShareStreak streak={r.streak} look="icon" />}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-white/85">My streak</p>
            <p className="mt-1 font-display text-[84px] font-bold leading-[0.9] tracking-[-0.045em] tabular-nums">{r.streak}</p>
            <p className="mt-2 font-display text-xl font-bold">day streak</p>
          </div>
          <BigFlame lit={r.streak > 0} className="h-40 w-auto shrink-0" />
        </div>
        <p className="mt-3 text-base leading-snug">
          {streakLine(r)}
        </p>
        {week && (
          <div className="mt-5 border-t border-white/20 pt-4">
            <ol className="grid grid-cols-7 gap-1.5" aria-label="The 7 days of your week">
              {week.days.map((d) => (
                <li key={d.day} className="text-center">
                  <span
                    className={`flex h-14 items-center justify-center rounded-xl ${d.active ? "bg-white text-leaf-deep" : "bg-white/15"} ${d.day === today ? "ring-2 ring-white" : ""}`}
                  >
                    {d.active && <Check className="h-6 w-6" strokeWidth={3.5} aria-hidden />}
                    <span className="sr-only">{d.active ? "done" : "not done"}</span>
                  </span>
                  <span className={`mt-1.5 block text-xs ${d.day === today ? "font-bold" : "font-medium text-white/85"}`}>
                    {d.day === today ? "Today" : new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-base font-bold">
              {week.done ? `Full week done! You got ${POINTS.week} points.` : `${toGo} more ${toGo === 1 ? "day" : "days"} this week = ${POINTS.week} points`}
            </p>
          </div>
        )}
      </section>

      <section aria-label="How to earn points" className={card}>
        <h2 className={h2}>How to earn points</h2>
        <ol className="mt-4 space-y-3">
          <Way n={1} title="Save a meal" sub="Save your breakfast, lunch, and dinner, every day." points={POINTS.meal} done={r.mealsToday} of={3} when="today" />
          <Way n={2} title="Save a sugar test" sub={`Save up to ${TESTS_A_WEEK} tests weekly.`} points={POINTS.test} done={week?.tests} of={TESTS_A_WEEK} when="this week" />
          <Way
            n={3}
            title={`Be active ${ACTIVE_DAYS_A_WEEK} days a week`}
            sub="You are active when you click the “View details” or “Try another meal” buttons."
            points={POINTS.week}
            done={week?.active}
            of={ACTIVE_DAYS_A_WEEK}
            when="days"
          />
          <Way n={4} title="Invite a friend" sub={`They join and save a meal within ${FRIEND_HOURS} hours.`} points={POINTS.friend} />
        </ol>
        <button type="button" onClick={onInvite} className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-leaf-deep py-4 text-base font-bold text-white">
          <Gift className="h-5 w-5" aria-hidden /> Invite a friend
        </button>
      </section>

      {r.prizes && <Prizes />}

      <section aria-label="My milestone" className={`${tile} bg-brand`}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Milestone {next}</h2>
          <p className="text-[15px] font-semibold">
            {r.levelPoints} of {LEVEL_POINTS}
          </p>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/25" aria-hidden>
          <div className="h-full rounded-full bg-white" style={{ width: `${(r.levelPoints / LEVEL_POINTS) * 100}%` }} />
        </div>
        <p className="mt-3 text-[15px] leading-snug">
          You reach Milestone {next} when you earn {LEVEL_POINTS} {r.level ? "more points" : "points"}.
        </p>
      </section>

      <Board r={r} />

      {r.bank && <SavedBankBox bank={r.bank} />}
    </div>
  );
}
