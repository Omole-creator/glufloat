"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Download, EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import { INSTALL_READY, VIA_COOKIE, installKind, type InstallPromptEvent } from "@/lib/install";

const DONE_KEY = "gf_app_installed";
const LATER_KEY = "gf_install_later";
/** "Not now" keeps it away this long. */
const LATER_MS = 3 * 24 * 60 * 60 * 1000;

type Win = Window & { __gfInstall?: InstallPromptEvent };

/** Where it may show: never over a form, a payment page or a work dashboard. */
const allowed = (path: string) => path === "/" || path === "/about" || path === "/app" || /^\/blog(\/|$)/.test(path);

function hiddenOnThisPhone(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  if ((navigator as Navigator & { standalone?: boolean }).standalone) return true;
  try {
    if (localStorage.getItem(DONE_KEY)) return true;
    return Date.now() - Number(localStorage.getItem(LATER_KEY) || 0) < LATER_MS;
  } catch {
    return false;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: it will simply be offered again */
  }
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
        {n}
      </span>
      <span className="text-sm leading-6 text-ink">{children}</span>
    </li>
  );
}

const iconClass = "mx-0.5 inline h-[18px] w-[18px] -translate-y-px text-brand";

/**
 * "Install the Glufloat app", on phones, as soon as somebody lands (founder,
 * 2026-12-21). It drops in at the top of the screen like a phone notification
 * (founder), small and never a full-screen block: Google marks down pages that
 * cover themselves on arrival from search. See lib/install.ts for what each
 * kind of phone allows.
 */
export default function InstallApp() {
  const path = usePathname();
  const [kind, setKind] = useState<"android" | "iphone" | null>(null);
  const [ready, setReady] = useState<InstallPromptEvent | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (hiddenOnThisPhone()) return;
    setKind(installKind(navigator.userAgent, navigator.maxTouchPoints));
    const w = window as Win;
    const onReady = () => setReady(w.__gfInstall ?? null);
    const onInstalled = () => {
      remember(DONE_KEY, "1");
      setClosed(true);
    };
    onReady();
    window.addEventListener(INSTALL_READY, onReady);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener(INSTALL_READY, onReady);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!kind || closed || !allowed(path)) return null;
  if (kind === "iphone" && path !== "/app" && document.cookie.includes(`${VIA_COOKIE}=`)) return null;

  const later = () => {
    remember(LATER_KEY, String(Date.now()));
    setClosed(true);
  };

  const install = async () => {
    if (!ready) {
      setShowSteps(true);
      return;
    }
    // The browser lets each offer be used once.
    (window as Win).__gfInstall = undefined;
    setReady(null);
    try {
      await ready.prompt();
      const { outcome } = await ready.userChoice;
      if (outcome === "accepted") {
        remember(DONE_KEY, "1");
        setClosed(true);
      } else later();
    } catch {
      setShowSteps(true);
    }
  };

  const steps = showSteps && !ready;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-50 flex justify-center px-2">
      <section
        aria-label="Install the Glufloat app"
        className="notice-in pointer-events-auto relative w-full max-w-md rounded-3xl bg-white p-4 shadow-[0_18px_50px_-12px_rgba(12,42,71,0.55)] ring-1 ring-ink/10"
      >
        <button
          type="button"
          onClick={later}
          aria-label="Close install"
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-3 pr-9">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/app-icon/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl ring-1 ring-line" />
          <div>
            <p className="font-display text-base font-bold text-ink">Install the Glufloat app</p>
            <p className="text-sm text-ink-soft">Open it from your phone screen, like your other apps.</p>
          </div>
        </div>

        {steps && kind === "iphone" && (
          <ol className="mt-3.5 space-y-2 rounded-2xl bg-mist p-3.5">
            <Step n={1}>
              Tap <b>Share</b> <Share aria-hidden className={iconClass} />. If you do not see it, tap the three dots first.
            </Step>
            <Step n={2}>
              Scroll down and tap <b>Add to Home Screen</b> <SquarePlus aria-hidden className={iconClass} />.
            </Step>
            <Step n={3}>
              Tap <b>Add</b>.
            </Step>
          </ol>
        )}
        {steps && kind === "android" && (
          <ol className="mt-3.5 space-y-2 rounded-2xl bg-mist p-3.5">
            <Step n={1}>
              Tap the three dots <EllipsisVertical aria-hidden className={iconClass} /> at the top of your screen.
            </Step>
            <Step n={2}>
              Tap <b>Install app</b> or <b>Add to Home screen</b>.
            </Step>
          </ol>
        )}

        <div className="mt-3.5 flex gap-2">
          {!steps && (
            <button
              type="button"
              onClick={install}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-leaf px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-leaf-deep"
            >
              <Download aria-hidden className="h-4 w-4" /> Install app
            </button>
          )}
          <button
            type="button"
            onClick={later}
            className={`rounded-full border border-line px-5 py-3 text-sm font-bold text-ink-soft hover:text-ink ${steps ? "flex-1" : ""}`}
          >
            Not now
          </button>
        </div>
      </section>
    </div>
  );
}
