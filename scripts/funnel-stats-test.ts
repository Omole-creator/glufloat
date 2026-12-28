import { readFileSync } from "fs";
import { DETAIL_STEPS, detailsFunnel, signupFunnel } from "../lib/funnelStats";
import { PLACES, SITE_EVENTS, signupErrorOf } from "../lib/siteEvents";
let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { if (!c) bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : ` got ${JSON.stringify(got)}`}`); };
const at = "2026-12-29T10:00:00Z", old = "2026-11-01T10:00:00Z";
const e = (visitor: string, event: string, place = "", created_at = at) => ({ visitor, event, place, created_at });
const dec = (i: string) => i >= "2026-12";
const s = signupFunnel([
  e("a", "home_open"), e("a", "signup_click", "hero"), e("a", "signup_click", "close"), e("a", "signup_open"), e("a", "signup_start"), e("a", "signup_try"), e("a", "signup_done"),
  e("b", "home_open"), e("b", "home_open"), e("b", "signup_click", "hero"), e("b", "signup_open"), e("b", "signup_start"), e("b", "signup_try"), e("b", "signup_error", "exists"),
  e("c", "signup_open"), e("c", "signup_tab", "hospital"), e("z", "home_open", "", old),
], dec);
ok("people, not taps", s.home === 2 && s.clicked === 2 && s.opened === 3 && s.started === 2 && s.tried === 2 && s.done === 1, s);
ok("clicked but no account", s.clickedNoAccount === 1 && s.openedNoAccount === 2, s);
ok("which button", JSON.stringify(s.places) === JSON.stringify([{ label: PLACES.hero, value: 2 }, { label: PLACES.close, value: 1 }]), s.places);
ok("why it failed, and professionals", s.errors.length === 1 && s.errors[0].value === 1 && s.professionals === 1, s);
ok("error words", signupErrorOf("User already registered") === "exists" && signupErrorOf("Password should be at least 6 characters") === "password" && signupErrorOf("Failed to fetch") === "other");
const u = (user_id: string | null, event: string, created_at = at) => ({ user_id, event, created_at });
const d = detailsFunnel([
  u("a", "details_conditions"), u("a", "details_body"), u("a", "details_saved"),
  u("b", "details_conditions"), u("b", "details_nuts"), u("b", "details_body"),
  u("c", "details_nuts"), u("c", "details_conditions"), u("c", "app_open"),
  u("d", "details_conditions", old), u("d", "details_nuts"), u("e", "details_saved"), u(null, "details_conditions"),
], dec);
ok("opened, saved, left", d.opened === 3 && d.saved === 1 && d.left === 2, d);
ok("where they stopped", JSON.stringify(d.stoppedAt) === JSON.stringify([{ label: "Nut allergy", value: 1 }, { label: "Age, height and weight", value: 1 }]), d.stoppedAt);
// The two lists that live in other files must stay in step.
const form = readFileSync("components/PersonalizationSettings.tsx", "utf8");
const ids = [...(form.match(/type StepId =([\s\S]*?);/)?.[1] ?? "").matchAll(/"(\w+)"/g)].map((m) => m[1]);
ok("every My details question is counted, in order", ids.join() === DETAIL_STEPS.map(([k]) => k).join(), ids);
ok("places and events fit the route's rules", [...Object.keys(PLACES), ...SITE_EVENTS].every((k) => /^[a-z_-]{1,24}$/.test(k)));
ok("the database takes the box click", /'cta_mid'/.test(readFileSync("supabase/weight-tracking-schema.sql", "utf8")));
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
