"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Loader2, Minus, Plus, RotateCcw, Sparkles, Trash2, Trophy } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { useAuth } from "@/components/auth/AuthProvider";
import { LogoPicker } from "@/components/logo/LogoPicker";
import { myTournaments } from "@/components/tournament/api";
import { money, nextBid, settingsWhy, stepsFor, teamMoney } from "@/lib/auction/rules";
import { MAX_SQUAD, MAX_STEPS, MAX_TIMER, MIN_TIMER, NAME_MAX, type AutoNext, type Mode, type Settings, type Unit } from "@/lib/auction/types";
import { AT_MAX_DAY, AT_MIN_DAY, atLabel, atOf, atParts, atState, readAt } from "@/lib/auction/when";
import { LOGO_COPY } from "@/lib/logo/logo";
import { errorText } from "../api";
import { useToday } from "../ui";
import type { DeskCtx } from "./types";

/**
 * The desk's Settings tab: the auction's name and rules as one form, saved
 * whole (the server takes the settings whole and checks them again), and
 * under it the three ways an auction ends: finished, opened again, taken
 * down. What is typed stays as typed until Save; a draft survives a look
 * at another tab (kept in this page's memory only, never in storage).
 * AmountField and ConfirmSheet here are the Teams tab's too.
 */

export const INPUT = "w-full h-12 px-3 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-400 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white disabled:opacity-60";
export const LABEL = "mb-1.5 block text-[13px] font-semibold text-primary-800";
/** A date or time field: its value on the left and never wider than its column (iOS draws these to their own width otherwise). */
export const DATE_INPUT = "block min-w-0 max-w-full appearance-none [&::-webkit-date-and-time-value]:text-left";

/** Digits as typed, or NaN: an amount is a whole number. */
export const amountOf = (s: string): number => (/^\d{1,12}$/.test(s) ? Number(s) : NaN);
const digits = (s: string, max: number) =>
  s
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, max);

/** An amount typed as plain digits, with what it comes to in the auction's unit beside it (or under it, `compact`). */
export function AmountField({ id, label, value, onChange, unit, hint, compact = false, invalid = false }: { id: string; label: string; value: string; onChange: (v: string) => void; unit: Unit; hint?: ReactNode; compact?: boolean; invalid?: boolean }) {
  const n = amountOf(value);
  const said = Number.isNaN(n) ? "" : money(n, unit);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <input id={id} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={value} onChange={(e) => onChange(digits(e.target.value, 11))} aria-invalid={invalid || undefined} aria-describedby={`${id}-as`} className={`${INPUT} tabular-nums ${compact ? "" : "pr-[7.25rem]"} ${invalid ? "border-red-400" : ""}`} />
        {!compact && (
          <span id={`${id}-as`} className="pointer-events-none absolute inset-y-0 right-3 flex max-w-[6.5rem] items-center truncate text-[13px] font-semibold text-primary-500">
            {said}
          </span>
        )}
      </div>
      {compact && (
        <p id={`${id}-as`} className="mt-1 min-h-[1rem] truncate text-[12px] font-medium text-primary-500">
          {said}
        </p>
      )}
      {hint && <p className="mt-1.5 text-[12px] leading-snug text-primary-500">{hint}</p>}
    </div>
  );
}

