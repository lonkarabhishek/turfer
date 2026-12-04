"use client";

import { useEffect, useId, useState } from "react";
import { Check, Loader2, Sparkles, Undo2 } from "lucide-react";
import { anonId } from "@/components/ask/AskProvider";
import { trackTool } from "@/lib/analytics/tools";
import { ASSIST_COPY, ASSIST_TEXT_MAX, ASSIST_TEXT_MIN, assistOffers, assistPreview, didOf, withOffer, type AssistField, type AssistResult } from "@/lib/tournament/assist";
import type { Draft } from "@/lib/tournament/draft";

const TOOL = "live_tournament";
/** The route answers or gives up within 15 seconds; a little longer for the trip. */
const WAIT_MS = 20_000;

/** India's day, for the dates the rules take (the choices on the card set none). */
const indiaDay = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/**
 * The setup helper on /tournament/new (the site owner, 4 Dec 2026: "let
 * AI help here ... whatever the user types help him make the tournament
 * easily. Gen UI can be useful here"). The organiser says what they want;
 * POST /api/tournament/draft reads it and sends the form back filled in,
 * and the card under the box is drawn from that answer: what was set,
 * anything that could not be done as asked, the plan it now makes (from
 * the same engine that makes the fixtures) and, for what the message left
 * unsaid, the choices this tournament can take as buttons. Every word and
 * every choice is the site's own (lib/tournament/assist.ts); the model's
 * text is never shown. Nothing is created here: the form below holds it
 * all and is sent as before. Undo puts the form back as it was.
 *
 * It sits inside the create form, so its button is a plain button and
 * Enter is handled here (no form of its own).
 */
