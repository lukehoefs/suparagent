import type { Metadata, Viewport } from "next";
import { Geist, Inter } from "next/font/google";
import { ToastProvider } from "@/components/ui/Toast";
import { LANGUAGE_INIT_SCRIPT } from "@/lib/i18n";
import { THEME_COLOR, THEME_INIT_SCRIPT } from "@/lib/theme";
import { SettingsShortcutMount } from "@/lib/use-settings-shortcut";
import "./globals.css";

// Inter for the interface and prose, Geist for headings and display type (--font-display in
// globals.css); code uses the system monospace stack. next/font downloads both at build time and
// serves them with the app, so the static export needs no font requests at run time.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "lukethomas",
  description: "A workspace of AI agents that work on your computer.",
  applicationName: "lukethomas",
  // Added to an iPhone or iPad home screen, it opens as its own app: the manifest (app/manifest.ts)
  // gives the standalone window, these tags the home-screen title and status bar. The status bar
  // keeps the system's own style, so the shell is never drawn under it and its text stays readable
  // in both themes. The icon is app/apple-icon.png (the full-bleed mark, Phase 1).
  appleWebApp: { capable: true, title: "lukethomas", statusBarStyle: "default" },
  // Numbers in answers (order ids, amounts) stay text, not phone links.
  formatDetection: { telephone: false },
};

// Lets pages use the full phone screen; the shell pads for the notch with safe-area insets.
// The browser and installed-app bar takes the canvas colour (--bg-app in globals.css) of the
// system's light or dark look.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // THEME_INIT_SCRIPT and applyTheme (lib/theme.ts) rewrite both for a fixed light or dark choice.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is set by the inline script before React hydrates, hence suppressHydrationWarning.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${geist.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col"><ToastProvider><SettingsShortcutMount />{children}</ToastProvider></body>
    </html>
  );
}
