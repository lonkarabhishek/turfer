"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Check, ClipboardPaste, Copy, Loader2, MailCheck, Send, Sparkles } from "lucide-react";
import { prefillFromText, readPrefill, type Prefill } from "@/lib/corporate/prefill";
import {
  CORPORATE_API,
  CORPORATE_COPY as C,
  FIELDS,
  HOURS,
  KINDS,
  LIMITS,
  NEEDS,
  SPORTS,
  START_TIMES,
  addDays,
  checkDraft,
  clockWords,
  emptyDraft,
  hoursWords,
  indiaDay,
  mailtoFor,
  needFacts,
  requestBody,
  type CorporateDraft,
  type CorporateField,
  type CorporateReply,
  type CorporateRequest,
} from "@/lib/corporate/request";

/**
 * The form on /corporate-turf-booking (lib/corporate/request.ts has what a
 * request is and every word; the site owner, 8 Dec 2026). At the top, for
 * someone working with an assistant: the prompt to paste into Copilot,
 * ChatGPT or Claude, and a box for what the assistant answered. A link the
 * assistant wrote opens this page with the answers in its fragment
 * (lib/corporate/prefill.ts): they are put in the form and taken off the
 * address at once, so a name, an email and a number sit in no log and no
 * history entry. Nothing is sent until the person presses Send.
 *
 * Plain controls on purpose (inputs, selects, checkboxes, each with a
 * label, a name and the browser's own autofill hints): a person's
 * autofill, a screen reader and an assistant that drives a browser all
 * read it the same way. What is typed is held in memory only.
 */

const INPUT = "block h-12 w-full min-w-0 rounded-xl border border-primary-200 bg-primary-50 px-3.5 text-[16px] text-primary-900 placeholder:text-primary-400 transition-colors focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-500/40";
const LABEL = "block text-[13px] font-semibold text-primary-800";
const HINT = "mt-1 text-[12px] leading-snug text-primary-500";
const ERR = "mt-1 text-[13px] font-medium leading-snug text-red-700";
const CARD = "rounded-3xl border border-primary-200 bg-white p-4 shadow-soft sm:p-6";

type Errors = Partial<Record<CorporateField, string>>;
type Done = { ref: string | null; mailed: boolean; request: CorporateRequest };

