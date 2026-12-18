import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { APP_COPY } from "@/lib/appWaitlist/waitlist";

// GET /api/og/app: the share card of the app's coming-soon page (/app), a 1200x630 PNG. Built at deploy and served
// as a static file. Text in the bundled Noto Sans and the app icon read from public/, so nothing is fetched to draw
// it (as /api/og/blog/<slug>). It says what the page says and no more: no date, no store badge, no screen of the app.

// The card's top line as it has been since 11 Dec 2026. The page's own top line changed on 19 Dec 2026 ("NOW ON
// IPHONE"), but the share image is part of the page's head, which changes only on the site owner's word: it is kept
// here until he says, together with the "Coming soon" line below.
const EYEBROW = "THE NEXT INNINGS";

export const dynamic = "force-static";

const SIZE = { width: 1200, height: 630 };

export async function GET() {
  const mark = `data:image/png;base64,${(await readFile(join(process.cwd(), "public", "apple-icon.png"))).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 72px", background: "linear-gradient(135deg, #0B3B22 0%, #040705 55%, #040705 100%)", color: "#FFFFFF" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {/* The home-screen icon: the logo's stadium and ball on white. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mark} alt="" width={64} height={64} style={{ borderRadius: 15 }} />
            <div style={{ marginLeft: 20, fontSize: 36, letterSpacing: -0.5 }}>TapTurf</div>
          </div>
          <div style={{ display: "flex", fontSize: 22, letterSpacing: 6, color: "#4ADE80", border: "2px solid rgba(74,222,128,0.4)", borderRadius: 999, padding: "10px 24px" }}>{EYEBROW}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 104, lineHeight: 1, letterSpacing: -4 }}>
          <div style={{ display: "flex" }}>{APP_COPY.headline[0]}</div>
          <div style={{ display: "flex" }}>{APP_COPY.headline[1]}</div>
          <div style={{ display: "flex", color: "#4ADE80" }}>{APP_COPY.headline[2]}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 28, color: "rgba(255,255,255,0.75)" }}>
          <div style={{ display: "flex" }}>The TapTurf app. Coming soon to iPhone and Android.</div>
          <div style={{ display: "flex", color: "#F5C542" }}>tapturf.in/app</div>
        </div>
      </div>
    ),
    { ...SIZE, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
