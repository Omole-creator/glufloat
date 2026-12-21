// The icons a phone shows for the installed app (app/manifest.ts and the
// Apple icon in app/layout.tsx), made from public/logo-mark.png on white. The
// mark is see-through, and an iPhone paints see-through icons black.
// Re-run after a logo change, and give the files NEW names: phones cache them.
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const OUT = "public/img/app-icon";
mkdirSync(OUT, { recursive: true });

// share = how much of the square the mark fills. "maskable" is cut to a circle
// by Android, so its mark must stay inside the middle.
for (const [name, size, share] of [
  ["icon-192.png", 192, 0.74],
  ["icon-512.png", 512, 0.74],
  ["maskable-512.png", 512, 0.56],
  ["apple-180.png", 180, 0.7],
]) {
  const mark = await sharp("public/logo-mark.png").resize(Math.round(size * share)).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: "#ffffff" } })
    .composite([{ input: mark, gravity: "centre" }])
    .png()
    .toFile(`${OUT}/${name}`);
}
