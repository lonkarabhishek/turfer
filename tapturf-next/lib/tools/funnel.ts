import { FUNNEL_STEPS, type FunnelStep } from "./tossMatch";

// Relative imports only, so the tools' tests run this (lib/tools/funnel.test.ts).

/**
 * The admin's "After a toss" table (app/admin/tools/page.tsx;
 * 20261209_toss_funnel.sql): how many tosses finished, and after how many
 * of them each next step followed in the same browser tab within the hour.
 * This file is the parse of what the database answers and every word the
 * table says. Counts only; nothing in them is a person.
 */

export type FunnelCounts = Record<FunnelStep, number>;
export type FunnelDay = FunnelCounts & { day: string };
export type TossFunnel = { days: number; since: string; today: string; totals: FunnelCounts; daily: FunnelDay[] };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const counts = (v: unknown): FunnelCounts => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return Object.fromEntries(FUNNEL_STEPS.map((s) => [s, count(o[s])])) as FunnelCounts;
};

/** What admin_toss_funnel answers, or null for anything else. */
export function toTossFunnel(v: unknown): TossFunnel | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.since !== "string" || !DAY.test(o.since) || typeof o.today !== "string" || !DAY.test(o.today) || !Array.isArray(o.daily)) return null;
  return {
    days: count(o.days),
    since: o.since,
    today: o.today,
    totals: counts(o.totals),
    daily: o.daily.filter((d): d is Record<string, unknown> => !!d && typeof d === "object" && typeof (d as { day?: unknown }).day === "string" && DAY.test((d as { day: string }).day)).map((d) => ({ day: d.day as string, ...counts(d) })),
  };
}

/** A share is said only from this many tosses: under it a percentage is noise. */
export const RATE_MIN = 20;

export const FUNNEL_COPY = {
  heading: "After a toss",
  sub: "What people did after a finished Cricket Toss, in the same browser tab within the hour. Each step is counted once for a toss.",
  none: "No toss has been counted yet.",
  limits:
    "A step is tied to a toss only inside one browser tab, so someone who tosses in one tab and signs up in another, or comes back the next day, is not counted here. These are counts of tosses, not of people: nothing is kept that says who.",
  steps: {
    toss: "Tosses finished",
    share: "Result shared (WhatsApp or picture)",
    tool: "Opened another tool, or shuffled a batting order",
    scorer: "Opened the Live Cricket Scorer from the toss",
    match: "Started scoring a match",
    signup: "Made an account",
    game: "Hosted a game",
  } satisfies Record<FunnelStep, string>,
  cols: { step: "Step", n: "Tosses", share: "Of all tosses" },
} as const;

/** The order the table lists the steps in: the toss, then what followed it. */
export const FUNNEL_ORDER: FunnelStep[] = ["toss", "share", "tool", "scorer", "match", "signup", "game"];

export type FunnelRow = { step: FunnelStep; label: string; n: number; share: string | null };

/** "12%" of the tosses, one decimal under ten per cent ("0.4%"); null for the toss itself or too few tosses. */
export function shareOf(n: number, tosses: number): string | null {
  if (tosses < RATE_MIN) return null;
  const p = (n / tosses) * 100;
  return `${p >= 10 || p === 0 ? Math.round(p) : Math.round(p * 10) / 10}%`;
}

export const funnelRows = (c: FunnelCounts): FunnelRow[] => FUNNEL_ORDER.map((step) => ({ step, label: FUNNEL_COPY.steps[step], n: c[step], share: step === "toss" ? null : shareOf(c[step], c.toss) }));

/** "Last 30 days, 2 Nov to 1 Dec". */
export function windowLine(f: TossFunnel): string {
  const d = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));
  return `Last ${f.days} days, ${d(f.since)} to ${d(f.today)}`;
}
