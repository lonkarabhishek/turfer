"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/adminFetch";
import {
  CORPORATE_ADMIN_COPY as C,
  CORP_STATUS_ACTIONS,
  CORP_STATUS_LABEL,
  corpCopyText,
  corpErrorWords,
  corpFacts,
  corpFoldLine,
  corpLine,
  corpMailLine,
  corpMailto,
  corpSentAt,
  corpTel,
  corpTitle,
  corpTurfText,
  type CorpError,
  type CorpList,
  type CorpListAnswer,
  type CorpRow,
  type CorpSetAnswer,
  type CorpStatus,
} from "@/lib/admin/corporateRequests";
import { whatsappLink } from "@/lib/corporate/mail";
import { useFoldReport } from "./Fold";

/**
 * "Corporate requests" for the admin (the site owner, 8 Dec 2026: "Book
 * Turf For Corporate matches"; 20270101_corporate_requests.sql;
 * lib/admin/corporateRequests.ts has every word and the parse): the turf
 * requests offices sent from /corporate-turf-booking, the new ones first.
 * Each row is what they typed, with Call, WhatsApp, Email them (the
 * confirmation's own subject, so it stays with their thread), Copy details,
 * Copy for a turf (what is needed, without the person's contact details),
 * and where it stands. A red line says when an email did not go out.
 * Marking tells nobody. Read once when the admin page loads (one small
 * read), so the fold says how many wait without being opened.
 */

const pill = "press-tight inline-flex items-center min-h-11 px-3.5 rounded-full text-[13px] font-semibold cursor-pointer transition-colors";
const quiet = `${pill} bg-primary-100 hover:bg-primary-200 text-primary-900`;
const STATUS_STYLE: Record<CorpStatus, string> = { new: "bg-amber-100 text-amber-900", working: "bg-sky-100 text-sky-900", done: "bg-accent-100 text-accent-800", declined: "bg-primary-100 text-primary-600" };

export function CorporateRequests() {
  const report = useFoldReport();
  const [list, setList] = useState<CorpList | null>(null);
  const [error, setError] = useState<CorpError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch("/api/admin/corporate-requests", { cache: "no-store" });
      const j = (await res.json().catch(() => null)) as CorpListAnswer | null;
      if (j?.ok) {
        setList(j.list);
        setError(null);
      } else setError(j?.error ?? "unavailable");
    } catch {
      setError("unavailable");
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (list) report?.({ line: corpFoldLine(list), waiting: list.waiting });
  }, [list, report]);

  async function mark(row: CorpRow, to: CorpStatus) {
    if (busy) return;
    setBusy(row.id);
    setNote(null);
    try {
      const res = await fetch("/api/admin/corporate-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: row.id, status: to }) });
      const j = (await res.json().catch(() => null)) as CorpSetAnswer | null;
      if (j?.ok) await load();
      else setNote({ id: row.id, text: C.setFailed });
    } catch {
      setNote({ id: row.id, text: C.setFailed });
    }
    setBusy(null);
  }

  async function copy(row: CorpRow, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNote({ id: row.id, text: C.copied });
    } catch {
      setNote({ id: row.id, text: C.setFailed });
    }
  }

  if (!list) {
    return (
      <p className="text-[13px] text-primary-500" role="status">
        {error ? corpErrorWords(error) : "Loading…"}{" "}
        {error && error !== "not_set_up" && (
          <button type="button" onClick={() => void load()} className="font-semibold text-accent-700 underline underline-offset-2 cursor-pointer">
            Try again
          </button>
        )}
      </p>
    );
  }
  if (!list.rows.length) return <p className="text-[13px] text-primary-500">{C.empty}</p>;

  return (
    <div>
      <ul className="space-y-2.5">
        {list.rows.map((r) => {
          const mail = corpMailLine(r);
          return (
            <li key={r.id} className={`rounded-2xl border border-primary-200 bg-white p-3.5 ${r.status === "new" || r.status === "working" ? "" : "opacity-75"}`} data-corporate-request={r.ref}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-primary-900 break-words">{corpTitle(r)}</p>
                  <p className="text-[13px] text-primary-600 break-words">{corpLine(r)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${STATUS_STYLE[r.status]}`}>{CORP_STATUS_LABEL[r.status]}</span>
              </div>
              <dl className="mt-2 space-y-1 text-[13px] text-primary-800">
                {corpFacts(r).map((f) => (
                  <div key={f.label}>
                    <dt className="inline text-primary-500">{f.label}: </dt>
                    <dd className="inline break-words">{f.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-1.5 text-[12px] text-primary-500">Sent {corpSentAt(r.at)}</p>
              {mail && <p className="mt-1 text-[13px] font-medium leading-snug text-red-700">{mail}</p>}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <a href={corpMailto(r)} className={quiet}>
                  {C.email}
                </a>
                <a href={corpTel(r)} className={quiet}>
                  {C.call}
                </a>
                {r.request.whatsapp && (
                  <a href={whatsappLink(r.request, r.ref)} target="_blank" rel="noopener noreferrer" className={quiet}>
                    {C.whatsapp}
                  </a>
                )}
                <button type="button" onClick={() => void copy(r, corpTurfText(r))} className={quiet}>
                  {C.copyTurf}
                </button>
                <button type="button" onClick={() => void copy(r, corpCopyText(r))} className={quiet}>
                  {C.copy}
                </button>
                {CORP_STATUS_ACTIONS[r.status].map((a) => (
                  <button
                    key={a.to}
                    type="button"
                    disabled={busy === r.id}
                    onClick={() => void mark(r, a.to)}
                    className={`${pill} disabled:opacity-60 ${a.to === "done" ? "bg-accent-500 hover:bg-accent-600 text-white" : "border border-primary-300 bg-white hover:bg-primary-50 text-primary-800"}`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              {note?.id === r.id && (
                <p className="mt-1.5 text-[12px] text-primary-600" role="status">
                  {note.text}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {list.total > list.rows.length && <p className="mt-2 text-[12px] text-primary-500">{C.more}</p>}
    </div>
  );
}
