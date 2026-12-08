"use client";

import { useId, useState } from "react";
import { ALLOWANCE_COPY, ALLOWANCE_NOTE_MAX, allowanceErrorText, holdsLine, readMonthly, readWho, usedLine, whoLine, type Allowance, type AllowanceAnswer } from "@/lib/admin/auctionAllowance";

/**
 * "More auctions for an account", at the foot of the admin's Auctions fold
 * (the site owner, 8 Dec 2026: 2 auctions a month for every account, more
 * arranged by email; lib/admin/auctionAllowance.ts has every word and the
 * checks; GET and POST /api/admin/auctions/allowance). The site owner looks
 * an account up by one of its auctions' codes or its username, sees what it
 * started this month and what holds for it, and gives it its own number a
 * month, with a last day and a note if he likes, or the usual back. Nothing
 * is read until he looks someone up. `who`: a code handed over by the list
 * above ("Set this organiser's limit"). `today`: India's day, to say a
 * number has ended.
 */

const input = "h-11 w-full min-w-0 rounded-xl border border-primary-200 bg-white px-3 text-[15px] text-primary-900 placeholder:text-primary-400 focus:outline-none focus:ring-2 focus:ring-accent-500/40";
const lab = "block text-[12px] font-semibold text-primary-800";
const hint = "mt-1 text-[12px] leading-snug text-primary-500";
const btn = "inline-flex min-h-11 items-center justify-center rounded-full px-4 text-[14px] font-semibold disabled:opacity-50";

type Problem = Parameters<typeof allowanceErrorText>[0];

export function AuctionAllowance({ today, who: asked = "" }: { today: string | null; who?: string }) {
  const id = useId();
  const [who, setWho] = useState(asked);
  /** The account on screen, and what it was looked up by (what a save names). */
  const [found, setFound] = useState<{ by: string; a: Allowance } | null>(null);
  const [monthly, setMonthly] = useState("");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [saved, setSaved] = useState(false);

  // A code handed over by the list replaces what is typed (compared during render, not in an effect).
  const [was, setWas] = useState(asked);
  if (asked !== was) {
    setWas(asked);
    setWho(asked);
    setFound(null);
    setProblem(null);
    setSaved(false);
  }

  const show = (by: string, a: Allowance) => {
    setFound({ by, a });
    setMonthly(a.monthly === null ? "" : String(a.monthly));
    setUntil(a.until ?? "");
    setNote(a.note ?? "");
  };

  const send = async (by: string, init?: RequestInit): Promise<boolean> => {
    setBusy(true);
    setProblem(null);
    setSaved(false);
    try {
      const r = await fetch(init ? "/api/admin/auctions/allowance" : `/api/admin/auctions/allowance?who=${encodeURIComponent(by)}`, { cache: "no-store", ...init });
      const j = (await r.json().catch(() => ({ ok: false, error: "unavailable" }))) as AllowanceAnswer;
      if (j.ok) {
        show(by, j.allowance);
        return true;
      }
      setProblem(j.error);
      if (j.error === "none") setFound(null);
    } catch {
      setProblem("network");
    } finally {
      setBusy(false);
    }
    return false;
  };

  const find = () => {
    const by = readWho(who);
    if (!by) {
      setFound(null);
      return setProblem("who");
    }
    void send(by);
  };

  const save = async (usual: boolean) => {
    if (!found || busy) return;
    const n = usual ? null : readMonthly(monthly);
    if (n === "bad") return setProblem("monthly");
    const ok = await send(found.by, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ who: found.by, monthly: n, until: n === null ? null : until || null, note: usual ? null : note }),
    });
    if (ok) setSaved(true);
  };

  const a = found?.a;

  return (
    <section className="rounded-2xl border border-primary-200 bg-white p-3.5" data-auction-allowance>
      <h3 className="text-[12px] font-bold text-primary-600">{ALLOWANCE_COPY.title}</h3>
      <p className="mt-1 text-[13px] leading-snug text-primary-600">{ALLOWANCE_COPY.intro}</p>

      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          find();
        }}
      >
        <label htmlFor={`${id}-who`} className={lab}>
          {ALLOWANCE_COPY.whoLabel}
        </label>
        <div className="mt-1 flex gap-2">
          <input id={`${id}-who`} value={who} onChange={(e) => setWho(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby={`${id}-who-h`} className={input} />
          <button type="submit" disabled={busy} className={`${btn} shrink-0 bg-primary-900 text-white hover:bg-primary-700`}>
            {ALLOWANCE_COPY.find}
          </button>
        </div>
        <p id={`${id}-who-h`} className={hint}>
          {ALLOWANCE_COPY.whoHint}
        </p>
      </form>

      {a && (
        <div className="mt-3 border-t border-primary-100 pt-3" data-allowance-found>
          <p className="text-[15px] font-semibold text-primary-900 [overflow-wrap:anywhere]">{whoLine(a)}</p>
          <p className="text-[13px] leading-snug text-primary-700 tabular-nums">{usedLine(a)}</p>
          {!a.own && <p className="text-[13px] leading-snug text-primary-700 tabular-nums">{holdsLine(a, today)}</p>}
          {a.note && <p className="text-[13px] leading-snug text-primary-600 [overflow-wrap:anywhere]">Note: {a.note}</p>}

          {!a.own && (
            <form
              className="mt-3 grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void save(false);
              }}
            >
              <div>
                <label htmlFor={`${id}-n`} className={lab}>
                  {ALLOWANCE_COPY.monthlyLabel}
                </label>
                <input id={`${id}-n`} value={monthly} onChange={(e) => setMonthly(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" pattern="[0-9]*" autoComplete="off" aria-describedby={`${id}-n-h`} className={`${input} mt-1 tabular-nums`} />
                <p id={`${id}-n-h`} className={hint}>
                  {ALLOWANCE_COPY.monthlyHint}
                </p>
              </div>
              <div>
                <label htmlFor={`${id}-d`} className={lab}>
                  {ALLOWANCE_COPY.untilLabel}
                </label>
                <input id={`${id}-d`} type="date" value={until} min={today ?? undefined} onChange={(e) => setUntil(e.target.value)} aria-describedby={`${id}-d-h`} className={`${input} mt-1 block appearance-none`} />
                <p id={`${id}-d-h`} className={hint}>
                  {ALLOWANCE_COPY.untilHint}
                </p>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`${id}-t`} className={lab}>
                  {ALLOWANCE_COPY.noteLabel}
                </label>
                <input id={`${id}-t`} value={note} onChange={(e) => setNote(e.target.value.slice(0, ALLOWANCE_NOTE_MAX))} autoComplete="off" aria-describedby={`${id}-t-h`} className={`${input} mt-1`} />
                <p id={`${id}-t-h`} className={hint}>
                  {ALLOWANCE_COPY.noteHint}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <button type="submit" disabled={busy} className={`${btn} bg-primary-900 text-white hover:bg-primary-700`}>
                  {ALLOWANCE_COPY.save}
                </button>
                {a.monthly !== null && (
                  <button type="button" disabled={busy} onClick={() => void save(true)} className={`${btn} border border-primary-200 text-primary-800 hover:bg-primary-50`}>
                    {ALLOWANCE_COPY.usual}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}

      <p role="status" aria-live="polite" className={`mt-2 text-[13px] leading-snug ${problem ? (problem === "not_set_up" ? "text-primary-500" : "text-red-600") : "text-emerald-700"}`}>
        {problem ? allowanceErrorText(problem) : saved ? ALLOWANCE_COPY.saved : ""}
      </p>
    </section>
  );
}
