import Image from "next/image";
import { MessageCircle, Stethoscope } from "lucide-react";
import Reveal from "@/components/Reveal";
import PhoneFrame from "./PhoneFrame";
import ReportPhone from "./ReportPhone";

/**
 * The doctor's report and the dietitian, side by side: the two things that
 * happen after the meal. The report is shown in a phone (ReportPhone), from
 * real screenshots of the app and of the PDF it makes. The dietitian card
 * (founder, 2026-12-24) is one big card: the photo with the real chat screen
 * beside it, then the same words as before. The chat was photographed from the
 * app with example messages (scripts/shot-chat-screen.mjs); nothing was sent.
 */
export default function ReportShowcase() {
  return (
    <div className="grid items-stretch gap-5 lg:grid-cols-2">
      <Reveal direction="left" className="h-full">
        <div className="flex h-full flex-col justify-center rounded-[28px] bg-white p-6 text-center shadow-[0_24px_50px_-32px_rgba(11,46,92,0.45)] ring-1 ring-ink/[0.05] sm:p-8">
          <p className="mx-auto max-w-md text-lg leading-relaxed text-ink-soft">
            Your doctor sees what you ate, and what each meal did to your sugar level, all in one PDF report.
          </p>

          {/* The real report being made, in a phone. */}
          <div className="mt-8">
            <ReportPhone />
          </div>
          <p className="mt-2 text-xs text-ink-soft">An example report from the Glufloat app. Numbers in mg/dL.</p>
        </div>
      </Reveal>

      <Reveal direction="right" delay={120} className="h-full">
        <div className="relative flex h-full flex-col items-center overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0B2E5C] to-[#1B5FAA] p-6 text-center text-white sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-leaf/30 blur-3xl" />
          <div className="relative mb-7 grid w-full grid-cols-[1fr_1.15fr] items-stretch gap-3 sm:gap-4">
            <div className="relative overflow-hidden rounded-[22px]">
              <Image
                src="/img/home-coat-phone.jpg"
                alt="A woman in a white coat smiling as she types on her phone"
                fill
                sizes="(max-width: 1024px) 45vw, 240px"
                className="object-cover object-[52%_top]"
              />
            </div>
            <PhoneFrame className="!w-full sm:!w-full">
              <Image
                src="/img/app-screens/chat-kidney-advice.jpg"
                alt="An example chat inside Glufloat: a woman whose kidney disease is now stage 4 asks her dietitian what to change in her food"
                fill
                sizes="(max-width: 1024px) 50vw, 270px"
                className="object-cover object-top"
              />
            </PhoneFrame>
          </div>
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/25">
            <Stethoscope className="h-5 w-5" />
          </span>
          <h3 className="relative mt-5 font-display text-2xl font-bold leading-tight">Want Someone To Talk To?</h3>
          <p className="relative mt-3 max-w-xs text-base leading-relaxed text-white/80">
            On Glufloat Premium you get your own dietitian. Ask about your meals, your report, or
            the food you love.
          </p>
          <div className="relative mt-6 w-full rounded-2xl bg-white/10 p-4 ring-1 ring-inset ring-white/20">
            <p className="flex items-center justify-center gap-2 text-sm font-semibold">
              <MessageCircle className="h-4 w-4 text-leaf-bright" /> Chat with your dietitian
            </p>
            <p className="mt-1 text-xs text-white/70">Inside Glufloat. The same dietitian every time you message.</p>
          </div>
          <a
            href="#pricing"
            className="relative mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-brand transition-transform hover:-translate-y-0.5"
          >
            See the plans
          </a>
        </div>
      </Reveal>
    </div>
  );
}