function Row({ id, label, hint, error, children, className = "" }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {hint && !error && (
        <p id={`${id}-h`} className={HINT}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-e`} role="alert" className={ERR}>
          {error}
        </p>
      )}
    </div>
  );
}

export function CorporateForm({ prompt }: { prompt: string }) {
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const [draft, setDraft] = useState<CorporateDraft>(emptyDraft);
  const [errors, setErrors] = useState<Errors>({});
  /** India's today, known once the page is awake: the day picker's first and last day. */
  const [today, setToday] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"failed" | "busy" | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState("");
  /** What a link or a paste filled in: how many fields, or 0 for a paste nothing could be read from. */
  const [filled, setFilled] = useState<number | null>(null);
  /** The field no person sees (lib/corporate/route.ts). */
  const [trap, setTrap] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<CorporateDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const take = (p: Prefill) => {
    setFilled(p.fields.length);
    if (p.fields.length) {
      setDraft((d) => ({ ...d, ...p.draft }));
      setErrors({});
    }
    return p.fields.length > 0;
  };

  // Answers an assistant put in the link: into the form, and off the address at once.
  useEffect(() => {
    const t = setTimeout(() => {
      setToday(indiaDay(Date.now()));
      const { hash, search } = window.location;
      if (hash.length < 2 && search.length < 2) return;
      const got = readPrefill(hash, search);
      if (!got.fields.length) return;
      setFilled(got.fields.length);
      setDraft((d) => ({ ...d, ...got.draft }));
      try {
        window.history.replaceState(window.history.state, "", window.location.pathname);
      } catch {
        /* the address stays as it was */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // No clipboard here: the prompt is on the page to select by hand.
      setCopied(false);
    }
  };

  const fill = () => {
    if (take(prefillFromText(pasted))) {
      setPasted("");
      formRef.current?.scrollIntoView({ block: "start" });
    }
  };

  const submit = async () => {
    if (busy) return;
    setProblem(null);
    const checked = checkDraft(draft, indiaDay(Date.now()));
    if (!checked.request) {
      setErrors(checked.errors);
      const firstBad = FIELDS.find((f) => checked.errors[f]);
      if (firstBad) document.getElementById(id(firstBad))?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    let reply: CorporateReply | null = null;
    let status = 0;
    try {
      const res = await fetch(CORPORATE_API, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(requestBody(draft, trap)) });
      status = res.status;
      reply = (await res.json().catch(() => null)) as CorporateReply | null;
    } catch {
      reply = null;
    }
    setBusy(false);
    if (reply?.ok) return setDone({ ref: reply.ref, mailed: reply.mailed, request: checked.request });
    if (reply && !reply.ok && reply.error === "bad" && reply.fields?.length) {
      const e: Errors = {};
      for (const f of reply.fields) e[f] = C.form.fix;
      return setErrors(e);
    }
    setProblem(status === 429 || (reply && !reply.ok && reply.error === "busy") ? "busy" : "failed");
  };

  if (done) {
    const r = done.request;
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className={`${CARD} focus:outline-none`} data-corporate-sent>
        <p className="flex items-center gap-2.5 font-display text-[22px] font-bold leading-tight text-primary-900">
          <MailCheck className="h-6 w-6 shrink-0 text-accent-600" aria-hidden />
          {C.sent.title}
        </p>
        <p className="mt-2 text-[15px] leading-relaxed text-primary-700">{done.mailed ? C.sent.mailed(r.email) : C.sent.notMailed(r.email)}</p>
        <dl className="mt-4 divide-y divide-primary-100 rounded-2xl border border-primary-200 px-4">
          {done.ref && (
            <div className="flex gap-3 py-2.5 text-[14px]">
              <dt className="w-28 shrink-0 text-primary-500">{C.sent.ref}</dt>
              <dd className="min-w-0 font-semibold tabular-nums text-primary-900">{done.ref}</dd>
            </div>
          )}
          {needFacts(r).map((f) => (
            <div key={f.label} className="flex gap-3 py-2.5 text-[14px]">
              <dt className="w-28 shrink-0 text-primary-500">{f.label}</dt>
              <dd className="min-w-0 font-semibold text-primary-900 [overflow-wrap:anywhere]">{f.value}</dd>
            </div>
          ))}
        </dl>
        <button
          type="button"
          onClick={() => {
            setDone(null);
            setFilled(null);
            setDraft((d) => emptyDraft({ company: d.company, name: d.name, email: d.email, phone: d.phone, whatsapp: d.whatsapp, city: d.city }));
          }}
          className="mt-4 inline-flex min-h-[48px] items-center text-[15px] font-semibold text-accent-700 underline decoration-accent-300 underline-offset-4 hover:text-accent-800"
        >
          {C.sent.again}
        </button>
      </div>
    );
  }

  const invalid = (f: CorporateField) => (errors[f] ? { "aria-invalid": true as const, "aria-describedby": id(`${f}-e`) } : {});
  const bad = (f: CorporateField) => (errors[f] ? " !border-red-400" : "");
  const anyError = Object.keys(errors).length > 0;

  return (
    <div className="space-y-5">
      {/* For someone working with an assistant: the prompt, and where its answer goes. */}
      <section className="rounded-3xl border border-accent-200 bg-accent-50/60 p-4 sm:p-6" aria-labelledby={id("ai")} data-corporate-ai>
        <h2 id={id("ai")} className="flex items-center gap-2 font-display text-[18px] font-bold leading-snug text-primary-900">
          <Sparkles className="h-5 w-5 shrink-0 text-accent-600" aria-hidden />
          {C.ai.title}
        </h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-primary-700">{C.ai.lead}</p>
        <pre tabIndex={0} aria-label="The prompt to copy" className="mt-3 max-h-52 overflow-auto whitespace-pre-wrap rounded-2xl border border-primary-200 bg-white p-3.5 font-mono text-[12px] leading-relaxed text-primary-800 [overflow-wrap:anywhere] focus:outline-none focus:ring-2 focus:ring-accent-500/40" data-corporate-prompt>
          {prompt}
        </pre>
        <button type="button" onClick={() => void copy()} className="press-tight mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary-900 px-5 text-[15px] font-semibold text-white hover:bg-primary-700 sm:w-auto">
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          <span aria-live="polite">{copied ? C.ai.copied : C.ai.copy}</span>
        </button>

        <div className="mt-4 border-t border-accent-200 pt-4">
          <label htmlFor={id("paste")} className={LABEL}>
            {C.ai.paste}
          </label>
          <textarea id={id("paste")} value={pasted} onChange={(e) => setPasted(e.target.value.slice(0, 6000))} rows={3} placeholder={C.ai.pasteHint} autoComplete="off" spellCheck={false} className="mt-1.5 block w-full rounded-xl border border-primary-200 bg-white px-3.5 py-3 text-[16px] leading-snug text-primary-900 placeholder:text-primary-400 focus:outline-none focus:ring-2 focus:ring-accent-500/40" />
          <button type="button" onClick={fill} disabled={!pasted.trim()} className="press-tight mt-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-primary-300 bg-white px-4 text-[14px] font-semibold text-primary-900 hover:bg-primary-50 disabled:opacity-50">
            <ClipboardPaste className="h-4 w-4" aria-hidden />
            {C.ai.fill}
          </button>
        </div>
        <p role="status" aria-live="polite" className={`mt-2 text-[14px] font-semibold leading-snug ${filled === 0 ? "text-red-700" : "text-primary-900"}`}>
          {filled === null ? "" : filled === 0 ? C.ai.filledNone : C.ai.filled}
        </p>
      </section>

      <form
        ref={formRef}
        noValidate
        className={`${CARD} scroll-mt-24 space-y-6`}
        aria-label="Corporate turf request"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        data-corporate-form
      >
        <fieldset className="space-y-4">
          <legend className="font-display text-[18px] font-bold text-primary-900">{C.form.about}</legend>
          <Row id={id("company")} label={C.form.company} error={errors.company}>
            <input id={id("company")} name="company" value={draft.company} onChange={(e) => set({ company: e.target.value })} autoComplete="organization" maxLength={LIMITS.company} required className={INPUT + bad("company")} {...invalid("company")} />
          </Row>
          <Row id={id("name")} label={C.form.name} error={errors.name}>
            <input id={id("name")} name="name" value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="name" maxLength={LIMITS.name} required className={INPUT + bad("name")} {...invalid("name")} />
          </Row>
          <Row id={id("email")} label={C.form.email} hint={C.form.emailHint} error={errors.email}>
            <input id={id("email")} name="email" type="email" inputMode="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={LIMITS.email} required className={INPUT + bad("email")} {...(errors.email ? invalid("email") : { "aria-describedby": id("email-h") })} />
          </Row>
          <Row id={id("phone")} label={C.form.phone} hint={C.form.phoneHint} error={errors.phone}>
            <input id={id("phone")} name="phone" type="tel" inputMode="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value.slice(0, 16) })} autoComplete="tel-national" required className={`${INPUT} tabular-nums${bad("phone")}`} {...(errors.phone ? invalid("phone") : { "aria-describedby": id("phone-h") })} />
          </Row>
          <label className="flex min-h-[44px] items-center gap-3 text-[15px] text-primary-800">
            <input type="checkbox" name="whatsapp" checked={draft.whatsapp} onChange={(e) => set({ whatsapp: e.target.checked })} className="h-5 w-5 rounded border-primary-300 accent-accent-600" />
            {C.form.whatsapp}
          </label>
        </fieldset>

        <fieldset className="space-y-4 border-t border-primary-100 pt-5">
          <legend className="float-left mb-4 w-full font-display text-[18px] font-bold text-primary-900">{C.form.need}</legend>
          <div className="clear-both grid gap-4 sm:grid-cols-2">
            <Row id={id("city")} label={C.form.city} error={errors.city}>
              <input id={id("city")} name="city" value={draft.city} onChange={(e) => set({ city: e.target.value })} autoComplete="address-level2" maxLength={LIMITS.city} required className={INPUT + bad("city")} {...invalid("city")} />
            </Row>
            <Row id={id("area")} label={C.form.area} hint={C.form.optional} error={errors.area}>
              <input id={id("area")} name="area" value={draft.area} onChange={(e) => set({ area: e.target.value })} autoComplete="off" maxLength={LIMITS.area} className={INPUT + bad("area")} {...invalid("area")} />
            </Row>
            <Row id={id("sport")} label={C.form.sport} error={errors.sport}>
              <select id={id("sport")} name="sport" value={draft.sport} onChange={(e) => set({ sport: e.target.value })} required className={INPUT + bad("sport")} {...invalid("sport")}>
                <option value="">{C.form.sportPick}</option>
                {SPORTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={id("kind")} label={C.form.kind} error={errors.kind}>
              <select id={id("kind")} name="kind" value={draft.kind} onChange={(e) => set({ kind: e.target.value })} className={INPUT + bad("kind")} {...invalid("kind")}>
                {KINDS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={id("date")} label={C.form.date} error={errors.date}>
              <input id={id("date")} name="date" type="date" value={draft.date} min={today ?? undefined} max={today ? addDays(today, LIMITS.daysAhead) : undefined} onChange={(e) => set({ date: e.target.value })} required className={`${INPUT} appearance-none [&::-webkit-date-and-time-value]:text-left${bad("date")}`} {...invalid("date")} />
            </Row>
            <Row id={id("start")} label={C.form.start} error={errors.start}>
              <select id={id("start")} name="start" value={draft.start} onChange={(e) => set({ start: e.target.value })} className={INPUT + bad("start")} {...invalid("start")}>
                <option value="">{C.form.startAny}</option>
                {/* A time from a link that is not on the half hour is kept as it is. */}
                {(draft.start && !START_TIMES.includes(draft.start) ? [draft.start, ...START_TIMES] : START_TIMES).map((t) => (
                  <option key={t} value={t}>
                    {clockWords(t) || t}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={id("hours")} label={C.form.hours} error={errors.hours}>
              <select id={id("hours")} name="hours" value={draft.hours} onChange={(e) => set({ hours: e.target.value })} className={INPUT + bad("hours")} {...invalid("hours")}>
                {(HOURS.map(String).includes(draft.hours) ? HOURS.map(String) : [draft.hours, ...HOURS.map(String)]).map((h) => (
                  <option key={h} value={h}>
                    {hoursWords(Number(h))}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={id("players")} label={C.form.players} hint={C.form.playersHint} error={errors.players}>
              <input id={id("players")} name="players" inputMode="numeric" pattern="[0-9]*" value={draft.players} onChange={(e) => set({ players: e.target.value.replace(/\D/g, "").slice(0, 3) })} autoComplete="off" required className={`${INPUT} tabular-nums${bad("players")}`} {...(errors.players ? invalid("players") : { "aria-describedby": id("players-h") })} />
            </Row>
            <Row id={id("grounds")} label={C.form.grounds} error={errors.grounds}>
              <select id={id("grounds")} name="grounds" value={draft.grounds} onChange={(e) => set({ grounds: e.target.value })} className={INPUT + bad("grounds")} {...invalid("grounds")}>
                {Array.from({ length: LIMITS.grounds }, (_, i) => String(i + 1)).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={id("budget")} label={C.form.budget} hint={`${C.form.optional}. ${C.form.budgetHint}`} error={errors.budget}>
              <input id={id("budget")} name="budget" value={draft.budget} onChange={(e) => set({ budget: e.target.value })} autoComplete="off" maxLength={LIMITS.budget} className={INPUT + bad("budget")} {...invalid("budget")} />
            </Row>
          </div>
          <label className="flex min-h-[44px] items-center gap-3 text-[15px] text-primary-800">
            <input type="checkbox" name="flexible" checked={draft.flexible} onChange={(e) => set({ flexible: e.target.checked })} className="h-5 w-5 rounded border-primary-300 accent-accent-600" />
            {C.form.flexible}
          </label>

          <div role="group" aria-labelledby={id("needs")}>
            <p id={id("needs")} className={LABEL}>
              {C.form.needs} <span className="font-normal text-primary-500">({C.form.optional.toLowerCase()})</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {NEEDS.map(([v, l]) => {
                const on = draft.needs.includes(v);
                return (
                  <label key={v} className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 text-[14px] font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-500/50 ${on ? "border-accent-600 bg-accent-50 text-primary-900" : "border-primary-200 bg-white text-primary-700 hover:border-accent-400"}`}>
                    <input type="checkbox" name="needs" value={v} checked={on} onChange={(e) => set({ needs: e.target.checked ? [...draft.needs, v] : draft.needs.filter((n) => n !== v) })} className="h-4 w-4 accent-accent-600" />
                    {l}
                  </label>
                );
              })}
            </div>
          </div>

          <Row id={id("note")} label={C.form.note} hint={`${C.form.optional}. ${C.form.noteHint}`} error={errors.note}>
            <textarea id={id("note")} name="note" value={draft.note} onChange={(e) => set({ note: e.target.value.slice(0, LIMITS.note) })} rows={3} className={`${INPUT} h-auto py-3 leading-snug${bad("note")}`} {...invalid("note")} />
          </Row>
        </fieldset>

        {/* Not for people: left empty by anyone who reads the page. */}
        <div className="hidden" aria-hidden="true">
          <label>
            Leave this field empty
            <input name="leave_this_empty" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
          </label>
        </div>

        <div>
          {(anyError || problem) && (
            <div role="alert" className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-[14px] font-medium leading-snug text-red-800">
              <p>{anyError ? C.form.fix : problem === "busy" ? C.busy : C.failed}</p>
              {problem === "failed" && (
                <a href={mailtoFor(draft)} className="mt-1 inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4">
                  {C.emailInstead}
                </a>
              )}
            </div>
          )}
          <button type="submit" disabled={busy} className="press-tight inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-primary-600 px-5 text-[16px] font-semibold text-white hover:bg-primary-900 disabled:opacity-50 sm:text-[17px]">
            {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <Send className="h-5 w-5" aria-hidden />}
            {busy ? C.form.sending : C.form.send}
          </button>
          <p className="mt-3 text-center text-[13px] leading-snug text-primary-600">{C.free}</p>
          <p className="mt-1 text-center text-[12px] leading-snug text-primary-500">
            {C.form.seen}{" "}
            <Link href="/privacy#corporate-requests" prefetch={false} className="underline underline-offset-2 hover:text-primary-800">
              {C.form.privacy}
            </Link>
          </p>
        </div>
      </form>
    </div>
  );
}
