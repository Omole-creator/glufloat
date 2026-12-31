import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./adminFetch";
import { hospitalLive } from "./hospitalPlans";
import { isInternalEmail } from "./internalAccounts";
import type { NamedMeal } from "./mealtime";
import { localDayKey } from "./mealtime";
import { isExtraFood } from "./nextMeal";
import {
  FRIEND_HOURS,
  REWARD_NAIRA,
  firstPlaces,
  friendQualifiedAt,
  pointsState,
  type BoardPerson,
  type PointsInput,
  type PointsState,
} from "./points";

/**
 * The server half of points and rewards (rules: lib/points.ts, tables:
 * supabase/rewards-schema.sql). Reads the saved meals, tests, taps and friends
 * with the service-role key and works the score out, so nothing a phone sends
 * is ever trusted.
 */
const SETTINGS_KEY = "rewards";
/** What our own test accounts see before the switch is ever turned on. */
const PREVIEW_START = "2026-12-24T00:00:00.000Z";

export interface RewardSettings {
  on: boolean;
  /** Points count from here. Set the first time the switch is turned on. */
  start: string | null;
}

/** null until rewards-schema.sql has been run. */
export async function rewardSettings(admin: SupabaseClient): Promise<RewardSettings | null> {
  const { data, error } = await admin.from("app_settings").select("value").eq("key", SETTINGS_KEY).maybeSingle();
  if (error || !data?.value) return null;
  const v = data.value as Partial<RewardSettings>;
  return { on: v.on === true, start: typeof v.start === "string" ? v.start : null };
}

export async function saveRewardSettings(admin: SupabaseClient, s: RewardSettings): Promise<boolean> {
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: SETTINGS_KEY, value: s, updated_at: new Date().toISOString() });
  return !error;
}

/** Whether this person sees rewards at all, and from when points count. */
export function rewardsFor(s: RewardSettings | null, email: string | null): { start: string } | null {
  if (!s) return null;
  if (s.on && s.start) return { start: s.start };
  return isInternalEmail(email) ? { start: s.start ?? PREVIEW_START } : null;
}

type MealRow = { user_id: string; checked_at: string; meal: NamedMeal | null; food_ids: string[] | null };
type TestRow = { user_id: string; taken_at: string; mgdl: number };
type TapRow = { user_id: string; created_at: string };
type RefRow = { referred_user_id: string; referrer_user_id: string };
type ProfileRow = { id: string; name: string | null; email: string | null; phone: string | null; created_at: string };

export interface PersonPoints {
  profile: ProfileRow;
  state: PointsState;
  input: PointsInput;
  tests: TestRow[];
  /** Friends who count, with the days each has used Glufloat on. */
  friends: { id: string; at: string; joined: string; days: number }[];
  /** When each friend who can still count joined: no meal saved yet, 72 hours not over. */
  waiting: string[];
  /** True when this account owns a phone, so its points are its own. */
  owns: boolean;
}

const hasMeal = (r: MealRow) => !r.food_ids?.length || r.food_ids.some((id) => !isExtraFood(id));

/**
 * Everybody's points, or only `only`'s (with the friends they need). One phone
 * earns for one account: an account that owns no phone has no points and does
 * not count as a friend.
 */
