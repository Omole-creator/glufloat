"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, LogOut, X } from "lucide-react";

export type MoreItem = { id: string; label: string; sub?: string; icon: ReactNode; dot?: boolean };

/**
 * "More", from the bottom bar on a phone (founder, 2026-12-02). A list that
 * slides up from the bottom of the screen, the same way the meal-saving sheet
 * opens. Rendered through a portal onto <body>, so no animated card can pin
 * it in place. Escape, the X, or a tap above the list closes it.
 */
export default function MoreSheet({
  open,
  items,
  onSelect,
  onSignOut,
  onClose,
}: {
  open: boolean;
  items: MoreItem[];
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

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end" role="dialog" aria-modal="true" aria-label="More">
      <button aria-label="Close more" onClick={onClose} className="absolute inset-0 bg-ink/40" />
      <div className="sheet-in relative max-h-[85dvh] w-full overflow-y-auto rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between bg-white px-5 pb-2 pt-4">
          <p className="font-display text-lg font-bold text-ink">More</p>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-mist hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <ul className="px-3 pb-4">
          {items.map((it) => (
            <li key={it.id}>
              <button
                onClick={() => onSelect(it.id)}
                className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left hover:bg-mist"
              >
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mist text-brand ring-1 ring-inset ring-line">
                  {it.icon}
                  {it.dot && <span aria-hidden className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-verdict-red ring-2 ring-white" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-ink">{it.label}</span>
                  {it.sub && <span className="block text-xs text-ink-soft">{it.sub}</span>}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-soft" />
              </button>
            </li>
          ))}
          <li className="mt-1 border-t border-line pt-1">
            <button
              onClick={onSignOut}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left hover:bg-mist"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mist text-ink-soft ring-1 ring-inset ring-line">
                <LogOut className="h-5 w-5" />
              </span>
              <span className="text-[15px] font-semibold text-ink">Sign out</span>
            </button>
          </li>
        </ul>
      </div>
    </div>,
    document.body,
  );
}
