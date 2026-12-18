import { appLinkGoogle } from "@/lib/account/linkRoutes";

// Adding Google or Apple to a phone account from the TapTurf app (lib/account/linkRoutes.ts appLinkGoogle): the phone
// sign-in as Bearer, a fresh Google or Apple sign-in's token as `google`. The same checks as the website's flow.

export function POST(req: Request) {
  return appLinkGoogle(req);
}
