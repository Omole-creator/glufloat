import { cache } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import { createAdminClient } from "@/lib/supabase/server";
import { inviteFrom } from "@/lib/inviteLink";
import { TIER_CREATOR_AMOUNTS } from "@/lib/creators";
import { TIER_AMOUNTS, nairaLabel } from "@/lib/pricing";
import { SITE_URL, SOCIAL_IMAGE } from "@/lib/site";
import { TRIAL_DAYS } from "@/lib/trial";
import InviteVisit from "./InviteVisit";

export const dynamic = "force-dynamic";

const find = cache(async (code: string) => {
  try {
    return await inviteFrom(createAdminClient(), code);
  } catch {
    return null;
  }
});
type Props = { params: Promise<{ code: string }> };
const titleFor = (name: string | null) => `${name ?? "A friend"} invited you to Glufloat`;
const naira = (kobo: number) => nairaLabel(kobo).replace(/^N/, "\u20a6");

/** What WhatsApp shows under the link. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const inv = await find(code);
  if (!inv) return { robots: { index: false } };
  const title = titleFor(inv.name);
  const description = `${TRIAL_DAYS} days free. After that, 20% off your first month.`;
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title, description, url: `${SITE_URL}/i/${code}`, images: [SOCIAL_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SOCIAL_IMAGE] },
  };
}

/**
 * A member's invite link (founder, 2026-12-26). It used to jump straight to
 * the home page, which said nothing about the friend. First name only, never a
 * photo: the sender's screen tells them the name is shown.
 */
export default async function InvitePage({ params }: Props) {
  const { code } = await params;
  const inv = await find(code);
  if (!inv) redirect("/");
  return (
    <AuthShell
      sideTitle="A gift for you"
      title={titleFor(inv.name)}
      subtitle="Know what to eat for breakfast, lunch and dinner when you have diabetes."
    >
      <InviteVisit code={code} />
      <ol className="-mt-2 space-y-2.5">
        <li className="rounded-2xl bg-mist px-4 py-3.5">
          <p className="text-sm font-semibold text-ink-soft">First</p>
          <p className="font-display text-xl font-bold text-ink">{TRIAL_DAYS} days free, no card needed</p>
        </li>
        <li className="rounded-2xl bg-leaf/10 px-4 py-3.5">
          <p className="text-sm font-semibold text-leaf-deep">After your {TRIAL_DAYS} free days</p>
          <p className="font-display text-xl font-bold text-ink">20% off your first month</p>
          <p className="mt-0.5 text-[15px] text-ink-soft">
            From {naira(TIER_CREATOR_AMOUNTS.basic)} instead of {naira(TIER_AMOUNTS.basic)}. Pay only if you want to continue.
          </p>
        </li>
      </ol>
      {/* A plain link: the route sets cookies, so it must never be fetched ahead of the tap. */}
      <a
        href={`/i/${encodeURIComponent(code)}/claim`}
        className="mt-4 flex w-full items-center justify-center rounded-full bg-leaf py-5 text-lg font-bold text-white shadow-[0_14px_30px_-14px_rgba(62,155,79,0.9)] transition-colors hover:bg-leaf-deep"
      >
        Claim my gift
      </a>
    </AuthShell>
  );
}
