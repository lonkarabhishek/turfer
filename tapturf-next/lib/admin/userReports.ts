// The admin's "Reported players" (the site owner, 15 Dec 2026, before the App Store review: "Do all three", of a
// reports page so reports are acted on within 24 hours; public.admin_user_reports in 20270112_user_blocks.sql).
// Pure: the parse of the database's answer and every word the fold says. The reporter is never in the answer.

export const REPORTS_FOLD_ID = "reported-players";
export const REPORTS_FOLD_TITLE = "Reported players";
export const REPORTS_FOLD_LINE =
  "Players reported from the app: look at each within 24 hours, then act";

export type ReportReason = "abuse" | "spam" | "fake" | "unsafe" | "other";
export type ReportContext = "profile" | "request" | "game" | "tag" | "other";
export type ReportStatus = "new" | "seen" | "acted";

export type ReportRow = {
  id: string;
  reported: string;
  name: string;
  username: string | null;
  reason: ReportReason;
  note: string | null;
  context: ReportContext | null;
  status: ReportStatus;
  at: number;
  /** Reports about this player in all. */
  times: number;
};

export type ReportsError = "forbidden" | "not_set_up" | "unavailable";
/** suspended: the accounts suspended now; null before 20270118_user_reports_act.sql, when the page offers no buttons. */
export type ReportsAnswer =
  | { ok: true; rows: ReportRow[]; suspended: string[] | null }
  | { ok: false; error: ReportsError };
export type ReportAct =
  | { id: string; status: ReportStatus }
  | {
      user: string;
      suspend: boolean;
      note: string | null;
      report: string | null;
    };
export type ReportActAnswer =
  | { ok: true }
  | { ok: false; error: ReportsError | "bad" | "gone" | "self" | "missing" };

/** POST /api/admin/user-reports: mark one report, or suspend or lift one account. */
export function parseAct(v: unknown): ReportAct | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (
    typeof o.id === "string" &&
    UUID.test(o.id) &&
    typeof o.status === "string" &&
    STATUSES.includes(o.status) &&
    Object.keys(o).length === 2
  ) {
    return { id: o.id.toLowerCase(), status: o.status as ReportStatus };
  }
  if (
    typeof o.user === "string" &&
    UUID.test(o.user) &&
    typeof o.suspend === "boolean"
  ) {
    const note =
      o.note === undefined || o.note === null
        ? null
        : typeof o.note === "string" && o.note.trim().length <= 300
          ? o.note.trim() || null
          : undefined;
    const report =
      o.report === undefined || o.report === null
        ? null
        : typeof o.report === "string" && UUID.test(o.report)
          ? o.report.toLowerCase()
          : undefined;
    if (note === undefined || report === undefined) return null;
    return { user: o.user.toLowerCase(), suspend: o.suspend, note, report };
  }
  return null;
}

export function toSuspended(data: unknown): string[] | null {
  if (!Array.isArray(data)) return null;
  return data
    .map((x) =>
      x &&
      typeof x === "object" &&
      typeof (x as { id?: unknown }).id === "string"
        ? (x as { id: string }).id.toLowerCase()
        : null,
    )
    .filter((x): x is string => !!x && UUID.test(x));
}

export const REASON_WORDS: Record<ReportReason, string> = {
  abuse: "Abuse or harassment",
  spam: "Spam",
  fake: "Fake account",
  unsafe: "Unsafe or threatening",
  other: "Something else",
};
const CONTEXT_WORDS: Record<ReportContext, string> = {
  profile: "from their profile",
  request: "from a join request",
  game: "from a game page",
  tag: "from a tag",
  other: "",
};
export const STATUS_WORDS: Record<ReportStatus, string> = {
  new: "New",
  seen: "Seen",
  acted: "Acted on",
};