export function TournamentAssist({ form, userId, onApply, onSignIn, onBusy, disabled = false }: { form: Draft; userId: string | null; onApply: (d: Draft) => void; onSignIn: () => void; /** While a message is being read: the form below is held still, so nothing typed meanwhile is lost to the answer. */ onBusy?: (busy: boolean) => void; disabled?: boolean }) {
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signIn, setSignIn] = useState(false);
  /** The last answer, with the form as it was before it. */
  const [last, setLast] = useState<{ said: AssistField[]; notes: string[]; before: Draft; settledBefore: AssistField[]; /** The form as the answer (and any choice on the card) left it: Undo is offered only while it is still that. */ after: string } | null>(null);
  /** What a message has already said, so the card does not ask about it again. */
  const [settled, setSettled] = useState<AssistField[]>([]);
  const [example, setExample] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setExample((i) => (i + 1) % ASSIST_COPY.examples.length), 4000);
    return () => clearInterval(t);
  }, []);

  const run = async () => {
    const v = text.replace(/\s+/g, " ").trim();
    if (v.length < ASSIST_TEXT_MIN || busy || disabled) return;
    setBusy(true);
    onBusy?.(true);
    setError(null);
    setSignIn(false);
    // A timer of our own: AbortSignal.timeout is not in every browser people play cricket with.
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), WAIT_MS);
    try {
      const r = await fetch("/api/tournament/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: v, form, ...(userId ? { uid: userId } : { aid: anonId() }) }),
        signal: stop.signal,
      });
      if (r.status === 401) {
        setSignIn(true);
        return;
      }
      if (!r.ok) {
        setError(r.status === 429 ? ASSIST_COPY.busy : r.status === 503 ? ASSIST_COPY.off : ASSIST_COPY.failed);
        return;
      }
      const out = (await r.json()) as AssistResult;
      setLast({ said: out.said, notes: out.notes, before: form, settledBefore: settled, after: JSON.stringify(out.form) });
      // A new kind of tournament starts the questions again: what was said for a league says nothing about a tri-series.
      const sameKind = (out.form.kind === "playoffs" ? "league" : out.form.kind) === (form.kind === "playoffs" ? "league" : form.kind);
      setSettled(sameKind ? [...new Set([...settled, ...out.said])] : out.said);
      onApply(out.form);
      setText("");
      trackTool("tool_action", TOOL, { action: "assist", set: out.did.length, notes: out.notes.length });
    } catch {
      setError(ASSIST_COPY.failed);
    } finally {
      clearTimeout(timer);
      setBusy(false);
      onBusy?.(false);
    }
  };

  const preview = last ? assistPreview(form) : null;
  // What is set, from the form as it was before the message to the form as it is now: a choice tapped on the card, or a change made in the form below, shows here too.
  const did = last ? didOf(last.before, form, last.said) : [];
  const offers = last ? assistOffers(form, settled) : [];
  // Undo puts the whole form back as it was before the message, so it is offered only until something is changed by hand below.
  const untouched = !!last && JSON.stringify(form) === last.after;
  const chip = (on: boolean) => `press-tight min-h-11 px-3.5 rounded-full border text-[14px] font-semibold ${on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-accent-400"}`;

  return (
    <section aria-labelledby={`${id}-t`} className="rounded-2xl border-2 border-primary-200 bg-white p-3.5">
      <p id={`${id}-t`} className="text-[13px] font-semibold text-primary-900 inline-flex items-center gap-1.5">
        <Sparkles className="w-4 h-4 text-accent-600" aria-hidden /> {ASSIST_COPY.title}
      </p>
      <p id={`${id}-h`} className="mt-0.5 text-[12px] text-primary-500">
        {last ? ASSIST_COPY.again : ASSIST_COPY.hint}
      </p>
      <div className="mt-2 flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends, except while a word is still being composed (Hindi and Marathi keyboards).
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void run();
            }
          }}
          rows={2}
          maxLength={ASSIST_TEXT_MAX}
          placeholder={ASSIST_COPY.examples[example]}
          aria-labelledby={`${id}-t`}
          aria-describedby={`${id}-h`}
          enterKeyHint="send"
          className="min-w-0 flex-1 resize-none rounded-xl bg-primary-50 border border-primary-200 px-3 py-2.5 text-[16px] leading-snug text-primary-900 placeholder:text-primary-400 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white"
        />
        <button type="button" onClick={() => void run()} disabled={busy || disabled || text.trim().length < ASSIST_TEXT_MIN} className="press-tight h-12 px-4 shrink-0 inline-flex items-center justify-center rounded-full bg-primary-900 text-white text-[14px] font-bold hover:bg-accent-600 disabled:opacity-40 disabled:hover:bg-primary-900">
          {busy ? <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-label="Working on it" /> : ASSIST_COPY.button}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-[13px] text-red-700">
          {error}
        </p>
      )}
      {signIn && (
        <div role="status" className="mt-2 rounded-xl bg-primary-50 px-3 py-2.5">
          <p className="text-[13px] text-primary-700">{ASSIST_COPY.signInWhy}</p>
          <button type="button" onClick={onSignIn} className="press-tight mt-2 inline-flex items-center h-11 px-4 rounded-full bg-primary-900 text-white text-[14px] font-bold hover:bg-accent-600">
            {ASSIST_COPY.signIn}
          </button>
        </div>
      )}

      {last && preview && (
        <div role="status" aria-live="polite" className="mt-3 rounded-xl bg-primary-50 p-3 space-y-3">
          {did.length > 0 ? (
            <div>
              <p className="text-[12px] font-bold uppercase tracking-wide text-primary-500">{ASSIST_COPY.did}</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {did.map((d) => (
                  <li key={d} className="inline-flex items-center gap-1 rounded-full bg-white border border-primary-200 px-2.5 py-1 text-[13px] font-semibold text-primary-900">
                    <Check className="w-3.5 h-3.5 text-accent-600 shrink-0" aria-hidden /> {d}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            last.notes.length === 0 && <p className="text-[14px] text-primary-700">{ASSIST_COPY.nothing}</p>
          )}
          {last.notes.length > 0 && (
            <ul className="space-y-1">
              {last.notes.map((n) => (
                <li key={n} className="text-[13px] leading-snug text-primary-700">
                  {n}
                </li>
              ))}
            </ul>
          )}

          <div className="rounded-lg bg-white border border-primary-200 px-3 py-2.5">
            <p className="text-[14px] font-semibold text-primary-900">{preview.summary}</p>
            {preview.opens.length > 0 && (
              <p className="mt-1 text-[13px] text-primary-600">
                Starts with {preview.opens.join(", ")}
                {preview.more > 0 ? `, then ${preview.more} more.` : "."}
              </p>
            )}
            {preview.after && <p className="mt-1 text-[13px] text-primary-600">{preview.after}</p>}
          </div>

          {offers.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[12px] font-bold uppercase tracking-wide text-primary-500">{ASSIST_COPY.pick}</p>
              {offers.map((o) =>
                o.field === "teams" ? (
                  <p key={o.field} className="text-[13px] leading-snug text-primary-700">
                    {o.label}
                  </p>
                ) : (
                  <div key={o.field} role="group" aria-label={o.label}>
                    <p className="text-[13px] font-semibold text-primary-800 mb-1.5">{o.label}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {o.choices.map((c) => (
                        <button key={String(c.value)} type="button" aria-pressed={o.value === c.value} disabled={disabled} onClick={() => {
                          const picked = withOffer(form, o.field, c.value, indiaDay());
                          setLast({ ...last, after: JSON.stringify(picked) });
                          onApply(picked);
                        }} className={chip(o.value === c.value)}>
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ),
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] leading-snug text-primary-500">{ASSIST_COPY.check}</p>
            {untouched && (
            <button
              type="button"
              onClick={() => {
                onApply(last.before);
                setSettled(last.settledBefore);
                setLast(null);
                trackTool("tool_action", TOOL, { action: "assist_undo" });
              }}
              className="press-tight shrink-0 inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full border border-primary-200 bg-white text-[13px] font-bold text-primary-800 hover:border-accent-500"
            >
              <Undo2 className="w-4 h-4" aria-hidden /> {ASSIST_COPY.undo}
            </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
