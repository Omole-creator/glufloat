// Takes the home page's chat picture (public/img/app-screens/chat-kidney-advice.jpg)
// from the REAL chat screen, signed in as the QA account. The chat's own API is
// answered here with example messages, so nothing is read from, or sent to, a
// real dietitian. Server on :3000. After a change to the chat, run it again and
// give the picture a new name.
import { chromium } from "playwright";
import sharp from "sharp";
import { readFileSync } from "node:fs";
for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^(\w+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const at = (h, m) => { const d = new Date(); d.setUTCHours(h - 1, m, 0, 0); return d.toISOString(); };
const BASE = process.env.BASE ?? "http://localhost:3000";
// The founder's case (2026-12-25): something Glufloat cannot settle by itself. No
// numbers and no promise that a food is safe: the dietitian asks for the result.
const MSG = [
  { mine: true, at: [9, 2], body: "My kidney disease is now stage 4. What should I change in my food?" },
  { mine: false, at: [9, 10], body: "Eat less salt. We may also need to cut down your fish and meat." },
  { mine: true, at: [9, 12], body: "Can I use salt substitute?" },
  { mine: false, at: [9, 15], body: "Please don't. Many have potassium, which is risky for weak kidneys. What was your potassium in your last blood test?" },
];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 393, height: 1093 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.route("**/api/track*", (r) => r.fulfill({ status: 204 }));
await p.route("**/rest/v1/usage_events*", (r) => r.fulfill({ status: 201, body: "" }));
await p.route("**/api/chat*", (r) => {
  if (r.request().method() !== "GET") return r.abort();
  const u = new URL(r.request().url());
  const after = Number(u.searchParams.get("after") ?? 0);
  const messages = MSG.map((m, i) => ({ id: i + 1, mine: m.mine, body: m.body, createdAt: at(...m.at), senderRole: m.mine ? "patient" : "dietitian", senderName: m.mine ? "Ada" : "Dtn Grace" })).filter((m) => m.id > after);
  return r.fulfill({ json: { ready: true, unread: 0, team: { kind: "premium", name: "Dtn Grace", members: [{ name: "Dtn Grace", role: "dietitian" }], callPhone: "08000000000", canSend: true }, messages, canSend: true, waiting: false } });
});
await p.addInitScript(() => { localStorage.setItem("gf_install_later", String(Date.now())); localStorage.setItem("gf_app_installed", "1"); localStorage.setItem("gf_fitme_hint_seen", "1"); });
await p.addLocatorHandler(p.getByRole("button", { name: "I understand", exact: true }), (x) => x.click());
await p.addLocatorHandler(p.locator("#well-done-title"), () => p.getByRole("button", { name: "Continue", exact: true }).click());
await p.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
await p.getByLabel("Your email").fill(process.env.QA_EMAIL);
await p.getByLabel("Your password").fill(process.env.QA_PASSWORD);
await p.getByRole("button", { name: "Sign in", exact: true }).click();
await p.waitForURL("**/app");
await p.goto(`${BASE}/app?chat=1`, { waitUntil: "networkidle" });
await p.getByText("Anything urgent?").waitFor();
await p.waitForTimeout(2500);
// The chat card itself, tall enough to fill the phone outline (640:1385).
const card = await p.getByText("Anything urgent?").locator("xpath=ancestor::div[contains(@class,'rounded-3xl')][1]").boundingBox();
const shot = await p.screenshot({ clip: { ...card, height: (card.width * 1385) / 640 } });
await sharp(shot).jpeg({ quality: 86 }).toFile("public/img/app-screens/chat-kidney-advice.jpg");
await b.close();
