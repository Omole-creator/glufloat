import { FLAME_INNER, FLAME_OUTER } from "@/components/rewards/BigFlame";
import { SITE_URL } from "./site";

/**
 * The picture a person posts of their streak (founder, 2026-12-26). It says
 * nothing about diabetes, sugar or food eaten: many people keep that private,
 * and a WhatsApp Status goes to everybody they know. Keep it that way.
 *
 * 1080 x 1920 is the shape of a WhatsApp or Instagram status. Apps lay their
 * own buttons over the top and bottom, so nothing is drawn within 250 of either.
 */
const W = 1080;
const H = 1920;

/** glufloat.com/i/ada-k7m3pq: short enough to read off a picture and type. */
const plainLink = (link: string) => link.replace(/^https?:\/\/(www\.)?/, "");

export const streakCaption = (streak: number, link: string) => `I am on a ${streak} day streak on Glufloat! Join me: ${link}`;

/** The person's own invite link, or the home page if it cannot be read. */
export async function myShareLink(): Promise<string> {
  const j = await fetch("/api/referral", { cache: "no-store" })
    .then((r) => r.json())
    .catch(() => null);
  return typeof j?.link === "string" ? j.link : SITE_URL;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((yes, no) => {
    const img = new Image();
    img.onload = () => yes(img);
    img.onerror = no;
    img.src = src;
  });
}

export async function streakPicture(streak: number, link: string): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no canvas");
  // next/font gives Geist a made-up name, so it is read off the page.
  const family = getComputedStyle(document.body).getPropertyValue("--font-display").trim() || "sans-serif";
  const font = (size: number, weight = 700) => `${weight} ${size}px ${family}`;
  const [logo] = await Promise.all([loadImage("/logo-mark.png"), document.fonts.load(font(100)), document.fonts.load(font(50, 600))]);

  const back = c.createLinearGradient(0, 0, 0, H);
  back.addColorStop(0, "#2f8a42");
  back.addColorStop(1, "#1d5c2b");
  c.fillStyle = back;
  c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, 620, 40, W / 2, 620, 560);
  glow.addColorStop(0, "rgba(255,255,255,0.22)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);

  // The flame, the same drawing as BigFlame (120 x 150).
  const s = 3.6;
  c.save();
  c.translate(W / 2 - 60 * s, 330);
  c.scale(s, s);
  const fire = c.createLinearGradient(0, 0, 0, 150);
  fire.addColorStop(0, "#ff6a1f");
  fire.addColorStop(1, "#ffab2e");
  c.fillStyle = fire;
  c.fill(new Path2D(FLAME_OUTER));
  c.fillStyle = "#ffe48a";
  c.fill(new Path2D(FLAME_INNER));
  c.restore();

  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.font = font(340);
  c.fillText(String(streak), W / 2, 1180);
  c.font = font(92);
  c.fillText("day streak", W / 2, 1300);

  // Brand and link on one white card, so both read clearly on a small screen.
  c.beginPath();
  c.roundRect(90, 1400, W - 180, 240, 56);
  c.fill();
  c.fillStyle = "#0c2a47";
  c.font = font(68);
  const name = "Glufloat";
  const mark = 84;
  const wide = mark + 20 + c.measureText(name).width;
  c.drawImage(logo, (W - wide) / 2, 1432, mark, mark);
  c.textAlign = "left";
  c.fillText(name, (W - wide) / 2 + mark + 20, 1498);
  c.textAlign = "center";
  c.fillStyle = "#2c6e39";
  const text = plainLink(link);
  let size = 48;
  do c.font = font(size, 600);
  while (c.measureText(text).width > W - 260 && --size > 24);
  c.fillText(text, W / 2, 1590);

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("no picture");
  return new File([blob], `glufloat-${streak}-day-streak.png`, { type: "image/png" });
}
