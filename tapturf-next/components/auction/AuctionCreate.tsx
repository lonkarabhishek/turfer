"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronDown, Gavel, Hand, Loader2, Minus, Plus, Smartphone, Trash2, Trophy } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Field, Segmented, TextInput } from "@/components/tools/inputs";
import { myTournaments } from "@/components/tournament/api";
import { DRAFT_KEY, LIMITS, PURSE_CHIPS, SIGN_IN_COPY, amountOf, autoSellOf, digits, emptyForm, formSettings, formTeams, formWhy, nextColor, readDraft, stepRows, tournamentFrom, writeDraft, type Form, type StepRow } from "@/lib/auction/draft";
import { money, shortAmount } from "@/lib/auction/rules";
import { newSecret, saveDesk } from "@/lib/auction/store";
import { LISTED_COPY } from "@/lib/auction/browse";
import { MIN_TIMER, NAME_MAX, OWNER_MAX, TEAM_COLORS, TEAM_MAX, type AutoNext, type Mode, type Unit } from "@/lib/auction/types";
import { AT_MAX_DAY, AT_MIN_DAY, atLabel, atOf, atState, readAt } from "@/lib/auction/when";
import { quotaLeft, type Quota } from "@/lib/auction/quota";
import { auctionsReady, createAuction, errorText, myQuota, signedInNow, weekText } from "./api";
import { QuotaNote } from "./QuotaNote";
import { initials, inkOn, useToday } from "./ui";

/**
 * Setting up a player auction (/auction/new): its name, the day it is
 * held (optional, with a time if there is one), the teams, each
 * team's purse, squad sizes, the base price and how bids arrive; folded
 * away, the bid steps, the clock and the rest (lib/auction/draft.ts has the
 * form and what it comes to). Players are added on the desk afterwards.
 * Starting one takes a sign-in (the server refuses anyone else): someone
 * signed out is sent to sign in from the button, and what they filled in
 * waits in this tab and is back in the form when they return. A signed-in
 * account is told how many auctions it has left this month (2 a month for
 * everyone, lib/auction/quota.ts), and with none left the button gives way
 * to where to write for more. This browser
 * makes and keeps the secret that runs the desk (lib/auction/store.ts).
 * Until the server can take auctions it says so and shows no form.
 */

const PLACEHOLDERS = ["Titans", "Strikers", "Royals", "Kings", "Blasters", "Warriors", "Chargers", "Mavericks"];
const INPUT = "w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white transition-colors";
const LABEL = "block text-[13px] font-semibold text-primary-800 mb-1.5";
/** A date or time field: its value on the left and never wider than its column (iOS draws these to their own width otherwise). */
const DATE_INPUT = "block min-w-0 max-w-full appearance-none disabled:opacity-50 [&::-webkit-date-and-time-value]:text-left";

const MODES: { value: Mode; label: string; blurb: string; Icon: typeof Hand }[] = [
  { value: "room", label: "In the room", blurb: "Paddles or raised hands. Your desk records each bid.", Icon: Hand },
  { value: "online", label: "From owners' phones", blurb: "Each owner gets their own link and bids from their phone. Your desk can still record bids.", Icon: Smartphone },
];
const NEXT: { value: AutoNext; label: string }[] = [
  { value: "off", label: "I choose" },
  { value: "order", label: "By itself, in order" },
  { value: "random", label: "By itself, at random" },
];

/** What stops the form, said plainly (the server's own words where it has them). */
function whyText(why: string): string {
  if (why === "purse") return "Give each team a purse of at least 1.";
  if (why === "basePrice") return "The base price must be at least 1 and no more than the purse.";
  if (why === "squad") return "Check the squad sizes: the maximum can't be under the minimum.";
  if (why === "timer") return `The clock takes ${MIN_TIMER} to ${LIMITS.timer} seconds.`;
  return errorText("bad", why);
}

