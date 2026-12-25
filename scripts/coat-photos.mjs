// The founder's photos of 2026-12-24 (repo root) into public/img/. Give a new
// picture a NEW file name: next/image caches by URL.
//   home1.png -> coat-smile-cutout.webp   (the missed-food band, MissedFood.tsx)
//   home2.png -> home-coat-phone.jpg      ("Want Someone To Talk To?")
//   home3.jpg -> home-swallow-egusi.jpg   ("Why Glufloat")
//   plans page.png -> bg-blue-coat-phone.jpg and bg-blue-coat-wide.jpg (sign-up,
//   log-in and plan screens). Run scripts/cut-out.py first.
import sharp from "sharp";
const root = "../";
const out = "public/img/";
await sharp(root + "home2.png").resize(900).jpeg({ quality: 84 }).toFile(out + "home-coat-phone.jpg");
await sharp(root + "home3.jpg").jpeg({ quality: 86 }).toFile(out + "home-swallow-egusi.jpg");

// Her cut-out (scripts/cut-out.py) on our own brand blue (founder, 2026-12-25: no
// brown wall), lit softly from behind so the white coat stands out.
async function onBlue(file, W, H, photoH, left) {
  const her = await sharp(root + "cutouts/coat-plans.png").resize({ height: photoH }).toBuffer();
  const w = (await sharp(her).metadata()).width;
  const cx = left + w / 2;
  const wall = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b5faa"/><stop offset="1" stop-color="#174f90"/></linearGradient>
    <radialGradient id="b" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${H * 0.36}" r="${photoH * 0.72}"><stop offset="0" stop-color="#5aa0ee" stop-opacity=".75"/><stop offset="1" stop-color="#2c7be5" stop-opacity="0"/></radialGradient>
    </defs><rect width="100%" height="100%" fill="url(#a)"/><rect width="100%" height="100%" fill="url(#b)"/></svg>`);
  await sharp(wall).composite([{ input: her, left, top: H - photoH }]).jpeg({ quality: 88 }).toFile(out + file);
}
await onBlue("bg-blue-coat-phone.jpg", 900, 1245, 1125, 0);
await onBlue("bg-blue-coat-wide.jpg", 1920, 1200, 1080, 930);
await sharp(root + "cutouts/coat-smile.png").trim().resize({ height: 1100 }).webp({ quality: 88 }).toFile(out + "coat-smile-cutout.webp");