export async function loadPoints(admin: SupabaseClient, start: string, only?: string): Promise<Map<string, PersonPoints>> {
  const refs = await fetchAll<RefRow>(() => {
    const q = admin.from("referrals").select("referred_user_id,referrer_user_id").order("referred_user_id");
    return only ? q.eq("referrer_user_id", only) : q;
  });
  const ids = only ? [only, ...refs.rows.map((r) => r.referred_user_id)] : null;
  // A person with very many friends is read with everybody else, not as one long list of ids.
  const some = ids && ids.length <= 150 ? ids : null;
  const mine = <Q extends { in: (c: string, v: string[]) => Q }>(q: Q, col: string): Q => (some ? q.in(col, some) : q);

  const [profiles, meals, tests, taps, looks, devices] = await Promise.all([
    fetchAll<ProfileRow>(() => mine(admin.from("profiles").select("id,name,email,phone,created_at").order("id"), "id") as never),
    fetchAll<MealRow>(() => mine(admin.from("meal_checks").select("user_id,checked_at,meal,food_ids").gte("checked_at", start).order("id"), "user_id") as never),
    fetchAll<TestRow>(() => mine(admin.from("glucose_readings").select("user_id,taken_at,mgdl").gte("taken_at", start).order("id"), "user_id") as never),
    fetchAll<TapRow>(() =>
      mine(admin.from("usage_events").select("user_id,created_at").in("event", ["check_this_meal", "meal_reroll"]).gte("created_at", start), "user_id") as never,
    ),
    // Planned meals logs its "View details" here only.
    fetchAll<TapRow>(() =>
      mine(admin.from("meal_impressions").select("user_id,created_at").in("action", ["details", "skipped"]).gte("created_at", start), "user_id") as never,
    ),
    fetchAll<{ user_id: string }>(() => mine(admin.from("reward_devices").select("user_id").order("device_id"), "user_id") as never),
  ]);

  // Half a read must never decide a score or a winner.
  if ([refs, profiles, meals, tests, taps, looks, devices].some((r) => !r.ok)) throw new Error("points: a table could not be read");

  const group = <T extends { user_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) if (r.user_id) (m.get(r.user_id) ?? m.set(r.user_id, []).get(r.user_id)!).push(r);
    return m;
  };
  const mealsBy = group(meals.rows);
  const testsBy = group(tests.rows);
  const tapsBy = group([...taps.rows, ...looks.rows]);
  const owners = new Set(devices.rows.map((d) => d.user_id));
  const byId = new Map(profiles.rows.map((p) => [p.id, p]));
  const friendsBy = new Map<string, string[]>();
  for (const r of refs.rows) (friendsBy.get(r.referrer_user_id) ?? friendsBy.set(r.referrer_user_id, []).get(r.referrer_user_id)!).push(r.referred_user_id);

  const out = new Map<string, PersonPoints>();
  for (const p of profiles.rows) {
    if (only && p.id !== only) continue;
    const owns = owners.has(p.id) || isInternalEmail(p.email);
    const friends: PersonPoints["friends"] = [];
    const waiting: string[] = [];
    for (const id of friendsBy.get(p.id) ?? []) {
      const f = byId.get(id);
      // Joined after the rewards began, on a phone of their own.
      if (!f || Date.parse(f.created_at) < Date.parse(start) || !owners.has(id)) continue;
      const saved = (mealsBy.get(id) ?? []).filter(hasMeal).map((m) => m.checked_at);
      const times = [
        ...saved,
        ...(testsBy.get(id) ?? []).map((t) => t.taken_at),
        ...(tapsBy.get(id) ?? []).map((t) => t.created_at),
      ];
      const at = friendQualifiedAt(f.created_at, saved);
      if (at) friends.push({ id, at, joined: f.created_at, days: new Set(times.map((t) => localDayKey(new Date(t)))).size });
      else if (saved.length === 0 && Date.now() < Date.parse(f.created_at) + FRIEND_HOURS * 3_600_000) waiting.push(f.created_at);
    }
    const input: PointsInput = owns
      ? {
          meals: (mealsBy.get(p.id) ?? []).map((m) => ({ at: m.checked_at, meal: m.meal, hasMeal: hasMeal(m) })),
          tests: (testsBy.get(p.id) ?? []).map((t) => ({ at: t.taken_at })),
          taps: (tapsBy.get(p.id) ?? []).map((t) => ({ at: t.created_at })),
          friends: friends.map((f) => ({ at: f.at })),
        }
      : { meals: [], tests: [], taps: [], friends: [] };
    out.set(p.id, { profile: p, state: pointsState(input), input, tests: testsBy.get(p.id) ?? [], friends, waiting, owns });
  }
  return out;
}

type CoverRow = {
  user_id: string;
  status: string;
  hospitals: { name: string; kind: string | null; status: string; plan: string | null; access_until: string | null; rewards_cash?: boolean | null } | null;
};

export interface PrizeRight {
  allowed: boolean;
  /** Who gets their usual money when a free month is won (admin only). */
  through: { kind: "hospital" | "dietitian"; name: string } | null;
}

/**
 * Who can win prizes. Everyone who pays Glufloat themselves (a creator's, a
 * pharmacy's or a doctor's people included). A hospital's patient only while
 * the founder has switched prizes on for that hospital, by hand, whether it is
 * on the free pilot or paying (founder, 2026-12-24: never automatic).
 * A dietitian's patient once they have paid at least once.
 */
export async function prizeRights(admin: SupabaseClient, only?: string): Promise<(userId: string) => PrizeRight> {
  const one = <Q extends { eq: (c: string, v: string) => Q }>(q: Q): Q => (only ? q.eq("user_id", only) : q);
  const [cover, paid] = await Promise.all([
    fetchAll<CoverRow>(() => one(admin.from("hospital_patients").select("user_id,status,hospitals(*)").in("status", ["active", "paused"]) as never) as never),
    fetchAll<{ user_id: string }>(() => one(admin.from("patient_payments").select("user_id") as never) as never),
  ]);
  if (!cover.ok || !paid.ok) throw new Error("points: patients could not be read");
  const paidOnce = new Set(paid.rows.map((r) => r.user_id));
  const by = new Map<string, PrizeRight>();
  for (const r of cover.rows) {
    const h = r.hospitals;
    if (!r.user_id || !h || !hospitalLive(h as never) || h.kind === "doctor") continue;
    const dietitian = h.kind === "dietitian";
    if (!dietitian && r.status !== "active") continue;
    by.set(r.user_id, {
      allowed: dietitian ? paidOnce.has(r.user_id) : h.rewards_cash === true,
      through: { kind: dietitian ? "dietitian" : "hospital", name: h.name },
    });
  }
  return (userId) => by.get(userId) ?? { allowed: true, through: null };
}

