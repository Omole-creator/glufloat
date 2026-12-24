import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactForm from "./ContactForm";

export const metadata: Metadata = {
  title: "Contact Us | Glufloat",
  description: "Call, WhatsApp or email Glufloat, or send us a message. We are happy to help.",
  alternates: { canonical: "/contact" },
};

// The founder's numbers and addresses (2026-10-16). Change them only on his word.
const PHONES = ["09048744395", "09042445171"];
const EMAILS = ["glufloat@gmail.com", "support@glufloat.com"];
const ADDRESS = "11 Idris Ogunlaja Drive, Majek, Lagos, Nigeria";

const pretty = (n: string) => `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
const intl = (n: string) => `234${n.slice(1)}`;

const chip = "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/25";

/**
 * Redesigned 2026-12-24 (founder: the old page looked archaic). Glufloat's deep
 * blue on top, and one large card over it: how to reach us on the blue side,
 * the form on the white side. Same words, numbers and addresses as before.
 */
export default function ContactPage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-[#F4F7FB]">
        <section className="relative overflow-hidden bg-gradient-to-br from-[#0d3568] via-[#14538f] to-[#1b5faa] px-4 pb-52 pt-28 text-center text-white sm:px-6 sm:pt-36">
          <div aria-hidden className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-[#2C7BE5]/40 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-leaf/25 blur-3xl" />
          <div className="relative">
            <span className="inline-flex items-center rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] ring-1 ring-inset ring-white/20">
              Contact us
            </span>
            <h1 className="mx-auto mt-4 max-w-2xl font-display text-4xl font-bold leading-tight tracking-tight sm:text-6xl">We Are Here To Help</h1>
            <p className="mx-auto mt-4 max-w-xl text-lg text-white/85">Call us, chat with us on WhatsApp, email us, or send a message below.</p>
          </div>
        </section>

        <section className="relative mx-auto -mt-40 max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid rounded-[32px] bg-white p-2.5 shadow-[0_40px_90px_-45px_rgba(11,46,92,0.7)] ring-1 ring-ink/[0.05] lg:grid-cols-[1fr_1.1fr]">
            <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#0B2E5C] to-[#1B5FAA] p-6 text-white sm:p-9">
              <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-leaf/35 blur-3xl" />
              <div className="relative space-y-8">
                <div>
                  <div className="flex items-center gap-3">
                    <span className={chip}>
                      <Phone className="h-5 w-5" aria-hidden />
                    </span>
                    <h2 className="font-display text-lg font-bold">Call or WhatsApp</h2>
                  </div>
                  <ul className="mt-4 space-y-3">
                    {PHONES.map((p) => (
                      <li key={p} className="rounded-[20px] bg-white/10 p-4 ring-1 ring-inset ring-white/15">
                        <p className="font-display text-2xl font-bold tabular-nums tracking-tight">{pretty(p)}</p>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <a
                            href={`tel:+${intl(p)}`}
                            aria-label={`Call ${pretty(p)}`}
                            className="inline-flex items-center justify-center gap-2 rounded-full bg-white py-3 text-[15px] font-bold text-brand-deep transition-transform hover:-translate-y-0.5"
                          >
                            <Phone className="h-4 w-4" aria-hidden /> Call
                          </a>
                          <a
                            href={`https://wa.me/${intl(p)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`WhatsApp ${pretty(p)}`}
                            className="inline-flex items-center justify-center gap-2 rounded-full bg-leaf py-3 text-[15px] font-bold text-white transition-transform hover:-translate-y-0.5"
                          >
                            <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
                          </a>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex gap-3">
                  <span className={chip}>
                    <Mail className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold">Email</h2>
                    <ul className="mt-1 space-y-1">
                      {EMAILS.map((e) => (
                        <li key={e}>
                          <a href={`mailto:${e}`} className="break-all text-base text-white/90 underline decoration-white/40 underline-offset-4 hover:decoration-white">
                            {e}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex gap-3">
                  <span className={chip}>
                    <MapPin className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold">Address</h2>
                    <p className="mt-1 text-base leading-relaxed text-white/90">{ADDRESS}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-8 sm:p-9 lg:p-11">
              <h2 className="font-display text-3xl font-bold tracking-tight text-ink">Send us a message</h2>
              <p className="mt-2 text-base text-ink-soft">We reply by email or phone.</p>
              <div className="mt-7">
                <ContactForm />
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
