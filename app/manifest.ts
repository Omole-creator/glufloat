import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

/**
 * What lets a phone install Glufloat as an app. Without it Android never
 * offers "Install", and an iPhone cannot get our reminders. It opens on /app
 * (somebody signed out is sent to sign in from there).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0d3568",
    lang: "en-NG",
    categories: ["health", "food"],
    icons: [
      { src: "/img/app-icon/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/img/app-icon/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/img/app-icon/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
