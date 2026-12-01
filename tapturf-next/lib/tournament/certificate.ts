// Relative imports only (none), so the tournament tests run this (lib/tournament/certificate.test.ts).

/**
 * Tournament certificates (the site owner, 1 Dec 2026: "Downloadable
 * tournament certificates"): once a live tournament is over, anyone on its
 * page can download a certificate for a team, or for a player of it whose
 * name they type: "Champions" for the team that won, a certificate of
 * participation for every other. A tournament has no squads, so a player's
 * name is whatever was typed; the certificate carries the tournament's own
 * address so it can be looked up. Drawn on the phone
 * (components/tournament/drawCertificate.ts); nothing is sent to TapTurf.
 */

export type CertKind = "champions" | "participation";

export type CertInput = {
  code: string;
  tournament: string;
  /** The team it is for. */
  team: string;
  /** That team won the tournament. */
  champion: boolean;
  /** A player of that team, typed by whoever makes the certificate. */
  player?: string | null;
  /** "League + final". */
  format?: string | null;
  venue?: string | null;
  /** "12 to 14 Dec", or the day it finished. */
  when?: string | null;
  /** The organiser, only when the page itself names them. */
  organiser?: string | null;
};

export type Certificate = {
  kind: CertKind;
  /** "CHAMPIONS" / "CERTIFICATE OF PARTICIPATION". */
  heading: string;
  /** "This certificate is awarded to". */
  lead: string;
  /** The big name: the player when one was typed, else the team. */
  name: string;
  /** Under the name: "of Titans, winners of Nashik Winter Cup". */
  line: string;
  /** "League + final · Kings Turf, Nashik · 12 to 14 Dec". */
  detail: string;
  /** "Organised by Asha Rao", or null. */
  organiser: string | null;
  /** "tapturf.in/tournament/abcdefghijkl". */
  link: string;
  footer: string;
  fileName: string;
};

export const PLAYER_MAX = 40;

const oneLine = (s: string | null | undefined, max: number) => (s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

/** The certificate's words. Null without a team or a tournament to name. */
export function certificateOf(i: CertInput): Certificate | null {
  const tournament = oneLine(i.tournament, 80);
  const team = oneLine(i.team, 40);
  if (!tournament || !team || !/^[a-z0-9]{12}$/.test(i.code)) return null;
  const player = oneLine(i.player, PLAYER_MAX);
  const kind: CertKind = i.champion ? "champions" : "participation";
  const what = kind === "champions" ? `winners of ${tournament}` : `for taking part in ${tournament}`;
  const organiser = oneLine(i.organiser, 60);
  return {
    kind,
    heading: kind === "champions" ? "CHAMPIONS" : "CERTIFICATE OF PARTICIPATION",
    lead: "This certificate is awarded to",
    name: player || team,
    line: player ? `of ${team}, ${what}` : what,
    detail: [oneLine(i.format, 40), oneLine(i.venue, 60), oneLine(i.when, 40)].filter(Boolean).join(" · "),
    organiser: organiser ? `Organised by ${organiser}` : null,
    link: `tapturf.in/tournament/${i.code}`,
    footer: "Made on TapTurf",
    fileName: `certificate-${slug(player || team) || "tapturf"}${kind === "champions" ? "-champions" : ""}.png`,
  };
}

/**
 * Certificates are for a tournament that is over: every match has a
 * result, or the title is decided or shared.
 */
export const certificatesReady = (res: { played: number; total: number; champion: unknown }): boolean => res.champion != null || (res.total > 0 && res.played === res.total);

/** "14 Dec 2026", India's date, for a tournament that gave no dates of its own. */
export function finishedDay(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(d);
}

/**
 * The dates a certificate carries: the tournament's own range with its year ("12 to 14 Dec 2026") when it gave a
 * start and an end, else the day it finished. Never "From 12 Dec", which says nothing of when it ended.
 */
export function certWhen(starts: string | null, ends: string | null, range: string | null, updatedAt: string): string | null {
  const year = /^(\d{4})-\d{2}-\d{2}$/.exec(ends ?? "")?.[1];
  return starts && ends && range && year ? `${range} ${year}` : finishedDay(updatedAt);
}

export const CERT_COPY = {
  open: "Certificates",
  title: "Certificates",
  subtitle: "A certificate for a team, or for one of its players. It is made on your phone; nothing is uploaded.",
  team: "Team",
  player: "Player's name",
  playerHint: "Optional. Leave empty for the team's own certificate.",
  champions: "Champions",
  participation: "Participation",
  download: "Download",
  share: "Share",
  saved: "Saved the certificate to your downloads.",
  failed: "Couldn't make the certificate.",
} as const;
