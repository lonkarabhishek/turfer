import { assetLinks } from "@/lib/appLinks/assetlinks";

// Android's file for App Links (lib/appLinks/assetlinks.ts has what it says and why). JSON, no redirect, cached a day.

export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(assetLinks()), {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
  });
}
