import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Hospital, ShieldCheck, Stethoscope } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Reveal from "@/components/Reveal";
import TrafficLight from "@/components/TrafficLight";
import DayWalkthrough from "@/components/home/DayWalkthrough";
import ReportShowcase from "@/components/home/ReportShowcase";
import ChatGptVideo from "@/components/home/ChatGptVideo";
import ConsistencyChart from "@/components/home/ConsistencyChart";
import MissedFood from "@/components/home/MissedFood";
import FoodStrip from "@/components/home/FoodStrip";
import FAQ from "@/components/FAQ";
import { HeroLanding } from "@/components/ui/hero-1";
import { Testimonials } from "@/components/ui/testimonial-v2";
import { Pricing, type PricingPlan } from "@/components/ui/pricing";
import CountUp from "@/components/CountUp";
import FlipHeadline from "@/components/home/FlipHeadline";
import TrialCta from "@/components/TrialCta";
import SiteOpen from "@/components/SiteOpen";
import HomeCodeBanner from "@/components/creator/HomeCodeBanner";

// Only the home page may call itself "/". See the note in app/layout.tsx.
export const metadata: Metadata = { alternates: { canonical: "/" } };

const PLANS: PricingPlan[] = [
  {
    tier: "basic",
    name: "Glufloat",
    price: "N1,500",
    isPopular: false,
    description: "7 days free. No card needed. Stop anytime.",
    features: [
      "Get your breakfast, lunch and dinner picked for you every day",
      "Want something else? Check any of 1,500+ Nigerian foods first",
      "Check a meal and get personalized guidance on it",
      "Test your sugar before and 2 hours after a meal, and see the change",
      "Generate a monthly meal report to share with your doctor",
      "Get a gentle reminder before each meal",
    ],
  },
  {
    tier: "plus",
    name: "Glufloat Plus",
    price: "N2,500",
    isPopular: true,
    intro: "Everything in Glufloat, plus:",
    description: "Everything in Glufloat, with meals picked around you.",
    features: [
      "Get meals tailored to your personal goals",
      "Get meal recommendations that fit your lifestyle",
      "See your daily calorie target and recommended meals to help you meet it",
      "Get recommendations based on how you actually eat",
    ],
  },
  {
    tier: "dietitian",
    name: "Glufloat Premium",
    price: "N4,500",
    isPopular: false,
    intro: "Everything in Glufloat Plus, plus:",
    description: "Your own dietitian, plus everything in Glufloat Plus.",
    features: [
      "Get direct, personal access to your own dietitian",
      "Get help making better food choices from the meals you already love",
      "Get nutrition guidance built around Nigerian foods and your lifestyle",
      "Have a dietitian you can turn to when you need help with your meals",
    ],
  },
];

/**
 * Design tokens for the body of the page (redesign, 2026-10-07). A cool
 * off-white canvas alternating with white, white cards with long soft shadows,
 * and deep-blue panels set INTO the page rather than full-width slabs. Every
 * section headline is centred and in Title Case (founder instruction).
 */
const H2 = "mx-auto mt-4 max-w-3xl text-balance font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-[2.6rem]";
const LEAD = "mx-auto mt-4 max-w-xl text-lg leading-relaxed text-ink-soft";
const PANEL =
  "relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0B2E5C] via-[#124A8C] to-[#1B5FAA] px-6 py-14 sm:px-12 sm:py-16";

/** Soft light in the corners of a deep-blue panel, instead of grain or dots. */
function Glow() {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#2C7BE5]/40 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 -right-20 h-72 w-72 rounded-full bg-leaf/30 blur-3xl" />
    </>
  );
}

