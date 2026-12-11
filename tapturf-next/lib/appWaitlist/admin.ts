/**
 * The admin's "App waitlist" section (the site owner only): what the
 * database's totals and rows mean, every word the section says, the CSV,
 * and what a settings or send request may carry. Pure and relative
 * imports only (npm run test:app). The reads are
 * public.admin_app_waitlist and public.admin_app_waitlist_rows
 * (20270108_app_waitlist.sql), which check the site owner again.
 */

export const APP_FOLD_ID = "app-waitlist";
export const APP_FOLD_TITLE = "App waitlist";
export const APP_FOLD_LINE = "Who wants the TapTurf app: sign-ups, where they came from, and the launch emails";
export const APP_ADMIN_COPY = {
  intro: "Everyone who joined the app's waitlist at /app. Nothing here emails anyone until you press Send for a platform that has its store link.",
  notSetUp: "The app waitlist isn't set up yet (its database file has not been applied).",
  unavailable: "Couldn't read the waitlist just now. Try again in a minute.",
  forbidden: "Only the site owner can see this.",
  sendWord: "SEND",
} as const;

export type Platform = "ios" | "android";
export type Kn = { k: string; n: number };
export type Sends = { wants: number; waiting: number; claimed: number; sent: number; failed: number; skipped: number; last: string | null };
export type Funnel = Record<string, number>;
export type Settings = { announce: boolean; counterMin: number; foundingUntil: string | null; sendDailyMax: number; iosUrl: string | null; androidUrl: string | null };
export type Totals = {
  total: number;
  today: number;
  d7: number;
  d30: number;
  accounts: number;
  guests: number;
  stopped: number;
  founding: number;
  referred: number;
  platforms: { ios: number; android: number; both: number };
  days: { day: string; n: number; accounts: number }[];
  sources: Kn[];
  placements: Kn[];
  utm: { source: string | null; medium: string | null; campaign: string | null; n: number }[];
  referrers: { code: string; name: string | null; n: number }[];
  funnel: { d7: Funnel; d30: Funnel; all: Funnel };
  sends: Record<Platform, Sends>;
  sentToday: number;
  settings: Settings;
};

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
const str = (x: unknown, max = 300): string | null => (typeof x === "string" && x.length > 0 && x.length <= max ? x : null);
const list = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.map(obj).filter((o): o is Record<string, unknown> => o !== null) : []);
const kn = (x: unknown): Kn[] => list(x).map((o) => ({ k: str(o.k, 60) ?? "unknown", n: num(o.n) }));
const funnel = (x: unknown): Funnel => {
  const o = obj(x) ?? {};
  const out: Funnel = {};
  for (const [k, v] of Object.entries(o)) if (/^[a-z_]{1,20}$/.test(k)) out[k] = num(v);
  return out;
};
const sends = (x: unknown): Sends => {
  const o = obj(x) ?? {};
  return { wants: num(o.wants), waiting: num(o.waiting), claimed: num(o.claimed), sent: num(o.sent), failed: num(o.failed), skipped: num(o.skipped), last: str(o.last, 40) };
};

/** What public.admin_app_waitlist answered, read without trusting it. null: not an answer. */
export function toTotals(data: unknown): Totals | null {
  const d = obj(data);
  if (!d || typeof d.total !== "number") return null;
  const p = obj(d.platforms) ?? {};
  const f = obj(d.funnel) ?? {};
  const s = obj(d.sends) ?? {};
  const set = obj(d.settings) ?? {};
  return {
    total: num(d.total),
    today: num(d.today),
    d7: num(d.d7),
    d30: num(d.d30),
    accounts: num(d.accounts),
    guests: num(d.guests),
    stopped: num(d.stopped),
    founding: num(d.founding),
    referred: num(d.referred),
    platforms: { ios: num(p.ios), android: num(p.android), both: num(p.both) },
    days: list(d.days).map((o) => ({ day: str(o.day, 10) ?? "", n: num(o.n), accounts: num(o.accounts) })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.day)),
    sources: kn(d.sources),
    placements: kn(d.placements),
    utm: list(d.utm).map((o) => ({ source: str(o.source, 40), medium: str(o.medium, 40), campaign: str(o.campaign, 40), n: num(o.n) })),
    referrers: list(d.referrers).map((o) => ({ code: str(o.code, 10) ?? "", name: str(o.name, 80), n: num(o.n) })),
    funnel: { d7: funnel(f.d7), d30: funnel(f.d30), all: funnel(f.all) },
    sends: { ios: sends(s.ios), android: sends(s.android) },
    sentToday: num(d.sent_today),
    settings: {
      announce: set.announce === true,
      counterMin: num(set.counter_min) || 100,
      foundingUntil: str(set.founding_until, 40),
      sendDailyMax: typeof set.send_daily_max === "number" ? num(set.send_daily_max) : 60,
      iosUrl: str(set.ios_url, 200),
      androidUrl: str(set.android_url, 200),
    },
  };
}

