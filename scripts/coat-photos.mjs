// The founder's photos of 2026-12-24 (repo root) into public/img/. Give a new
// picture a NEW file name: next/image caches by URL.
//   home1.png -> home-coat-smile.jpg      ("How Glufloat fits into your day")
//   home2.png -> home-coat-phone.jpg      ("Want Someone To Talk To?")
//   home3.jpg -> home-swallow-egusi.jpg   ("Why Glufloat")
//   plans page.png -> bg-coat-phone.jpg and bg-coat-wide.jpg (sign-up, log-in and
//   plan screens). The plain wall is carried on above and beside her, so her
//   face clears the menu bar and, on a computer, the form sits on the wall.
import sharp from "sharp";
const root = "../";
const out = "public/img/";
await sharp(root + "home1.png").resize(900).jpeg({ quality: 84 }).toFile(out + "home-coat-smile.jpg");
await sharp(root + "home2.png").resize(900).jpeg({ quality: 84 }).toFile(out + "home-coat-phone.jpg");
await sharp(root + "home3.jpg").jpeg({ quality: 86 }).toFile(out + "home-swallow-egusi.jpg");

async function onWall(file, W, H, photoH, left) {
  const photo = await sharp(root + "plans page.png").resize({ height: photoH }).toBuffer();
  const w = (await sharp(photo).metadata()).width;
  const top = H - photoH;
  // Stretch a thin strip of wall outwards, then soften it.
  const strip = (x, y, sw, sh, tw, th) =>
    sharp(photo).extract({ left: x, top: y, width: sw, height: sh }).resize(tw, th, { fit: "fill" }).blur(14).toBuffer();
  const parts = [];
  const right = W - left - w;
  if (left > 0) parts.push({ input: await strip(0, 0, 6, photoH, left + 2, photoH), left: 0, top });
  if (right > 0) parts.push({ input: await strip(w - 6, 0, 6, photoH, right + 2, photoH), left: left + w - 2, top });
  parts.push({ input: photo, left, top });
  const row = await sharp({ create: { width: W, height: H, channels: 3, background: "#b87f42" } }).composite(parts).png().toBuffer();
  const above = await sharp(row).extract({ left: 0, top: top + 1, width: W, height: 5 }).resize(W, top + 2, { fit: "fill" }).blur(10).toBuffer();
  await sharp(row).composite([{ input: above, left: 0, top: 0 }]).jpeg({ quality: 86 }).toFile(out + file);
}
await onWall("bg-coat-phone.jpg", 900, 1245, 1125, 0);
await onWall("bg-coat-wide.jpg", 1920, 1200, 1080, 930);
