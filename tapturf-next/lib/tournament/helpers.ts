import type { OpName, TournamentError } from "./types";

/**
 * A tournament's managers and scorers (the site owner, 7 Dec 2026: "Can we
 * add a feature where we can add people to manage a tournament? ... i am
 * playing the tournament i am hosting ... So scorer wont be me since i am a
 * player. So i should be able to assign the umpires we are hiring to do
 * that for us"). The organiser adds other TapTurf players by their public
 * username, each as one of two roles:
 *   manager  everything the organiser can change, except taking the
 *            tournament down and choosing who helps;
 *   scorer   a match's result and its live scorecard, nothing else.
 * The person's own phone then gets a secret of its own (they open the
 * tournament signed in), so taking them off ends it at once. The database
 * decides every time (20261225_tournament_helpers.sql,
 * private.tournament_helper_may); this file is the same rule for what the
 * page offers, the answers read whole, and every word people read. Pure,
 * relative imports only (npm run test:tournament).
 */

export type HelperRole = "manager" | "scorer";
/** Who a phone that holds a secret of a tournament is to it: its organiser, or a helper the organiser added. */
export type Role = "host" | HelperRole;

/** Helpers a tournament can have at a time (the migration's own number). */
export const HELPERS_MAX = 8;

export const isHelperRole = (x: unknown): x is HelperRole => x === "manager" || x === "scorer";
export const toRole = (x: unknown): Role => (isHelperRole(x) ? x : "host");

/** The changes a scorer may make: a result (entered, corrected or cleared) and a match's live scorecard. */
export const SCORER_OPS: readonly OpName[] = ["result", "live_link", "live_unlink"];

/** Whether that role may make that change: the same list as private.tournament_helper_may. */
export function mayDo(role: Role, op: OpName): boolean {
  if (role === "host") return true;
  if (role === "manager") return op !== "remove";
  return SCORER_OPS.includes(op);
}

/** What the page offers a phone, by its role (null: it holds no secret). */
export function powers(role: Role | null): { score: boolean; manage: boolean; host: boolean } {
  return { score: role !== null, manage: role === "host" || role === "manager", host: role === "host" };
}

/** One helper as the organiser's list has them: a number in this tournament, never an account. */
export type Helper = {
  n: number;
  role: HelperRole;
  /** Null for an account that is gone: still listed, so it can be taken off. */
  name: string | null;
  /** Their username and photo, only while their profile is public. */
  username: string | null;
  photo: string | null;
  /** A phone of theirs has taken its access. */
  on: boolean;
};

export type HelpersList = { list: Helper[]; max: number };

/** The database's list, read whole: a row that is not well formed is left out. */
export function toHelpers(data: unknown): HelpersList {
  const d = (data && typeof data === "object" ? data : {}) as { list?: unknown; max?: unknown };
  const raw = Array.isArray(d.list) ? (d.list as unknown[]) : [];
  const list: Helper[] = [];
  for (const x of raw) {
    const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    if (typeof r.n !== "number" || !Number.isInteger(r.n) || r.n < 1 || r.n > 40 || !isHelperRole(r.role)) continue;
    const name = typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 60) : null;
    list.push({
      n: r.n,
      role: r.role,
      name,
      username: typeof r.u === "string" && /^[a-z0-9_]{3,20}$/.test(r.u) ? r.u : null,
      photo: typeof r.photo === "string" && /^https:\/\//.test(r.photo) && r.photo.length <= 500 ? r.photo : null,
      on: r.on === true,
    });
  }
  const max = typeof d.max === "number" && Number.isInteger(d.max) && d.max > 0 ? d.max : HELPERS_MAX;
  return { list: list.slice(0, 40), max };
}

/** What a helpers call can answer besides a tournament's own errors. */
export type HelperError = TournamentError | "none" | "self";

