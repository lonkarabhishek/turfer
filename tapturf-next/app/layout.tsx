import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Header } from "@/components/layout/Header";
import { CITY_LIST_SHORT } from "@/lib/city";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";
import { Footer } from "@/components/layout/Footer";
import { AskProvider } from "@/components/ask/AskProvider";
import { AskLauncher } from "@/components/ask/AskLauncher";
import { AskPanel } from "@/components/ask/AskPanel";
import { AppMain } from "@/components/layout/AppMain";
import { AuthWrapper } from "@/components/auth/AuthWrapper";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { PWALifecycle } from "@/components/pwa/PWALifecycle";
import { RouteProgress } from "@/components/nav/RouteProgress";
import { CityPrePaint } from "@/components/city/CityPrePaint";
import { CitySync } from "@/components/city/CitySync";
import { CityPicker } from "@/components/city/CityPicker";
import "./globals.css";
import { VisitTracker } from "@/components/analytics/VisitTracker";
import { TrafficCounter } from "@/components/analytics/TrafficCounter";
import { CookieBanner } from "@/components/consent/CookieBanner";
import { OutcomeCard } from "@/components/outcome/OutcomeCard";
import { AppAnnounce } from "@/components/app/AppAnnounce";
import { APP_PREPAINT_JS } from "@/lib/appWaitlist/waitlist";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `TapTurf: Find Turfs in ${CITY_LIST_SHORT}`,
    template: "%s | TapTurf",
  },
  description:
    `Find football, box cricket and sports turfs in ${CITY_LIST_SHORT}. Prices, timings and photos. Call or WhatsApp the turf, no booking fee.`,
  metadataBase: new URL("https://www.tapturf.in"),
  // Indexable with the large image preview and full snippets. A page
  // that sets robots replaces this whole object (lib/seo/defaults.ts).
  robots: ROBOTS_INDEX,
  // Default share image for pages that don't set their own.
  openGraph: {
    ...OG_BASE,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: TWITTER_CARD,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TapTurf",
  },
  // app/favicon.ico (16, 32 and 48px) is added by the file convention,
  // first; listing it here too gave every page two favicon links. Every
  // icon is the logo's stadium and cricket ball, cut from public/logo.png
  // by scripts/site-icons.mjs. No SVG: browsers take one over the .ico,
  // and the logo is a picture, not shapes.
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
  },
};

/**
 * viewportFit: "cover" is the only reliable way to make iOS Safari
 * populate env(safe-area-inset-*) in standalone / Add-to-Home-Screen
 * mode. Without it the bottom nav stretches under the home indicator.
 */
export const viewport: Viewport = {
  themeColor: "#16A34A",
  viewportFit: "cover",
  // Keyboard shrinks the layout viewport, so 100dvh sheets (Ask chat)
  // keep their composer above the keys instead of being pushed around.
  // Android Chrome only: iOS Safari and in-app browsers (WhatsApp,
  // Instagram) ignore it and lay the keys over the page, so every sheet
  // with a field sits in components/ui/ViewportOverlay, which follows
  // window.visualViewport there.
  interactiveWidget: "resizes-content",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: CityPrePaint sets data-city-* on <html>
    // before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* First: mirrors the tt_city cookie onto <html> before any paint. */}
        <CityPrePaint />
        {/* Marks <html> for a device that joined the app's waitlist or closed its bar, so the bar below is hidden from the first paint (lib/appWaitlist/waitlist.ts). */}
        <script dangerouslySetInnerHTML={{ __html: APP_PREPAINT_JS }} />
        {/* Turf cover images are served from Google Drive → googleusercontent
            after a redirect. Warming the DNS + TLS handshake to both hosts
            trims a few hundred ms off the LCP image on cold visits. */}
        <link rel="preconnect" href="https://drive.google.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://lh3.googleusercontent.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://drive.google.com" />
        <link rel="dns-prefetch" href="https://lh3.googleusercontent.com" />
        {/* Site verification for Google AdSense (with public/ads.txt). It loads nothing. No ads run on TapTurf:
            the ad script is not on any page, and if it is ever added it must wait for Accept on the cookie banner. */}
        <meta name="google-adsense-account" content="ca-pub-4556049898419830" />
      </head>
      <body className={`${inter.variable} antialiased`}>
        {/* First in the page so the keyboard reaches it first; it shows itself only
            after hydration, when no cookie choice is stored (lib/consent.ts). */}
        <CookieBanner />
        {/* Google Analytics and the visit note wait for Accept on that banner. */}
        <GoogleAnalytics />
        <VisitTracker />
        {/* TapTurf's own page view count runs either way: it keeps nothing on the device and renders nothing (lib/traffic). */}
        <TrafficCounter />
        <PWALifecycle />
        <RouteProgress />
        <AuthWrapper>
          <AskProvider>
            <CitySync />
            {/* The app's announcement: one bar over the header, in the page's flow, for anyone who has not joined its waitlist or closed it. */}
            <AppAnnounce />
            <Header />
            {/* pb accounts for MobileNav (h-14 = 56px) + iOS home indicator */}
            <AppMain>{children}</AppMain>
            <div className="hidden md:block">
              <Footer />
            </div>
            <AskLauncher />
            {/* "Did you get a slot?", once, when a player is back from a Call or WhatsApp tap (lib/outcome/prompt.ts). */}
            <OutcomeCard />
            <AskPanel />
            <CityPicker />
          </AskProvider>
        </AuthWrapper>
      </body>
    </html>
  );
}
