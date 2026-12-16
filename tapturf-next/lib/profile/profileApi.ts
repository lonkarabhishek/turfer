import type { Career } from "../stats/career";
import type { MatchKind } from "../cricket/kind";
import type { Imported } from "../stats/imported";
import type { PublicPassport } from "./passport";
import type { FoundProfile, PublicProfile } from "./publicProfile";

/**
 * GET /api/profile/<username> (app/api/profile/[username]/route.ts): the
 * public profile page /u/<username> as JSON, for the TapTurf app, which
 * draws a profile itself (the site owner, 12 Dec 2026: "Make profile of
 * users visible on app itself please", then his yes to this route). It
 * answers exactly what the page renders and from the same four reads
 * (`readPublicProfile`, `loadPublicPassport`, `loadPublicCricket`,
 * `loadFounding`), so it can never say more than the page: the name,
 * photo, join month and tick, publicPassport (counts, medals, reviewed
 * turfs; never where or when they played, or who with), the cricket
 * totals and the self-declared CricHeroes numbers, and the founding
 * badge. Never an account id, phone or email. Only for a profile the page
 * shows ("Let others find and tag me" on): anything else is a 404, an old
 * username answers where it points now, a failed profile read is a 503
 * nobody keeps. Kept a minute by the CDN (`PROFILE_API_CACHE`), the page's
 * own revalidate, so a profile switched off leaves here as soon as it
 * leaves the page. noindex. Pure, relative imports only (npm run test:profile).
 */

export type ProfileApiBody =
  | {
      profile: PublicProfile;
      passport: PublicPassport | null;
      career: Career | null;
      /** The career for each type of cricket played (lib/stats/career.ts careersByKind), for the app's stats filter. */
      careerByKind?: { kind: MatchKind; career: Career }[];
      imported: Imported | null;
      founding: boolean;
    }
  | { movedTo: string }
  | { error: "not_found" | "unavailable" | "slow" };

export type ProfileApiDeps = {
  read: (username: string) => Promise<FoundProfile>;
  passport: (username: string) => Promise<PublicPassport | null>;
  cricket: (username: string) => Promise<{ career: Career | null; imported: Imported | null; careerByKind?: { kind: MatchKind; career: Career }[] }>;
  founding: (username: string) => Promise<boolean>;
};

export const PROFILE_API_CACHE = "public, s-maxage=60, stale-while-revalidate=60";
const ROBOTS = { "X-Robots-Tag": "noindex" } as const;
const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;

export type ProfileApiAnswer = { status: number; body: ProfileApiBody; headers: Record<string, string> };

export async function profileApiAnswer(raw: string, deps: ProfileApiDeps): Promise<ProfileApiAnswer> {
  const kept = { "Cache-Control": PROFILE_API_CACHE, ...ROBOTS };
  const notFound: ProfileApiAnswer = { status: 404, body: { error: "not_found" }, headers: kept };
  let name = raw;
  try {
    name = decodeURIComponent(raw);
  } catch {
    return notFound;
  }
  if (!USERNAME_RE.test(name)) return notFound;
  let found: FoundProfile;
  try {
    found = await deps.read(name);
  } catch {
    return { status: 503, body: { error: "unavailable" }, headers: { "Cache-Control": "no-store", ...ROBOTS } };
  }
  if (!found) return notFound;
  if ("movedTo" in found) return { status: 200, body: { movedTo: found.movedTo }, headers: kept };
  const { u, name: shown, photo, since, verified } = found.profile;
  // Each of these is the page's own read and never throws (a failed one is null, as on the page); the catches are belt and braces.
  const [passport, cricket, founding] = await Promise.all([
    deps.passport(u).catch(() => null),
    deps.cricket(u).catch(() => ({ career: null, imported: null, careerByKind: undefined })),
    deps.founding(u).catch(() => false),
  ]);
  return {
    status: 200,
    body: { profile: { u, name: shown, photo, since, verified }, passport, career: cricket.career, ...(cricket.careerByKind ? { careerByKind: cricket.careerByKind } : {}), imported: cricket.imported, founding: founding === true },
    headers: kept,
  };
}