const HELPER_ERRORS: readonly string[] = ["forbidden", "gone", "limit", "bad", "unavailable", "none", "self"];
export const asHelperError = (r: unknown): HelperError => (typeof r === "string" && HELPER_ERRORS.includes(r) ? (r as HelperError) : "unavailable");

export const HELPER_COPY = {
  row: "Managers and scorers",
  rowSub: (n: number) => (n === 0 ? "Let someone else score or run it with you" : n === 1 ? "1 person helps" : `${n} people help`),
  rowSubUnknown: "Let someone else score or run it with you",
  title: "Managers and scorers",
  subtitle: "People who help you run it",
  intro: "Add TapTurf players who help you run it. A scorer can score matches and enter results. A manager can also change matches, teams and settings. Only you can take the tournament down or choose who helps.",
  empty: "Nobody yet. Add your umpire as a scorer, or a co-organiser as a manager.",
  find: "Find them on TapTurf",
  findHint: "They need a TapTurf account with a public profile. Search by name or @username.",
  roleLabel: "They can",
  roles: {
    scorer: { name: "Scorer", line: "Score matches and enter results" },
    manager: { name: "Manager", line: "Also change matches, teams and settings" },
  } as Record<HelperRole, { name: string; line: string }>,
  add: (role: HelperRole) => (role === "scorer" ? "Add as a scorer" : "Add as a manager"),
  added: (name: string, role: HelperRole) => `${name} is a ${role} now. They are told in the app: when they open the tournament signed in, their phone can ${role === "scorer" ? "score" : "manage"} it.`,
  on: "Using it on their phone",
  waiting: "Hasn't opened it yet",
  gone: "An account that is gone",
  remove: "Take off",
  removeAsk: (name: string) => `Take ${name} off? Their phone can change nothing from now.`,
  removed: (name: string) => `${name} was taken off.`,
  makeRole: (role: HelperRole) => (role === "scorer" ? "Make a scorer" : "Make a manager"),
  roleNow: (name: string, role: HelperRole) => `${name} is a ${role} now.`,
  signIn: "Sign in to find people on TapTurf.",
  full: (max: number) => `A tournament can have ${max} helpers at a time. Take someone off to add another.`,
  notOn: "Adding helpers isn't available yet.",
  // What the helper's own page says.
  phoneNow: (role: HelperRole) => (role === "scorer" ? "This phone can score this tournament's matches now." : "This phone can manage the tournament now."),
  youAre: (role: HelperRole) => (role === "scorer" ? "You are a scorer of this tournament: you can score its matches and enter results." : "You are a manager of this tournament: you can change everything except taking it down."),
  ended: "You no longer help run this tournament, so this phone can't change it.",
  notAdded: "This tournament isn't kept with your account, and you haven't been added to it.",
  ask: "Added as a scorer or a manager?",
  askLink: "Get access on this phone",
  askSignIn: "Sign in to get access on this phone",
} as const;

/** What an error says on the organiser's sheet. */
export function helperErrorText(e: HelperError | string | undefined, max = HELPERS_MAX): string {
  switch (e) {
    case "none":
      return "No public TapTurf profile by that name. Ask them to sign in to TapTurf and check their username in Profile.";
    case "self":
      return "That is your own account: you already run it.";
    case "limit":
      return HELPER_COPY.full(max);
    case "forbidden":
      return "Only the organiser can choose who helps.";
    case "gone":
      return "This tournament has been taken down.";
    case "slow":
      return "One moment, then try again.";
    case "bad":
      return "Something in that wasn't right. Try again.";
    default:
      return "Couldn't reach TapTurf. Check your connection and try again.";
  }
}

/** "You score its matches" / "You help manage it": the Me tab's line for a tournament someone helps with. */
export const helpingLine = (role: HelperRole): string => (role === "scorer" ? "You score its matches" : "You help manage it");

/** A helper's display name on the organiser's list. */
export const helperName = (h: Pick<Helper, "name" | "username">): string => h.name ?? (h.username ? `@${h.username}` : HELPER_COPY.gone);