export type Row = {
  id: string;
  at: string;
  name: string | null;
  email: string | null;
  /** The address is one the account typed for its launch email (not checked by a code or a link). */
  typed: boolean;
  username: string | null;
  account: boolean;
  platform: string;
  code: string;
  via: string | null;
  source: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  ref: string | null;
  referred: number;
  founding: boolean;
  stopped: boolean;
  ios: string | null;
  android: string | null;
};
export type RowList = { total: number; rows: Row[] };

export function toRows(data: unknown): RowList | null {
  const d = obj(data);
  if (!d || !Array.isArray(d.rows)) return null;
  return {
    total: num(d.total),
    rows: list(d.rows)
      .map((o) => ({
        id: str(o.id, 40) ?? "",
        at: str(o.at, 40) ?? "",
        name: str(o.name, 80),
        email: str(o.email, 254),
        typed: o.typed === true,
        username: str(o.username, 40),
        account: o.account === true,
        platform: str(o.platform, 10) ?? "",
        code: str(o.code, 10) ?? "",
        via: str(o.via, 24),
        source: str(o.source, 40),
        utmSource: str(o.utm_source, 40),
        utmMedium: str(o.utm_medium, 40),
        utmCampaign: str(o.utm_campaign, 40),
        ref: str(o.ref, 10),
        referred: num(o.referred),
        founding: o.founding === true,
        stopped: o.stopped === true,
        ios: str(o.ios, 10),
        android: str(o.android, 10),
      }))
      .filter((r) => r.id && r.at),
  };
}

// ---------------------------------------------------------------------------
// Words

