/**
 * Installing Glufloat on a phone (components/InstallApp.tsx).
 *
 * ANDROID: Chrome tells the page when it is willing to install
 * ("beforeinstallprompt"). That can come before React is ready, so
 * INSTALL_SCRIPT runs in the page itself and keeps it. Chrome only sends it
 * once the person has tapped the page and been on the site about 30 seconds,
 * and only opens its Install box from a tap. No website can skip that, so on
 * Android the card waits for Chrome: when it shows, one tap installs.
 *
 * IPHONE: Apple gives websites no install button at all. We can only show
 * where Share and "Add to Home Screen" are.
 */

export const INSTALL_READY = "gf-install-ready";

export const INSTALL_SCRIPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__gfInstall=e;window.dispatchEvent(new Event("${INSTALL_READY}"))});`;

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * A plain, readable "came through somebody's link" flag, set by /c, /i and /p.
 * An iPhone keeps the installed app's cookies apart from Safari's, so a person
 * who installed before signing up would sign up with no referral and the
 * creator, rep or friend would lose the credit. On an iPhone those visitors
 * are offered the app only inside /app, once their account is already tied.
 */
export const VIA_COOKIE = "gf_via";
export const VIA_COOKIE_OPTS = { path: "/", maxAge: 60 * 86400, sameSite: "lax" as const };

/** True inside the installed app, false in an ordinary browser tab. */
export function isInstalledApp(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone
  );
}

/** Which install steps fit this browser, or null when it cannot install. */
export function installKind(ua: string, touchPoints: number): "android" | "iphone" | null {
  // Browsers inside other apps cannot install anything.
  if (/FBAN|FBAV|FB_IAB|Instagram|musical_ly|Bytedance|TikTok|Twitter|LinkedInApp|Snapchat|; wv\)/i.test(ua)) return null;
  if (/Android/i.test(ua)) return "android";
  // A new iPad says it is a Mac; only its touch screen gives it away.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return "iphone";
  return null;
}