/** A whole amount of the auction's play money: digits as typed, and how it reads ("1 L pts") beside them. */
function AmountInput({ id, value, onChange, unit, invalid, describedBy }: { id: string; value: string; onChange: (v: string) => void; unit: Unit; invalid?: boolean; describedBy?: string }) {
  const n = amountOf(value);
  return (
    <div className="relative">
      <input id={id} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={value} onChange={(e) => onChange(digits(e.target.value))} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={`${INPUT} pr-28 font-semibold tabular-nums ${invalid ? "!border-red-400" : ""}`} />
      {n > 0 && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-[13px] font-semibold text-primary-500">
          {money(n, unit)}
        </span>
      )}
    </div>
  );
}

function Stepper({ id, label, value, onChange, min, max }: { id: string; label: string; value: number; onChange: (n: number) => void; min: number; max: number }) {
  const btn = "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary-200 bg-white text-primary-800 hover:border-accent-400 disabled:opacity-35";
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1 block text-[12px] font-medium text-primary-500">
        {label}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`${label} squad: one fewer`} className={btn}>
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <output aria-live="polite" className="min-w-0 flex-1 text-center text-[20px] font-bold tabular-nums text-primary-900">
          {value}
        </output>
        <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`${label} squad: one more`} className={btn}>
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function Switch({ id, label, hint, checked, onChange }: { id: string; label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <p id={`${id}-l`} className="text-[14px] font-semibold leading-snug text-primary-900">
          {label}
        </p>
        <p id={`${id}-h`} className="mt-0.5 text-[12px] leading-snug text-primary-500">
          {hint}
        </p>
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-l`} aria-describedby={`${id}-h`} onClick={() => onChange(!checked)} className="group inline-flex h-11 w-14 shrink-0 items-center justify-center">
        <span className={`relative h-7 w-12 rounded-full transition-colors ${checked ? "bg-accent-500" : "bg-primary-300"}`}>
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] ${checked ? "left-[22px]" : "left-0.5"}`} />
        </span>
      </button>
    </div>
  );
}