function Label({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] ${
        dark ? "bg-white/10 text-white ring-1 ring-inset ring-white/20" : "bg-white text-brand ring-1 ring-brand/15 shadow-sm"
      }`}
    >
      {children}
    </span>
  );
}

export default function Home() {
  return (
    <>
      <Navbar />
      <SiteOpen />

      <HeroLanding
        title={<FlipHeadline />}
        description="Doctors prescribe your medications while Glufloat recommends your meals and generates a food and sugar report for your next appointment."
        announcementBanner={{
          text: "Reviewed by 7 registered dietitians",
          icon: <ShieldCheck className="h-4 w-4 text-leaf-bright" />,
        }}
        ctaSlot={
          // One full-width button (founder, 2026-12-22): it spans the hero's
          // column, the same width as the photo under it.
          <TrialCta place="hero"
            className="group flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-leaf px-6 py-4 text-base font-bold text-white shadow-[0_16px_34px_-12px_rgba(70,184,94,0.85)] transition-all hover:-translate-y-1 hover:bg-leaf-deep hover:shadow-[0_22px_44px_-12px_rgba(70,184,94,0.95)] sm:py-[18px] sm:text-[17px]"
          />
        }
        reassurance={["7-day free trial", "No card required", "Cancel anytime"]}
        backgroundVideo={{ src: "/video/hero-family-meal.mp4", poster: "/video/hero-family-meal-poster.jpg" }}
        media={
          <>
            {/* Food, not a phone screen (founder, 2026-10-07): the day cards
                further down already show the app, so the first picture can
                show what it is all for. Two small notes float on it so it
                still reads as Glufloat. */}
            <div className="overflow-hidden rounded-[28px] shadow-[0_30px_70px_-30px_rgba(6,26,50,0.8)] ring-1 ring-white/20">
              <Image
                src="/img/hero-pounded-yam-vegetable-soup.jpg"
                alt="A bowl of vegetable soup with meat, and pounded yam on a plate beside it"
                width={1600}
                height={1067}
                priority
                sizes="(max-width: 768px) 100vw, 640px"
                className="h-auto w-full object-cover"
              />
            </div>
            {/* Hidden on a phone, where it would cover the food. */}
            <div className="float-slow absolute -left-5 top-8 hidden rounded-2xl bg-white p-2.5 shadow-[0_18px_40px_-14px_rgba(6,26,50,0.6)] ring-1 ring-white/40 sm:block">
              <TrafficLight size="sm" active="cycle" />
            </div>
            <div className="absolute -bottom-5 right-4 rounded-2xl bg-white px-4 py-3 text-left shadow-[0_18px_40px_-14px_rgba(6,26,50,0.6)] sm:right-6">
              <p className="font-display text-lg font-bold leading-none text-brand">3 meals a day</p>
              <p className="mt-1 text-xs font-semibold text-ink-soft">picked for you</p>
            </div>
          </>
        }
      />

      {/* Food pictures moving right to left, under the hero picture. */}
      <FoodStrip />

      {/* ============ HOW IT WORKS ============ */}
      <section id="how" className="scroll-mt-24 bg-[#F4F7FB] py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="text-center">
            <Label>How it works</Label>
            <h2 className={H2}>How Glufloat Fits Into Your Day</h2>
            <p className={LEAD}>
              Glufloat tells you what to eat at every meal. You still eat the food you love. And you
              can see what each meal does to your sugar.
            </p>
          </Reveal>

          <DayWalkthrough />
          <MissedFood />
        </div>
      </section>

      {/* ============ CHATGPT ============
          The founder's words (approved 2026-12-25). "Often falls short" rests on
          29 of 42 days being over 10% under target; do not make it stronger. */}
      <section id="chatgpt" className="scroll-mt-24 bg-white px-4 pt-16 sm:px-6 sm:pt-24">
        {/* One tinted card, and the video has no box of its own: it is drawn on
            the same tint and runs off the card's edge (after superhuman.com). */}
        <Reveal>
          <div className="mx-auto grid max-w-6xl items-center overflow-hidden rounded-[32px] bg-[#E8F1FC] lg:grid-cols-[1fr_1.08fr]">
            <div className="px-6 pt-10 text-center sm:px-10 sm:pt-14 lg:py-14 lg:pl-14 lg:pr-4 lg:text-left">
              <h2 className="text-balance font-display text-3xl font-bold leading-[1.12] tracking-tight text-ink sm:text-[2.75rem]">
                ChatGPT Gave You A Meal Plan. <span className="text-brand">Is It Working?</span>
              </h2>
              <p className="mx-auto mt-5 max-w-lg text-lg leading-relaxed text-ink-soft lg:mx-0">
                ChatGPT&apos;s meal plan can change each time you ask, and it often falls short of the
                calories you need in a day. Glufloat does the opposite. It plans your meals around your
                daily calorie target, and shows you what each meal does to your sugar readings.
              </p>
              <TrialCta place="chatgpt" className="group mt-8 inline-flex items-center gap-2 rounded-full bg-leaf px-7 py-4 text-base font-bold text-white shadow-[0_14px_30px_-10px_rgba(62,155,79,0.6)] transition-all hover:-translate-y-0.5 hover:bg-leaf-deep" />
            </div>
            <ChatGptVideo />
          </div>
        </Reveal>
      </section>

      {/* ============ TRY IT (sign-up CTA) ============
          An inset deep-blue panel on a white page, not a full-width slab: same
          blue as the hero, white type, and green only on the button. */}
      <section id="demo" className="scroll-mt-24 bg-white px-4 py-16 sm:px-6 sm:py-20">
        <div className={PANEL}>
          <Glow />
          <div className="relative mx-auto max-w-2xl">
            <Reveal className="text-center">
              <Label dark>Try it free</Label>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Let Glufloat Pick Your Next Meal
              </h2>
              <p className="mx-auto mt-4 max-w-md text-lg leading-relaxed text-white/75">
                Make a free account. Use it free for 7 days. No card needed.
              </p>
            </Reveal>

            <Reveal delay={150} className="mt-9">
              <div className="mx-auto flex max-w-md flex-col items-center rounded-[28px] bg-white p-7 shadow-[0_30px_60px_-24px_rgba(6,26,50,0.6)] sm:p-8">
                <ul className="mb-7 grid w-full gap-3 text-left text-ink sm:grid-cols-2">
                  {["No card needed", "Free for 7 days", "Cancel anytime", "Checked by 7 dietitians"].map((b) => (
                    <li key={b} className="flex items-center gap-2.5 text-sm font-medium">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-leaf/15">
                        <Check className="h-3 w-3 text-leaf-deep" strokeWidth={3} />
                      </span>
                      {b}
                    </li>
                  ))}
                </ul>
                <TrialCta place="try-it" className="group flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-leaf px-4 py-4 text-base font-bold text-white shadow-[0_14px_30px_-10px_rgba(62,155,79,0.6)] transition-all hover:-translate-y-0.5 hover:bg-leaf-deep" />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ============ FOR YOUR DOCTOR: report + dietitian ============ */}
      <section className="bg-[#F4F7FB] py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mb-12 text-center">
            <Label>For your doctor</Label>
            <h2 className={H2}>Go To Your Next Doctor&apos;s Appointment With A Detailed Report</h2>
          </Reveal>
          <ReportShowcase />
        </div>
      </section>

      {/* ============ DIFFERENTIATION ============ */}
      <section className="bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {/* The words sit on the picture, like the other photos on this page.
              The "Other apps / Glufloat" table came out (founder, 2026-12-24). */}
          <Reveal>
            <div className="relative isolate overflow-hidden rounded-[32px] bg-[#0b2e5c] shadow-[0_30px_70px_-40px_rgba(11,46,92,0.6)]">
              <div className="relative sm:absolute sm:inset-y-0 sm:right-0 sm:-z-10 sm:w-[60%]">
                <Image
                  src="/img/home-swallow-egusi.jpg"
                  alt="A plate of white swallow and egusi soup with meat, cow skin and vegetables"
                  width={1152}
                  height={864}
                  sizes="(max-width: 640px) 100vw, 700px"
                  className="h-auto w-full object-cover sm:h-full"
                />
                <div aria-hidden className="absolute inset-0 hidden bg-gradient-to-r from-[#0b2e5c] to-transparent to-30% sm:block" />
              </div>
              <div className="p-7 sm:flex sm:min-h-[30rem] sm:w-[46%] sm:flex-col sm:justify-center sm:p-12 sm:pr-4">
                <span className="inline-flex w-fit items-center rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white ring-1 ring-inset ring-white/30">
                  Why Glufloat
                </span>
                <h2 className="mt-4 text-balance font-display text-3xl font-bold leading-tight tracking-tight text-white lg:text-[2.6rem]">
                  Other Apps Don&apos;t Know Our Food. Glufloat Does.
                </h2>
                <p className="mt-4 text-lg leading-relaxed text-white/85">
                  Most food apps were made abroad. They don&apos;t know what we cook or how we eat it.
                  Glufloat was made for our food. It knows over 1,500 of them.
                </p>
              </div>
            </div>
          </Reveal>

          {/* Rewards, where the "Other apps" table was (founder, 2026-12-25).
              No money amount here, on purpose. */}
          <Reveal className="mt-8">
            <div className="grid items-center gap-7 rounded-[32px] bg-white p-5 shadow-[0_30px_70px_-40px_rgba(11,46,92,0.6)] ring-1 ring-ink/[0.07] sm:p-8 lg:grid-cols-2 lg:gap-12">
              <div className="px-2 pt-3 text-center lg:pt-0 lg:text-left">
                <h2 className="text-balance font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl">
                  You Earn Rewards For Your Consistency
                </h2>
                <p className="mt-4 text-lg leading-relaxed text-ink-soft">
                  Save your meals and test your sugar. Watch your streak grow and earn points for rewards.
                </p>
              </div>
              <div className="rounded-[24px] bg-gradient-to-br from-[#124A8C] to-[#1B5FAA] p-4 sm:p-6">
                <ConsistencyChart />
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============ NUMBERS ============ */}
      <section className="bg-white px-4 pb-20 sm:px-6 sm:pb-28">
        <div className={PANEL}>
          <Glow />
          <div className="relative">
            <Reveal className="text-center">
              <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Simple, Fast, And Made For You
              </h2>
            </Reveal>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {[
                { end: 1500, suffix: "+", unit: "Nigerian foods", label: "and we add more every month" },
                { end: 7, suffix: "", unit: "registered dietitians", label: "reviewed our food guidance" },
                { end: 3, suffix: "", unit: "meals picked for you", label: "every single day" },
              ].map((t, i) => (
                <Reveal key={t.unit} delay={i * 100}>
                  <div className="h-full rounded-[22px] bg-white/[0.08] p-6 text-center ring-1 ring-inset ring-white/15 backdrop-blur-sm">
                    <p className="font-display text-4xl font-bold tracking-tight text-white">
                      <CountUp end={t.end} suffix={t.suffix} />
                    </p>
                    <p className="mt-1.5 text-sm font-semibold text-white">{t.unit}</p>
                    <p className="mt-1 text-sm text-white/65">{t.label}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ============ TESTIMONIALS ============ */}
      <Testimonials />

      {/* ============ JOY BAND ============
          The photo and the words as one (founder, 2026-12-18, after gamms.app):
          the words sit on the picture, not beside it. Same words as before. */}
      <section className="bg-[#F4F7FB] py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <div className="relative isolate overflow-hidden rounded-[32px] shadow-[0_30px_70px_-40px_rgba(11,46,92,0.6)]">
              <Image
                src="/img/kitchen-joy.jpg"
                alt="A woman smiling in her kitchen over a bowl of salad, with fish, vegetables and fruit on the counter"
                width={1400}
                height={900}
                className="absolute inset-y-0 right-0 -z-10 h-full w-full object-cover object-top sm:w-[62%]"
              />
              <div aria-hidden className="absolute inset-0 -z-20 bg-[#0b2e5c]" />
              <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b2e5c] via-[#0b2e5c]/70 to-[#0b2e5c]/10 sm:bg-gradient-to-r sm:from-[#0b2e5c] sm:from-40% sm:via-[#0b2e5c]/60 sm:via-55% sm:to-transparent sm:to-80%" />
              <div className="flex min-h-[34rem] flex-col justify-end p-7 sm:min-h-[30rem] sm:max-w-xl sm:justify-center sm:p-12">
                <span className="inline-flex w-fit items-center rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white ring-1 ring-inset ring-white/30">
                  Your food, your joy
                </span>
                <h2 className="mt-4 text-balance font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-[2.6rem]">
                  This Joy Can Be Yours Too
                </h2>
                <p className="mt-4 max-w-md text-lg leading-relaxed text-white/85">
                  You don&apos;t have to be afraid of your food. Eat what you love, the right way, and
                  feel good after your meal.
                </p>
                <TrialCta place="joy" className="group mt-8 inline-flex w-fit items-center gap-2 rounded-full bg-leaf px-7 py-4 text-base font-bold text-white shadow-[0_14px_30px_-10px_rgba(62,155,79,0.6)] transition-all hover:-translate-y-0.5 hover:bg-leaf-deep" />
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============ PRICING ============ */}
      <section id="pricing" className="scroll-mt-24 bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <Reveal>
            <Pricing
              plans={PLANS}
              title="Plans And Pricing"
              description="7 days free on every plan. You do not need a card. Cancel anytime."
            />
          </Reveal>
          <Reveal delay={150} className="mt-8 text-center">
            <p className="text-sm text-ink-soft">
              One visit to the clinic costs more than a whole year of Glufloat.
            </p>
          </Reveal>
          {/* Glufloat for hospitals (founder, 2026-10-12): right under the
              personal plans, where a clinic owner reading prices for one
              person asks "and for my clinic?". */}
          <Reveal delay={200} className="mt-12">
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0B2E5C] via-[#124A8C] to-[#1B5FAA] px-6 py-9 text-white sm:px-10">
              <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-leaf/25 blur-3xl" />
              <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
                <div className="max-w-xl">
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] ring-1 ring-inset ring-white/20">
                    <Hospital className="h-3.5 w-3.5" /> For hospitals and clinics
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                    Run A Hospital Or Clinic?
                  </h3>
                  <p className="mt-2 leading-relaxed text-white/85">
                    Give your diabetes patients Glufloat Premium, and let your doctors and dietitians see every meal and sugar
                    test they save. Start with a free 30-day pilot.
                  </p>
                </div>
                <Link
                  href="/hospitals"
                  className="inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-full bg-leaf px-7 py-3.5 text-base font-bold text-white shadow-[0_14px_30px_-14px_rgba(62,155,79,0.9)] transition-transform hover:-translate-y-0.5"
                >
                  See Glufloat for hospitals <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </Reveal>
          {/* Glufloat for dietitians (founder, 2026-10-13): its own card, right
              under the hospital one, the same shape. */}
          <Reveal delay={260} className="mt-5">
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0B2E5C] via-[#124A8C] to-[#1B5FAA] px-6 py-9 text-white sm:px-10">
              <div aria-hidden className="pointer-events-none absolute -left-16 -bottom-16 h-56 w-56 rounded-full bg-leaf/25 blur-3xl" />
              <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
                <div className="max-w-xl">
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] ring-1 ring-inset ring-white/20">
                    <Stethoscope className="h-3.5 w-3.5" /> For dietitians
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                    Are You A Dietitian?
                  </h3>
                  <p className="mt-2 leading-relaxed text-white/85">
                    Give your patients Glufloat Premium, and see every meal and sugar test they save from your own dashboard.
                    Set your own price. Your patients pay you inside Glufloat.
                  </p>
                </div>
                <Link
                  href="/dietitians"
                  className="inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-full bg-leaf px-7 py-3.5 text-base font-bold text-white shadow-[0_14px_30px_-14px_rgba(62,155,79,0.9)] transition-transform hover:-translate-y-0.5"
                >
                  See Glufloat for dietitians <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============ FAQ ============ */}
      <section id="faq" className="scroll-mt-24 bg-[#F4F7FB] py-20 sm:py-28">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <Reveal className="text-center">
            <Label>Questions</Label>
            <h2 className={H2}>Things People Ask Before They Start</h2>
          </Reveal>
          <Reveal delay={120} className="mt-10">
            <FAQ />
          </Reveal>
        </div>
      </section>

      {/* ============ CLOSE ============ */}
      <section className="bg-white px-4 py-16 sm:px-6 sm:py-20">
        <div className={PANEL}>
          <Glow />
          <Reveal className="relative mx-auto max-w-3xl text-center">
            <h2 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              Know What To Eat Before You Eat It
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-white/75">
              Glufloat tells you what to eat and shows you what each meal does to your sugar. It
              takes a few seconds.
            </p>
            <TrialCta place="close" className="group mt-8 inline-flex items-center gap-2 rounded-full bg-leaf px-8 py-4 text-base font-bold text-white shadow-[0_14px_30px_-10px_rgba(62,155,79,0.6)] transition-all hover:-translate-y-0.5 hover:bg-leaf-deep" />
            <p className="mt-4 text-sm text-white/60">
              7 days free, no card. Then N1,500 a month. Cancel anytime.
            </p>
          </Reveal>
        </div>
      </section>

      <Footer />
      {/* Only for somebody who came through a creator's link (glufloat.com/faith). */}
      <HomeCodeBanner />
    </>
  );
}
