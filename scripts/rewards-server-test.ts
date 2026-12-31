// The server half of points and prizes, against a small in-memory database.
// npx tsx scripts/rewards-server-test.ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { closeMonth, lastMonth, loadPoints, prizeRights, recordCash, rewardsFor } from "../lib/rewardsServer";
import { giveMonth } from "../lib/rewardPrizes";
import { alreadySaved, streaksEndingTonight } from "../lib/mealReminders";

type Row = Record<string, unknown>;
const HOSPITAL_JOIN = "hospitals(*)";
class Q {
  private f: ((r: Row) => boolean)[] = [];
  private op: { t: "select" | "update" | "upsert"; v?: Row | Row[]; on?: string[]; ignore?: boolean } = { t: "select" };
  private from = 0;
  private to = Infinity;
  private join = false;
  private sort: { c: string; asc: boolean } | null = null;
  private head = false;
  constructor(private db: Db, private table: string) {}
  select(cols = "*", o?: { head?: boolean }) { this.join = cols.includes(HOSPITAL_JOIN); this.head = !!o?.head; return this; }
  eq(c: string, v: unknown) { this.f.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.f.push((r) => r[c] !== v); return this; }
  in(c: string, v: unknown[]) { this.f.push((r) => v.includes(r[c])); return this; }
  is(c: string, v: unknown) { this.f.push((r) => (r[c] ?? null) === v); return this; }
  not(c: string, _o: string, v: unknown) { this.f.push((r) => (r[c] ?? null) !== v); return this; }
  gt(c: string, v: number) { this.f.push((r) => Number(r[c]) > v); return this; }
  gte(c: string, v: string) { this.f.push((r) => String(r[c]) >= v); return this; }
  lt(c: string, v: string) { this.f.push((r) => String(r[c]) < v); return this; }
  lte(c: string, v: string) { this.f.push((r) => String(r[c]) <= v); return this; }
  order(c: string, o?: { ascending: boolean }) { this.sort = { c, asc: o?.ascending !== false }; return this; }
  limit(n: number) { this.to = n - 1; return this; }
  range(a: number, b: number) { this.from = a; this.to = b; return this; }
  update(v: Row) { this.op = { t: "update", v }; return this; }
  insert(v: Row) { this.op = { t: "upsert", v }; return this; }
  upsert(v: Row | Row[], o?: { onConflict?: string; ignoreDuplicates?: boolean }) { this.op = { t: "upsert", v, on: o?.onConflict?.split(","), ignore: o?.ignoreDuplicates }; return this; }
  private run() {
    if (this.db.broken === this.table) return { data: null, error: { code: "x" }, count: null };
    const all = (this.db.t[this.table] ??= []);
    if (this.op.t === "upsert") {
      for (const v of [this.op.v].flat() as Row[]) {
        const same = this.op.on && all.find((r) => this.op.on!.every((c) => r[c] === v[c]));
        if (!same) all.push({ status: this.table === "reward_claims" ? "waiting" : undefined, ...v });
        else if (!this.op.ignore) Object.assign(same, v);
      }
      return { data: null, error: null, count: null };
    }
    let rows = all.filter((r) => this.f.every((g) => g(r)));
    if (this.op.t === "update") rows.forEach((r) => Object.assign(r, this.op.v));
    if (this.sort) { const { c, asc } = this.sort; rows = [...rows].sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : 1) * (asc ? 1 : -1)); }
    if (this.join) rows = rows.map((r) => ({ ...r, hospitals: this.db.t.hospitals.find((h) => h.id === r.hospital_id) ?? null }));
    return { data: this.head ? null : rows.slice(this.from, this.to + 1), error: null, count: rows.length };
  }
  async maybeSingle() { const x = this.run(); return { data: x.data?.[0] ?? null, error: x.error }; }
  then<T>(ok: (v: ReturnType<Q["run"]>) => T) { return Promise.resolve(this.run()).then(ok); }
}
class Db {
  broken = "";
  constructor(public t: Record<string, Row[]>) {}
  from(name: string) { return new Q(this, name); }
}
const client = (db: Db) => db as unknown as SupabaseClient;