/** "Are you sure?" in the house sheet. */
export function ConfirmSheet({ title, children, action, danger = false, busy, onConfirm, onClose }: { title: string; children: ReactNode; action: string; danger?: boolean; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet labelledBy="desk-confirm-title" describedBy="desk-confirm-body" onClose={onClose} locked={busy}>
      <h2 id="desk-confirm-title" className="text-[20px] font-bold leading-tight text-primary-900">
        {title}
      </h2>
      <div id="desk-confirm-body" className="mt-2 space-y-2 text-[15px] leading-relaxed text-primary-600">
        {children}
      </div>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={busy} className="min-h-[48px] rounded-full border border-primary-200 px-6 text-[15px] font-semibold text-primary-900 hover:border-primary-400 disabled:opacity-50">
          Cancel
        </button>
        <button type="button" onClick={onConfirm} disabled={busy} className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold text-white disabled:opacity-60 ${danger ? "bg-red-600 hover:bg-red-700" : "bg-primary-600 hover:bg-primary-700"}`}>
          {busy && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}
          {action}
        </button>
      </div>
    </Sheet>
  );
}

type StepDraft = { upTo: string; by: string };
type Draft = {
  name: string;
  /** The auction day as its two fields hold it: "" or YYYY-MM-DD, and "" or HH:MM (lib/auction/when.ts). */
  day: string;
  time: string;
  unit: Unit;
  purse: string;
  purseAll: boolean;
  minSquad: string;
  maxSquad: string;
  basePrice: string;
  steps: StepDraft[];
  timer: string;
  bidTimer: string;
  mode: Mode;
  autoSell: boolean;
  autoNext: AutoNext;
  registration: boolean;
  tournament: string | null;
};

const draftOf = (name: string, s: Settings): Draft => ({
  name,
  day: s.at ? atParts(s.at).day : "",
  time: (s.at ? atParts(s.at).time : null) ?? "",
  unit: s.unit,
  purse: String(s.purse),
  purseAll: false,
  minSquad: String(s.minSquad),
  maxSquad: String(s.maxSquad),
  basePrice: String(s.basePrice),
  steps: s.steps.map((st) => ({ upTo: st.upTo === null ? "" : String(st.upTo), by: String(st.by) })),
  timer: String(s.timer),
  bidTimer: String(s.bidTimer),
  mode: s.mode,
  autoSell: s.autoSell,
  autoNext: s.autoNext,
  registration: s.registration,
  tournament: s.tournament,
});

const settingsOf = (d: Draft): Settings => ({
  purse: amountOf(d.purse),
  minSquad: amountOf(d.minSquad),
  maxSquad: amountOf(d.maxSquad),
  basePrice: amountOf(d.basePrice),
  steps: d.steps.map((st, i) => ({ upTo: i === d.steps.length - 1 ? null : amountOf(st.upTo), by: amountOf(st.by) })),
  timer: amountOf(d.timer),
  bidTimer: amountOf(d.bidTimer),
  mode: d.mode,
  autoSell: d.autoSell,
  autoNext: d.autoNext,
  unit: d.unit,
  registration: d.registration,
  tournament: d.tournament,
  at: atOf(d.day, d.time),
});

/** What is wrong, in the organiser's words, and the part of the form it is in. */
function whyOf(why: string, team?: string): { text: string; at: SectionKey } {
  switch (why) {
    case "name":
      return { text: "Give the auction a name.", at: "name" };
    case "purse":
      return { text: "Give each team a starting purse: a whole number, 1 or more.", at: "money" };
    case "basePrice":
      return { text: "The base price is a whole number from 1 up to the purse.", at: "money" };
    case "purse_small":
      return { text: errorText("bad", "purse_small"), at: "money" };
    case "spent":
      return { text: `${team ?? "A team"} has already spent more than that, so every purse can't be set to it.`, at: "money" };
    case "squad":
      return { text: `Squad sizes go from 1 to ${MAX_SQUAD}, and the maximum can't be less than the minimum.`, at: "squad" };
    case "steps":
      return { text: errorText("bad", "steps"), at: "steps" };
    case "timer":
      return { text: `Each clock is ${MIN_TIMER} to ${MAX_TIMER} seconds.`, at: "clock" };
    case "at":
      return { text: errorText("bad", "at"), at: "day" };
    default:
      return { text: errorText("bad"), at: "name" };
  }
}

/** The field to bring into view for each reason. */
const FIELD_OF: Record<string, string> = { name: "set-name-in", purse: "set-purse", purse_small: "set-purse", spent: "set-purse", basePrice: "set-base", squad: "set-min", timer: "set-timer", at: "set-day-in" };

type SectionKey = "name" | "day" | "money" | "squad" | "steps" | "clock" | "bids" | "next" | "registration" | "tournament";

