import type { Metadata } from "next";
import { Geist, Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import GoogleTagManager, {
  GoogleTagManagerNoScript,
} from "@/components/GoogleTagManager";
import InstallApp from "@/components/InstallApp";
import { INSTALL_SCRIPT } from "@/lib/install";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, SOCIAL_IMAGE, abs } from "@/lib/site";
import "./globals.css";

const display = Geist({
  variable: "--font-display",
  subsets: ["latin"],
});

const body = Inter({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Without metadataBase, every Open Graph and canonical URL Next writes is
  // RELATIVE, and the social scrapers and Google ignore relative ones. This one
  // line is what makes the canonical tags on every page below actually work.
  metadataBase: new URL(SITE_URL),
  title: "Glufloat | Know if a food is right for your diabetes, before you eat it",
  description:
    "Check any Nigerian food or your whole meal. Glufloat gives you a clear green, yellow, or red answer, plus the simple fix that makes it safe for your sugar. 7 days free, then N1,500 a month.",
  // No canonical here on purpose: every page inherits this object, so a "/" in
  // the layout told Google that /about, /terms, /privacy and /disclaimer were
  // copies of the home page. Each public page sets its own.
  icons: {
    icon: "/icon.png",
    apple: "/img/app-icon/apple-180.png",
  },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  openGraph: {
    title: "Glufloat | Eat your food again, without the fear",
    description:
      "Green, yellow, or red answers on 1,500+ Nigerian foods, with the simple fix that turns your meal green. Made for people living with diabetes.",
    type: "website",
    siteName: SITE_NAME,
    locale: "en_NG",
    url: SITE_URL,
    images: [{ url: SOCIAL_IMAGE, width: 1200, height: 630, alt: "A plate of jollof rice with grilled fish" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Glufloat | Eat your food again, without the fear",
    description:
      "Green, yellow, or red answers on 1,500+ Nigerian foods, with the fix that turns your meal green.",
    images: [SOCIAL_IMAGE],
  },
};

/**
 * Site-level structured data. Told once, in the layout, so every page carries
 * it: who publishes this, and what the site is called. Google uses it to build
 * the knowledge panel and the sitelinks.
 */
const orgLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": abs("/#organization"),
      name: SITE_NAME,
      url: abs("/"),
      logo: { "@type": "ImageObject", url: abs("/icon.png") },
      description: SITE_DESCRIPTION,
      areaServed: { "@type": "Country", name: "Nigeria" },
    },
    {
      "@type": "WebSite",
      "@id": abs("/#website"),
      url: abs("/"),
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      publisher: { "@id": abs("/#organization") },
      inLanguage: "en-NG",
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-NG"
      className={`${display.variable} ${body.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Google requires this immediately after the opening <body> tag. */}
        <GoogleTagManagerNoScript />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }}
        />
        {/* Before React loads: Chrome may offer the install early (lib/install.ts). */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
        {children}
        <InstallApp />
        <Analytics />
        <GoogleTagManager />
      </body>
    </html>
  );
}
