import type { Metadata } from "next";

export const metadata: Metadata = { title: "Tell us what is holding you back | Glufloat", robots: { index: false } };
export default function TellUsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
