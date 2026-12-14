import { appSiteAssociation } from "@/lib/appLinks/aasa";

// Apple's file for universal links (lib/appLinks/aasa.ts has what it says and why). JSON, no redirect, cached a day.

export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(appSiteAssociation()), {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
  });
}