let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { console.log(`${c ? "ok  " : "FAIL"} ${n}`, c ? "" : JSON.stringify(got)); if (!c) bad++; };

const DAY = 86_400_000;
// A whole finished month, whatever day this runs on.
const month = lastMonth();
const T0 = Date.parse(`${month}-01T06:00:00Z`);
const iso = (d: number, h = 0) => new Date(T0 + d * DAY + h * 3_600_000).toISOString();
const START = iso(-5);

let n = 0;
const person = (id: string, over: Row = {}): Row => ({ id, name: `${id} Test`, email: `${id}@example.com`, phone: "08000000000", created_at: iso(-60), ...over });
function world(): Db {
  const t: Record<string, Row[]> = {
    profiles: ["full", "tie", "low", "pilot", "off", "diet", "dietpaid", "second"].map((id) => person(id)),
    meal_checks: [], glucose_readings: [], usage_events: [], meal_impressions: [], referrals: [], reward_devices: [], reward_claims: [], app_settings: [],
    patient_payments: [{ user_id: "dietpaid", reference: "p1" }],
    hospitals: [
      { id: "H1", name: "Pilot", kind: null, status: "pilot", access_until: iso(4000), rewards_cash: true },
      { id: "H2", name: "Off", kind: null, status: "active", access_until: iso(4000), rewards_cash: false },
      { id: "D1", name: "Diet", kind: "dietitian", plan: "patient_pays", status: "active", access_until: iso(4000), patient_price: 9000 },
    ],
    hospital_patients: [
      { id: "r1", user_id: "pilot", hospital_id: "H1", status: "active" },
      { id: "r2", user_id: "off", hospital_id: "H2", status: "active" },
      { id: "r3", user_id: "diet", hospital_id: "D1", status: "active", paid_until: null },
      { id: "r4", user_id: "dietpaid", hospital_id: "D1", status: "active", paid_until: new Date(Date.now() + 10 * DAY).toISOString() },
    ],
    subscriptions: [], clinician_earnings: [], creator_earnings: [], creator_users: [], creators: [], payments: [],
  };
  const everything = (id: string, friends: number) => {
    t.reward_devices.push({ device_id: `d-${id}`, user_id: id });
    for (let d = 0; d < 28; d++) {
      for (const [m, h] of [["breakfast", 1], ["lunch", 6], ["dinner", 12]] as const) t.meal_checks.push({ id: ++n, user_id: id, checked_at: iso(d, h), meal: m, food_ids: ["oat-swallow"] });
      if (d % 2 === 0) t.glucose_readings.push({ id: ++n, user_id: id, taken_at: iso(d), mgdl: 120 + d });
    }
    for (let k = 0; k < friends; k++) {
      const f = `${id}-f${k}`;
      t.profiles.push(person(f, { created_at: iso(2) }));
      t.referrals.push({ referred_user_id: f, referrer_user_id: id });
      t.reward_devices.push({ device_id: `d-${f}`, user_id: f });
      t.meal_checks.push({ id: ++n, user_id: f, checked_at: iso(3), meal: "lunch", food_ids: ["egusi-soup"] });
    }
  };
  // 28 days: 84 meals (672) + 12 tests (120) + 4 weeks (100) = 892; 9 friends = 1,072 (20 points each).
  for (const id of ["full", "tie", "pilot", "off", "diet", "dietpaid", "second"]) everything(id, 9);
  everything("low", 0);
  return new Db(t);
}

