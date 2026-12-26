"use client";

import { Check, Copy, Gift } from "lucide-react";
import { FRIEND_HOURS, POINTS } from "@/lib/points";
import { useRewards } from "@/lib/rewardsStore";

/** Invite friends for points (founder, 2026-12-24). Replaces the invite money once the rewards are on. */
export default function InvitePoints({ link, copied, onCopy, message }: { link: string; copied: boolean; onCopy: () => void; message: string }) {
  const { data } = useRewards();
  const friends = data?.friends ?? 0;
  return (
    <section aria-label="Invite a friend" className="rounded-[28px] bg-white p-5 ring-1 ring-line sm:p-6">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-leaf text-white">
        <Gift className="h-7 w-7" aria-hidden />
      </span>
      <h2 className="mt-4 font-display text-2xl font-bold leading-snug text-ink">Earn {POINTS.friend} points for every friend</h2>
      <ol className="mt-4 space-y-3 text-[15px] text-ink">
        {["Send your link to a friend.", "They join Glufloat with your link.", `They use Glufloat within ${FRIEND_HOURS} hours. You get your points.`].map((s, i) => (
          <li key={s} className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-leaf/10 font-display font-bold text-leaf-deep" aria-hidden>
              {i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 flex w-full items-center justify-center rounded-full bg-leaf py-4 text-base font-bold text-white hover:bg-leaf-deep"
      >
        Invite a friend on WhatsApp
      </a>
      <button type="button" onClick={onCopy} className="mt-2 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-base font-bold text-ink ring-2 ring-inset ring-line hover:bg-mist">
        {copied ? <Check className="h-5 w-5 text-leaf" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
        {copied ? "Copied" : "Copy my invite link"}
      </button>
      <p className="mt-3 break-all rounded-xl bg-mist px-3 py-2 text-center text-sm text-ink-soft">{link}</p>
      <p className="mt-4 text-[15px] text-ink">Your friend gets 7 days free, then 20% off their first month. They will see your first name.</p>
      <p className="mt-4 text-[15px] font-semibold text-ink">
        {friends === 0 ? "No friend has earned you points yet." : `${friends} ${friends === 1 ? "friend has" : "friends have"} earned you ${friends * POINTS.friend} points.`}
      </p>
    </section>
  );
}
