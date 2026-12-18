import type { ReactNode } from "react";

/**
 * A plain phone outline for the home page. What is inside is always a REAL
 * screenshot of Glufloat (public/img/app-screens/, taken from the app with a
 * temporary demo account on 2026-12-18), never a drawing of the app.
 */
export default function PhoneFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative mx-auto w-[260px] rounded-[2.6rem] bg-[#0b1b33] p-[9px] shadow-[0_40px_80px_-30px_rgba(11,46,92,0.65),inset_0_0_0_2px_rgba(255,255,255,0.08)] sm:w-[290px] ${className}`}
    >
      <div className="relative aspect-[640/1385] overflow-hidden rounded-[2.1rem] bg-[#F4F7FB]">{children}</div>
    </div>
  );
}