function Section({ at, title, blurb, error, children }: { at: SectionKey; title: string; blurb?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <section id={`set-${at}`} aria-labelledby={`set-${at}-h`} className="scroll-mt-32 border-t border-primary-100 py-5 first-of-type:border-t-0 first-of-type:pt-0 last:pb-0 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <h3 id={`set-${at}-h`} className="text-[16px] font-bold text-primary-900">
          {title}
        </h3>
        {blurb && <p className="mt-1 text-[13px] leading-snug text-primary-500">{blurb}</p>}
      </div>
      <div className="mt-3 min-w-0 lg:mt-0">
        {children}
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[14px] font-medium text-red-700">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function Choice<T extends string>({ label, value, options, onChange, cols = 2 }: { label: string; value: T; options: { value: T; title: string; blurb?: string }[]; onChange: (v: T) => void; cols?: 2 | 3 }) {
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-2 ${cols === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={`min-h-[56px] rounded-2xl border-2 p-3 text-left transition-colors disabled:opacity-60 ${value === o.value ? "border-accent-500 bg-accent-50" : "border-primary-200 bg-white hover:border-primary-400"}`}>
          <span className="block text-[15px] font-semibold leading-tight text-primary-900">{o.title}</span>
          {o.blurb && <span className="mt-1 block text-[13px] leading-snug text-primary-500">{o.blurb}</span>}
        </button>
      ))}
    </div>
  );
}

function Switch({ on, onChange, label, blurb }: { on: boolean; onChange: (v: boolean) => void; label: string; blurb?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-[48px] w-full items-start gap-3 text-left disabled:opacity-60">
      <span aria-hidden className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-accent-500" : "bg-primary-300"}`}>
        <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold leading-tight text-primary-900">{label}</span>
        {blurb && <span className="mt-1 block text-[13px] leading-snug text-primary-500">{blurb}</span>}
      </span>
    </button>
  );
}

/** A small whole number with minus and plus beside it. */
function Stepper({ id, label, value, onChange, min, max, step = 1, suffix }: { id: string; label: string; value: string; onChange: (v: string) => void; min: number; max: number; step?: number; suffix: string }) {
  const n = amountOf(value);
  const move = (by: number) => onChange(String(Math.max(min, Math.min(max, (Number.isNaN(n) ? min : n) + by))));
  const side = "inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-xl border border-primary-200 bg-white text-primary-900 hover:border-primary-400 disabled:opacity-40";
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => move(-step)} disabled={!Number.isNaN(n) && n <= min} aria-label={`${label}: ${step} less`} className={side}>
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <input id={id} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={value} onChange={(e) => onChange(digits(e.target.value, 3))} className={`${INPUT} min-w-0 max-w-[5rem] px-1 text-center font-semibold tabular-nums`} />
        <button type="button" onClick={() => move(step)} disabled={!Number.isNaN(n) && n >= max} aria-label={`${label}: ${step} more`} className={side}>
          <Plus className="h-4 w-4" aria-hidden />
        </button>
        <span className="ml-1 text-[13px] text-primary-500">{suffix}</span>
      </div>
    </div>
  );
}

const PURSE_CHIPS = [50_000, 100_000, 500_000, 1_000_000, 10_000_000];

/** Drafts not yet saved, by auction: so a look at another tab does not lose what was typed. This page's memory only. */
const kept = new Map<string, Draft>();