void (async () => {
  const db = world();
  const all = await loadPoints(client(db), START);
  const pts = (id: string, m = all) => m.get(id)!.state.rounds[0]?.points ?? 0;
  ok("a full month with 9 friends is 1,072", pts("full") === 1072, all.get("full")!.state.rounds);
  ok("without friends 892", pts("low") === 892, all.get("low")!.state.rounds);
  ok("the 3rd milestone knows when it was reached", all.get("full")!.state.level === 3 && !!all.get("full")!.state.levelAt && all.get("full")!.state.levelAt! <= all.get("full")!.state.rounds[0].reachedAt!, all.get("full")!.state.levelAt);
  const w0 = world();
  const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  for (const [id, h] of [["new", 10], ["late", 80], ["nophone", 10]] as const) {
    w0.t.profiles.push(person(id, { created_at: ago(h) }));
    w0.t.referrals.push({ referred_user_id: id, referrer_user_id: "low" });
    if (id !== "nophone") w0.t.reward_devices.push({ device_id: `d-${id}`, user_id: id });
  }
  const waiting = async () => (await loadPoints(client(w0), START)).get("low")!.waiting.length;
  ok("only a friend who can still count is waited for", (await waiting()) === 1, await waiting());
  w0.t.meal_checks.push({ id: ++n, user_id: "new", checked_at: ago(1), meal: "lunch", food_ids: ["egusi-soup"] });
  ok("and not once they have saved a meal", (await waiting()) === 0);
  const one = await loadPoints(client(db), START, "full");
  ok("reading one person gives the same score", one.size === 1 && pts("full", one) === 1072);

  // One phone, one account
  db.t.reward_devices = db.t.reward_devices.filter((d) => d.user_id !== "low" && d.user_id !== "full-f0");
  const again = await loadPoints(client(db), START);
  ok("an account with no phone of its own earns nothing", pts("low", again) === 0 && !again.get("low")!.owns);
  ok("and is not a friend", pts("full", again) === 1052);

  // Friends
  const w2 = world();
  w2.t.profiles.find((p) => p.id === "full-f1")!.created_at = iso(-30);
  w2.t.meal_checks.find((m) => m.user_id === "full-f2")!.checked_at = iso(6);
  w2.t.meal_checks.find((m) => m.user_id === "full-f3")!.food_ids = ["walnut"];
  ok("old account, too late, extras only: none count", pts("full", await loadPoints(client(w2), START)) === 1072 - 60);
  w2.t.usage_events.push({ id: ++n, user_id: "full-f3", event: "check_this_meal", created_at: iso(4) });
  w2.t.glucose_readings.push({ id: ++n, user_id: "full-f3", taken_at: iso(4), mgdl: 120 });
  ok("View details or a sugar test is not enough", pts("full", await loadPoints(client(w2), START)) === 1072 - 60);
  w2.t.meal_checks.push({ id: ++n, user_id: "full-f3", checked_at: iso(4), meal: "lunch", food_ids: ["egusi-soup"] });
  ok("a saved meal inside 72 hours is", pts("full", await loadPoints(client(w2), START)) === 1072 - 40);

  // A broken read stops everything
  const w3 = world();
  w3.broken = "glucose_readings";
  ok("a failed read is an error, never a low score", await loadPoints(client(w3), START).then(() => false, () => true));

  // Who can win
  const w = world();
  const rights = await prizeRights(client(w));
  ok("direct members can win", rights("full").allowed && rights("full").through === null);
  ok("a free-pilot hospital switched on by hand: its patient can", rights("pilot").allowed);
  ok("a hospital that switched it off cannot", !rights("off").allowed);
  w.t.hospitals[1].status = "pilot";
  ok("starting or ending a pilot changes nothing", !(await prizeRights(client(w)))("off").allowed);
  w.t.hospitals[0].rewards_cash = null;
  ok("never set means off", !(await prizeRights(client(w)))("pilot").allowed);
  w.t.hospitals[0].rewards_cash = false;
  const byHand = await prizeRights(client(w));
  ok("a dietitian's patient only once they paid", !rights("diet").allowed && rights("dietpaid").allowed && rights("dietpaid").through!.kind === "dietitian");

  const people = [...(await loadPoints(client(w), START)).values()];
  await recordCash(client(w), people, byHand);
  await recordCash(client(w), people, byHand);
  const cash = w.t.reward_claims.filter((c) => c.kind === "cash").map((c) => c.user_id).sort();
  ok("cash is written once, for those allowed", cash.join() === "dietpaid,full,second,tie", cash);

  w.t.reward_claims.push({ user_id: "second", kind: "first_place", period: "2020-01", status: "paid", prize: "meter" });
  await closeMonth(client(w), START, people, byHand);
  await closeMonth(client(w), START, people, byHand);
  const first = w.t.reward_claims.filter((c) => c.kind === "first_place" && c.period === month);
  ok("everyone tied for first wins, once", first.map((c) => c.user_id).sort().join() === "dietpaid,full,second,tie", first);
  ok("first again wins 30 free days", first.every((c) => c.prize === (c.user_id === "second" ? "free_month" : "meter")));
  const before = w.t.reward_claims.length;
  await closeMonth(client(w), START, people.filter((p) => p.profile.id === "low"), rights);
  ok("a closed month stays closed", w.t.reward_claims.length === before);
  const w4 = world();
  await closeMonth(client(w4), START, people.filter((p) => p.profile.id === "low"), rights);
  ok("under 1,000 nobody comes first", w4.t.reward_claims.length === 0 && w4.t.app_settings.length === 1);
  const w5 = world();
  await closeMonth(client(w5), new Date().toISOString(), people, rights);
  ok("a month before the start is never judged", w5.t.reward_claims.length === 0 && w5.t.app_settings.length === 0);

  // The switch
  ok("off: members see nothing, our accounts do", rewardsFor({ on: false, start: null }, "a@example.com") === null && !!rewardsFor({ on: false, start: null }, "qa@glufloat.com"));
  ok("no table: nobody", rewardsFor(null, "qa@glufloat.com") === null);
  ok("on: everybody", rewardsFor({ on: true, start: START }, "a@example.com")?.start === START);

  // 30 free days
  const near = (a: unknown, b: number) => Math.abs(Date.parse(String(a)) - b) < 60_000;
  const g = world();
  const end = Date.now() + 5 * DAY;
  g.t.subscriptions = [{ user_id: "full", status: "active", tier: "plus", amount: 250000, current_period_end: new Date(end).toISOString() }];
  g.t.creators = [{ id: "c1", status: "active" }];
  g.t.creator_users = [{ user_id: "full", creator_id: "c1" }];
  g.t.payments = [{ user_id: "full", status: "success", paid_at: new Date(Date.now() - 20 * DAY).toISOString() }];
  ok("free month: no problem", (await giveMonth(client(g), "full", "k1")) === null);
  ok("30 days after what is left, same plan and price", near(g.t.subscriptions[0].current_period_end, end + 30 * DAY) && g.t.subscriptions[0].amount === 250000);
  // N2,500 less Paystack's N137.50 is N2,362.50; 40% is N945.
  ok("the creator earns the usual share", g.t.creator_earnings.length === 1 && g.t.creator_earnings[0].amount === 94500, g.t.creator_earnings);
  await giveMonth(client(g), "tie", "k2");
  ok("somebody with no plan gets 30 days, not a paying customer", near(g.t.subscriptions[1]?.current_period_end, Date.now() + 30 * DAY) && g.t.subscriptions[1].amount === 0);
  const until = Date.parse(String(g.t.hospital_patients[3].paid_until));
  await giveMonth(client(g), "dietpaid", "k3");
  ok("a dietitian's patient gets 30 more days with her", near(g.t.hospital_patients[3].paid_until, until + 30 * DAY));
  ok("and she gets her usual N7,000", g.t.clinician_earnings.length === 1 && g.t.clinician_earnings[0].amount === 700000, g.t.clinician_earnings);
  const subs = g.t.subscriptions.length;
  await giveMonth(client(g), "off", "k4");
  ok("a hospital's patient: nothing written, paid by hand", g.t.subscriptions.length === subs && g.t.clinician_earnings.length === 1);

  // Who gets the streak words in tonight's dinner reminder
  {
    const now = Date.now();
    const ago = (d: number) => new Date(now - d * DAY).toISOString();
    const ids = ["trial", "paid", "ended", "short", "today", "hosp", "dietdue", "nophone"];
    const rows = (id: string, days: number[]) => days.map((d, k) => ({ id: `${id}${k}`, user_id: id, checked_at: ago(d), meal: "lunch", food_ids: null }));
    const world2 = () =>
      new Db({
        app_settings: [{ key: "rewards", value: { on: true, start: ago(40) } }],
        referrals: [], glucose_readings: [], usage_events: [], meal_impressions: [],
        profiles: ids.map((id) => person(id, { trial_start: id === "trial" ? ago(5) : ago(40) })),
        // Missed yesterday and the day before: tonight is the 3rd.
        meal_checks: ids.flatMap((id) => rows(id, id === "short" ? [4, 3] : id === "today" ? [5, 4, 3, 0] : [6, 5, 4, 3])),
        reward_devices: ids.filter((id) => id !== "nophone").map((id) => ({ device_id: id, user_id: id })),
        subscriptions: [
          { user_id: "paid", current_period_end: ago(-5) },
          { user_id: "ended", current_period_end: ago(1) },
          { user_id: "short", current_period_end: ago(-5) },
          { user_id: "today", current_period_end: ago(-5) },
          { user_id: "nophone", current_period_end: ago(-5) },
        ],
        hospitals: [
          { id: "h", kind: "hospital", status: "active", plan: "care50", access_until: ago(-30) },
          { id: "d", kind: "dietitian", status: "active", plan: "patient_pays", access_until: ago(-900) },
        ],
        hospital_patients: [
          { user_id: "hosp", hospital_id: "h", status: "active", paid_until: null },
          { user_id: "dietdue", hospital_id: "d", status: "active", paid_until: ago(1) },
        ],
      });
    const got = await streaksEndingTonight(client(world2()));
    ok("streak reminder: only people who can open a meal and would lose it tonight", [...got.keys()].sort().join() === "hosp,paid,trial", [...got]);
    ok("streak reminder: says the real length", got.get("paid") === 4, [...got]);
    const day = new Date("2027-01-05T11:00:00Z"); // 12pm in Lagos
  const row = (user_id: string, checked_at: string, over: Row = {}): Row => ({ id: user_id, user_id, checked_at, meal: null, food_ids: null, ...over });
  const lunches = new Db({
    meal_checks: [
      row("lunch", "2027-01-05T10:30:00Z"),
      row("picked", "2027-01-05T07:00:00Z", { meal: "lunch" }),
      row("breakfast", "2027-01-05T07:00:00Z"),
      row("snack", "2027-01-05T10:40:00Z", { food_ids: ["walnut"] }),
      row("yesterday", "2027-01-04T11:30:00Z", { meal: "lunch" }),
    ],
  });
  ok("lunch reminder: skipped only for a lunch saved today", [...(await alreadySaved(client(lunches), "lunch", day))].sort().join() === "lunch,picked", [...(await alreadySaved(client(lunches), "lunch", day))]);
  lunches.broken = "meal_checks";
  ok("lunch reminder: nobody is skipped when the read fails", (await alreadySaved(client(lunches), "lunch", day)).size === 0);
  const off = world2();
    off.t.app_settings = [];
    ok("streak reminder: nobody while rewards are off", (await streaksEndingTonight(client(off))).size === 0);
    const down = world2();
    down.broken = "meal_checks";
    ok("streak reminder: nobody when a table cannot be read", (await streaksEndingTonight(client(down))).size === 0);
  }

  console.log(bad ? `\n${bad} failed` : "\nall ok");
  process.exit(bad ? 1 : 0);
})();
