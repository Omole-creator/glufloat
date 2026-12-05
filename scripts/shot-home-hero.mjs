// The home page hero (video background, 2026-12-05) and the food strip's new
// place, on a phone and a computer. Needs a server on :3000. Writes into
// qa-shots/. Fails on a page error, a sideways scroll, or a video that does
// not play.
import { chromium } from "playwright";
import { mkdirSync } from "fs";

const BASE = "http://localhost:3000";
const OUT = "qa-shots";
mkdirSync(OUT, { recursive: true });
let failed = 0;
const ok = (n, c, d = "") => {
  console.log(`${c ? "ok  " : "FAIL"} ${n}${!c && d ? `: ${d}` : ""}`);
  if (!c) failed++;
};
const browser = await chromium.launch();
for (const [name, w, h] of [["phone", 375, 812], ["desktop", 1440, 900]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const playing = await page.evaluate(() => {
    const v = document.querySelector("section video");
    return !!v && !v.paused && v.readyState >= 2;
  });
  ok(`${name}: hero video plays`, playing);
  ok(`${name}: hero shows the pounded yam photo`, (await page.locator('img[src*="hero-pounded-yam"]').count()) === 1);
  const stripInHero = await page.evaluate(() => {
    const strip = document.querySelector('[aria-label="Some of the Nigerian foods in Glufloat"]');
    const hero = document.querySelector("section");
    return !!strip && !!hero && hero.contains(strip);
  });
  ok(`${name}: food strip is not in the hero`, !stripInHero);
  await page.screenshot({ path: `${OUT}/home-hero-${name}.png` });
  await page.locator("#your-foods").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/home-foods-${name}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(`${name}: no sideways scroll`, wide <= w, String(wide));
  ok(`${name}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
// Reduced motion: the video stays still.
const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 375, height: 812 } });
const p = await ctx.newPage();
await p.goto(BASE, { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
ok("reduced motion: video paused", await p.evaluate(() => document.querySelector("section video")?.paused === true));
await browser.close();
if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
