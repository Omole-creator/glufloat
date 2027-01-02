import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "crypto";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { isInternalEmail } from "@/lib/internalAccounts";
import { boardFor } from "@/lib/points";
import { maskAccount } from "@/lib/careFees";
import { proveEmail } from "@/lib/emailProof";
import { boardPeople, forgetBoard, loadPoints, prizeRights, recordCash, rewardSettings, rewardsFor } from "@/lib/rewardsServer";
import { localDayKey } from "@/lib/mealtime";

export const dynamic = "force-dynamic";

/** This phone, for "one phone earns for one account". Set by the server, unreadable by the page. */
const DEVICE_COOKIE = "gf_dev";

async function who() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/**
 * GET: the signed-in person's points, level, streak and prizes. { ready: false }
 * until rewards-schema.sql has run and the switch in Admin > Rewards is on
 * (our own accounts see it before that, to test it).
 * `?light=1` leaves the leaderboard out, for the check after a save.
 */
export async function GET(request: Request) {
  try {
    return await read(request);
  } catch {
    return NextResponse.json({ error: "Could not load your points." }, { status: 503 });
  }
}

async function read(request: Request) {
  const user = await who();
  if (!user) return NextResponse.json({ ready: false }, { status: 401 });
  const admin = createAdminClient();
  const settings = await rewardSettings(admin);
  const active = rewardsFor(settings, user.email ?? null);
  if (!active || !settings) return NextResponse.json({ ready: false });
  const internal = isInternalEmail(user.email);

  const jar = await cookies();
  const device = jar.get(DEVICE_COOKIE)?.value ?? randomUUID();
  // Our own accounts never take a phone, so testing on it costs nobody points.
  if (!internal) {
    const { error } = await admin
      .from("reward_devices")
      .upsert({ device_id: device, user_id: user.id }, { onConflict: "device_id", ignoreDuplicates: true });
    if (error) return NextResponse.json({ ready: false });
  }

  const light = new URL(request.url).searchParams.get("light") === "1";
  const [people, rights] = await Promise.all([loadPoints(admin, active.start, user.id), prizeRights(admin, user.id)]);
  const me = people.get(user.id);
  if (!me) return NextResponse.json({ ready: false });
  const prizes = rights(user.id).allowed;
  if (settings.on) await recordCash(admin, [me], rights);

  const { state } = me;
  const body: Record<string, unknown> = {
    ready: true,
    // Another account already earns on this phone.
    blocked: !me.owns,
    prizes,
    total: state.total,
    level: state.level,
    levelPoints: state.levelPoints,
    round: state.round,
    week: state.week,
    mealsToday: state.mealsToday,
    activeToday: state.activeToday,
    streak: state.streak,
    streakMissed: state.streakMissed,
    friends: me.friends.length,
  };
  if (!light) {
    const [board, pref, claims, bank] = await Promise.all([
      boardPeople(admin, active.start, settings.on),
      admin.from("reward_prefs").select("hidden").eq("user_id", user.id).maybeSingle(),
      admin.from("reward_claims").select("id,kind,prize,period,status,reason,choice,created_at,decided_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(12),
      admin.from("user_bank_accounts").select("bank_name,account_number,account_name").eq("user_id", user.id).maybeSingle(),
    ]);
    // Their own row is always up to date, even while the list is a few minutes old.
    const month = localDayKey().slice(0, 7);
    body.board = boardFor(
      board.map((p) => (p.userId === user.id ? { ...p, points: state.months[month] ?? 0 } : p)),
      user.id,
    );
    body.hidden = pref.data?.hidden === true;
    body.claims = claims.data ?? [];
    body.hasBank = !!bank.data;
    body.bank = bank.data
      ? { bankName: bank.data.bank_name, accountShown: maskAccount(bank.data.account_number as string), accountName: bank.data.account_name }
      : null;
  }
  const res = NextResponse.json(body);
  if (!internal && !jar.get(DEVICE_COOKIE))
    res.cookies.set(DEVICE_COOKIE, device, { path: "/", maxAge: 400 * 86400, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  return res;
}

/** POST { action: "hide", hidden } or { action: "prize", id, choice, phone, address }. */
export async function POST(request: Request) {
  const user = await who();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const admin = createAdminClient();
  const failed = NextResponse.json({ error: "This did not save. Please try again." }, { status: 503 });

  if (body.action === "hide") {
    const { error } = await admin
      .from("reward_prefs")
      .upsert({ user_id: user.id, hidden: body.hidden === true, updated_at: new Date().toISOString() });
    forgetBoard();
    return error ? failed : NextResponse.json({ ok: true });
  }

  if (body.action === "prize") {
    const choice = body.choice === "strips" ? "strips" : body.choice === "meter" ? "meter" : null;
    const phone = String(body.phone ?? "").trim().slice(0, 40);
    const address = String(body.address ?? "").trim().slice(0, 300);
    if (!choice) return NextResponse.json({ error: "Pick a glucometer or test strips." }, { status: 400 });
    if (phone.replace(/\D/g, "").length < 10) return NextResponse.json({ error: "Type a phone number we can call." }, { status: 400 });
    if (address.length < 10) return NextResponse.json({ error: "Type your full address." }, { status: 400 });
    // A prize that is theirs first: no code is ever sent to somebody who has not won.
    const { data: mine, error: mineErr } = await admin
      .from("reward_claims")
      .select("id")
      .eq("id", String(body.id ?? ""))
      .eq("user_id", user.id)
      .eq("prize", "meter")
      .eq("status", "waiting")
      .maybeSingle();
    if (mineErr) return failed;
    if (!mine) return NextResponse.json({ error: "This prize can no longer be changed." }, { status: 409 });
    const proof = await proveEmail(admin, user, { code: body.emailCode, resend: body.resend });
    if (!proof.ok) return NextResponse.json(proof.body, { status: proof.status });
    const { data, error } = await admin
      .from("reward_claims")
      .update({ choice, delivery: { phone, address } })
      .eq("id", String(body.id ?? ""))
      .eq("user_id", user.id)
      .eq("prize", "meter")
      .eq("status", "waiting")
      .select("id");
    if (error) return failed;
    if (!data?.length) return NextResponse.json({ error: "This prize can no longer be changed." }, { status: 409 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
