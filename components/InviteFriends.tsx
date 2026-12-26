"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Gift, Wallet } from "lucide-react";
import { showToast } from "./Toast";
import InvitePoints from "./rewards/InvitePoints";
import { loadRewards, useRewards } from "@/lib/rewardsStore";
import BankDetailsForm, { type BankOption, type SavedBank } from "./BankDetailsForm";
import {
  INVITE_MIN_PAYOUT_KOBO,
  INVITE_WAIT_DAYS,
  inviteExampleKobo,
  nairaText,
  type InviteTotals,
} from "@/lib/inviteEarnings";

type Earning = { amount: number; earnedOn: string; readyOn: string; paidOn: string | null };
type Info = {
  ready: true;
  link: string;
  daysEarned: number;
  days: number;
  cash?: boolean;
  friendsJoined?: number;
  totals?: InviteTotals;
  earnings?: Earning[];
  bank?: SavedBank | null;
};

function day(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * "Invite friends and earn" (lib/inviteEarnings.ts), in "More" since
 * 2026-12-02. 30% of a friend's first month, paid to the member's own bank
 * account once it is 14 days old and N1,000 or more is ready. Until
 * invite-earnings-schema.sql has run, the API says cash: false and this keeps
 * the old "5 free days" words, which is what the payment side still gives then.
 *
 * The account tie for a newly invited person is no longer here: see
 * lib/useInviteAttach.ts.
 */
export default function InviteFriends({ active }: { active: boolean }) {
  const { on: points, data: rewards } = useRewards();
  const [info, setInfo] = useState<Info | null>(null);
  const [failed, setFailed] = useState(false);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/referral", { cache: "no-store" });
      const j = await r.json();
      if (j?.ready) setInfo(j as Info);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }, []);

  // Read only once the page is opened, not on every visit to /app.
  useEffect(() => {
    if (!active || info) return;
    void load();
  }, [active, info, load]);

  useEffect(() => {
    if (!active || !info?.cash || banks.length) return;
    void fetch("/api/referral/bank")
      .then((r) => r.json())
      .then((j) => setBanks(Array.isArray(j?.banks) ? j.banks : []))
      .catch(() => {});
  }, [active, info?.cash, banks.length]);

  if (!info) {
    return (
      <section className="rounded-[28px] bg-white p-6 text-sm text-ink-soft ring-1 ring-line">
        {failed ? "This page could not load. Please check your internet and try again." : "Loading..."}
      </section>
    );
  }

  const ex = inviteExampleKobo();
  const message = `I use Glufloat to know which Nigerian foods are good for my sugar. Try it free for 7 days, then get 20% off your first month: ${info.link}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(info.link);
      setCopied(true);
      showToast("Link copied");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked: the link is on screen to copy by hand */
    }
  };
  const t = info.totals;
  // Points replaced the invite money (founder, 2026-12-24). Money already
  // earned before that still shows below until it is paid.
  const money = !points || (!!t && t.waiting + t.ready + t.paid > 0);

  // Prize money is sent to this same account, so the box stays here for anyone
  // who can win a prize (founder, 2026-12-24: it had gone with the invite money).
  const bankBox = money || !!rewards?.prizes || !!info.bank;

  return (
    <div className="space-y-4">
      {points ? (
        <InvitePoints link={info.link} copied={copied} onCopy={copy} message={message} />
      ) : (
      <section
        aria-label="Invite a friend"
        className="relative overflow-hidden rounded-[28px] bg-white p-5 shadow-[0_14px_40px_-22px_rgba(12,42,71,0.4)] ring-1 ring-line sm:p-6"
      >
        <div aria-hidden className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-leaf/10 blur-2xl" />
        <div className="relative flex items-start gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-leaf to-leaf-deep text-white shadow-[0_10px_20px_-10px_rgba(62,155,79,0.9)]">
            <Gift className="h-6 w-6" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            {info.cash ? (
              <>
                <h2 className="font-display text-lg font-bold leading-snug text-ink">Invite friends and earn rewards</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                  When a friend you invite subscribes to Glufloat for the first time, you get a reward of 30% of their first month.
                  That is {nairaText(ex.dietitian)} for Premium, {nairaText(ex.plus)} for Plus, or {nairaText(ex.basic)} for Basic.
                </p>
              </>
            ) : (
              <>
                <h2 className="font-display text-lg font-bold leading-snug text-ink">
                  Invite a friend, get {info.days} free days
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                  Send your link to someone who needs it. When they subscribe to Glufloat, you get {info.days} more days free.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="relative mt-4 grid gap-2 sm:grid-cols-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-leaf to-leaf-deep px-5 py-3.5 text-sm font-bold text-white shadow-[0_10px_22px_-12px_rgba(62,155,79,0.9)] transition-transform hover:-translate-y-0.5"
          >
            Invite a friend on WhatsApp
          </a>
          <button
            type="button"
            onClick={copy}
            className="flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 text-sm font-bold text-ink ring-1 ring-inset ring-line transition-colors hover:bg-mist"
          >
            {copied ? <Check className="h-4 w-4 text-leaf" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy my invite link"}
          </button>
        </div>
        <p className="relative mt-3 break-all rounded-xl bg-mist px-3 py-2 text-center text-xs text-ink-soft">{info.link}</p>
        <p className="relative mt-3 text-sm text-ink-soft">Your friend gets 7 days free, then 20% off their first month. They will see your first name.</p>

        {!info.cash && info.daysEarned > 0 && (
          <p className="relative mt-4 rounded-2xl bg-mint px-4 py-2.5 text-sm font-semibold text-leaf-deep ring-1 ring-inset ring-leaf/20">
            You have earned {info.daysEarned} free days so far. Thank you.
          </p>
        )}
      </section>
      )}

      {info.cash && t && money && (
        <section aria-label="My rewards" className="rounded-[28px] bg-white p-5 ring-1 ring-line sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Wallet className="h-5 w-5" />
            </span>
            <h2 className="font-display text-lg font-bold text-ink">My rewards</h2>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-mist px-2 py-3">
              <dt className="text-[11px] font-semibold text-ink-soft">Friends who joined</dt>
              <dd className="mt-1 font-display text-lg font-bold text-ink">{info.friendsJoined ?? 0}</dd>
            </div>
            <div className="rounded-2xl bg-mist px-2 py-3">
              <dt className="text-[11px] font-semibold text-ink-soft">Coming to you</dt>
              <dd className="mt-1 font-display text-lg font-bold text-ink">{nairaText(t.waiting + t.ready)}</dd>
            </div>
            <div className="rounded-2xl bg-mist px-2 py-3">
              <dt className="text-[11px] font-semibold text-ink-soft">Sent to you</dt>
              <dd className="mt-1 font-display text-lg font-bold text-ink">{nairaText(t.paid)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-ink-soft">
            You get each reward {INVITE_WAIT_DAYS} days after your friend subscribes, once you have {nairaText(INVITE_MIN_PAYOUT_KOBO)} or more
            ready. We send it to the bank account below.
          </p>
          {(info.earnings ?? []).length > 0 && (
            <ul className="mt-4 divide-y divide-line rounded-2xl ring-1 ring-line">
              {(info.earnings ?? []).map((e, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">A friend subscribed on {day(e.earnedOn)}</p>
                    <p className="text-xs text-ink-soft">
                      {e.paidOn ? `Sent to you on ${day(e.paidOn)}` : new Date(e.readyOn).getTime() > Date.now() ? `Ready on ${day(e.readyOn)}` : "Ready to send"}
                    </p>
                  </div>
                  <span className="shrink-0 font-display font-bold text-ink">{nairaText(e.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {info.cash && bankBox && banks.length === 0 && (
        <section className="rounded-2xl border border-[#e3e9f1] bg-white p-5 text-sm text-ink-soft sm:p-6">
          Loading the list of banks...
        </section>
      )}
      {info.cash && bankBox && banks.length > 0 && (
        <BankDetailsForm
          banks={banks}
          endpoint="/api/referral/bank"
          title="Where we send your rewards"
          saved={info.bank ?? { bankName: null, accountShown: null, accountName: null }}
          onSaved={() => {
            void load();
            if (points) void loadRewards();
          }}
        />
      )}
    </div>
  );
}
