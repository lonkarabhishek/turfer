import { postListingRequest } from "@/lib/listing/route";

// A turf's details sent from Ask TapTurf's owner answer (components/ask/ListingForm.tsx; lib/listing/route.ts has the
// rules, lib/listing/request.ts what a request is). Kept for TapTurf's team, who check it and add the turf by hand:
// nothing is listed by this. No sign-in is read and nothing about the sender is stored but what they typed. Never cached.

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return postListingRequest(req);
}