export function SettingsTab({ desk }: { desk: DeskCtx }) {
  const { live, busy, run, say } = desk;
  const { auction } = live;
  const code = auction.code;
  const done = auction.status === "done";
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const server = useMemo(() => draftOf(auction.name, auction.settings), [auction.name, auction.settings]);
  const [draft, setDraft] = useState<Draft | null>(() => kept.get(code) ?? null);
  const form = draft ?? server;
  const dirty = !done && draft !== null && JSON.stringify(draft) !== JSON.stringify(server);
  const edit = (patch: Partial<Draft>) => {
    const next = { ...form, ...patch };
    kept.set(code, next);
    setDraft(next);
    setRefused(null);
  };
  const reset = () => {
    kept.delete(code);
    setDraft(null);
  };

  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"finish" | "remove" | null>(null);

  // The organiser's own tournaments, for "the tournament this auction is for".
  const [mine, setMine] = useState<{ code: string; name: string }[] | null>(null);
  const [knownTournament] = useState(auction.tournament ?? null);
  useEffect(() => {
    if (!userId) return;
    let off = false;
    void myTournaments().then((list) => {
      if (!off && list) setMine(list.filter((t) => t.status === "on").map((t) => ({ code: t.code, name: t.name })));
    });
    return () => {
      off = true;
    };
  }, [userId]);

  const unit = form.unit;
  const settings = settingsOf(form);
  // The day as people will read it, once it is a real one; and whether it has already gone by in India.
  const today = useToday(live.startNow, live.serverNow);
  const dayAt = readAt(settings.at);
  const daySaid = dayAt !== null && today !== null ? atLabel(dayAt, today) : null;
  const dayPassed = dayAt !== null && today !== null && atState(dayAt, today) === "past";
  const name = form.name.replace(/\s+/g, " ").trim();
  const overspent = form.purseAll && !Number.isNaN(settings.purse) ? auction.teams.find((t) => teamMoney(t, auction.players, auction.settings).spent > settings.purse) : undefined;
  const why = !name ? "name" : (settingsWhy(settings) ?? (overspent ? "spent" : null));
  const problem = why ? whyOf(why, overspent?.name) : null;
  const shown = tried && dirty ? problem : null;
  const errorAt = (at: SectionKey) => (shown?.at === at ? shown.text : null);

  const save = async () => {
    setRefused(null);
    if (problem) {
      setTried(true);
      // The field itself, so the sticky Save bar never sits over what needs fixing.
      (document.getElementById(FIELD_OF[why ?? ""] ?? "") ?? document.getElementById(`set-${problem.at}`))?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const r = await run({ op: "settings", name, settings, ...(form.purseAll ? { purseAll: true } : {}) }, { quiet: true });
    if (r.ok) {
      reset();
      setTried(false);
      say(form.purseAll ? "Settings saved. Every team's purse was set." : "Settings saved.");
      return;
    }
    // The database counts a team's leading bid on the open lot as money spent and a place taken.
    const text =
      r.error === "bad" && r.field
        ? whyOf(r.field).text
        : r.error === "purse"
          ? "A team has already spent more than that (a leading bid on the player on the block counts), so every purse can't be set to it."
          : r.error === "squad"
            ? "A team already has more players than that maximum (the team leading the player on the block counts them too)."
            : errorText(r.error, r.field);
    setRefused(text);
  };

  const steps = form.steps;
  const setStep = (i: number, patch: Partial<StepDraft>) => edit({ steps: steps.map((st, j) => (j === i ? { ...st, ...patch } : st)) });
  const addStep = () => {
    const last = steps[steps.length - 1];
    const before = steps.length > 1 ? amountOf(steps[steps.length - 2].upTo) : NaN;
    const base = amountOf(form.basePrice);
    const upTo = !Number.isNaN(before) ? before * 2 : !Number.isNaN(base) ? base * 5 : NaN;
    edit({ steps: [...steps.slice(0, -1), { upTo: Number.isNaN(upTo) ? "" : String(upTo), by: last.by }, last] });
  };
  const suggest = () => {
    const base = amountOf(form.basePrice);
    if (Number.isNaN(base) || base < 1) return say("Give a base price first.", "error");
    edit({ steps: stepsFor(base).map((st) => ({ upTo: st.upTo === null ? "" : String(st.upTo), by: String(st.by) })) });
  };
  // How the bidding would climb from the base price, said only when the base price and the steps make sense.
  const climb = (() => {
    if (settingsWhy({ ...settings, minSquad: 1, maxSquad: 1, timer: MIN_TIMER, bidTimer: MIN_TIMER, purse: settings.basePrice }) !== null) return null;
    const out = [settings.basePrice];
    for (let i = 0; i < 3; i++) out.push(nextBid(settings.steps, settings.basePrice, out[out.length - 1]));
    return out;
  })();

  const tournaments = useMemo(() => {
    const list = [...(mine ?? [])];
    if (form.tournament && !list.some((t) => t.code === form.tournament)) list.unshift({ code: form.tournament, name: knownTournament?.code === form.tournament ? knownTournament.name : "The tournament picked earlier" });
    const saved = auction.settings.tournament;
    if (saved && !list.some((t) => t.code === saved)) list.unshift({ code: saved, name: knownTournament?.code === saved ? knownTournament.name : "The tournament picked earlier" });
    return list;
  }, [mine, form.tournament, auction.settings.tournament, knownTournament]);

  const act = async (op: "finish" | "again" | "remove") => {
    const r = await run({ op }, { quiet: true });
    setConfirm(null);
    if (r.ok) {
      if (op === "finish") say("The auction is finished. The results are showing.");
      if (op === "again") say("The auction is open again.");
      return;
    }
    say(op === "finish" && r.error === "busy" ? "Finish with the player on the block first." : op !== "remove" && r.error === "bad" ? "That can't be done right now." : errorText(r.error, r.field), "error");
  };

  const onBlock = auction.lot !== null;
  return (
    <div>
      <div>
        {/* The auction's own logo (lib/logo/logo.ts): kept as soon as it is picked, so it sits outside the form and its Save. */}
        <section aria-labelledby="set-logo-h" className="mb-4 rounded-3xl border border-primary-200 bg-white p-4 shadow-soft sm:p-6">
          <h2 id="set-logo-h" className="text-[16px] font-bold text-primary-900">
            {LOGO_COPY.title}
          </h2>
          <p className="mt-1 mb-3 text-[13px] leading-snug text-primary-500">Optional. {LOGO_COPY.subtitle("auction")} on the watch page, the big screen, each owner&apos;s phone and the results.</p>
          <LogoPicker kind="auction" code={code} name={auction.name} v={auction.logo ?? 0} secret={desk.secret} onChange={live.setLogo} />
        </section>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty && !busy) void save();
          }}
        >
          {done && (
            <p role="status" className="mb-3 rounded-2xl bg-amber-50 px-4 py-3 text-[14px] font-medium text-amber-900">
              The auction is finished, so its settings can&apos;t be changed. Open it again below to change them.
            </p>
          )}
          <fieldset disabled={done} className={`min-w-0 rounded-3xl border border-primary-200 bg-white p-4 shadow-soft sm:p-6 ${done ? "opacity-70" : ""}`}>
            <legend className="sr-only">Auction settings</legend>

            <Section at="name" title="Name and money" blurb="The name shows on every screen. The money is the auction's own: nothing is paid on TapTurf." error={errorAt("name")}>
              <label htmlFor="set-name-in" className={LABEL}>
                Auction name
              </label>
              <input id="set-name-in" type="text" value={form.name} maxLength={NAME_MAX} onChange={(e) => edit({ name: e.target.value })} autoComplete="off" className={INPUT} />
              <p className={`${LABEL} mt-4`}>Amounts are in</p>
              <Choice
                label="Amounts are in"
                value={form.unit}
                onChange={(v) => edit({ unit: v })}
                options={[
                  { value: "points", title: "Points", blurb: `Shown as ${money(45_000, "points")}` },
                  { value: "rupees", title: "Rupees", blurb: `Shown as ${money(45_000, "rupees")}` },
                ]}
              />
            </Section>

            <Section at="day" title="Auction day" blurb="Optional. Players and team owners see it on the auction's pages until the auction starts." error={errorAt("day")}>
              <div className="grid gap-4 min-[420px]:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="set-day-in" className={LABEL}>
                    Day
                  </label>
                  <input id="set-day-in" type="date" value={form.day} min={AT_MIN_DAY} max={AT_MAX_DAY} onChange={(e) => edit(e.target.value ? { day: e.target.value } : { day: "", time: "" })} aria-invalid={shown?.at === "day" || undefined} aria-describedby="set-day-note" className={`${INPUT} ${DATE_INPUT} ${shown?.at === "day" ? "border-red-400" : ""}`} />
                </div>
                <div className="min-w-0">
                  <label htmlFor="set-time-in" className={LABEL}>
                    Start time <span className="font-normal text-primary-500">(optional)</span>
                  </label>
                  <input id="set-time-in" type="time" value={form.time} disabled={!form.day} onChange={(e) => edit({ time: e.target.value.slice(0, 5) })} aria-describedby="set-day-note" className={`${INPUT} ${DATE_INPUT}`} />
                </div>
              </div>
              <p id="set-day-note" className="mt-1.5 text-[12px] leading-snug text-primary-500">
                {!form.day ? (
                  "Pick the day first, then a time if you have one. Times are India time."
                ) : daySaid ? (
                  <>
                    People see <span className="font-semibold text-primary-800">Auction day: {daySaid}</span>. Times are India time.
                  </>
                ) : (
                  "Times are India time."
                )}
              </p>
              {dayPassed && <p className="mt-1 text-[12px] font-medium leading-snug text-amber-800">That day has passed.</p>}
              {form.day && (
                <button type="button" onClick={() => edit({ day: "", time: "" })} className="mt-1 inline-flex min-h-[44px] items-center text-[14px] font-semibold text-primary-900 underline underline-offset-4 disabled:opacity-60">
                  Clear the day
                </button>
              )}
            </Section>

            <Section at="money" title="Purse and base price" blurb="Every team starts with the same purse unless you give one its own on Teams. A player's base price is where their bidding starts, unless they have their own." error={errorAt("money")}>
              <AmountField id="set-purse" label="Each team's starting purse" value={form.purse} onChange={(v) => edit({ purse: v })} unit={unit} invalid={shown?.at === "money" && (why === "purse" || why === "purse_small" || why === "spent")} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PURSE_CHIPS.map((n) => (
                  <button key={n} type="button" aria-pressed={form.purse === String(n)} onClick={() => edit({ purse: String(n) })} className={`min-h-[40px] rounded-full border px-3 text-[13px] font-semibold tabular-nums disabled:opacity-60 ${form.purse === String(n) ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-primary-400"}`}>
                    {money(n, unit)}
                  </button>
                ))}
              </div>
              <label className="mt-3 flex min-h-[44px] cursor-pointer items-start gap-3">
                <input type="checkbox" checked={form.purseAll} onChange={(e) => edit({ purseAll: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#16A34A]" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-tight text-primary-900">Set every team&apos;s purse to this</span>
                  <span className="mt-1 block text-[13px] leading-snug text-primary-500">
                    {form.purseAll ? "Saving gives all the teams this purse, whatever they have now." : "Left off, teams keep the purses they have and only new teams start with this."} One team&apos;s purse is changed on{" "}
                    <a data-same-page href="?tab=teams" className="font-semibold text-primary-900 underline underline-offset-4">
                      Teams
                    </a>
                    .
                  </span>
                </span>
              </label>
              <div className="mt-4">
                <AmountField id="set-base" label="Base price" value={form.basePrice} onChange={(v) => edit({ basePrice: v })} unit={unit} invalid={shown?.at === "money" && (why === "basePrice" || why === "purse_small")} />
              </div>
            </Section>

            <Section at="squad" title="Squad size" blurb="A team can't bid once its squad is full, and it always keeps enough back to fill its minimum at the base price." error={errorAt("squad")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Stepper id="set-min" label="Fewest players" value={form.minSquad} onChange={(v) => edit({ minSquad: v })} min={1} max={MAX_SQUAD} suffix="players" />
                <Stepper id="set-max" label="Most players" value={form.maxSquad} onChange={(v) => edit({ maxSquad: v })} min={1} max={MAX_SQUAD} suffix="players" />
              </div>
            </Section>

            <Section at="steps" title="Bid steps" blurb="How much each new bid goes up by. Bigger steps as the price climbs keep the auction moving." error={errorAt("steps")}>
              <ol className="space-y-2">
                {steps.map((st, i) => {
                  const last = i === steps.length - 1;
                  return (
                    <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-start gap-2">
                      {last ? (
                        <div className="min-w-0">
                          <p className={LABEL}>{steps.length === 1 ? "Every bid" : "Above that"}</p>
                          <p className="flex h-12 items-center rounded-xl border border-dashed border-primary-200 px-3 text-[14px] text-primary-500">{steps.length === 1 ? "any price" : "any higher price"}</p>
                        </div>
                      ) : (
                        <AmountField compact id={`set-step-to-${i}`} label={i === 0 ? "Up to" : "Then up to"} value={st.upTo} onChange={(v) => setStep(i, { upTo: v })} unit={unit} />
                      )}
                      <AmountField compact id={`set-step-by-${i}`} label="go up by" value={st.by} onChange={(v) => setStep(i, { by: v })} unit={unit} />
                      {!last ? (
                        <button type="button" onClick={() => edit({ steps: steps.filter((_, j) => j !== i) })} aria-label={`Remove step ${i + 1}`} className="mt-[1.6rem] inline-flex h-12 w-11 items-center justify-center rounded-xl text-primary-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      ) : (
                        <span aria-hidden />
                      )}
                    </li>
                  );
                })}
              </ol>
              <div className="mt-1 flex flex-wrap gap-2">
                {steps.length < MAX_STEPS && (
                  <button type="button" onClick={addStep} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-primary-200 bg-white px-3.5 text-[14px] font-semibold text-primary-900 hover:border-primary-400 disabled:opacity-50">
                    <Plus className="h-4 w-4" aria-hidden /> Add a step
                  </button>
                )}
                <button type="button" onClick={suggest} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-primary-200 bg-white px-3.5 text-[14px] font-semibold text-primary-900 hover:border-primary-400 disabled:opacity-50">
                  <Sparkles className="h-4 w-4" aria-hidden /> Suggest steps
                </button>
              </div>
              {climb && (
                <p className="mt-3 rounded-xl bg-primary-50 px-3 py-2 text-[13px] leading-snug text-primary-600">
                  From the base price the bidding goes <span className="font-semibold tabular-nums text-primary-900">{climb.map((n) => money(n, unit)).join(", ")}</span> and on from there.
                </p>
              )}
            </Section>

            <Section at="clock" title="The clock" blurb="It counts down for each player and starts again after every bid. You can always pause it or add time from the desk." error={errorAt("clock")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Stepper id="set-timer" label="When a player comes up" value={form.timer} onChange={(v) => edit({ timer: v })} min={MIN_TIMER} max={MAX_TIMER} step={5} suffix="seconds" />
                <Stepper id="set-bid-timer" label="After each bid" value={form.bidTimer} onChange={(v) => edit({ bidTimer: v })} min={MIN_TIMER} max={MAX_TIMER} step={5} suffix="seconds" />
              </div>
              <div className="mt-4">
                <Switch on={form.autoSell} onChange={(v) => edit({ autoSell: v })} label="The clock closes each player by itself" blurb={form.autoSell ? "At zero the player is sold to the highest bid, or goes unsold with none." : "Off: at zero nothing happens until you say sold or unsold."} />
              </div>
            </Section>

            <Section at="bids" title="How bids arrive" blurb="Either way every owner's phone follows the auction live on their own link.">
              <Choice
                label="How bids arrive"
                value={form.mode}
                onChange={(v) => edit({ mode: v })}
                options={[
                  { value: "room", title: "In the room", blurb: "Owners call out or raise a paddle, and the desk records each bid." },
                  { value: "online", title: "Owners bid from their phones", blurb: "Each owner bids on their own link. The desk can still record bids." },
                ]}
              />
            </Section>

            <Section at="next" title="Next player" blurb="Who comes up after a player is sold or goes unsold.">
              <Choice
                label="Next player"
                cols={3}
                value={form.autoNext}
                onChange={(v) => edit({ autoNext: v })}
                options={[
                  { value: "off", title: "I choose", blurb: "You pick each player from the desk." },
                  { value: "order", title: "By itself, in list order", blurb: "The next one on the list comes up after a short gap." },
                  { value: "random", title: "By itself, at random", blurb: "One is drawn from those still to come." },
                ]}
              />
            </Section>

            <Section at="registration" title="Player registration" blurb="Players put their own names in on the registration link. They join the list only after you approve them on Players.">
              <Switch on={form.registration} onChange={(v) => edit({ registration: v })} label={form.registration ? "The registration link is open" : "The registration link is closed"} blurb={form.registration ? "New names can come in. Close it when your list is final." : "Nobody new can put their name in. Those already waiting stay on Players."} />
              <a data-same-page href="?tab=share" className="mt-2 inline-flex min-h-[44px] items-center text-[14px] font-semibold text-primary-900 underline underline-offset-4">
                Get the registration link
              </a>
            </Section>

            <Section at="tournament" title="Tournament" blurb="Optional. If this auction picks the squads for a tournament you run on TapTurf, link them so people can find one from the other.">
              <label htmlFor="set-tournament" className={LABEL}>
                The tournament this auction is for
              </label>
              <div className="relative">
                <Trophy className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-400" aria-hidden />
                <select id="set-tournament" value={form.tournament ?? ""} onChange={(e) => edit({ tournament: e.target.value || null })} className={`${INPUT} pl-9`}>
                  <option value="">None</option>
                  {tournaments.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-primary-500">{!userId ? "Sign in to pick from the tournaments you run." : mine && mine.length === 0 ? "You have no live tournaments on TapTurf yet." : "Only tournaments kept with your account are listed."}</p>
            </Section>
          </fieldset>

          {!done && (
            <div className={`z-10 mt-4 ${dirty ? "sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4" : ""}`}>
              <div className={`flex flex-col gap-2 rounded-2xl border bg-white/95 p-2.5 backdrop-blur sm:flex-row sm:items-center sm:pl-4 ${dirty ? "border-primary-900 shadow-elevated" : "border-primary-200"}`}>
                <p role="status" className={`min-w-0 flex-1 px-1.5 text-[14px] font-semibold leading-snug sm:px-0 ${dirty && (shown || refused) ? "text-red-700" : dirty ? "text-primary-900" : "text-primary-500"}`}>
                  {dirty ? (shown ? shown.text : (refused ?? "You have unsaved changes")) : "No unsaved changes"}
                </p>
                <div className="flex gap-2">
                  {dirty && (
                    <button
                      type="button"
                      onClick={() => {
                        reset();
                        setTried(false);
                        setRefused(null);
                      }}
                      disabled={busy}
                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-primary-200 px-4 text-[14px] font-semibold text-primary-900 hover:border-primary-400 disabled:opacity-50"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden /> Undo
                    </button>
                  )}
                  <button type="submit" disabled={!dirty || busy} className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-40 sm:flex-none">
                    {busy && dirty && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}
                    Save settings
                  </button>
                </div>
              </div>
            </div>
          )}
        </form>
      </div>

      <section aria-labelledby="set-end-h" className="mt-10 rounded-3xl border border-primary-200 bg-white p-4 shadow-soft sm:p-6">
        <h2 id="set-end-h" className="text-[18px] font-bold text-primary-900">
          When the auction is over
        </h2>

        {done ? (
          <div className="mt-3 flex flex-col gap-3 border-t border-primary-100 pt-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-semibold text-primary-900">Open it again</h3>
              <p className="mt-0.5 text-[13px] leading-snug text-primary-500">The auction is finished and the results are showing. Open it again to sell more players or change its settings.</p>
            </div>
            <button type="button" onClick={() => void act("again")} disabled={busy} className="min-h-[48px] shrink-0 rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
              Open it again
            </button>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-3 border-t border-primary-100 pt-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-semibold text-primary-900">Finish the auction</h3>
              <p className="mt-0.5 text-[13px] leading-snug text-primary-500">
                {auction.status === "setup"
                  ? "The auction hasn't started yet, so there is nothing to finish."
                  : onBlock
                    ? "A player is on the block. Sell them or call them unsold on the Live tab first, then finish."
                    : "Bidding ends and every screen shows the results: each squad and what every player went for. You can open it again after."}
              </p>
            </div>
            <button type="button" onClick={() => setConfirm("finish")} disabled={busy || auction.status !== "live" || onBlock} className="min-h-[48px] shrink-0 rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-40">
              Finish the auction
            </button>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3 border-t border-primary-100 pt-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-semibold text-primary-900">Take this auction down</h3>
            <p className="mt-0.5 text-[13px] leading-snug text-primary-500">Removes it for everyone. The watch page, the big screen, owners&apos; links and registration all stop showing it.</p>
          </div>
          <button type="button" onClick={() => setConfirm("remove")} disabled={busy} className="min-h-[48px] shrink-0 rounded-full border border-red-200 px-6 text-[15px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
            Take it down
          </button>
        </div>
      </section>

      {confirm === "finish" && (
        <ConfirmSheet title="Finish the auction?" action="Finish the auction" busy={busy} onConfirm={() => void act("finish")} onClose={() => setConfirm(null)}>
          <p>Bidding ends and every screen shows the results. Players not sold yet stay as they are.</p>
          <p>If you finish too soon, you can open it again from here.</p>
        </ConfirmSheet>
      )}
      {confirm === "remove" && (
        <ConfirmSheet title="Take this auction down?" action="Take it down" danger busy={busy} onConfirm={() => void act("remove")} onClose={() => setConfirm(null)}>
          <p>
            <span className="font-semibold text-primary-900">{auction.name}</span> will be gone for everyone: the watch page, the big screen, every owner&apos;s link and the registration link stop showing it.
          </p>
          <p className="font-semibold text-primary-900">This can&apos;t be undone from here.</p>
        </ConfirmSheet>
      )}
    </div>
  );
}
