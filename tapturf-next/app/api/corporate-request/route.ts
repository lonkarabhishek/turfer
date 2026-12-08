import { postCorporateRequest } from "@/lib/corporate/route";

// A turf request for a corporate match, sent from /corporate-turf-booking (components/corporate/CorporateForm.tsx;
// lib/corporate/route.ts has the rules, lib/corporate/request.ts what a request is). Kept for TapTurf's team, who
// are emailed it and find a turf by hand; the sender is emailed a confirmation. Nothing is reserved by this. No
// sign-in is read and nothing about the sender is stored but what they typed. Never cached.

export const dynamic = "force-dynamic";
// Two emails are sent before the answer (ten seconds each at the very most, side by side).
export const maxDuration = 30;

export async function POST(req: Request) {
  return postCorporateRequest(req);
}
