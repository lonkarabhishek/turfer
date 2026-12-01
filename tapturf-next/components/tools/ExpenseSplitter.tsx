"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Link2, MessageCircle, Minus, Plus, RotateCcw, Share2, Trash2 } from "lucide-react";
import { trackTool } from "@/lib/analytics/tools";
import { ToolCta } from "./ToolCta";
import { Field, SecondaryButton, TextInput } from "./inputs";
import {
  DRAFT_KEY,
  EXPENSE_COPY as C,
  LIMITS,
  TOOL_PATH,
  extraLine,
  freshSplit,
  nameOf,
  paidLines,
  readDraft,
  rupees,
  settle,
  splitFromHash,
  splitLink,
  summaryText,
  tidy,
  transferLines,
  withPlayers,
  type Split,
} from "@/lib/tools/expenses";

/**
 * The Match Expense Splitter (the site owner, 1 Dec 2026; every rule and
 * word is lib/tools/expenses.ts): how many played, what was paid and by
 * whom, and at once what each owes and who pays whom. Shared as plain text
 * (the phone's share sheet, else WhatsApp) with a link that carries the
 * split after the #, which opens it here for whoever gets it. Nothing is
 * sent to TapTurf: the split is worked out on the phone and kept in this
 * browser only (DRAFT_KEY), so a reload does not lose it.
 */

const TOOL = "expense_splitter";
const input = "w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white transition-colors";

