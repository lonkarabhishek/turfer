/**
 * Who built the site, said once at the very bottom of every page (the site
 * owner, 6 Dec 2026: "at the very very bottom can we add,
 * studio.workwithabhi.online as the creator of this platform? No name only
 * like - this site was developed by"). No person's name: the studio's
 * address is the whole credit, and it is the link.
 * Pure, no imports (npm run test:matches).
 */
export const CREDIT_LEAD = "This site was developed by";
export const CREDIT_LABEL = "studio.workwithabhi.online";
export const CREDIT_HREF = "https://studio.workwithabhi.online";

/**
 * Phones have no footer (the bottom bar takes its place), so the line sits
 * under each page's own content there. Not on the screens that are a tool
 * in use or a private desk, where a line under the work would only be in
 * the way: the map, the admin, myTapturf, an auction's desk, team room (bid) and
 * big screen, and the sign-in.
 */
const NO_PHONE_CREDIT = [/^\/map(\/|$)/, /^\/admin(\/|$)/, /^\/my(\/|$)/, /^\/login(\/|$)/, /^\/auction\/[^/]+\/(manage|bid|screen)(\/|$)/];

export function creditOnPhone(path: string | null | undefined): boolean {
  if (!path) return true;
  return !NO_PHONE_CREDIT.some((re) => re.test(path));
}
