/**
 * The notice on a turf page whose owner has not claimed it (the site owner, 20 Dec 2026: "across turf pages which are
 * not claimed, mention that the data here is used which was available on public. If the turf is not claimed, we
 * aren't responsible for things. If you want to report, report the turf"), and the report that goes with it: an email
 * to the team with the turf filled in, the phone app's own way (src/components/unclaimed-turf.tsx there, same words).
 * Shown by components/turf/UnclaimedNotice.tsx; the privacy page says the same under #turf-listings. Pure, no imports
 * that run: npm run test:turf checks the words and the links.
 */

export const UNCLAIMED_TEAM = "info@tapturf.in";

export const UNCLAIMED_NOTICE = {
  title: "About this listing",
  body: "These details come from public sources, like Google Maps. The owner hasn't claimed this page yet, so TapTurf can't check them and isn't responsible for them. Confirm with the turf before you go.",
  report: "Report this turf",
  mailNote: "Each opens an email to the TapTurf team with this turf filled in. We read every one.",
  wrong: "Something here is wrong",
  wrongBody: "The name, place, prices, number or sports are not right, or it has closed.",
  remove: "I own it: take it off TapTurf",
  removeBody: "Tell us it is yours and we take the listing off.",
  claim: "I own it: claim this page",
  claimBody: "Add your own photos, prices, hours and number.",
} as const;

export type UnclaimedTurf = { id: string; name: string; area?: string | null; city?: string | null; url: string };

/** The email a report opens: the team's address, a subject that says which kind, and the turf filled in. */
export function unclaimedReportMail(kind: "wrong" | "remove", t: UnclaimedTurf): string {
  const where = [t.area, t.city].filter(Boolean).join(", ");
  const head = `Turf: ${t.name}${where ? ` (${where})` : ""}\nPage: ${t.url}\nTapTurf id: ${t.id}\n\n`;
  const subject = kind === "wrong" ? `Listing problem: ${t.name}` : `Remove listing: ${t.name}`;
  const body = kind === "wrong" ? `${head}What is wrong:\n` : `${head}I own or run this turf and want its listing taken off TapTurf.\nMy name and role:\n`;
  return `mailto:${UNCLAIMED_TEAM}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** myTapturf's claim flow for this turf, with "I own or manage it" already said. */
export const unclaimedClaimHref = (id: string) => `/my?claim=${encodeURIComponent(id)}&owner=1`;
