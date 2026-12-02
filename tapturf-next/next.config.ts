import type { NextConfig } from "next";

// The end-to-end sign-in hook (lib/account/client.ts firebaseToken) is for
// local test builds only. It must never be built into a deployment.
if (process.env.VERCEL && process.env.NEXT_PUBLIC_E2E_AUTH) {
  throw new Error("NEXT_PUBLIC_E2E_AUTH is for local end-to-end builds only. Remove it from the Vercel environment.");
}

const nextConfig: NextConfig = {
  // The build renders about 3,500 pages against Supabase, whose public
  // role cancels statements after 3 s. Eight pages at once per worker
  // made the full turf-list reads time out under load and failed three
  // builds on 19 Oct; four at once, with a page retried before the
  // build gives up, rides that out. One retry, not two: each retry
  // re-ran a failed page's reads against a database that was already
  // struggling (fetchAllRows also retries a page once while building).
  // The value is attempts, not retries (next/dist/export/worker.js runs
  // `while (attempt < maxAttempts)`): 2 is one try plus one retry.
  // Since 29 Oct `npm run build` reads the database before `next build`
  // (scripts/build-data.ts) and pages prerender from its files, so these
  // pages make no database reads; both settings matter again only for a
  // build with TAPTURF_BUILD_DATA=off.
  experimental: {
    staticGenerationMaxConcurrency: 4,
    staticGenerationRetryCount: 2,
  },
  // Old marketing URLs that never had a matching route were served as
  // soft-404s (HTTP 200 with a "City not found" body) via the [city]
  // catch-all. 301 them to the canonical city URL so we keep whatever
  // link equity they carry and Google stops recording soft-404s.
  async redirects() {
    return [
      { source: "/turf-in-nashik", destination: "/nashik", permanent: true },
      { source: "/turf-in-pune",   destination: "/pune",   permanent: true },
      { source: "/turf-in-mumbai", destination: "/mumbai", permanent: true },
      { source: "/turf-in-nagpur", destination: "/nagpur", permanent: true },
      { source: "/turf-in-hyderabad", destination: "/hyderabad", permanent: true },
      // Common spellings of the "turf near me" page.
      { source: "/turfs-near-me", destination: "/turf-near-me", permanent: true },
      { source: "/near-me",       destination: "/turf-near-me", permanent: true },
    ];
  },
  // The Web Push service worker (public/sw.js, registered only for someone
  // signed in): a browser checks it on every visit instead of keeping a
  // copy, so a fix reaches every phone at once, and it may cover the whole
  // site. It has no fetch handler, so it never changes how a page loads.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      // The Umpire Counter's worker (public/umpire-sw.js), registered by that page for its own path only: checked
      // on every visit too, so a fix reaches every phone at once.
      {
        source: "/umpire-sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
  // The game share cards and the medals' story picture draw the app icon,
  // read from public/ while they render (lib/og/appMark.ts); public/ is
  // served by the CDN and is not in a function's files unless named here.
  outputFileTracingIncludes: {
    "/api/og/game/**": ["./public/apple-icon.png"],
    "/api/og/medals/**": ["./public/apple-icon.png"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "drive.google.com",
        pathname: "/thumbnail/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "hwfsbpzercuoshodmnuf.supabase.co",
        pathname: "/storage/**",
      },
      {
        protocol: "https",
        hostname: "kridabhumi.com",
        pathname: "/**",
      },
      // Some turf covers are hosted on Yappe (open India business directory).
      // Not decorative — they're real venue photos, e.g. Turf 10 Wakad.
      {
        protocol: "https",
        hostname: "files.yappe.in",
        pathname: "/place/**",
      },
    ],
  },
};

export default nextConfig;
