import type { MetadataRoute } from "next";
import { THEME_COLOR } from "@/lib/theme";

// The web app manifest (served as /manifest.webmanifest; Next links it from every page), so the app
// can be installed from the browser as its own window. Static: the export writes it once at build
// time (OD_STATIC_EXPORT=1), and the backend serves it as application/manifest+json
// (backend/app/server/static_ui.py). Every address carries the base path a deployment may serve the
// pages under (OD_BASE_PATH, next.config.ts), so an install under /app opens /app and stays there.
//
// No service worker: the app is live data (streamed answers, approvals, computers), so a cached
// page would show stale work, and lib/use-version-update.ts already reloads into a new version.
// Chromium installs a manifest like this one without a worker.
export const dynamic = "force-static";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: `${base}/`,
    name: "lukethomas",
    short_name: "lukethomas",
    description: "A workspace of AI agents that work on your computer.",
    // The language of the name and description above; the pages follow the reader's own language.
    lang: "en",
    // The root sends an owner or admin to Today and a member to their chats (app/page.tsx).
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    // The dark canvas (FINAL: the portal's manifest uses it too); the pages' theme-color tags
    // follow the light or dark look once the app is open (app/layout.tsx viewport, lib/theme.ts).
    background_color: THEME_COLOR.dark,
    theme_color: THEME_COLOR.dark,
    categories: ["productivity", "business"],
    icons: [
      { src: `${base}/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${base}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${base}/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: `${base}/icon.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
