/**
 * Who built the site, said once at the very bottom of the home page (the
 * site owner, 6 Dec 2026: "at the very very bottom can we add,
 * studio.workwithabhi.online as the creator of this platform? No name only
 * like - this site was developed by", and later that day: "dont need this
 * under all pages, only home page"). No person's name: the studio's address
 * is the whole credit, and it is the link.
 * Pure, no imports (npm run test:matches).
 */
export const CREDIT_LEAD = "This site was developed by";
export const CREDIT_LABEL = "studio.workwithabhi.online";
export const CREDIT_HREF = "https://studio.workwithabhi.online";

/**
 * Off for now (the site owner, 20 Dec 2026: "Bro for now also remove who made
 * the website", "From the bottom"): no page shows the credit. Set this back
 * to true to show it again on the home page, as below.
 */
export const CREDIT_SHOWN = false;

/**
 * The home page, where the credit goes when it is shown. The home is "/" in
 * the browser, and the server renders it under the address the proxy
 * rewrites it to (/c/<city>, /c/pick/<city>: proxy.ts), so both count: the
 * server's HTML and the browser's first render then agree.
 */
export function creditHome(path: string | null | undefined): boolean {
  if (!path) return false;
  return path === "/" || /^\/c\/[a-z0-9/-]+$/.test(path);
}

/** Whether this page shows the credit: only while CREDIT_SHOWN, only the home page. */
export function creditOnPage(path: string | null | undefined): boolean {
  return CREDIT_SHOWN && creditHome(path);
}
