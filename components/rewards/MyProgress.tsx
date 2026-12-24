"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Banknote, CalendarCheck, CalendarHeart, Check, Droplet, Gift, RotateCcw, Trophy, UtensilsCrossed, Users } from "lucide-react";
import BankDetailsForm, { type BankOption } from "../BankDetailsForm";
import { showToast } from "../Toast";
import BigFlame from "./BigFlame";
import { ACTIVE_DAYS_A_WEEK, FRIEND_HOURS, GOAL_POINTS, LEVEL_POINTS, POINTS, REWARD_NAIRA, ROUND_DAYS, TESTS_A_WEEK } from "@/lib/points";
import { localDayKey } from "@/lib/mealtime";
import { loadRewards, useRewards, type RewardClaim, type Rewards } from "@/lib/rewardsStore";

const card = "rounded-[28px] bg-white p-5 shadow-[0_14px_40px_-24px_rgba(12,42,71,0.45)] ring-1 ring-line sm:p-6";
const h2 = "font-display text-xl font-bold text-ink";
const cash = `₦${REWARD_NAIRA.toLocaleString()}`;
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

/** Points out of 1,000, white on the green card. */
function Ring({ value }: { value: number }) {
  const r = 78;
  const c = 2 * Math.PI * r;
  const done = Math.min(1, value / GOAL_POINTS);
  return (
    <div className="relative h-36 w-36 shrink-0" role="img" aria-label={`${value} of ${GOAL_POINTS} points`}>
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="90" cy="90" r={r} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="20" />
        {done > 0 && <circle cx="90" cy="90" r={r} fill="none" stroke="#fff" strokeWidth="20" strokeLinecap="round" strokeDasharray={`${c * done} ${c}`} />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="font-display text-4xl font-bold tabular-nums leading-none">{value.toLocaleString()}</span>
        <span className="mt-1 text-sm font-semibold">points</span>
      </div>
    </div>
  );
}

/** One way to earn: what to do, how many points, and how far they are. */
function Way({ icon, tone, title, sub, points, done, of, when }: { icon: ReactNode; tone: "blue" | "green"; title: string; sub: string; points: number; done?: number; of?: number; when?: string }) {
  const blue = tone === "blue";
  return (
    <li className={`rounded-3xl p-4 ${blue ? "bg-brand/[0.07]" : "bg-leaf/10"}`}>
      <div className="flex items-center gap-3">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white ${blue ? "bg-brand" : "bg-leaf"}`}>{icon}</span>
        <p className="min-w-0 flex-1 font-display text-lg font-bold leading-snug text-ink">{title}</p>
        <p className={`shrink-0 rounded-2xl px-3 py-1.5 text-center leading-none text-white ${blue ? "bg-brand" : "bg-leaf-deep"}`}>
          <span className="block font-display text-xl font-bold">+{points}</span>
          <span className="text-[11px] font-semibold">points</span>
        </p>
      </div>
      <p className="mt-2.5 text-base leading-snug text-ink">{sub}</p>
      {of !== undefined && done !== undefined && (
        <div className="mt-3 flex items-center gap-2.5">
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {Array.from({ length: of }, (_, i) => (
              <span key={i} className={`h-2.5 flex-1 rounded-full ${i < done ? (blue ? "bg-brand" : "bg-leaf") : "bg-white"}`} />
            ))}
          </div>
          <span className="shrink-0 text-sm font-bold text-ink">
            {Math.min(done, of)} of {of} {when}
          </span>
        </div>
      )}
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

  const send = async () => {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/rewards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "prize", id: claim.id, choice, phone, address }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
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
          ? `We have sent your ${claim.choice === "strips" ? "box of strips" : "sugar meter"}.`
          : "Your 30 free days have been added."
      : claim.status === "refused"
        ? `We could not give this prize. ${claim.reason ?? ""}`
        : claim.prize === "cash"
          ? `We check every winner first, then send ${cash} to your bank account within 7 days.`
          : claim.prize === "meter"
            ? claim.choice
              ? `We are getting your ${claim.choice === "strips" ? "box of strips" : "sugar meter"} ready. We will call you.`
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
                {c === "meter" ? "A sugar meter" : "A box of strips"}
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
          {err && <p className="mt-2 text-sm font-semibold text-verdict-red">{err}</p>}
          <button type="button" onClick={send} disabled={busy || !choice} className="mt-4 w-full rounded-full bg-leaf py-4 text-base font-bold text-white hover:bg-leaf-deep disabled:opacity-50">
            {busy ? "Saving..." : "Send my prize here"}
          </button>
        </div>
      )}
    </section>
  );
}

/** Everything there is to win. Only for people who can win it (r.prizes). */
function Prizes() {
  const goal = GOAL_POINTS.toLocaleString();
  const rows = [
    { icon: <Banknote className="h-7 w-7" />, tone: "bg-leaf-deep", what: cash, how: `Get ${goal} points in ${ROUND_DAYS} days.` },
    {
      icon: <Droplet className="h-7 w-7" />,
      tone: "bg-brand",
      what: "A sugar meter or strips",
      how: `Have the most points this month, with ${goal} or more. You pick one.`,
    },
    { icon: <CalendarHeart className="h-7 w-7" />, tone: "bg-brand-deep", what: "30 days free", how: "Come first again in another month." },
  ];
  return (
    <section aria-label="What you can win" className={card}>
      <h2 className={h2}>What you can win</h2>
      <ul className="mt-4 space-y-4">
        {rows.map((p) => (
          <li key={p.what} className="flex items-center gap-3.5">
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white ${p.tone}`} aria-hidden>
              {p.icon}
            </span>
            <span className="min-w-0">
              <span className="block font-display text-lg font-bold leading-snug text-ink">{p.what}</span>
              <span className="block text-[15px] leading-snug text-ink">{p.how}</span>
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
    <section aria-label="Leaderboard" className="overflow-hidden rounded-[28px] bg-white shadow-[0_14px_40px_-24px_rgba(12,42,71,0.45)] ring-1 ring-line">
      <div className="flex items-center gap-3 bg-gradient-to-r from-brand-deep to-brand px-5 py-4 text-white">
        <Trophy className="h-7 w-7 shrink-0" aria-hidden />
        <h2 className="font-display text-xl font-bold">Points in {monthName(localDayKey().slice(0, 7))}</h2>
      </div>
      <ol className="space-y-2 p-4">
        {r.board.map((b, i) => (
          <li key={i} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${b.me ? "bg-leaf-deep text-white" : "bg-mist text-ink"}`}>
            <span className={`flex h-10 min-w-10 shrink-0 items-center justify-center rounded-full px-2 font-display text-base font-bold ${MEDAL[b.place - 1] ?? "bg-white text-ink"}`}>
              {b.place}
            </span>
            <span className="min-w-0 flex-1 truncate text-lg font-bold">{b.name}</span>
            <span className="shrink-0 font-display text-lg font-bold tabular-nums">{b.points.toLocaleString()}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={hide} disabled={busy} className="mb-4 ml-5 py-1 text-sm font-semibold text-ink-soft underline underline-offset-4">
        {r.hidden ? "Show my name on this list" : "Hide me from this list"}
      </button>
    </section>
  );
}

/**
 * My progress (founder, 2026-12-24, redesigned the same day): the flame and the
 * week on blue, the points and the prize on green, then the level, how to earn,
 * and the month's list. One idea a card, large, few words: many readers are 60.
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

      <section aria-label="My streak" className="overflow-hidden rounded-[28px] bg-gradient-to-b from-[#1b5faa] to-[#0b2e5c] px-4 pb-6 pt-6 text-center text-white shadow-[0_20px_46px_-24px_rgba(11,46,92,0.9)] sm:px-6">
        <BigFlame days={r.streak} className={`mx-auto h-52 w-auto ${r.streak ? "drop-shadow-[0_10px_30px_rgba(255,140,30,0.45)]" : ""}`} />
        <p className="mt-3 font-display text-3xl font-bold leading-tight">
          {r.streak === 0 ? "Start your streak today" : `${r.streak} ${r.streak === 1 ? "day" : "days"} active`}
        </p>
        <p className="mt-1 text-base">{r.activeToday ? "You are active today. Well done!" : r.streak ? "Open a meal today to keep it going." : "Open a meal to begin."}</p>
        {week && (
          <>
            <ol className="mt-5 grid grid-cols-7 gap-1 rounded-3xl bg-white/10 px-2 py-3.5" aria-label="The 7 days of your week">
              {week.days.map((d) => (
                <li key={d.day}>
                  <span
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full ${
                      d.active ? "bg-[#ffb52b] text-[#5a2500]" : d.day === today ? "ring-[3px] ring-inset ring-white" : "bg-white/20"
                    }`}
                  >
                    {d.active && <Check className="h-5 w-5" strokeWidth={3.5} aria-hidden />}
                    <span className="sr-only">{d.active ? "active" : "not active"}</span>
                  </span>
                  <span className={`mt-1.5 block text-xs ${d.day === today ? "font-bold" : "font-semibold"}`}>
                    {d.day === today ? "Today" : new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-base font-bold">
              {week.done ? `Full week done! You got ${POINTS.week} points.` : `${toGo} more ${toGo === 1 ? "day" : "days"} this week = ${POINTS.week} points`}
            </p>
          </>
        )}
      </section>

      <section aria-label="My points" className="overflow-hidden rounded-[28px] bg-gradient-to-br from-[#2f8a42] to-[#1f6630] text-white shadow-[0_20px_46px_-24px_rgba(37,111,53,0.9)]">
        <div className="flex items-center gap-4 p-5">
          <Ring value={points} />
          <div className="min-w-0">
            {left <= 0 ? (
              <p className="font-display text-2xl font-bold leading-tight">{r.prizes ? `You won ${cash}!` : "You did it!"}</p>
            ) : (
              <>
                <p className="font-display text-4xl font-bold leading-none tabular-nums">{left.toLocaleString()}</p>
                <p className="mt-1.5 text-lg font-bold leading-snug">
                  {r.prizes ? "more points to win" : "more points to your goal"}
                </p>
                {r.prizes && <p className="font-display text-3xl font-bold leading-tight">{cash}</p>}
              </>
            )}
          </div>
        </div>
        <p className="flex items-start gap-2 bg-black/15 px-5 py-3 text-[15px] font-semibold leading-snug">
          <RotateCcw className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden />
          <span>
            Your points restart every {ROUND_DAYS} days.{r.round && ` Next: ${longDay(r.round.restartDay)}.`}
          </span>
        </p>
      </section>

      {r.prizes && <Prizes />}

      <section aria-label="My level" className={card}>
        <div className="flex items-center gap-4">
          <span className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-3xl bg-gradient-to-b from-brand-bright to-brand-deep text-white" aria-hidden>
            <span className="text-[11px] font-bold uppercase tracking-wider">Level</span>
            <span className="font-display text-4xl font-bold leading-none">{next}</span>
          </span>
          <p className="text-lg font-bold leading-snug text-ink">
            You complete Level {next} when you earn {LEVEL_POINTS} {r.level ? "more points" : "points"}.
          </p>
        </div>
        <div className="mt-4 h-4 overflow-hidden rounded-full bg-brand/10" aria-hidden>
          <div className="h-full rounded-full bg-brand" style={{ width: `${(r.levelPoints / LEVEL_POINTS) * 100}%` }} />
        </div>
        <p className="mt-2 text-[15px] font-bold text-ink">
          {r.levelPoints} of {LEVEL_POINTS} points
        </p>
      </section>

      <section aria-label="How to earn points" className={card}>
        <h2 className={h2}>How to earn points</h2>
        <ul className="mt-4 space-y-3">
          <Way tone="green" icon={<UtensilsCrossed className="h-6 w-6" />} title="Save a meal" sub="Save your breakfast, lunch, and dinner, every day." points={POINTS.meal} done={r.mealsToday} of={3} when="today" />
          <Way tone="blue" icon={<Droplet className="h-6 w-6" />} title="Save a sugar test" sub={`Save up to ${TESTS_A_WEEK} tests weekly.`} points={POINTS.test} done={week?.tests} of={TESTS_A_WEEK} when="this week" />
          <Way
            tone="green"
            icon={<CalendarCheck className="h-6 w-6" />}
            title={`Be active ${ACTIVE_DAYS_A_WEEK} days a week`}
            sub="You are active when you click the “View details” or “Try another meal” buttons."
            points={POINTS.week}
            done={week?.active}
            of={ACTIVE_DAYS_A_WEEK}
            when="days"
          />
          <Way tone="blue" icon={<Users className="h-6 w-6" />} title="Invite a friend" sub={`They join and use Glufloat within ${FRIEND_HOURS} hours.`} points={POINTS.friend} />
        </ul>
        <button type="button" onClick={onInvite} className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-leaf-deep py-4 text-lg font-bold text-white">
          <Gift className="h-5 w-5" aria-hidden /> Invite a friend
        </button>
      </section>

      <Board r={r} />
    </div>
  );
}
