import { Trophy } from "lucide-react";
import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/adminFetch";
import { isInternalEmail } from "@/lib/internalAccounts";
import { isPhoneLoginEmail } from "@/lib/phoneLogin";
import { localDayKey } from "@/lib/mealtime";
import { whatsappNumber } from "@/lib/hospitalServer";
import { GOAL_POINTS, REWARD_NAIRA, addDays, reviewFlags } from "@/lib/points";
import { closeMonth, loadPoints, prizeRights, recordCash, rewardSettings, type PersonPoints } from "@/lib/rewardsServer";
import AdminLogin from "../AdminLogin";
import AdminShell from "../AdminShell";
import AdminTile from "../AdminTile";
import AdminCard from "../AdminCard";
import FoldCard from "@/components/FoldCard";
import BankDetailsForm from "@/components/BankDetailsForm";
import { listBanks } from "@/lib/paystackBanks";
import { ClaimActions, DeleteBank, RewardsPower } from "./RewardActions";

export const dynamic = "force-dynamic";

type Claim = {
  id: string;
  user_id: string | null;
  kind: "cash" | "first_place";
  prize: "cash" | "meter" | "free_month";
  period: string;
  points: number;
  choice: string | null;
  delivery: { phone?: string; address?: string } | null;
  status: string;
  reason: string | null;
  created_at: string;
  decided_at: string | null;
};
type Bank = { user_id: string; bank_name: string | null; account_number: string | null; account_name: string | null; updated_at: string | null };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
const box = "mt-6 rounded-2xl border border-[#e3e9f1] bg-white p-5 text-sm text-ink-soft sm:p-6";
const prizeName = (c: Claim) =>
  c.prize === "cash" ? `₦${REWARD_NAIRA.toLocaleString()}` : c.prize === "free_month" ? "30 free days" : c.choice === "strips" ? "Test strips" : c.choice === "meter" ? "Glucometer" : "Glucometer or test strips";

/** The entries a prize was won with: a person's own 30 days, or a calendar month. */
function inPrize(c: Claim, p: PersonPoints) {
  const from = c.kind === "cash" ? c.period : `${c.period}-01`;
  const to = c.kind === "cash" ? addDays(c.period, 30) : addDays(`${c.period}-01`, 32).slice(0, 7) + "-01";
  return (at: string) => {
    const d = localDayKey(new Date(at));
    return d >= from && d < to && !!p;
  };
}