/** Write down any 1,000 reached, once per person per 30 days. */
export async function recordCash(admin: SupabaseClient, people: PersonPoints[], rights: (id: string) => PrizeRight): Promise<void> {
  const rows = people.flatMap((p) =>
    isInternalEmail(p.profile.email) || !rights(p.profile.id).allowed
      ? []
      : p.state.rounds
          .filter((r) => r.reachedAt)
          .map((r) => ({
            user_id: p.profile.id,
            kind: "cash",
            prize: "cash",
            period: r.startDay,
            points: r.points,
            breakdown: r.by,
            amount_kobo: REWARD_NAIRA * 100,
          })),
  );
  if (rows.length) await admin.from("reward_claims").upsert(rows, { onConflict: "user_id,kind,period", ignoreDuplicates: true });
}

/**
 * First place for the month that has just ended, once. A marker row closes the
 * month, so a meal deleted later can never hand the prize to somebody new.
 */
export async function closeMonth(admin: SupabaseClient, start: string, people: PersonPoints[], rights: (id: string) => PrizeRight): Promise<void> {
  const month = lastMonth();
  if (localDayKey(new Date(start)).slice(0, 7) > month) return;
  const marker = `rewards_month:${month}`;
  const { data: done, error } = await admin.from("app_settings").select("key").eq("key", marker).maybeSingle();
  if (error || done) return;
  const winners = firstPlaces(
    people
      .filter((p) => !isInternalEmail(p.profile.email) && rights(p.profile.id).allowed)
      .map((p) => ({ userId: p.profile.id, points: p.state.months[month] ?? 0 })),
  );
  if (winners.length) {
    // Once a meter or strips; first place again wins 30 free days.
    const { data: before } = await admin.from("reward_claims").select("user_id").eq("kind", "first_place").neq("status", "refused").in("user_id", winners);
    const had = new Set((before ?? []).map((r) => r.user_id as string));
    const { error: failed } = await admin.from("reward_claims").upsert(
      winners.map((id) => ({
        user_id: id,
        kind: "first_place",
        prize: had.has(id) ? "free_month" : "meter",
        period: month,
        points: people.find((p) => p.profile.id === id)!.state.months[month],
      })),
      { onConflict: "user_id,kind,period", ignoreDuplicates: true },
    );
    if (failed) return; // try again next time rather than close a month with nobody paid
  }
  await admin.from("app_settings").upsert({ key: marker, value: { winners: winners.length } }, { onConflict: "key", ignoreDuplicates: true });
}

/** YYYY-MM of the Nigerian month before this one. */
export function lastMonth(now = new Date()): string {
  const first = new Date(`${localDayKey(now).slice(0, 7)}-01T12:00:00Z`);
  first.setUTCDate(0);
  return first.toISOString().slice(0, 7);
}

/**
 * The month's leaderboard, kept for 3 minutes so a busy evening does not read
 * every table once per person. Also records prizes, since it holds everybody.
 */
let cache: { at: number; key: string; people: BoardPerson[] } | null = null;
export async function boardPeople(admin: SupabaseClient, start: string, record: boolean): Promise<BoardPerson[]> {
  const month = localDayKey().slice(0, 7);
  const key = `${start}|${month}|${record}`;
  if (cache && cache.key === key && Date.now() - cache.at < 180_000) return cache.people;
  const [all, prefs, rights] = await Promise.all([
    loadPoints(admin, start),
    fetchAll<{ user_id: string; hidden: boolean }>(() => admin.from("reward_prefs").select("user_id,hidden").eq("hidden", true)),
    prizeRights(admin),
  ]);
  const people = [...all.values()];
  if (record) {
    await recordCash(admin, people, rights);
    await closeMonth(admin, start, people, rights);
  }
  const hidden = new Set(prefs.rows.map((r) => r.user_id));
  const out = people
    .filter((p) => !isInternalEmail(p.profile.email))
    .map((p) => ({ userId: p.profile.id, name: p.profile.name, hidden: hidden.has(p.profile.id), points: p.state.months[month] ?? 0 }));
  cache = { at: Date.now(), key, people: out };
  return out;
}
export const forgetBoard = () => {
  cache = null;
};
