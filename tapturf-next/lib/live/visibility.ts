/**
 * Public or Private, for whoever starts a live match or a tournament (the
 * site owner, 30 Nov 2026: "give an option to the host to chose if they
 * want it to be public or private their match, tournament etc. by default
 * keep it public"). Public: on TapTurf's Live page (/live) for anyone to
 * find. Private: by its link only, on no list (a tournament is then not on
 * its turf's page either). Every word people read about the choice is here.
 * Pure, no imports (npm run test:live).
 *
 * Where the choice is kept: a tournament's own settings (settings.listed),
 * a live scorecard's row in private.live_listed
 * (supabase/migrations/20261203_live_page.sql). Anything started before the
 * Live page has no choice recorded and is not listed until its host picks
 * Public.
 */

/** What is started public unless its host says otherwise. */
export const LISTED_BY_DEFAULT = true;

export type VisibilityKind = "match" | "tournament" | "session";

export const VISIBILITY_COPY = {
  label: "Who can see it",
  public: "Public",
  private: "Private",
  /** Under the choice, Public picked. */
  publicLine: {
    match: "Anyone can find this match on TapTurf's Live page and follow the score.",
    tournament: "Anyone can find this tournament on TapTurf's Live page. With a TapTurf turf as its venue it shows on that turf's page too.",
    session: "Anyone can find this session on TapTurf's Live page and follow the score.",
  },
  /** Under the choice, Private picked. */
  privateLine: {
    match: "Only people you send the link to can see this match. It is on no list.",
    tournament: "Only people you send the link to can see this tournament. It is on no list, and not on its turf's page.",
    session: "Only people you send the link to can see this session. It is on no list.",
  },
  /** Started before the Live page: no choice yet. */
  unsetLine: {
    match: "This match was started before the Live page, so it is not listed there. Pick Public to list it.",
    tournament: "This tournament was started before the Live page, so it is not listed there. Pick Public to list it.",
    session: "This session was started before the Live page, so it is not listed there. Pick Public to list it.",
  },
  /** A scorecard that is a tournament's match goes by its tournament. */
  followsTournament: "A match that is part of a tournament follows the tournament's choice.",
  saving: "Saving…",
  saved: { public: "Now public. It shows on the Live page within a couple of minutes.", private: "Now private. It leaves the Live page within a couple of minutes." },
  failed: "Couldn't save that. Check your connection and try again.",
  /** The link has closed or was turned off: there is nothing left to list. */
  gone: "This link no longer shows a score, so there is nothing to list.",
} as const;

/** The Tournament Manager's "Go live" has no choice of its own: it says the default and where to change it. */
export const GO_LIVE_PUBLIC_NOTE = "It will be public on TapTurf's Live page. To keep it to people with the link, pick Private under Manage, Settings on its page.";

/** The line under the choice for what is picked now (undefined: never chosen). */
export function visibilityLine(kind: VisibilityKind, listed: boolean | undefined): string {
  if (listed === true) return VISIBILITY_COPY.publicLine[kind];
  if (listed === false) return VISIBILITY_COPY.privateLine[kind];
  return VISIBILITY_COPY.unsetLine[kind];
}

/** A stored or sent choice read back: only a real boolean is a choice. */
export function readListed(x: unknown): boolean | undefined {
  return x === true ? true : x === false ? false : undefined;
}
