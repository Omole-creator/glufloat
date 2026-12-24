"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CalendarCheck, Check, ChevronRight, Droplet, Flame, Gift, Star, Trophy, UtensilsCrossed, Users } from "lucide-react";
import BankDetailsForm, { type BankOption } from "../BankDetailsForm";
import { showToast } from "../Toast";
import { ACTIVE_DAYS_A_WEEK, GOAL_POINTS, LEVEL_POINTS, POINTS, REWARD_NAIRA, TESTS_A_WEEK } from "@/lib/points";
import { localDayKey } from "@/lib/mealtime";
import { loadRewards, useRewards, type RewardClaim, type Rewards } from "@/lib/rewardsStore";

const card = "rounded-[28px] bg-white p-5 ring-1 ring-line sm:p-6";
const h2 = "font-display text-lg font-bold text-ink";
const cash = `₦${REWARD_NAIRA.toLocaleString()}`;
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
const place = (n: number) => (n % 100 > 10 && n % 100 < 14 ? `${n}th` : `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`);

function Ring({ value }: { value: number }) {
  const r = 82;
  const c = 2 * Math.PI * r;
  const done = Math.min(1, value / GOAL_POINTS);
  return (
    <div className="relative mx-auto h-52 w-52" role="img" aria-label={`${value} of ${GOAL_POINTS} points`}>
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="100" cy="100" r={r} fill="none" stroke="#e8f4eb" strokeWidth="18" />
        {done > 0 && (
          <circle cx="100" cy="100" r={r} fill="none" stroke="var(--green)" strokeWidth="18" strokeLinecap="round" strokeDasharray={`${c * done} ${c}`} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="font-display text-5xl font-bold tabular-nums text-ink">{value.toLocaleString()}</span>
        <span className="mt-1 text-sm font-semibold text-ink-soft">of {GOAL_POINTS.toLocaleString()} points</span>
      </div>
    </div>
  );
}

function Way({ icon, title, sub, points, now }: { icon: ReactNode; title: string; sub: string; points: number; now?: string }) {
  return (
    <li className="flex items-center gap-3 py-3.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-leaf/10 text-leaf-deep">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        <span className="block text-sm text-ink-soft">{sub}</span>
        {now && <span className="mt-0.5 block text-sm font-semibold text-leaf-deep">{now}</span>}
      </span>
      <span className="shrink-0 text-right leading-tight">
        <span className="block font-display text-xl font-bold text-ink">{points}</span>
        <span className="block text-xs text-ink-soft">points</span>
      </span>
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
      {r.prizes && (
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          Come first with {GOAL_POINTS.toLocaleString()} points or more by the end of the month and win a sugar meter or a box of strips.
        </p>
      )}
      <ol className="mt-3 space-y-2">
        {r.board.map((b, i) => (
          <li
            key={i}
            className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${b.me ? "bg-leaf/10 ring-2 ring-leaf/40" : "bg-mist"} ${i === 3 ? "!mt-4" : ""}`}
          >
            <span className="w-10 shrink-0 font-display text-base font-bold text-ink-soft">{place(b.place)}</span>
            <span className={`min-w-0 flex-1 truncate text-base ${b.me ? "font-bold text-leaf-deep" : "font-semibold text-ink"}`}>{b.name}</span>
            <span className="shrink-0 font-display text-base font-bold tabular-nums text-ink">{b.points.toLocaleString()}</span>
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
 * My progress (founder, 2026-12-24): points out of 1,000, the flame, the week,
 * the level, how to earn, and the month's list. Built for somebody of 60: one
 * idea a card, large numbers, no small print.
 */
export default function MyProgress({ onInvite }: { onInvite: () => void }) {
  const { data: r } = useRewards();
  useEffect(() => void loadRewards(), []);
  if (!r) return <section className={`${card} text-[15px] text-ink-soft`}>Getting your points...</section>;
  if (r.blocked)
    return (
      <section className={card}>
        <h2 className={h2}>Points are not on for this account</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
          Another account already earns points on this phone, and each phone earns for one account. Everything else in this account works as
          normal.
        </p>
      </section>
    );

  const points = r.round?.points ?? 0;
  const left = GOAL_POINTS - points;
  const today = localDayKey();
  const week = r.week;
  const toGo = week ? ACTIVE_DAYS_A_WEEK - week.active : 0;
  return (
    <div className="space-y-4">
      {(r.claims ?? []).filter((c, i) => c.status === "waiting" || i === 0).map((c) => <Prize key={c.id} claim={c} hasBank={!!r.hasBank} />)}

      <section aria-label="My points" className={`${card} text-center`}>
        <Ring value={points} />
        {r.prizes ? (
          <p className="mt-4 font-display text-xl font-bold leading-snug text-ink">
            {left > 0 ? `${left.toLocaleString()} more to win ${cash}` : `You have won ${cash}!`}
          </p>
        ) : (
          left <= 0 && <p className="mt-4 font-display text-xl font-bold text-ink">You reached 1,000 points!</p>
        )}
        <p className="mt-1 text-[15px] text-ink-soft">
          {r.round ? `Your points restart on ${longDay(r.round.restartDay)}` : "Save a meal to start earning points"}
        </p>
      </section>

      <section aria-label="My week" className={card}>
        <div className="flex items-center gap-3">
          <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${r.streak ? "bg-verdict-yellow/20 text-[#c2670a]" : "bg-mist text-ink-soft"}`}>
            <Flame className="h-8 w-8" fill={r.streak ? "currentColor" : "none"} aria-hidden />
          </span>
          <div>
            <p className="font-display text-2xl font-bold text-ink">
              {r.streak} {r.streak === 1 ? "day" : "days"} active
            </p>
            <p className="text-[15px] text-ink-soft">{r.activeToday ? "Today is done. Well done!" : r.streak ? "Do one thing today to keep it going" : "Do one thing today to start"}</p>
          </div>
        </div>
        {week && (
          <>
            <ol className="mt-5 grid grid-cols-7 gap-1" aria-label="The 7 days of your week">
              {week.days.map((d) => (
                <li key={d.day} className="text-center">
                  <span className={`block text-xs font-semibold ${d.day === today ? "text-ink" : "text-ink-soft"}`}>
                    {d.day === today ? "Today" : new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                  </span>
                  <span
                    className={`mx-auto mt-1.5 flex h-9 w-9 items-center justify-center rounded-full ${
                      d.active ? "bg-leaf text-white" : d.day === today ? "bg-white ring-2 ring-inset ring-leaf" : "bg-mist"
                    }`}
                  >
                    {d.active && <Check className="h-5 w-5" strokeWidth={3} aria-hidden />}
                    <span className="sr-only">{d.active ? "active" : "not active"}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[15px] font-semibold text-ink">
              {week.done
                ? `Your full week is done. You earned ${POINTS.week} points.`
                : `${toGo} more active ${toGo === 1 ? "day" : "days"} to earn ${POINTS.week} points`}
            </p>
          </>
        )}
      </section>

      <section aria-label="My level" className={card}>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <Star className="h-6 w-6" fill="currentColor" aria-hidden />
          </span>
          <p className="font-display text-xl font-bold text-ink">{r.level > 0 ? `Level ${r.level}` : "Your first level"}</p>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-mist" aria-hidden>
          <div className="h-full rounded-full bg-brand" style={{ width: `${(r.levelPoints / LEVEL_POINTS) * 100}%` }} />
        </div>
        <p className="mt-2 text-[15px] text-ink-soft">
          {LEVEL_POINTS - r.levelPoints} more points to Level {r.level + 1}. You never lose a level.
        </p>
      </section>

      <section aria-label="How to earn points" className={card}>
        <h2 className={h2}>How to earn points</h2>
        <ul className="mt-1 divide-y divide-line">
          <Way icon={<UtensilsCrossed className="h-5 w-5" />} title="Save a meal" sub="Breakfast, lunch and dinner, every day" points={POINTS.meal} now={`${r.mealsToday} of 3 today`} />
          <Way
            icon={<Droplet className="h-5 w-5" />}
            title="Save a sugar test"
            sub={`Up to ${TESTS_A_WEEK} a week. Any number earns the same.`}
            points={POINTS.test}
            now={week ? `${week.tests} of ${TESTS_A_WEEK} this week` : undefined}
          />
          <Way icon={<CalendarCheck className="h-5 w-5" />} title="Be active 5 days in a week" sub="Look at a meal, or save a meal or a sugar test" points={POINTS.week} />
          <Way icon={<Users className="h-5 w-5" />} title="Invite a friend" sub="They join and save a meal within 48 hours" points={POINTS.friend} now={r.friends ? `${r.friends} so far` : undefined} />
        </ul>
        <button type="button" onClick={onInvite} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-leaf py-4 text-base font-bold text-white hover:bg-leaf-deep">
          <Gift className="h-5 w-5" aria-hidden /> Invite a friend <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </section>

      <Board r={r} />
    </div>
  );
}