export function AuctionCreate() {
  const router = useRouter();
  const { user, settled } = useAuth();
  const [ready, setReady] = useState<boolean | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  /** Back from signing in with what was filled in before. */
  const [restored, setRestored] = useState(false);
  const [more, setMore] = useState(false);
  /** The team whose colours are open to pick from. */
  const [picking, setPicking] = useState<number | null>(null);
  const [mine, setMine] = useState<{ code: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; n: number } | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  /** What this account has this month; null until read, when signed out, or before the limit is set up. */
  const [quota, setQuota] = useState<Quota | null>(null);
  /** The server turned a create away for the month: its card takes the focus. */
  const [turned, setTurned] = useState(0);
  const quotaRef = useRef<HTMLDivElement>(null);
  /** India's today, known once the page is awake: for how the day reads, and to say when one has already gone by. */
  const today = useToday(null);
  /** The draft read from the tab, once (an effect can run twice; the tab's copy is gone after the first). */
  const kept = useRef<Form | null | undefined>(undefined);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    let on = true;
    void auctionsReady().then((r) => on && setReady(r));
    return () => {
      on = false;
    };
  }, []);

  // What was filled in before a trip to the sign-in page (this tab only, 30 minutes), put back once; else the tournament the page was opened for.
  useEffect(() => {
    if (kept.current === undefined) {
      try {
        kept.current = readDraft(sessionStorage.getItem(DRAFT_KEY), Date.now());
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        kept.current = null; // storage blocked: an empty form
      }
    }
    const draft = kept.current;
    const asked = tournamentFrom(window.location.search);
    if (!draft && !asked) return;
    const t = setTimeout(() => {
      if (draft) {
        const d = emptyForm();
        setForm(draft);
        setMore(draft.steps !== null || draft.autoSell !== null || draft.tournament !== null || draft.autoNext !== d.autoNext || draft.registration !== d.registration || draft.timer !== d.timer || draft.bidTimer !== d.bidTimer);
        setRestored(true);
      } else setForm((f) => ({ ...f, tournament: asked }));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // The signed-in organiser's tournaments, to say which one this auction is for.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let on = true;
    void myTournaments().then((list) => {
      if (on && list) setMine(list.filter((t) => t.status === "on").map((t) => ({ code: t.code, name: t.name })));
    });
    return () => {
      on = false;
    };
  }, [userId]);

  // How many auctions this account has left this month, so nobody fills the form in to be turned away at the end.
  useEffect(() => {
    if (!userId) return;
    let on = true;
    void myQuota().then((q) => on && setQuota(q));
    return () => {
      on = false;
    };
  }, [userId]);

  useEffect(() => {
    if (turned) quotaRef.current?.focus();
  }, [turned]);

  // A refusal is read out and takes the focus, so it is not missed under the button.
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const fail = (text: string) => setError((e) => ({ text, n: (e?.n ?? 0) + 1 }));

  /** Off to sign in, with the form kept for the way back. */
  const signInFirst = () => {
    try {
      sessionStorage.setItem(DRAFT_KEY, writeDraft(form, Date.now()));
    } catch {
      /* storage blocked: they fill it in again */
    }
    const asked = tournamentFrom(window.location.search);
    router.push(`/login?next=${encodeURIComponent(`/auction/new${asked ? `?tournament=${asked}` : ""}`)}`);
  };

  /** Known to be signed out (never while the sign-in is still being read). */
  const signedOut = settled && !user;
  /** Signed in with none left this month: the card stands where the form was. */
  const noneLeft = !!user && quota !== null && quotaLeft(quota) === 0;

  const submit = async () => {
    if (busy) return;
    setError(null);
    if (signedOut) return signInFirst();
    const why = formWhy(form);
    if (why) {
      if (why === "steps" || why === "timer") setMore(true);
      return fail(whyText(why));
    }
    setBusy(true);
    // Starting one takes a sign-in: asked of this device first (it waits a moment for a sign-in still being read).
    if (!(await signedInNow())) {
      setBusy(false);
      return signInFirst();
    }
    const secret = newSecret();
    const name = form.name.replace(/\s+/g, " ").trim();
    const res = await createAuction({ secret, name, settings: formSettings(form), teams: formTeams(form) });
    if ("code" in res.body) {
      const { code } = res.body;
      saveDesk(code, secret, name);
      router.push("/auction/" + code + "/manage");
      return; // still busy: the desk is opening
    }
    setBusy(false);
    // The server would not take this device's sign-in (it ran out): sign in again, the form kept.
    if (res.status === 401 || res.body.error === "login") return signInFirst();
    if (res.body.error === "week") return fail(weekText("next" in res.body ? res.body.next : undefined));
    // This month's auctions are used: the card says so, with when the next opens and where to write for more.
    if (res.body.error === "month") {
      const { next, limit } = res.body as { next?: number; limit?: number };
      if (typeof next === "number" && typeof limit === "number") {
        setQuota({ used: limit, limit, next });
        return setTurned((n) => n + 1);
      }
    }
    fail(errorText(res.body.error, res.body.field));
  };

  if (ready === null) return <div className="min-h-[420px] rounded-3xl border border-primary-200 bg-white p-6 shadow-soft" aria-busy="true" />;
  if (!ready) {
    return (
      <div className="rounded-3xl border border-primary-200 bg-white p-6 shadow-soft">
        <p className="text-[12px] font-bold uppercase tracking-wide text-accent-700">Coming soon</p>
        <h2 className="mt-1 text-[22px] font-bold leading-tight text-primary-900">Auctions are not ready here yet</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-primary-600">The database part goes live with the next update. Come back after that and you can set up your auction in a few minutes.</p>
      </div>
    );
  }

  // None left this month: no form to fill in for nothing, only what to do about it (what was typed stays in this tab's memory).
  if (noneLeft && quota) {
    return (
      <div className="rounded-3xl border border-primary-200 bg-white p-4 shadow-soft sm:p-6">
        <QuotaNote quota={quota} username={user?.username} cardRef={quotaRef} />
      </div>
    );
  }

  const { unit } = form;
  const purse = amountOf(form.purse);
  const base = amountOf(form.basePrice);
  const need = form.minSquad * base;
  const purseSmall = purse > 0 && base > 0 && need > purse;
  const steps = stepRows(form);
  const autoSell = autoSellOf(form);
  const dayAt = readAt(atOf(form.day, form.time));
  const daySaid = dayAt !== null && today !== null ? atLabel(dayAt, today) : null;
  const dayPassed = dayAt !== null && today !== null && atState(dayAt, today) === "past";
  const tournamentName = form.tournament ? (mine.find((t) => t.code === form.tournament)?.name ?? null) : null;

  const setTeam = (i: number, patch: Partial<Form["teams"][number]>) => set({ teams: form.teams.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  const setStep = (i: number, patch: Partial<StepRow>) => set({ steps: steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const addStep = () => {
    const last = steps[steps.length - 1];
    const before = steps.length > 1 ? amountOf(steps[steps.length - 2].upTo) : base;
    set({ steps: [...steps.slice(0, -1), { upTo: String(Math.max(1, before) * 2), by: last.by }, last] });
  };
  const moreLine = [`Bids go up from ${money(amountOf(steps[0]?.by ?? ""), unit) || "the first step"}`, `${form.timer || "0"} s clock`, form.registration ? "registration open" : "registration closed"].join(" · ");

  return (
    <form
      noValidate
      className="space-y-6 rounded-3xl border border-primary-200 bg-white p-4 shadow-soft sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {restored && user && (
        <p role="status" className="rounded-2xl bg-accent-50 px-4 py-3 text-[14px] font-semibold text-primary-900">
          {SIGN_IN_COPY.back}
        </p>
      )}
      {user && quota && <QuotaNote quota={quota} username={user.username} />}
      {form.tournament && (
        <p className="flex items-start gap-2.5 rounded-2xl border border-primary-200 px-4 py-3 text-[14px] leading-snug text-primary-700">
          <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" aria-hidden />
          <span>
            This auction is for <span className="font-semibold text-primary-900">{tournamentName ?? "your tournament"}</span>. You can change that under More settings.
          </span>
        </p>
      )}

      <Field label="Auction name" htmlFor="ac-name">
        <TextInput id="ac-name" value={form.name} onChange={(name) => set({ name })} placeholder="Sunday League player auction" maxLength={NAME_MAX} />
      </Field>

      {/* Auction day */}
      <div>
        <div className="grid gap-3 min-[420px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <label htmlFor="ac-day" className={LABEL}>
              Auction day
            </label>
            <input id="ac-day" type="date" value={form.day} min={AT_MIN_DAY} max={AT_MAX_DAY} onChange={(e) => set(e.target.value ? { day: e.target.value } : { day: "", time: "" })} aria-describedby="ac-day-note" className={`${INPUT} ${DATE_INPUT}`} />
          </div>
          <div className="min-w-0">
            <label htmlFor="ac-time" className={LABEL}>
              Start time <span className="font-normal text-primary-500">(optional)</span>
            </label>
            <input id="ac-time" type="time" value={form.time} disabled={!form.day} onChange={(e) => set({ time: e.target.value.slice(0, 5) })} aria-describedby="ac-day-note" className={`${INPUT} ${DATE_INPUT}`} />
          </div>
        </div>
        <p id="ac-day-note" className="mt-1.5 text-[12px] leading-snug text-primary-500">
          {daySaid ? (
            <>
              People see <span className="font-semibold text-primary-800">Auction day: {daySaid}</span>. Times are India time.
            </>
          ) : (
            "Optional. Players and team owners see it on the auction's pages. Times are India time."
          )}
        </p>
        {dayPassed && <p className="mt-1 text-[12px] font-medium leading-snug text-amber-800">That day has passed.</p>}
        {form.day && (
          <button type="button" onClick={() => set({ day: "", time: "" })} className="mt-1 inline-flex min-h-[44px] items-center text-[14px] font-semibold text-primary-700 underline decoration-primary-300 underline-offset-4 hover:text-primary-900">
            Clear the day
          </button>
        )}
      </div>

      {/* Teams */}
      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <p className="text-[13px] font-semibold text-primary-800">Teams</p>
          <p className="text-[12px] tabular-nums text-primary-400">
            {form.teams.length} of {LIMITS.teams}
          </p>
        </div>
        <ol className="space-y-2.5">
          {form.teams.map((t, i) => (
            <li key={i} className="rounded-2xl border border-primary-200 p-2">
              <div className="flex items-start gap-2">
                <button type="button" onClick={() => setPicking(picking === i ? null : i)} aria-expanded={picking === i} aria-label={`Team ${i + 1} colour: change`} className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[14px] font-extrabold ring-2 ring-white ring-offset-1 ring-offset-primary-200" style={{ background: t.color, color: inkOn(t.color) }}>
                  {t.name.trim() ? initials(t.name) : i + 1}
                </button>
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                  <TextInput value={t.name} onChange={(name) => setTeam(i, { name })} placeholder={PLACEHOLDERS[i] ?? `Team ${i + 1}`} maxLength={TEAM_MAX} ariaLabel={`Team ${i + 1} name`} />
                  <input value={t.owner} onChange={(e) => setTeam(i, { owner: e.target.value.slice(0, OWNER_MAX) })} placeholder="Owner's name (optional)" aria-label={`Team ${i + 1} owner's name, optional`} maxLength={OWNER_MAX} autoComplete="off" className="h-11 w-full rounded-xl border border-transparent bg-primary-50 px-3.5 text-[16px] text-primary-900 placeholder:text-[14px] placeholder:text-primary-400 focus:border-primary-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-500/40 sm:h-12" />
                </div>
                {form.teams.length > LIMITS.minTeams && (
                  <button
                    type="button"
                    onClick={() => {
                      setPicking(null);
                      set({ teams: form.teams.filter((_, j) => j !== i) });
                    }}
                    aria-label={`Remove team ${i + 1}`}
                    className="inline-flex h-12 w-10 shrink-0 items-center justify-center rounded-xl text-primary-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </div>
              {picking === i && (
                <div role="radiogroup" aria-label={`Team ${i + 1} colour`} className="mt-2 grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                  {TEAM_COLORS.map((c, n) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={t.color === c}
                      aria-label={`Colour ${n + 1}`}
                      onClick={() => {
                        setTeam(i, { color: c });
                        setPicking(null);
                      }}
                      className="flex aspect-square min-h-[32px] items-center justify-center rounded-full"
                    >
                      <span className={`block h-[78%] w-[78%] rounded-full ${t.color === c ? "ring-2 ring-primary-900 ring-offset-2" : ""}`} style={{ background: c }} />
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
        {form.teams.length < LIMITS.teams && (
          <button type="button" onClick={() => set({ teams: [...form.teams, { name: "", color: nextColor(form.teams.map((t) => t.color)), owner: "" }] })} className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-accent-700 hover:underline">
            <Plus className="h-4 w-4" aria-hidden /> Add a team
          </button>
        )}
      </div>

      {/* Purse */}
      <div>
        <label htmlFor="ac-purse" className={LABEL}>
          Each team&apos;s purse
        </label>
        <div className="mb-2 grid grid-cols-5 gap-1.5">
          {PURSE_CHIPS.map((n) => (
            <button key={n} type="button" aria-pressed={purse === n} onClick={() => set({ purse: String(n) })} className={`press-tight min-h-[44px] rounded-full border-2 px-1 text-[14px] font-bold tabular-nums ${purse === n ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-accent-400"}`}>
              {shortAmount(n)}
            </button>
          ))}
        </div>
        <AmountInput id="ac-purse" value={form.purse} onChange={(v) => set({ purse: v })} unit={unit} describedBy="ac-money" />
        <div className="mt-3">
          <Segmented<Unit>
            ariaLabel="What the purse is counted in"
            value={unit}
            onChange={(u) => set({ unit: u })}
            options={[
              { value: "points", label: "Points" },
              { value: "rupees", label: "Rupees" },
            ]}
          />
        </div>
        <p id="ac-money" className="mt-1.5 text-[12px] leading-snug text-primary-500">
          This is play money for the auction, to keep the bidding fair: nothing is paid on TapTurf.
        </p>
      </div>

      {/* Squad size */}
      <div>
        <p className={LABEL}>Players in each squad</p>
        <div className="grid grid-cols-2 gap-3">
          <Stepper id="ac-min" label="Minimum" value={form.minSquad} min={1} max={LIMITS.squad} onChange={(n) => set({ minSquad: n, maxSquad: Math.max(form.maxSquad, n) })} />
          <Stepper id="ac-max" label="Maximum" value={form.maxSquad} min={1} max={LIMITS.squad} onChange={(n) => set({ maxSquad: n, minSquad: Math.min(form.minSquad, n) })} />
        </div>
        <p className="mt-1.5 text-[12px] leading-snug text-primary-500">Every team has to reach the minimum, and can&apos;t go past the maximum.</p>
      </div>

      {/* Base price */}
      <div>
        <label htmlFor="ac-base" className={LABEL}>
          Base price
        </label>
        <AmountInput id="ac-base" value={form.basePrice} onChange={(v) => set({ basePrice: v })} unit={unit} invalid={purseSmall} describedBy="ac-need" />
        <p id="ac-need" className="mt-1.5 text-[12px] leading-snug text-primary-500">
          Where the bidding on a player starts, unless you give them their own. {base > 0 && <>A team needs at least {money(need, unit)} to fill its squad.</>}
        </p>
        {purseSmall && (
          <p role="alert" className="mt-2 flex items-start gap-2 rounded-2xl bg-red-50 px-3.5 py-3 text-[13px] font-medium leading-snug text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              That is more than the purse of {money(purse, unit)}. Make the purse bigger, or lower the base price or the minimum squad.
            </span>
          </p>
        )}
      </div>

      {/* How bids arrive */}
      <div>
        <p id="ac-mode" className={LABEL}>
          How bids arrive
        </p>
        <div role="radiogroup" aria-labelledby="ac-mode" className="grid gap-2 sm:grid-cols-2">
          {MODES.map(({ value, label, blurb, Icon }) => {
            const on = form.mode === value;
            return (
              <button key={value} type="button" role="radio" aria-checked={on} onClick={() => set({ mode: value })} className={`press-tight flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors ${on ? "border-accent-500 bg-accent-50" : "border-primary-200 bg-white hover:border-accent-400"}`}>
                <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? "bg-accent-500 text-white" : "bg-primary-100 text-primary-700"}`}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-tight text-primary-900">{label}</span>
                  <span className="mt-1 block text-[13px] leading-snug text-primary-600">{blurb}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* More settings */}
      <div className="rounded-2xl bg-primary-50">
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} aria-controls="ac-more" className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 text-left">
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-primary-900">More settings</span>
            <span className="block truncate text-[12px] text-primary-500">{more ? "Bid steps, the clock, the next player, registration" : moreLine}</span>
          </span>
          <ChevronDown className={`h-5 w-5 shrink-0 text-primary-500 transition-transform ${more ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {more && (
          <div id="ac-more" className="space-y-6 px-4 pb-4 pt-1">
            {/* Bid steps */}
            <div>
              <p className="text-[13px] font-semibold text-primary-800">Bid steps</p>
              <p className="mb-2 mt-0.5 text-[12px] leading-snug text-primary-500">How much each new bid adds, growing as the price climbs.</p>
              <div className="space-y-2">
                {steps.map((s, i) => {
                  const last = i === steps.length - 1;
                  return (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-end gap-2">
                      {last ? (
                        <p className="flex h-12 items-center text-[14px] font-semibold text-primary-700">{steps.length > 1 ? "Above that" : "Every bid"}</p>
                      ) : (
                        <label className="block">
                          <span className="mb-1 block text-[12px] font-medium text-primary-500">Bids up to</span>
                          <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={s.upTo} onChange={(e) => setStep(i, { upTo: digits(e.target.value) })} className={`${INPUT} !bg-white tabular-nums`} />
                        </label>
                      )}
                      <label className="block">
                        <span className="mb-1 block text-[12px] font-medium text-primary-500">go up by</span>
                        <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={s.by} onChange={(e) => setStep(i, { by: digits(e.target.value) })} className={`${INPUT} !bg-white tabular-nums`} />
                      </label>
                      {!last ? (
                        <button type="button" onClick={() => set({ steps: steps.filter((_, j) => j !== i) })} aria-label={`Remove step ${i + 1}`} className="inline-flex h-12 w-10 items-center justify-center rounded-xl text-primary-400 hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-5">
                {steps.length < LIMITS.steps && (
                  <button type="button" onClick={addStep} className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-accent-700 hover:underline">
                    <Plus className="h-4 w-4" aria-hidden /> Add a step
                  </button>
                )}
                {form.steps !== null && (
                  <button type="button" onClick={() => set({ steps: null })} className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-primary-600 underline decoration-primary-300 underline-offset-4 hover:text-primary-900">
                    Use the suggested steps
                  </button>
                )}
              </div>
            </div>

            {/* The clock */}
            <div>
              <p className="text-[13px] font-semibold text-primary-800">The clock</p>
              <p className="mb-2 mt-0.5 text-[12px] leading-snug text-primary-500">
                Seconds, from {MIN_TIMER} to {LIMITS.timer}.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[12px] font-medium text-primary-500">When a player comes up</span>
                  <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={form.timer} onChange={(e) => set({ timer: digits(e.target.value, 3) })} className={`${INPUT} !bg-white tabular-nums`} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-medium text-primary-500">After each bid</span>
                  <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={form.bidTimer} onChange={(e) => set({ bidTimer: digits(e.target.value, 3) })} className={`${INPUT} !bg-white tabular-nums`} />
                </label>
              </div>
            </div>

            <Switch id="ac-auto" label="The clock closes each player by itself" hint="When time runs out the player is sold to the highest bid, or goes unsold with none. Off: you bring the hammer down yourself." checked={autoSell} onChange={(v) => set({ autoSell: v })} />

            <div>
              <p id="ac-next" className="mb-1.5 text-[13px] font-semibold text-primary-800">
                Next player
              </p>
              <div role="radiogroup" aria-labelledby="ac-next" className="grid grid-cols-3 gap-1 rounded-xl bg-primary-100 p-1">
                {NEXT.map((o) => (
                  <button key={o.value} type="button" role="radio" aria-checked={form.autoNext === o.value} onClick={() => set({ autoNext: o.value })} className={`min-h-[48px] rounded-lg px-1.5 text-[13px] font-semibold leading-tight transition-colors ${form.autoNext === o.value ? "bg-white text-primary-900 shadow-soft" : "text-primary-600 hover:text-primary-900"}`}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <Switch id="ac-reg" label="Player registration link open" hint="Players can put their own names in on a link you share. Each one waits for your yes before it shows." checked={form.registration} onChange={(v) => set({ registration: v })} />

            {(user || form.tournament) && (
              <div>
                <label htmlFor="ac-tournament" className={LABEL}>
                  For a tournament (optional)
                </label>
                <select id="ac-tournament" value={form.tournament ?? ""} onChange={(e) => set({ tournament: e.target.value || null })} className={`${INPUT} !bg-white`}>
                  <option value="">None</option>
                  {form.tournament && !mine.some((t) => t.code === form.tournament) && <option value={form.tournament}>Your tournament</option>}
                  {mine.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[12px] leading-snug text-primary-500">The auction&apos;s pages link to the tournament.</p>
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        {error && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-[14px] font-medium leading-snug text-red-800 focus:outline-none focus:ring-2 focus:ring-red-300">
            {error.text}
          </p>
        )}
        <button type="submit" disabled={busy} className="press-tight inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-primary-600 px-5 text-[16px] font-semibold text-white hover:bg-primary-900 disabled:opacity-50 sm:text-[17px]">
          {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <Gavel className="h-5 w-5" aria-hidden />}
          {busy ? "Creating" : signedOut ? SIGN_IN_COPY.button : "Create the auction"}
        </button>
        <p className="mt-3 text-center text-[13px] leading-snug text-primary-600">Next you&apos;ll add your players and get the links for the big screen and each team owner.</p>
        <p className="mt-1.5 text-center text-[12px] leading-snug text-primary-500">{LISTED_COPY.createNote}</p>
        {/* Nothing while the sign-in is still being read: no line that changes under the button. */}
        {(user || settled) && <p className="mt-1.5 text-center text-[12px] leading-snug text-primary-500">{signedOut ? SIGN_IN_COPY.why : SIGN_IN_COPY.kept}</p>}
      </div>
    </form>
  );
}