export default async function RewardsAdminPage() {
  if (!(await isAdmin())) return <AdminLogin />;
  const admin = createAdminClient();
  const settings = await rewardSettings(admin);
  const icon = <Trophy className="h-5 w-5" />;
  if (!settings)
    return (
      <AdminShell title="Rewards" icon={icon}>
        <div className={box}>
          Waiting for the database update. Paste <code className="font-mono text-ink">supabase/rewards-schema.sql</code> into the Supabase SQL editor (#49 in SETUP.md).
        </div>
      </AdminShell>
    );

  const start = settings.start;
  let people = new Map<string, PersonPoints>();
  let failed = false;
  const rights = start
    ? await prizeRights(admin).catch(() => {
        failed = true;
        return null;
      })
    : null;
  if (start && rights) {
    try {
      people = await loadPoints(admin, start);
      if (settings.on) {
        await recordCash(admin, [...people.values()], rights);
        await closeMonth(admin, start, [...people.values()], rights);
      }
    } catch {
      failed = true;
    }
  }
  const [claims, banks, devices, owners, bankList, proofs] = await Promise.all([
    fetchAll<Claim>(() => admin.from("reward_claims").select("*").order("created_at", { ascending: false }).order("id")),
    fetchAll<Bank>(() => admin.from("user_bank_accounts").select("user_id,bank_name,account_number,account_name,updated_at").order("user_id")),
    fetchAll<{ user_id: string }>(() => admin.from("reward_devices").select("user_id").order("device_id")),
    fetchAll<{ id: string; name: string | null; email: string | null }>(() => admin.from("profiles").select("id,name,email").order("id")),
    listBanks(),
    // Empty until trial-and-proof-schema.sql (#54) has run.
    admin.from("email_proofs").select("user_id,email,verified_at").not("verified_at", "is", null).then((r) => r.data ?? [], () => []),
  ]);
  const bankOf = new Map(banks.rows.map((b) => [b.user_id, b]));
  const ownerOf = new Map(owners.rows.map((o) => [o.id, o]));
  const provenOf = new Map(proofs.map((x) => [x.user_id as string, x.email as string]));
  const emailLine = (id: string | null) => {
    const e = (id && ownerOf.get(id)?.email?.toLowerCase()) || "";
    if (!e || isPhoneLoginEmail(e)) return "No email: this person logs in with a phone number.";
    return provenOf.get(id as string) === e ? "Email confirmed." : "Email not confirmed yet.";
  };
  // Everyone who has typed their bank details on the Invite page, newest first.
  const saved = banks.rows
    .filter((b) => b.account_number && !isInternalEmail(ownerOf.get(b.user_id)?.email ?? null))
    .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
  const month = localDayKey().slice(0, 7);
  const real = [...people.values()].filter((p) => !isInternalEmail(p.profile.email));
  const board = real
    .map((p) => ({ p, points: p.state.months[month] ?? 0 }))
    .filter((x) => x.points > 0)
    .sort((a, b) => b.points - a.points);
  const waiting = claims.rows.filter((c) => c.status === "waiting");
  const decided = claims.rows.filter((c) => c.status !== "waiting");
  const paidCash = claims.rows.filter((c) => c.status === "paid" && c.prize === "cash").length * REWARD_NAIRA;
  const nameOf = (id: string | null) => (id && (people.get(id)?.profile.name || people.get(id)?.profile.email)) || "A deleted account";

  return (
    <AdminShell title="Rewards" icon={icon} subtitle={start ? `Points count from ${day(start)}` : undefined}>
      <div className={`${box} flex flex-wrap items-center justify-between gap-3`}>
        <p className="font-semibold text-ink">{settings.on ? "On. Every member sees points and prizes." : "Off. Only @glufloat.com accounts see points, for testing."}</p>
        <RewardsPower on={settings.on} />
      </div>
      {failed && <p className="mt-4 text-sm font-semibold text-verdict-red">Some records could not be read. Reload before you pay anyone.</p>}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <AdminTile label="People with points this month" value={board.length.toLocaleString()} />
        <AdminTile label={`Reached ${GOAL_POINTS.toLocaleString()}`} value={claims.rows.filter((c) => c.kind === "cash").length.toLocaleString()} sub="all time" />
        <AdminTile label="Waiting for you" value={waiting.length.toLocaleString()} sub="pay within 7 days" />
        <AdminTile label="Cash paid" value={`₦${paidCash.toLocaleString()}`} sub={`${new Set(devices.rows.map((d) => d.user_id)).size} phones earning`} />
      </div>

      <div className="mt-6 space-y-4">
        {waiting.length === 0 && <div className="rounded-2xl border border-[#e3e9f1] bg-white p-5 text-sm text-ink-soft sm:p-6">No winner is waiting.</div>}
        {waiting.map((c) => {
          const p = c.user_id ? people.get(c.user_id) : undefined;
          const bank = c.user_id ? bankOf.get(c.user_id) : undefined;
          const through = c.user_id && rights ? rights(c.user_id).through : null;
          const within = p ? inPrize(c, p) : () => false;
          const by = p && c.kind === "cash" ? p.state.rounds.find((r) => r.startDay === c.period)?.by : undefined;
          const friends = p ? p.friends.filter((f) => within(f.at)) : [];
          const flags = p
            ? reviewFlags({ meals: p.input.meals.filter((m) => within(m.at)), tests: p.tests.filter((t) => within(t.taken_at)).map((t) => ({ at: t.taken_at, mgdl: Number(t.mgdl) })), friendDays: friends.map((f) => f.days) })
            : [];
          const name = nameOf(c.user_id);
          const phone = c.delivery?.phone ?? p?.profile.phone ?? null;
          return (
            <AdminCard key={c.id} title={`${name}: ${prizeName(c)}`} sub={`${c.kind === "cash" ? `Reached ${GOAL_POINTS.toLocaleString()} points, 30 days from ${day(`${c.period}T12:00:00Z`)}` : `First place, ${c.period}, ${c.points.toLocaleString()} points`}. Won ${day(c.created_at)}.`}>
              <div className="space-y-3 text-sm text-ink">
                {by && (
                  <p>
                    Meals {by.meal} · Sugar tests {by.test} · Active weeks {by.week} · Friends {by.friend}
                  </p>
                )}
                {through && (
                  <p className="font-semibold">
                    Patient of {through.name}.
                    {c.prize === "free_month" && through.kind === "hospital" ? " Pay the hospital its full monthly amount for this patient by hand." : ""}
                  </p>
                )}
                {flags.length > 0 ? (
                  <ul className="space-y-1 rounded-xl bg-verdict-yellow/15 px-4 py-3">
                    {flags.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  p && <p className="text-ink-soft">Nothing unusual in their entries.</p>
                )}
                {c.prize !== "free_month" && <p>{emailLine(c.user_id)}</p>}
                {c.prize === "cash" && (
                  <p>
                    {bank?.account_number ? (
                      <>
                        {bank.bank_name} <span className="font-mono">{bank.account_number}</span> {bank.account_name}
                      </>
                    ) : (
                      "No bank account given yet."
                    )}
                  </p>
                )}
                {c.prize === "meter" && <p>{c.choice ? `${prizeName(c)}, to ${c.delivery?.address ?? ""}` : "Has not picked a prize yet."}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  <ClaimActions id={c.id} name={name} status={c.status} prize={c.prize} give={c.prize === "free_month" ? "Add 30 free days" : c.prize === "cash" ? "Mark as paid" : "Mark as sent"} />
                  {phone && (
                    <a className="text-xs font-bold text-brand underline" href={`https://wa.me/${whatsappNumber(phone)}`} target="_blank" rel="noopener noreferrer">
                      WhatsApp {phone}
                    </a>
                  )}
                </div>
              </div>
            </AdminCard>
          );
        })}

        <FoldCard title="Members' bank details" meta={String(saved.length)}>
          {saved.length === 0 ? (
            <p className="text-sm text-ink-soft">Nobody has saved bank details yet.</p>
          ) : (
            <ul className="space-y-4">
              {saved.map((b) => {
                const o = ownerOf.get(b.user_id);
                const name = o?.name || o?.email || "No name";
                return (
                  <li key={b.user_id} className="space-y-2">
                    <BankDetailsForm
                      banks={bankList}
                      endpoint="/api/admin/rewards"
                      extra={{ action: "bank", userId: b.user_id }}
                      title={name}
                      saved={{ bankName: b.bank_name, accountShown: b.account_number, accountName: b.account_name }}
                    />
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                      <DeleteBank userId={b.user_id} name={name} />
                      {o?.name && o.email} {b.updated_at && `· saved ${day(b.updated_at)}`}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </FoldCard>
        <FoldCard title="This month's list" meta={`${board.length} people`}>
          {board.length === 0 ? (
            <p className="text-sm text-ink-soft">Nobody has points yet this month.</p>
          ) : (
            <ol className="divide-y divide-[#eef2f7] text-sm">
              {board.slice(0, 50).map(({ p, points }, i) => (
                <li key={p.profile.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate text-ink">
                    {i + 1}. {p.profile.name || p.profile.email}
                    {rights && !rights(p.profile.id).allowed && <span className="text-ink-soft"> (no prizes)</span>}
                  </span>
                  <span className="shrink-0 font-semibold text-ink">
                    {points} · milestone {p.state.level} · {p.state.streak} days
                  </span>
                </li>
              ))}
            </ol>
          )}
        </FoldCard>
        <FoldCard title="Decided" meta={String(decided.length)}>
          {decided.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing yet.</p>
          ) : (
            <ul className="divide-y divide-[#eef2f7] text-sm">
              {decided.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <span className="text-ink">
                    {nameOf(c.user_id)}: {prizeName(c)}, {c.status === "paid" ? "given" : "refused"} {c.decided_at ? day(c.decided_at) : ""}
                    {c.reason ? ` (${c.reason})` : ""}
                  </span>
                  <ClaimActions id={c.id} name={nameOf(c.user_id)} status={c.status} prize={c.prize} give="" />
                </li>
              ))}
            </ul>
          )}
        </FoldCard>
      </div>
    </AdminShell>
  );
}