export const PLATFORM_LABEL: Record<string, string> = { ios: "iPhone", android: "Android", both: "Both" };
export const SOURCE_LABEL: Record<string, string> = { google: "Google", search_other: "Other search", ai: "AI chat", whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", x: "X", other_site: "Another site", app: "Another app", direct: "Direct", unknown: "Not known" };
export const PLACE_LABEL: Record<string, string> = { page: "The page itself", top: "Top bar, other pages", home: "Top bar, home page", nav: "Header link", menu: "Menu", footer: "Footer", auction: "Top bar, auction pages", toss: "Top bar, toss", scorecard: "Top bar, scorecards", tournament: "Top bar, tournament page", profile: "Top bar, profile", notice: "App launch notice" };
export const STEP_LABEL: Record<string, string> = { view: "Opened the page", cta: "Tapped Get early access", start: "Started the form", share: "Shared on WhatsApp", copy: "Copied their link", announce_click: "Tapped the announcement", announce_close: "Closed the announcement" };
export const SEND_LABEL: Record<string, string> = { claimed: "Sending", sent: "Sent", failed: "Failed", skipped: "No address to use" };

export const foldLine = (t: Totals): string => (t.total === 0 ? "Nobody has joined yet" : `${t.total} on the list${t.today ? ` · ${t.today} today` : ""}`);

/** Joins out of page views, said only from 20 views: under that a share says nothing. */
export const RATE_MIN_VIEWS = 20;
export function conversion(joined: number, views: number): string | null {
  if (views < RATE_MIN_VIEWS) return null;
  const pct = (joined / views) * 100;
  return `${pct >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10}%`;
}

const IST_MS = 5.5 * 60 * 60_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "11 Dec, 4:05 pm" in India, from an ISO time. */
export function whenWords(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + IST_MS);
  const h = d.getUTCHours();
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
/** "11 Dec" from a day. */
export const dayWords = (day: string): string => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1] ?? ""}`;

// ---------------------------------------------------------------------------
// CSV

export const CSV_HEADER = ["joined_at_ist", "name", "email", "username", "has_account", "platform", "founding_player", "referral_code", "referred_by", "referred_count", "placement", "source", "utm_source", "utm_medium", "utm_campaign", "stopped_emails", "ios_email", "android_email", "email_typed_by_account"] as const;

/** One cell: quoted when it must be, and never read as a formula by a spreadsheet (a leading = + - @ gets a quote mark first). */
export function csvCell(x: unknown): string {
  let s = x === null || x === undefined ? "" : String(x);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvOf(rows: Row[]): string {
  const lines = [CSV_HEADER.join(",")];
  for (const r of rows) {
    lines.push(
      [whenWords(r.at), r.name, r.email, r.username, r.account ? "yes" : "no", r.platform, r.founding ? "yes" : "no", r.code, r.ref, r.referred, r.via, r.source, r.utmSource, r.utmMedium, r.utmCampaign, r.stopped ? "yes" : "no", r.ios, r.android, r.typed ? "yes" : "no"]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------------------
// What the admin may send

export type SetBody = { name: "announce" | "counter_min" | "founding_until" | "send_daily_max" | "ios_url" | "android_url"; value: boolean | number | string | null };

/** A settings request in the shapes the database takes (it checks them again). */
export function parseSetBody(raw: unknown): SetBody | null {
  const b = obj(raw);
  if (!b) return null;
  const v = b.value;
  switch (b.name) {
    case "announce":
      return typeof v === "boolean" ? { name: "announce", value: v } : null;
    case "counter_min":
      return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 9_999_999 ? { name: "counter_min", value: v } : null;
    case "send_daily_max":
      return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 90 ? { name: "send_daily_max", value: v } : null;
    case "founding_until":
      return v === null || (typeof v === "string" && Number.isFinite(Date.parse(v))) ? { name: "founding_until", value: v === null ? null : new Date(Date.parse(v)).toISOString() } : null;
    case "ios_url":
      return v === null || (typeof v === "string" && /^https:\/\/apps\.apple\.com\/[a-zA-Z0-9/._?=&%-]+$/.test(v) && v.length <= 200) ? { name: "ios_url", value: v } : null;
    case "android_url":
      return v === null || (typeof v === "string" && /^https:\/\/play\.google\.com\/store\/apps\/details\?id=[a-zA-Z0-9._]+$/.test(v) && v.length <= 200) ? { name: "android_url", value: v } : null;
    default:
      return null;
  }
}

export type SendBody = { platform: Platform; retry: boolean };
/** A send request: the platform, and the word typed to confirm it. */
export function parseSendBody(raw: unknown): SendBody | null {
  const b = obj(raw);
  if (!b || (b.platform !== "ios" && b.platform !== "android") || b.confirm !== APP_ADMIN_COPY.sendWord) return null;
  return { platform: b.platform, retry: b.retry === true };
}

export type AdminError = "forbidden" | "not_set_up" | "unavailable" | "bad" | "no_mail" | "no_url";
export type TotalsAnswer = { ok: true; totals: Totals } | { ok: false; error: AdminError };
export type RowsAnswer = { ok: true; list: RowList } | { ok: false; error: AdminError };
export type SetAnswer = { ok: true } | { ok: false; error: AdminError };
export type SendAnswer = { ok: true; sent: number; failed: number; capped: boolean } | { ok: false; error: AdminError };

export const errorWords = (e: AdminError): string =>
  e === "forbidden" ? APP_ADMIN_COPY.forbidden
    : e === "not_set_up" ? APP_ADMIN_COPY.notSetUp
      : e === "no_mail" ? "This deployment doesn't send email (only production does, with its key set). Nothing was sent or marked."
        : e === "no_url" ? "Save that platform's store link first. Nothing was sent."
          : e === "bad" ? "That isn't a value this setting takes."
            : APP_ADMIN_COPY.unavailable;
