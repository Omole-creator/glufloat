// The silent looping video in the home page's ChatGPT section: the founder's 7
// ChatGPT plans (chat1.png to chat7.png at the root) slide past; the rice line lifts
// off each page and fills that plan's cup, so the seven different sizes add up in a row. Draws every frame in a browser, then ffmpeg joins them.
// Run: node scripts/chatgpt-video.mjs   (needs ffmpeg; give changed files NEW names)
import { chromium } from "playwright";
import sharp from "sharp";
import { mkdtempSync, mkdirSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { execFileSync } from "child_process";

const OUT = "public/video/chatgpt-plans-cups";
const FPS = 25, EACH = 3, HOLD = 1.6, SIZE = 1080, TALL = 960;
const BG = "#E8F1FC"; // the home page card's own colour: the video has no box of its own
// On each picture (as shares of its size): the rice cell, and the words to mark.
const box = (w, h, a, b, c, d) => [a / w, b / h, c / w, d / h];
const PLANS = [
  [2044, 1808, [802, 920, 1423, 1092], [810, 977, 1058, 1005], 0.75],
  [2261, 1652, [709, 920, 1252, 1084], [716, 958, 890, 986], 0.5],
  [2268, 1642, [920, 859, 1411, 964], [953, 898, 1202, 925], 0.5],
  [2296, 1624, [886, 378, 1591, 525], [1164, 422, 1288, 451], 0.5],
  [2268, 1631, [712, 938, 1315, 1107], [721, 994, 892, 1022], 1],
  [2296, 1622, [911, 1134, 1599, 1279], [925, 1178, 1176, 1205], 0.5],
  [2253, 1652, [1544, 1003, 2200, 1141], [1556, 1044, 1804, 1071], 0.75],
];

const dir = mkdtempSync(join(tmpdir(), "gf-chat-"));
const imgs = [];
for (let i = 0; i < 7; i++) {
  const [w, h, cell, mark, cup] = PLANS[i];
  const { data, info } = await sharp(`../chat${i + 1}.png`).flatten({ background: "#fff" }).resize({ width: 2600 }).jpeg({ quality: 92 }).toBuffer({ resolveWithObject: true });
  imgs.push({ src: `data:image/jpeg;base64,${data.toString("base64")}`, r: info.height / info.width, cell: box(w, h, cell[0] + 5, cell[1] + 5, cell[2] - 5, cell[3] - 5), mark: box(w, h, ...mark), cup });
}
const html = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@600;800&display=block"><style>
*{box-sizing:border-box;margin:0}body{width:1080px;height:960px;overflow:hidden;font-family:Inter,"Segoe UI",sans-serif;background:${BG};color:#0c2a47}
.p{position:absolute;left:210px;top:52px;width:660px;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 30px 60px -28px rgba(15,61,117,.45),0 0 0 1px rgba(15,61,117,.08)}
.p img{display:block;width:660px}
.z{position:absolute;overflow:hidden;background:#fff;border-radius:22px;box-shadow:0 44px 80px -26px rgba(15,61,117,.6),0 0 0 1px rgba(15,61,117,.1)}
.z img{position:absolute}.m{position:absolute;background:#FFE45C;mix-blend-mode:multiply;border-radius:8px}
#cups{position:absolute;left:50px;right:50px;top:714px;display:flex;justify-content:space-between}
.k{width:128px;text-align:center;font-weight:800;font-size:33px;color:#0c2a47}
.k svg{display:block;margin:0 auto 8px}
</style><div id=s></div><div id=cups></div>`;
const setup = (imgs) => {
  const s = document.getElementById("s"), row = document.getElementById("cups");
  const el = (c, ...k) => { const e = document.createElement("div"); e.className = c; e.append(...k); return e; };
  const pic = (src) => { const i = new Image(); i.src = src; return i; };
  const sheets = imgs.map((m) => { const e = el("p", pic(m.src)); s.append(e); return e; });
  const zooms = imgs.map((m) => { const i = pic(m.src), k = el("m"), e = el("z", i, k); s.append(e); return { e, i, k }; });
  const name = { 0.5: "½ cup", 0.75: "¾ cup", 1: "1 cup" };
  // A cup per plan. The rice sits at its true share of a cup, so the difference is seen, not read.
  const cups = imgs.map((m, n) => {
    const e = el("k");
    e.innerHTML = `<svg width="118" height="150" viewBox="0 0 118 150"><defs><clipPath id="c${n}"><path d="M14 10H104L93 132Q92 140 84 140H34Q26 140 25 132Z"/></clipPath></defs><path d="M14 10H104L93 132Q92 140 84 140H34Q26 140 25 132Z" fill="#fff"/><g clip-path="url(#c${n})"><rect class="f" x="0" width="118" height="140" y="140"/></g><path d="M12 8H106L94 133Q93 142 84 142H34Q25 142 24 133Z" fill="none" stroke="#1b5faa" stroke-width="5" stroke-linejoin="round"/></svg><span>${name[m.cup]}</span>`;
    row.append(e); return { e, f: e.querySelector(".f"), t: e.querySelector("span") };
  });
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const T = window.T;
  window.draw = (t) => {
    const n = Math.min(6, Math.floor(t / 3)), u = t - n * 3, last = n === 6 ? T - 18 : 3;
    // Slides on in its last 0.5s, so the loop joins with no jump.
    const slide = ease((u - (last - 0.5)) / 0.5), z = ease((u - 0.3) / 0.5) * (1 - ease((u - (last - 0.75)) / 0.35));
    imgs.forEach((m, k) => {
      let d = (k - n + 7) % 7; if (d > 3) d -= 7;
      const x = d - slide, near = Math.min(1, Math.abs(x)), H = 660 * m.r;
      sheets[k].style.transform = `translate(${x * 610}px,${(560 - H) / 2 + near * 26}px) rotate(${x * 3}deg) scale(${1 - near * 0.12})`;
      sheets[k].style.zIndex = 10 - Math.round(Math.abs(x) * 2);
      const { e, i, k: mk } = zooms[k], on = d === 0 ? z : 0;
      e.style.opacity = Math.min(1, on * 2.2);
      const [l, tp, r, b] = m.cell, cw = (r - l), W0 = cw * 660, W1 = 900, W = W0 + (W1 - W0) * on, sc = W / cw;
      const h = (b - tp) * sc * m.r, cx0 = 210 + ((l + r) / 2) * 660, cy0 = 52 + (560 - H) / 2 + ((tp + b) / 2) * H;
      const cx = cx0 + (540 - cx0) * on, cy = cy0 + (336 - cy0) * on;
      Object.assign(e.style, { left: cx - W / 2 + "px", top: cy - h / 2 + "px", width: W + "px", height: h + "px", zIndex: 30 });
      Object.assign(i.style, { width: sc + "px", left: -l * sc + "px", top: -tp * sc * m.r + "px" });
      const [ml, mt, mr, mb] = m.mark, draw = d === 0 ? ease((u - 0.75) / 0.35) : 0;
      Object.assign(mk.style, { left: (ml - l) * sc + "px", top: (mt - tp) * sc * m.r + "px", width: (mr - ml) * sc * draw + "px", height: (mb - mt) * sc * m.r + "px" });
      const fill = k < n ? 1 : k === n ? ease((u - 1) / 0.6) : 0, clear = n === 6 ? 1 - slide : 1, c = cups[k];
      c.f.setAttribute("y", 140 - 130 * m.cup * fill * clear);
      c.f.setAttribute("fill", k === n && slide < 0.5 && !(n === 6 && u > 3) ? "#3e9b4f" : "#8fbdf0");
      c.t.style.opacity = fill * clear;
    });
  };
  return Promise.all([document.fonts.ready, document.fonts.load("800 33px Inter"), ...[...document.images].map((i) => i.decode())]);
};

const T = 7 * EACH + HOLD, total = Math.round(T * FPS), W = 3;
const b = await chromium.launch();
await Promise.all([...Array(W)].map(async (_, w) => {
  const p = await b.newPage({ viewport: { width: SIZE, height: TALL } });
  await p.setContent(html); await p.evaluate((t) => { window.T = t; }, T); await p.evaluate(setup, imgs);
  for (let f = w; f < total; f += W) {
    await p.evaluate((t) => window.draw(t), f / FPS);
    await p.screenshot({ path: join(dir, `${String(f).padStart(4, "0")}.jpg`), type: "jpeg", quality: 92 });
  }
}));
await b.close();
mkdirSync("public/video", { recursive: true });
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "%04d.jpg"), "-vf", "scale=900:800:out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "30", "-preset", "slow", "-movflags", "+faststart", "-an", `${OUT}.mp4`]);
await sharp(join(dir, String(Math.round(20.9 * FPS)).padStart(4, "0") + ".jpg")).resize(900).jpeg({ quality: 80, mozjpeg: true }).toFile(`${OUT}-poster.jpg`);
await sharp({ create: { width: 1600, height: 800, channels: 3, background: "#fff" } }).composite(
  await Promise.all([2, 14, 40, 73, 190, 340, 520, 556].map(async (f, i) => ({ input: await sharp(join(dir, String(f).padStart(4, "0") + ".jpg")).resize(396, 396, { fit: "contain", background: "#fff" }).toBuffer(), left: (i % 4) * 400, top: Math.floor(i / 4) * 400 })))
).jpeg().toFile("qa-shots/chat-video-sheet.jpg");
rmSync(dir, { recursive: true });
