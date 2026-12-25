import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PhotoBackdrop from "@/components/PhotoBackdrop";

/**
 * The frame every sign-in, sign-up and join screen shares.
 *
 * Founder's choice (2026-10-12, second pass): the whole page is Glufloat's
 * deep blue, like the home hero, with ONE clean white card in the middle that
 * holds the form. Green is spent only on the main button. The Navbar sits on
 * the blue in its glass style (Navbar.tsx lists these paths), and the Footer
 * stays below, because it carries the legal line once per screen.
 */
export default function AuthShell({
  title,
  subtitle,
  children,
  side = "patient",
  sideTitle,
  photo,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  side?: "patient" | "hospital";
  /** A small line above the title, e.g. the hospital's name. */
  sideTitle?: string;
  /**
   * Sign-up and log-in (founder, 2026-12-24): the photo fills the page and the
   * card is see-through, so the white coat shows behind the white boxes. The
   * whole form fits one phone screen, with her face above it: the card starts
   * just under her chin (0.555 of the photo's width), or higher on a very
   * short phone. Re-measure at 360x640 after adding anything to either form.
   */
  photo?: boolean;
}) {
  const eyebrow = sideTitle ?? (side === "hospital" ? "Glufloat for hospitals" : null);
  return (
    <>
      <Navbar />
      <main
        className={`relative flex-1 overflow-hidden px-4 ${
          photo
            ? "min-h-svh bg-[#f1f3fb] pb-4 pt-[min(calc(var(--coat-w)*0.555),max(8.5rem,calc(100svh-27.5rem)))] [--coat-w:max(100vw,60svh)] lg:flex lg:items-center lg:py-24"
            : "bg-gradient-to-br from-[#0d3568] via-[#14538f] to-[#1b5faa] pb-16 pt-24 sm:pt-28"
        }`}
      >
        {photo && <PhotoBackdrop />}
        {!photo && (
          <>
            <div aria-hidden className="pointer-events-none absolute -left-32 top-10 h-96 w-96 rounded-full bg-[#2C7BE5]/40 blur-3xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-leaf/25 blur-3xl" />
          </>
        )}

        <div className={`relative mx-auto w-full max-w-md ${photo ? "lg:mx-0 lg:ml-[8%]" : ""}`}>
          <div
            className={`rounded-[28px] ${
              photo
                ? "bg-white/20 px-3 py-2.5 ring-1 ring-white/70 sm:px-6 sm:py-6 lg:bg-white lg:shadow-[0_40px_90px_-40px_rgba(0,0,0,0.6)]"
                : "bg-white px-6 py-8 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.6)] sm:px-9 sm:py-10"
            }`}
          >
            {!photo && <div className="flex justify-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/[0.07] ring-1 ring-inset ring-brand/10">
                <Image src="/logo-mark.png" alt="" width={36} height={36} className="h-9 w-9" />
              </span>
            </div>}
            {eyebrow && (
              <p className="mt-4 text-center text-xs font-bold uppercase tracking-[0.14em] text-brand">{eyebrow}</p>
            )}
            <h1 className={`${photo ? "mx-auto w-fit rounded-full bg-white/90 px-4 py-0.5 text-[22px] lg:bg-transparent lg:text-3xl" : eyebrow ? "mt-1.5 text-[1.75rem]" : "mt-4 text-[1.75rem]"} text-center font-display font-bold leading-tight tracking-tight text-ink`}>
              {title}
            </h1>
            {subtitle && <p className={`text-center ${photo ? "mx-auto mt-1 w-fit rounded-2xl bg-white/90 px-3 py-1.5 text-sm font-medium leading-snug text-ink" : "mt-2 text-[15px] leading-relaxed text-ink-soft"}`}>{subtitle}</p>}
            <div className={photo ? "mt-1.5 lg:mt-4" : "mt-7"}>{children}</div>
          </div>
          <p className={`mt-5 items-center justify-center gap-1.5 text-center text-sm ${photo ? "hidden font-semibold text-white lg:flex" : "flex text-white/75"}`}>
            <ShieldCheck className="h-4 w-4" /> Built for Nigerian food, checked by dietitians
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