export function ExpenseSplitter({ cta }: { cta: { label: string; href: string } }) {
  const [split, setSplit] = useState<Split>(freshSplit);
  const [ready, setReady] = useState(false);
  /** Something was changed here: only then is the kept split written over (a shared link just looked at leaves it alone). */
  const [dirty, setDirty] = useState(false);
  const [shared, setShared] = useState(false);
  const [names, setNames] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const used = useRef(false);
  const sayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A split in the link is shown instead of the one kept here, which stays kept until the visitor changes something.
  useEffect(() => {
    // A split in the link is read and taken off the address at once, before anything is counted for analytics:
    // the part after the # holds the names and amounts, and must never be sent anywhere.
    const fromLink = splitFromHash(window.location.hash);
    if (window.location.hash.startsWith("#s=")) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    const t = setTimeout(() => {
      trackTool("tool_opened", TOOL);
      let kept: Split | null = null;
      try {
        kept = readDraft(window.localStorage.getItem(DRAFT_KEY));
      } catch {
        // Storage blocked: the tool works the same, it just starts fresh.
      }
      const start = fromLink ?? kept;
      if (start) {
        setSplit(start);
        setNames(start.players.some((p) => p));
      }
      if (fromLink) setShared(true);
      setCanShare(typeof navigator.share === "function");
      setReady(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!ready || !dirty) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(split));
    } catch {
      // Private window or storage full: nothing is kept.
    }
  }, [split, ready, dirty]);

  useEffect(
    () => () => {
      if (sayTimer.current) clearTimeout(sayTimer.current);
    },
    [],
  );

  const result = useMemo(() => settle(split), [split]);

  const change = (next: Split) => {
    if (!used.current) {
      used.current = true;
      trackTool("tool_used", TOOL);
    }
    setDirty(true);
    setSplit(next);
  };
  const setExpense = (i: number, patch: Partial<Split["expenses"][number]>) => change({ ...split, expenses: split.expenses.map((e, k) => (k === i ? { ...e, ...patch } : e)) });
  const say = (text: string) => {
    setSaid(text);
    if (sayTimer.current) clearTimeout(sayTimer.current);
    sayTimer.current = setTimeout(() => setSaid(null), 2500);
  };

  const link = () => splitLink(tidy(split), `${window.location.origin}${TOOL_PATH}`);
  const text = () => (result ? summaryText(split, result, link()) : "");
  const counts = () => ({ players: split.players.length, expenses: split.expenses.filter((e) => e.amount > 0).length });

  // The phone's own share sheet where there is one; WhatsApp is its own button (a real link, so nothing can block it).
  const share = async () => {
    if (!result) return;
    trackTool("tool_result_generated", TOOL, counts());
    try {
      await navigator.share({ text: text() });
    } catch {
      /* closed the share sheet */
    }
  };
  const copy = async (what: string, done: string, action: string) => {
    if (!result) return;
    trackTool("tool_action", TOOL, { action });
    try {
      await navigator.clipboard.writeText(what);
      say(done);
    } catch {
      window.prompt(C.copy, what);
    }
  };
  const reset = () => {
    setDirty(true);
    setSplit(freshSplit());
    setNames(false);
    setShared(false);
  };

  const n = split.players.length;
  const stepper = "press-tight size-11 inline-flex items-center justify-center rounded-full border border-primary-200 bg-white text-primary-800 hover:border-accent-400 disabled:opacity-40";

  return (
    <div className="rounded-3xl border border-primary-200 bg-white p-4 sm:p-6 shadow-soft">
      {shared && (
        <p role="status" className="mb-4 rounded-xl bg-accent-50 border border-accent-200 px-3.5 py-2.5 text-[13px] text-accent-900 leading-snug">
          {C.opened}
        </p>
      )}

      <Field label={C.matchName} htmlFor="ex-title">
        <TextInput id="ex-title" value={split.title} onChange={(v) => change({ ...split, title: v })} placeholder={C.matchHint} maxLength={LIMITS.title} />
      </Field>

      <div className="mt-4">
        <p id="ex-players" className="text-[13px] font-semibold text-primary-800 mb-1.5">
          {C.players}
        </p>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="One player fewer" disabled={n <= 2} onClick={() => change(withPlayers(split, n - 1))} className={stepper}>
            <Minus className="w-4 h-4" aria-hidden />
          </button>
          <p aria-live="polite" aria-labelledby="ex-players" className="min-w-16 text-center font-display text-2xl text-primary-900 tabular-nums">
            {n}
          </p>
          <button type="button" aria-label="One more player" disabled={n >= LIMITS.players} onClick={() => change(withPlayers(split, n + 1))} className={stepper}>
            <Plus className="w-4 h-4" aria-hidden />
          </button>
          <button type="button" aria-expanded={names} onClick={() => setNames((v) => !v)} className="ml-auto min-h-11 px-2 text-[14px] font-semibold text-accent-700 hover:underline">
            {names ? "Hide names" : "Add names"}
          </button>
        </div>
        {names && (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {split.players.map((p, i) => (
              <input
                key={i}
                type="text"
                value={p}
                onChange={(e) => change({ ...split, players: split.players.map((x, k) => (k === i ? e.target.value.slice(0, LIMITS.name) : x)) })}
                placeholder={`Player ${i + 1}`}
                aria-label={`Name of player ${i + 1}`}
                maxLength={LIMITS.name}
                autoComplete="off"
                className={input}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mt-5">
        <p className="text-[13px] font-semibold text-primary-800 mb-1.5">{C.expenses}</p>
        <ul className="space-y-2.5">
          {split.expenses.map((e, i) => (
            <li key={i} className="rounded-2xl border border-primary-200 p-3">
              <div className="grid grid-cols-[1fr_7.5rem] gap-2">
                <div>
                  <label htmlFor={`ex-what-${i}`} className="sr-only">
                    {C.what}
                  </label>
                  <input id={`ex-what-${i}`} type="text" value={e.what} onChange={(ev) => setExpense(i, { what: ev.target.value.slice(0, LIMITS.what) })} placeholder={C.whatHint} maxLength={LIMITS.what} autoComplete="off" className={input} />
                </div>
                <div className="relative">
                  <label htmlFor={`ex-amount-${i}`} className="sr-only">
                    {C.amount}
                  </label>
                  <span aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[16px] text-primary-500">
                    ₹
                  </span>
                  <input
                    id={`ex-amount-${i}`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={e.amount ? String(e.amount) : ""}
                    onChange={(ev) => setExpense(i, { amount: Math.min(LIMITS.amount, Number(ev.target.value.replace(/[^0-9]/g, "").slice(0, 6)) || 0) })}
                    placeholder="0"
                    autoComplete="off"
                    className={`${input} pl-8 tabular-nums`}
                  />
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <label htmlFor={`ex-by-${i}`} className="shrink-0 text-[13px] text-primary-600">
                  {C.paidBy}
                </label>
                <select id={`ex-by-${i}`} value={e.by} onChange={(ev) => setExpense(i, { by: Number(ev.target.value) })} className={`${input} h-11 min-w-0 flex-1 pr-8`}>
                  {split.players.map((_, k) => (
                    <option key={k} value={k}>
                      {nameOf(split, k)}
                    </option>
                  ))}
                </select>
                {split.expenses.length > 1 && (
                  <button type="button" aria-label={`${C.remove} ${e.what || C.whatHint}`} onClick={() => change({ ...split, expenses: split.expenses.filter((_, k) => k !== i) })} className="press-tight size-11 shrink-0 inline-flex items-center justify-center rounded-full text-primary-500 hover:bg-primary-100 hover:text-primary-900">
                    <Trash2 className="w-4 h-4" aria-hidden />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {split.expenses.length < LIMITS.expenses && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <SecondaryButton onClick={() => change({ ...split, expenses: [...split.expenses, { what: "", amount: 0, by: 0 }] })}>
              <Plus className="w-4 h-4" aria-hidden /> {C.addExpense}
            </SecondaryButton>
            {C.quick
              .filter((q) => !split.expenses.some((e) => e.what.trim().toLowerCase() === q.toLowerCase()))
              .slice(0, 3)
              .map((q) => (
                <button key={q} type="button" onClick={() => change({ ...split, expenses: [...split.expenses, { what: q, amount: 0, by: 0 }] })} className="press-tight min-h-11 px-3.5 rounded-full bg-primary-100 text-[13px] font-semibold text-primary-700 hover:bg-primary-200">
                  + {q}
                </button>
              ))}
          </div>
        )}
      </div>

      <div className="mt-5 rounded-2xl bg-primary-900 text-white p-4" aria-live="polite">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-primary-300">{C.result}</p>
        {result ? (
          <>
            <p className="mt-1 font-display text-3xl tabular-nums">
              {rupees(result.each)} <span className="text-[15px] font-sans text-primary-200">each</span>
            </p>
            <p className="text-[14px] text-primary-200">
              {rupees(result.total)} between {n} players
            </p>
            {extraLine(split, result) && <p className="mt-1 text-[13px] text-accent-300">{extraLine(split, result)}</p>}
            <p className="mt-3 text-[12px] font-semibold uppercase tracking-wide text-primary-300">{C.paid}</p>
            <ul className="mt-1 space-y-0.5 text-[15px]">
              {paidLines(split, result).map((l, i) => (
                <li key={i} className="break-words">
                  {l}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] font-semibold uppercase tracking-wide text-primary-300">{C.settle}</p>
            {result.transfers.length ? (
              <ul className="mt-1 space-y-0.5 text-[15px]">
                {transferLines(split, result).map((l, i) => (
                  <li key={i} className="break-words">
                    {l}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[15px]">{C.settled}</p>
            )}
          </>
        ) : (
          <p className="mt-1 text-[15px] text-primary-200">{C.empty}</p>
        )}
      </div>

      <div className="mt-4 flex flex-col sm:flex-row sm:flex-wrap gap-2">
        <a
          href="https://wa.me/"
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!result}
          onClick={(e) => {
            if (!result) return e.preventDefault();
            // Written on the tap, so the link carries the split as it stands.
            e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(text())}`;
            trackTool("tool_result_generated", TOOL, counts());
          }}
          className={`press-tight inline-flex w-full sm:w-auto items-center justify-center gap-1.5 h-12 px-6 rounded-full bg-accent-500 text-white text-[15px] font-bold hover:bg-accent-600 transition-colors ${result ? "" : "opacity-40 pointer-events-none"}`}
        >
          <MessageCircle className="w-4 h-4" aria-hidden /> {C.whatsapp}
        </a>
        {canShare && (
          <SecondaryButton onClick={() => void share()} disabled={!result} className="w-full sm:w-auto">
            <Share2 className="w-4 h-4" aria-hidden /> {C.share}
          </SecondaryButton>
        )}
        <SecondaryButton onClick={() => void copy(text(), C.copied, "copy")} disabled={!result} className="w-full sm:w-auto">
          <Copy className="w-4 h-4" aria-hidden /> {C.copy}
        </SecondaryButton>
        <SecondaryButton onClick={() => void copy(link(), C.linkCopied, "copy_link")} disabled={!result} className="w-full sm:w-auto">
          <Link2 className="w-4 h-4" aria-hidden /> {C.copyLink}
        </SecondaryButton>
        <button type="button" onClick={reset} className="min-h-11 px-3 inline-flex items-center justify-center gap-1.5 text-[14px] font-medium text-primary-600 hover:text-primary-900">
          <RotateCcw className="w-4 h-4" aria-hidden /> {C.reset}
        </button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-[13px] text-accent-700">
        {said && (
          <>
            <Check className="inline w-4 h-4 -mt-0.5" aria-hidden /> {said}
          </>
        )}
      </p>
      <p className="text-[12px] text-primary-400 leading-snug">{C.kept}</p>

      <ToolCta tool={TOOL} label={cta.label} href={cta.href} />
    </div>
  );
}
