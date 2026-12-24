// The silent looping video in the home page's ChatGPT section: the founder's 7
// ChatGPT plans (chat1.png to chat7.png at the root) slide past, each zooming in
// on its own rice portion. Draws every frame in a browser, then ffmpeg joins them.
// Run: node scripts/chatgpt-video.mjs   (needs ffmpeg; give changed files NEW names)
import { chromium } from "playwright";
import sharp from "sharp";
import { mkdtempSync, mkdirSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { execFileSync } from "child_process";

const OUT = "public/video/chatgpt-seven-plans";
const FPS = 25, EACH = 3, SIZE = 1080;
// The rice cell on each picture as [left, top, right, bottom] shares, and the size it says.
const box = (w, h, a, b, c, d) => [a / w, b / h, c / w, d / h];
const PLANS = [
  [box(2044, 1808, 802, 920, 1423, 1092), "¾ cup"],
  [box(2261, 1652, 709, 920, 1252, 1084), "½ cup"],
  [box(2268, 1642, 920, 859, 1411, 964), "½ cup"],
  [box(2296, 1624, 886, 378, 1591, 525), "½ cup"],
  [box(2268, 1631, 712, 938, 1315, 1107), "1 full cup"],
  [box(2296, 1622, 911, 1134, 1599, 1279), "½ cup"],
  [box(2253, 1652, 1544, 1003, 2200, 1141), "¾ cup"],
];

const dir = mkdtempSync(join(tmpdir(), "gf-chat-"));
const imgs = [];
for (let i = 0; i < 7; i++) {
  const { data, info } = await sharp(`../chat${i + 1}.png`).flatten({ background: "#fff" }).resize({ width: 3000 }).jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true });
  imgs.push({ src: `data:image/jpeg;base64,${data.toString("base64")}`, r: info.height / info.width, box: PLANS[i][0], cup: PLANS[i][1] });
}
const html = `<style>
*{box-sizing:border-box;margin:0}body{width:1080px;height:1080px;overflow:hidden;font-family:"Segoe UI",Arial,sans-serif;background:linear-gradient(150deg,#0B2E5C,#124A8C 55%,#1B5FAA)}
#top{position:absolute;top:44px;width:100%;text-align:center;color:#fff;font-weight:700;font-size:46px}
.c{position:absolute;left:60px;top:136px;width:960px;height:720px;border-radius:36px;overflow:hidden;background:#fff;box-shadow:0 30px 70px -20px rgba(0,0,0,.5)}
.c img{position:absolute;left:0;top:0;width:960px;transform-origin:0 0}
.h{position:absolute;border:7px solid #3E9B4F;border-radius:18px;background:rgba(62,155,79,.08)}
#lab{position:absolute;top:896px;left:50%;background:#3E9B4F;color:#fff;font-weight:800;font-size:66px;padding:18px 54px 24px;border-radius:999px;white-space:nowrap}
</style><div id=top></div><div id=s></div><div id=lab></div>`;
const setup = (imgs) => {
  const s = document.getElementById("s");
  const cards = imgs.map((m) => {
    const c = document.createElement("div"); c.className = "c";
    const i = new Image(); i.src = m.src; const h = document.createElement("div"); h.className = "h";
    c.append(i, h); s.append(c); return { c, i, h, m };
  });
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  window.draw = (t) => {
    const n = Math.floor(t / 3) % 7, u = t % 3;
    // It slides on during the last 0.45s, so the loop joins with no jump.
    const slide = ease((u - 2.55) / 0.45), z = ease((u - 0.45) / 0.55) * (1 - ease((u - 2.2) / 0.35));
    cards.forEach(({ c, i, h, m }, k) => {
      let d = (k - n + 7) % 7; if (d > 3) d -= 7;
      c.style.transform = `translateX(${(d - slide) * 1000}px)`;
      const zz = d === 0 ? z : 0, H = 960 * m.r, [l, tp, r, b] = m.box;
      const fit = Math.min(1, 720 / H), big = 0.9 / (r - l), sc = fit + (big - fit) * zz;
      const x0 = (960 - 960 * fit) / 2, y0 = (720 - H * fit) / 2;
      const x1 = 480 - ((l + r) / 2) * 960 * big, y1 = 360 - ((tp + b) / 2) * H * big;
      const x = x0 + (x1 - x0) * zz, y = y0 + (y1 - y0) * zz;
      i.style.transform = `translate(${x}px,${y}px) scale(${sc})`;
      Object.assign(h.style, { left: x + l * 960 * sc + "px", top: y + tp * H * sc + "px", width: (r - l) * 960 * sc + "px", height: (b - tp) * H * sc + "px", opacity: zz });
    });
    document.getElementById("top").textContent = `ChatGPT plan ${(slide > 0.5 ? (n + 1) % 7 : n) + 1} of 7`;
    const lab = document.getElementById("lab");
    lab.textContent = `${imgs[n].cup} of rice`;
    lab.style.opacity = z; lab.style.transform = `translateX(-50%) scale(${0.85 + 0.15 * z})`;
  };
  return Promise.all(cards.map((x) => x.i.decode()));
};

const total = 7 * EACH * FPS, W = 3;
const b = await chromium.launch();
await Promise.all([...Array(W)].map(async (_, w) => {
  const p = await b.newPage({ viewport: { width: SIZE, height: SIZE } });
  await p.setContent(html); await p.evaluate(setup, imgs);
  for (let f = w; f < total; f += W) {
    await p.evaluate((t) => window.draw(t), f / FPS);
    await p.screenshot({ path: join(dir, `${String(f).padStart(4, "0")}.jpg`), type: "jpeg", quality: 92 });
  }
}));
await b.close();
mkdirSync("public/video", { recursive: true });
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "%04d.jpg"), "-vf", "scale=720:720", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "30", "-preset", "slow", "-movflags", "+faststart", "-an", `${OUT}.mp4`]);
await sharp(join(dir, String(Math.round(1.6 * FPS)).padStart(4, "0") + ".jpg")).resize(900).jpeg({ quality: 80, mozjpeg: true }).toFile(`${OUT}-poster.jpg`);
await sharp({ create: { width: 1600, height: 800, channels: 3, background: "#fff" } }).composite(
  await Promise.all([10, 40, 115, 190, 265, 340, 415, 490].map(async (f, i) => ({ input: await sharp(join(dir, String(f).padStart(4, "0") + ".jpg")).resize(396).toBuffer(), left: (i % 4) * 400, top: Math.floor(i / 4) * 400 })))
).jpeg().toFile("qa-shots/chat-video-sheet.jpg");
rmSync(dir, { recursive: true });
