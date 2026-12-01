"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/adminFetch";
import {
  LISTING_ADMIN_COPY as C,
  STATUS_ACTIONS,
  STATUS_LABEL,
  copyText,
  errorWords,
  foldLine,
  phoneWords,
  placeLine,
  sentAt,
  sentBy,
  sportsLine,
  telHref,
  whatsappHref,
  type ListingError,
  type ListingListAnswer,
  type ListingSetAnswer,
  type RequestList,
  type RequestRow,
  type RequestStatus,
} from "@/lib/admin/listingRequests";
import { useFoldReport } from "./Fold";

/**
 * "Turfs sent in" for the admin (the site owner, 1 Dec 2026: "allow them to
 * send"; 20261208_listing_requests.sql; lib/admin/listingRequests.ts has
 * every word and the parse): the turfs people sent from Ask TapTurf's owner
 * answer, the new ones first. Each row is what they typed, with Call,
 * WhatsApp, the Maps link, Copy details for whoever adds the turf, and Mark
 * added or Not adding. Nothing here lists a turf: that is done by hand, as
 * any turf is added. Read once when the admin page loads (one small read),
 * so the fold says how many wait without being opened.
 */

const pill = "press-tight inline-flex items-center min-h-11 px-3.5 rounded-full text-[13px] font-semibold cursor-pointer transition-colors";
const STATUS_STYLE: Record<RequestStatus, string> = { new: "bg-amber-100 text-amber-900", added: "bg-accent-100 text-accent-800", declined: "bg-primary-100 text-primary-600" };

export function ListingRequests() {
  const report = useFoldReport();
  const [list, setList] = useState<RequestList | null>(null);
  const [error, setError] = useState<ListingError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch("/api/admin/listing-requests", { cache: "no-store" });
      const j = (await res.json().catch(() => null)) as ListingListAnswer | null;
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
    if (list) report?.({ line: foldLine(list), waiting: list.waiting });
  }, [list, report]);

  async function mark(row: RequestRow, to: RequestStatus) {
    if (busy) return;
    setBusy(row.id);
    setNote(null);
    try {
      const res = await fetch("/api/admin/listing-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: row.id, status: to }) });
      const j = (await res.json().catch(() => null)) as ListingSetAnswer | null;
      if (j?.ok) await load();
      else setNote({ id: row.id, text: C.setFailed });
    } catch {
      setNote({ id: row.id, text: C.setFailed });
    }
    setBusy(null);
  }

  async function copy(row: RequestRow) {
    try {
      await navigator.clipboard.writeText(copyText(row));
      setNote({ id: row.id, text: C.copied });
    } catch {
      setNote({ id: row.id, text: C.setFailed });
    }
  }

  if (!list) {
    return (
      <p className="text-[13px] text-primary-500" role="status">
        {error ? errorWords(error) : "Loading…"}{" "}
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
        {list.rows.map((r) => (
          <li key={r.id} className={`rounded-2xl border border-primary-200 bg-white p-3.5 ${r.status === "new" ? "" : "opacity-75"}`}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-primary-900 break-words">{r.name}</p>
                <p className="text-[13px] text-primary-600 break-words">{placeLine(r)}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${STATUS_STYLE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
            </div>
            <dl className="mt-2 space-y-1 text-[13px] text-primary-800">
              <div>
                <dt className="inline text-primary-500">Phone: </dt>
                <dd className="inline tabular-nums">{phoneWords(r)}</dd>
              </div>
              {r.sports.length > 0 && (
                <div>
                  <dt className="inline text-primary-500">Sports: </dt>
                  <dd className="inline">{sportsLine(r)}</dd>
                </div>
              )}
              {r.hours && (
                <div>
                  <dt className="inline text-primary-500">Hours: </dt>
                  <dd className="inline break-words">{r.hours}</dd>
                </div>
              )}
              {r.prices && (
                <div>
                  <dt className="inline text-primary-500">Prices: </dt>
                  <dd className="inline break-words">{r.prices}</dd>
                </div>
              )}
              {r.note && (
                <div>
                  <dt className="inline text-primary-500">Note: </dt>
                  <dd className="inline break-words">{r.note}</dd>
                </div>
              )}
            </dl>
            <p className="mt-1.5 text-[12px] text-primary-500">
              {sentBy(r)} · {sentAt(r.at)}
              {r.handledAt && r.status !== "new" ? ` · ${STATUS_LABEL[r.status].toLowerCase()} ${sentAt(r.handledAt)}` : ""}
              {!r.maps ? ` · ${C.noMaps}` : ""}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <a href={telHref(r)} className={`${pill} bg-primary-100 hover:bg-primary-200 text-primary-900`}>
                {C.call}
              </a>
              {r.whatsapp && (
                <a href={whatsappHref(r)} target="_blank" rel="noopener noreferrer" className={`${pill} bg-primary-100 hover:bg-primary-200 text-primary-900`}>
                  {C.whatsapp}
                </a>
              )}
              {r.maps && (
                <a href={r.maps} target="_blank" rel="noopener noreferrer" className={`${pill} bg-primary-100 hover:bg-primary-200 text-primary-900`}>
                  {C.maps}
                </a>
              )}
              <button type="button" onClick={() => void copy(r)} className={`${pill} bg-primary-100 hover:bg-primary-200 text-primary-900`}>
                {C.copy}
              </button>
              {STATUS_ACTIONS[r.status].map((a) => (
                <button
                  key={a.to}
                  type="button"
                  disabled={busy === r.id}
                  onClick={() => void mark(r, a.to)}
                  className={`${pill} disabled:opacity-60 ${a.to === "added" ? "bg-accent-500 hover:bg-accent-600 text-white" : "border border-primary-300 bg-white hover:bg-primary-50 text-primary-800"}`}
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
        ))}
      </ul>
      {list.total > list.rows.length && <p className="mt-2 text-[12px] text-primary-500">{C.more}</p>}
    </div>
  );
}
