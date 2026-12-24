"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, LogOut, X } from "lucide-react";

export type MoreItem = { id: string; label: string; sub?: string; icon: ReactNode; dot?: boolean };

/** Which group each section sits in. Anything not listed goes under "Your health". */
const ACCOUNT_IDS = new Set(["plan", "password"]);
/** Shown on its own, as a card above the groups. */
const FEATURED_ID = "invite";

/** A soft tint per section, so the list is easy to scan. */
const TINT: Record<string, string> = {
  personalize: "bg-brand/10 text-brand",
  meal: "bg-brand/10 text-brand",
  report: "bg-[#7c5cff]/10 text-[#5b3fd6]",
  targets: "bg-leaf/10 text-leaf-deep",
  reminders: "bg-verdict-yellow/20 text-[#9a7400]",
  plan: "bg-leaf/10 text-leaf-deep",
  password: "bg-ink/[0.06] text-ink-soft",
};

/**
 * "More", from the bottom bar on a phone (founder, 2026-12-02). Redesigned
 * 2026-12-05 (founder: the first version was a plain list): a sheet with a
 * grab handle, the invite card on its own at the top, then two short grouped
 * lists (your health, your account), and Sign out set apart at the foot.
 * The open section is marked. Same items, same names, same actions.
 *
 * Rendered through a portal onto <body>, so no animated card can pin it in
 * place. Escape, the X, or a tap above the sheet closes it.
 */
export default function MoreSheet({
  open,
  items,
  activeId,
  onSelect,
  onSignOut,
  onClose,
}: {
  open: boolean;
  items: MoreItem[];
  /** The section open right now, marked in the list. */
  activeId?: string;
  onSelect: (id: string) => void;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  const featured = items.find((it) => it.id === FEATURED_ID);
  const health = items.filter((it) => it.id !== FEATURED_ID && !ACCOUNT_IDS.has(it.id));
  const account = items.filter((it) => ACCOUNT_IDS.has(it.id));

  const group = (title: string, list: MoreItem[]) =>
    list.length > 0 && (
      <div>
        <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-soft">{title}</p>
        <ul className="overflow-hidden rounded-2xl bg-white ring-1 ring-line">
          {list.map((it, i) => {
            const active = it.id === activeId;
            return (
              <li key={it.id} className={i > 0 ? "border-t border-line" : ""}>
                <button
                  onClick={() => onSelect(it.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-mist ${
                    active ? "bg-brand/[0.05]" : "hover:bg-mist/70"
                  }`}
                >
                  <span
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      TINT[it.id] ?? "bg-brand/10 text-brand"
                    }`}
                  >
                    {it.icon}
                    {it.dot && (
                      <span aria-hidden className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-verdict-red ring-2 ring-white" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[15px] font-semibold ${active ? "text-brand-deep" : "text-ink"}`}>
                      {it.label}
                    </span>
                    {it.sub && <span className="block text-xs text-ink-soft">{it.sub}</span>}
                  </span>
                  {active ? (
                    <span className="shrink-0 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">Open</span>
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-soft/70" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end" role="dialog" aria-modal="true" aria-label="More">
      <button aria-label="Close more" onClick={onClose} className="fade-in absolute inset-0 bg-ink/45 backdrop-blur-[2px]" />
      <div className="sheet-in relative max-h-[88dvh] w-full overflow-y-auto rounded-t-[30px] bg-[#F4F7FB] pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-[0_-20px_60px_-20px_rgba(12,42,71,0.5)]">
        {/* Grab handle and header */}
        <div className="sticky top-0 z-10 bg-[#F4F7FB]/95 px-5 pb-3 pt-2.5 backdrop-blur">
          <div aria-hidden className="mx-auto h-1.5 w-11 rounded-full bg-ink/15" />
          <div className="mt-3 flex items-center justify-between">
            <p className="font-display text-xl font-bold text-ink">More</p>
            <button
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink-soft ring-1 ring-line hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-4 px-4 pt-0.5">
          {featured && (
            <button
              onClick={() => onSelect(featured.id)}
              aria-current={featured.id === activeId ? "page" : undefined}
              className="relative flex w-full items-center gap-3.5 overflow-hidden rounded-2xl bg-gradient-to-br from-leaf to-leaf-deep p-4 text-left text-white shadow-[0_14px_30px_-16px_rgba(62,155,79,0.9)] active:scale-[0.99]"
            >
              <span aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/15 blur-2xl" />
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 ring-1 ring-inset ring-white/30">
                {featured.icon}
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block font-display text-base font-bold leading-snug">{featured.label}</span>
                {featured.sub && <span className="mt-0.5 block text-xs font-semibold text-white/85">{featured.sub}</span>}
              </span>
              <ChevronRight className="relative h-5 w-5 shrink-0 text-white/90" />
            </button>
          )}

          {group("Your health", health)}
          {group("Your account", account)}

          <button
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-[15px] font-semibold text-verdict-red ring-1 ring-line transition-colors hover:bg-verdict-red/[0.05]"
          >
            <LogOut className="h-4.5 w-4.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

