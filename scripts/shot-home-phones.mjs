// The home page phones (How it works, the report) and the joy band, on a computer and a phone.
// Needs a server on :3000. Writes into qa-shots/. Prints page errors and sideways scroll.
import { chromium } from "playwright";
const b = await chromium.launch();
for (const [w, h] of [[1440, 900], [360, 780]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("http://localhost:3000/", { waitUntil: "networkidle" });
  const H = await p.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < H; y += 500) { await p.evaluate((y) => window.scrollTo(0, y), y); await p.waitForTimeout(120); }
  const how = p.locator("#how");
  await how.scrollIntoViewIfNeeded(); await p.waitForTimeout(1200);
  await how.screenshot({ path: `qa-shots/home-how-${w}.png` });
  await p.waitForTimeout(6000);
  await how.screenshot({ path: `qa-shots/home-how-${w}-b.png` });
  const rep = p.getByText("Your Doctor Sees What You Ate", { exact: false });
  await rep.scrollIntoViewIfNeeded();
  const sec = p.locator("section", { has: rep });
  await p.waitForTimeout(500); await sec.screenshot({ path: `qa-shots/home-report-${w}.png` });
  await p.waitForTimeout(4500); await sec.screenshot({ path: `qa-shots/home-report-${w}-b.png` });
  const joy = p.locator("section", { has: p.getByText("This Joy Can Be Yours Too") });
  await joy.scrollIntoViewIfNeeded(); await p.waitForTimeout(900); await joy.screenshot({ path: `qa-shots/home-joy-${w}.png` });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth);
  console.log(w, "scrollWidth", wide, "errors", errs.length, errs.join("|"));
}
await b.close();
