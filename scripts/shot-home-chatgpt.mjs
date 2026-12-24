// The home page's ChatGPT and rewards sections, on a phone and a computer. BASE= picks the server.
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3000";
const b = await chromium.launch({ channel: process.env.CHANNEL });
await Promise.all([[1440, 900], [360, 780]].map(async ([w, h]) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(BASE, { waitUntil: "load" });
  const chat = p.locator("#chatgpt"), v = chat.locator("video");
  const before = await v.evaluate((x) => x.networkState);
  await v.scrollIntoViewIfNeeded(); await p.waitForTimeout(4000);
  const t = await v.evaluate((x) => [x.paused, x.currentTime, x.duration]);
  await chat.screenshot({ path: `qa-shots/home-chatgpt-${w}.png` });
  await chat.getByRole("button", { name: "Stop the video" }).click();
  const stopped = await v.evaluate((x) => x.paused);
  const next = await chat.evaluate((x) => x.nextElementSibling?.id);
  const rew = p.locator("section", { has: p.getByRole("heading", { name: "You Earn Rewards For Your Consistency" }) });
  await rew.getByText("Save your meals and test your sugar").scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
  await rew.locator("svg[role=img]").scrollIntoViewIfNeeded(); await p.waitForTimeout(3000);
  await rew.screenshot({ path: `qa-shots/home-rewards-${w}.png` });
  console.log(w, "video [paused,time,length]", t, "stops:", stopped, "loaded early:", before === 2, "above:", next, "too wide:", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), "errors:", errs.join("|") || 0);
}));
await b.close();
