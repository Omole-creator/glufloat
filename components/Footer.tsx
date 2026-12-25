import Link from "next/link";
import BeamWordmarkFooter, { type FooterColumn, type FooterSocial } from "@/components/ui/beam-wordmark-footer";
import { PHARMACY_WHATSAPP_URL } from "@/lib/pharmacyJoin";

const SOCIALS: FooterSocial[] = [
  { label: "@glufloat on X", href: "https://x.com/glufloat", icon: "x" },
  { label: "@glu_float on Instagram", href: "https://www.instagram.com/glu_float/", icon: "instagram" },
  {
    label: "Glufloat on Facebook",
    href: "https://www.facebook.com/share/1EQRmgDNnp/",
    icon: <path fill="currentColor" d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V22h3.4Z" />,
  },
  {
    label: "@glufloat on TikTok",
    href: "https://www.tiktok.com/@glufloat",
    icon: <path fill="currentColor" d="M16.6 2h-3.3v13.4a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9.2a6.3 6.3 0 1 0 5.3 6.2V8.6a7.9 7.9 0 0 0 4.4 1.4V6.7a4.5 4.5 0 0 1-4.4-4.7Z" />,
  },
  { label: "Glufloat on LinkedIn", href: "https://www.linkedin.com/company/glufloat/", icon: "linkedin" },
];

const COLUMNS: FooterColumn[] = [
  {
    title: "Product",
    links: [
      { href: "/#how", label: "How it works" },
      { href: "/#demo", label: "Try it free" },
      { href: "/#pricing", label: "Pricing" },
      { href: "/app", label: "Open the app" },
    ],
  },
  {
    title: "For professionals",
    links: [
      { href: "/hospitals", label: "For hospitals and clinics" },
      { href: "/dietitians", label: "For dietitians" },
      { href: "/doctors/start", label: "For doctors" },
      // Pharmacies DM us; there is no sign-up (founder, 2026-11-19).
      { href: PHARMACY_WHATSAPP_URL, label: "For pharmacies", external: true },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About us" },
      { href: "/blog", label: "Blog" },
      { href: "/contact", label: "Contact us" },
    ],
  },
  {
    title: "The serious part",
    links: [
      { href: "/disclaimer", label: "Medical disclaimer" },
      { href: "/terms", label: "Terms of use" },
      { href: "/privacy", label: "Privacy policy" },
    ],
  },
];

/**
 * The footer (founder's pick from 21st.dev, 2026-12-24) on the ChatGPT card's light blue, with brand blue
 * and green. The design is components/ui/beam-wordmark-footer.tsx; the links
 * and the legal line are here, unchanged. The legal line is the founder's own
 * text: it stays in step with /disclaimer.
 */
export default function Footer() {
  return (
    <BeamWordmarkFooter
      company="Glufloat"
      year={2026}
      socials={SOCIALS}
      credits={[{ lead: "11 Idris Ogunlaja Drive, Majek,", label: "" }, { lead: "Lagos, Nigeria.", label: "" }]}
      columns={COLUMNS}
      secondFrom={3}
      background="#e8f1fc"
      ink="#0b2545"
      muted="#3f5872"
      accent="#1b5faa"
      lightBeam="#ffffff"
      wordTop="#1b5faa"
      wordFoot="#5f9fe6"
      secondTop="#3e9b4f"
      secondFoot="#7ccb8b"
      secondLit="#2c7a3c"
      fontSans="var(--font-body), ui-sans-serif, system-ui, sans-serif"
      wordWeight={700}
    >
      Glufloat provides food guidance for people living with diabetes. It is not a substitute for medical advice and does
      not diagnose, treat, cure, or prevent any medical condition. It is also not for kids below 18 or for pregnant women
      with diabetes. Always consult your doctor or other qualified healthcare professional about your individual care.{" "}
      <Link href="/disclaimer">Read our full disclaimer</Link>.
    </BeamWordmarkFooter>
  );
}