export const REPORTS_COPY = {
  intro:
    "Players reported in the app, newest first. TapTurf's terms promise action within 24 hours. The reporter is never shown. A report blocks nobody by itself; the reporter may also have blocked them.",
  act: "How to act: open the profile and the place it was reported from. A review goes in Reported reviews below, a live score can be hidden in Live links. Suspend hides the player's profile and stops new games, join requests, tags and reviews from them; it can be lifted. It signs nobody out.",
  actNoSuspend:
    "How to act: open the profile and the place it was reported from. A review goes in Reported reviews below, a live score can be hidden in Live links. Suspending an account and marking reports come with the next database update.",
  suspendAsk:
    "Suspend this player? Their profile is hidden and they can't post games, join requests, tags or reviews until you lift it. They are told in the app.",
  failed2: "That didn't go through. Try again.",
  empty: "No reports. Good.",
  failed: "Could not read the reports.",
  notSetUp: "Reports aren't available yet.",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME = /^[a-z0-9_]{3,20}$/;
const REASONS: readonly string[] = ["abuse", "spam", "fake", "unsafe", "other"];
const CONTEXTS: readonly string[] = [
  "profile",
  "request",
  "game",
  "tag",
  "other",
];
const STATUSES: readonly string[] = ["new", "seen", "acted"];

const text = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

export function toReport(v: unknown): ReportRow | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (
    typeof o.id !== "string" ||
    !UUID.test(o.id) ||
    typeof o.reported !== "string" ||
    !UUID.test(o.reported)
  )
    return null;
  if (typeof o.reason !== "string" || !REASONS.includes(o.reason)) return null;
  const at = typeof o.at === "string" ? Date.parse(o.at) : NaN;
  if (!Number.isFinite(at)) return null;
  const u = typeof o.u === "string" && USERNAME.test(o.u) ? o.u : null;
  const context =
    typeof o.context === "string" && CONTEXTS.includes(o.context)
      ? (o.context as ReportContext)
      : null;
  const status =
    typeof o.status === "string" && STATUSES.includes(o.status)
      ? (o.status as ReportStatus)
      : "new";
  const times =
    typeof o.times === "number" && Number.isFinite(o.times) && o.times >= 1
      ? Math.floor(o.times)
      : 1;
  return {
    id: o.id,
    reported: o.reported.toLowerCase(),
    name: text(o.name, 80) ?? "A player",
    username: u,
    reason: o.reason as ReportReason,
    note: text(o.note, 300),
    context,
    status,
    at,
    times,
  };
}

export function toReports(data: unknown): ReportRow[] | null {
  if (!Array.isArray(data)) return null;
  return data.map(toReport).filter((r): r is ReportRow => r !== null);
}

/** "Abuse or harassment · from a join request · reported 3 times". */
export function reportLine(r: ReportRow): string {
  return [
    REASON_WORDS[r.reason],
    r.context ? CONTEXT_WORDS[r.context] : "",
    r.times > 1 ? `reported ${r.times} times` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** How long ago, and whether the 24 hours are up. */
export function ageWords(
  at: number,
  now: number,
): { words: string; late: boolean } {
  const h = Math.max(0, (now - at) / 3_600_000);
  const words =
    h < 1
      ? `${Math.max(1, Math.round(h * 60))} min ago`
      : h < 48
        ? `${Math.floor(h)} h ago`
        : `${Math.floor(h / 24)} days ago`;
  return { words, late: h >= 24 };
}

/** The fold's line once read: how many are new, and how many of those are past 24 hours. */
export function reportsFoldLine(
  rows: ReportRow[],
  now: number,
): { line: string; waiting: number } {
  const fresh = rows.filter((r) => r.status === "new");
  const late = fresh.filter((r) => ageWords(r.at, now).late).length;
  if (!rows.length) return { line: "No reports", waiting: 0 };
  if (!fresh.length)
    return {
      line: `${rows.length} report${rows.length === 1 ? "" : "s"}, none new`,
      waiting: 0,
    };
  return {
    line: `${fresh.length} new${late ? `, ${late} past 24 hours` : ""}`,
    waiting: fresh.length,
  };
}

export function reportsErrorWords(e: ReportsError): string {
  return e === "not_set_up"
    ? REPORTS_COPY.notSetUp
    : e === "forbidden"
      ? "Only the site owner can see this."
      : REPORTS_COPY.failed;
}
