"use client";

import { useId, useRef, useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { gaEvent } from "@/lib/analytics/ga";
import {
  LISTING_COPY as C,
  LISTING_SPORTS,
  RELATIONS,
  checkDraft,
  emptyDraft,
  mailtoFor,
  requestBody,
  type ListingDraft,
  type ListingField,
  type ListingReply,
} from "@/lib/listing/request";

/**
 * "Send your turf's details", in an owner's answer in Ask TapTurf (the site
 * owner, 1 Dec 2026: "if someone asks then allow them to send"; every word
 * and rule is lib/listing/request.ts). A button that opens a short form in
 * the card itself: the turf's name, city, area, Google Maps link, sports, a
 * phone number for players, hours, prices and who is sending. It posts to
 * /api/listing-request; TapTurf's team checks it and adds the turf by hand.
 * No sign-in. When sending fails the same details open as an email.
 *
 * What is typed is held in this tab's memory only (so a follow-up question
 * or closing the chat doesn't lose it), never in storage, and is gone on a
 * reload or once it is sent.
 */

let kept: ListingDraft | null = null;

const FIELD_ERROR: Record<ListingField, string> = {
  name: C.errors.name,
  city: C.errors.city,
  area: C.errors.long,
  maps: C.errors.maps,
  sports: C.errors.sports,
  phone: C.errors.phone,
  hours: C.errors.long,
  prices: C.errors.long,
  relation: C.errors.relation,
  note: C.errors.long,
};
const ORDER: ListingField[] = ["name", "city", "area", "maps", "sports", "phone", "hours", "prices", "relation", "note"];

const input = "w-full min-h-11 rounded-xl border border-primary-300 bg-white px-3 py-2 text-[16px] text-primary-900 placeholder:text-primary-400 focus:outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-200";
const label = "block text-[13px] font-semibold text-primary-800 mb-1";
const hint = "mt-1 text-[12px] text-primary-500 leading-snug";
const chip = (on: boolean) =>
  `press-tight min-h-11 px-3.5 rounded-full border text-[14px] font-medium cursor-pointer transition-colors ${on ? "border-accent-500 bg-accent-50 text-accent-800" : "border-primary-300 bg-white text-primary-700 hover:border-primary-400"}`;

export function ListingForm({ name, city, startOpen }: { name: string | null; city: string | null; startOpen: boolean }) {
  const id = useId();
  const box = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(startOpen || kept !== null);
  const [d, setD] = useState<ListingDraft>(() => kept ?? emptyDraft({ name: name ?? "", city: city ?? "" }));
  const [errors, setErrors] = useState<Partial<Record<ListingField, string>>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  const set = <K extends keyof ListingDraft>(k: K, v: ListingDraft[K]) => {
    setD((was) => {
      const next = { ...was, [k]: v };
      kept = next;
      return next;
    });
    if (errors[k as ListingField]) setErrors((e) => ({ ...e, [k]: undefined }));
    if (state === "failed") setState("idle");
  };

  const show = (found: Partial<Record<ListingField, string>>) => {
    setErrors(found);
    const first = ORDER.find((f) => found[f]);
    if (first) box.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
  };

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    const checked = checkDraft(d);
    if (!checked.request) return show(checked.errors);
    setState("sending");
    try {
      const res = await fetch("/api/listing-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(requestBody(d)) });
      const reply = (res.status === 204 ? null : await res.json().catch(() => null)) as ListingReply | null;
      if (reply?.ok) {
        kept = null;
        setState("sent");
        gaEvent("turf_details_sent", {});
        return;
      }
      if (reply && !reply.ok && reply.error === "bad" && reply.fields?.length) {
        setState("idle");
        return show(Object.fromEntries(reply.fields.map((f) => [f, FIELD_ERROR[f] ?? C.errors.long])));
      }
      setState("failed");
    } catch {
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <div role="status" className="rounded-xl bg-accent-50 border border-accent-200 px-3.5 py-3">
        <p className="flex gap-2 text-[14px] text-accent-900 leading-snug">
          <Check aria-hidden className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{C.sent}</span>
        </p>
        <button
          type="button"
          onClick={() => {
            setD(emptyDraft({ city: d.city }));
            setErrors({});
            setState("idle");
            setOpen(true);
          }}
          className="mt-1.5 min-h-11 text-[13px] font-semibold text-accent-800 underline underline-offset-2 cursor-pointer"
        >
          {C.sentAgain}
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          gaEvent("turf_details_open", {});
        }}
        aria-expanded={false}
        className="press-tight w-full inline-flex items-center justify-center gap-1.5 min-h-11 py-2 px-4 rounded-full text-[14px] font-semibold leading-snug cursor-pointer transition-colors border border-accent-500 text-accent-800 bg-accent-50 hover:bg-accent-100"
      >
        {C.open} <ChevronDown aria-hidden className="w-4 h-4 shrink-0" />
      </button>
    );
  }

  const err = (f: ListingField) =>
    errors[f] ? (
      <p id={`${id}-${f}-err`} className="mt-1 text-[12px] text-red-700 leading-snug">
        {errors[f]}
      </p>
    ) : null;
  const bad = (f: ListingField) => ({ "aria-invalid": errors[f] ? true : undefined, "aria-describedby": errors[f] ? `${id}-${f}-err` : undefined });
  const text = (f: "name" | "city" | "area" | "hours" | "prices", o: { placeholder?: string; autoComplete?: string; maxLength: number }) => (
    <input id={`${id}-${f}`} data-field={f} type="text" value={d[f]} onChange={(e) => set(f, e.target.value)} className={input} enterKeyHint="next" {...o} {...bad(f)} />
  );
  const anyError = ORDER.some((f) => errors[f]);

  return (
    <form ref={box} onSubmit={send} noValidate aria-labelledby={`${id}-title`} className="rounded-xl border border-primary-200 bg-primary-50/60 px-3.5 py-3.5 space-y-3.5">
      <div>
        <h3 id={`${id}-title`} className="text-[15px] font-semibold text-primary-900">
          {C.title}
        </h3>
        <p className="text-[13px] text-primary-600 leading-snug">{C.lead}</p>
      </div>

      <div>
        <label htmlFor={`${id}-name`} className={label}>
          {C.name}
        </label>
        {text("name", { maxLength: 80, autoComplete: "organization" })}
        {err("name")}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor={`${id}-city`} className={label}>
            {C.city}
          </label>
          {text("city", { maxLength: 40, autoComplete: "address-level2" })}
          {err("city")}
        </div>
        <div>
          <label htmlFor={`${id}-area`} className={label}>
            {C.area} <span className="font-normal text-primary-500">({C.areaHint})</span>
          </label>
          {text("area", { maxLength: 60, autoComplete: "address-level3" })}
          {err("area")}
        </div>
      </div>

      <div>
        <label htmlFor={`${id}-maps`} className={label}>
          {C.maps} <span className="font-normal text-primary-500">({C.areaHint})</span>
        </label>
        <input id={`${id}-maps`} data-field="maps" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={d.maps} onChange={(e) => set("maps", e.target.value)} maxLength={600} placeholder="https://maps.app.goo.gl/…" className={input} {...bad("maps")} />
        {err("maps") ?? <p className={hint}>{C.mapsHint}</p>}
      </div>

      <fieldset>
        <legend className={label}>{C.sports}</legend>
        <div className="flex flex-wrap gap-1.5">
          {LISTING_SPORTS.map(([k, name], i) => {
            const on = d.sports.includes(k);
            return (
              <button key={k} type="button" data-field={i === 0 ? "sports" : undefined} aria-pressed={on} onClick={() => set("sports", on ? d.sports.filter((s) => s !== k) : [...d.sports, k])} className={chip(on)}>
                {name}
              </button>
            );
          })}
        </div>
        {err("sports")}
      </fieldset>

      <div>
        <label htmlFor={`${id}-phone`} className={label}>
          {C.phone}
        </label>
        <input id={`${id}-phone`} data-field="phone" type="tel" inputMode="tel" autoComplete="tel" value={d.phone} onChange={(e) => set("phone", e.target.value)} maxLength={20} className={input} {...bad("phone")} />
        {err("phone")}
        <p className={hint}>{C.phoneHint}</p>
        <label className="mt-1.5 flex items-center gap-2.5 min-h-11 text-[14px] text-primary-800 cursor-pointer">
          <input type="checkbox" checked={d.whatsapp} onChange={(e) => set("whatsapp", e.target.checked)} className="size-5 accent-accent-600" />
          {C.whatsapp}
        </label>
      </div>

      <div>
        <label htmlFor={`${id}-hours`} className={label}>
          {C.hours}
        </label>
        {text("hours", { maxLength: 80, placeholder: C.hoursHint })}
        {err("hours")}
      </div>

      <div>
        <label htmlFor={`${id}-prices`} className={label}>
          {C.prices}
        </label>
        {text("prices", { maxLength: 160, placeholder: C.pricesHint })}
        {err("prices")}
      </div>

      <fieldset>
        <legend className={label}>{C.relation}</legend>
        <div role="radiogroup" aria-label={C.relation} className="flex flex-wrap gap-1.5">
          {RELATIONS.map(([k, name], i) => (
            <button key={k} type="button" role="radio" data-field={i === 0 ? "relation" : undefined} aria-checked={d.relation === k} onClick={() => set("relation", k)} className={chip(d.relation === k)}>
              {name}
            </button>
          ))}
        </div>
        {err("relation")}
      </fieldset>

      <div>
        <label htmlFor={`${id}-note`} className={label}>
          {C.note} <span className="font-normal text-primary-500">({C.noteHint})</span>
        </label>
        <textarea id={`${id}-note`} data-field="note" rows={2} value={d.note} onChange={(e) => set("note", e.target.value)} maxLength={300} className={`${input} resize-none`} {...bad("note")} />
        {err("note")}
      </div>

      <div aria-live="polite">
        {anyError && <p className="text-[13px] text-red-700">{C.fix}</p>}
        {state === "failed" && (
          <p className="text-[13px] text-red-700 leading-snug">
            {C.failed}{" "}
            <a href={mailtoFor(d)} className="font-semibold underline underline-offset-2">
              {C.emailInstead}
            </a>
          </p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button type="submit" disabled={state === "sending"} className="press-tight inline-flex items-center justify-center gap-1.5 min-h-11 py-2 px-6 rounded-full text-[14px] font-semibold bg-accent-500 hover:bg-accent-600 text-white cursor-pointer disabled:opacity-70 disabled:cursor-default">
          {state === "sending" ? (
            <>
              <Loader2 aria-hidden className="w-4 h-4 animate-spin" /> {C.sending}
            </>
          ) : (
            C.send
          )}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-11 px-3 text-[14px] font-medium text-primary-600 hover:text-primary-900 cursor-pointer">
          {C.cancel}
        </button>
      </div>

      <p className="text-[12px] text-primary-500 leading-snug">
        {C.seen}{" "}
        <a href="/privacy#listing-requests" target="_blank" rel="noopener" className="underline underline-offset-2">
          {C.privacy}
        </a>
      </p>
    </form>
  );
}
