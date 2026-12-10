"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Trash2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { useAuth } from "@/components/auth/AuthProvider";
import { loadLinks, saveLink } from "@/components/tools/scorer/links";
import { REMOVE_LIVE_COPY as W, liveMineUrl, readMine, readRemoved, removeLiveLines, type LiveRemoveError, type RemoveWhat } from "@/lib/live/remove";

/**
 * "Delete" on a live scorecard, for whoever started it and nobody else
 * (lib/live/remove.ts has the rules and every word). Two ways to be that
 * person, both worked out in the browser after the page has loaded, so
 * the server's HTML is the same for everyone:
 *
 *  - this phone holds the link's key (the scoring tools' own store, read
 *    through its own reader): no request at all;
 *  - signed in, on a phone without the key: one GET /api/live/<code>/mine
 *    per tab and scorecard asks whether this account started it. A
 *    follower who is not signed in costs nothing.
 *
 * One confirm step in the house Sheet says what deleting does, then the
 * link is turned off: with the key where this phone has it, as the
 * account otherwise. Draws nothing for anyone else, and nothing once
 * there is no score to take away.
 */

/** This phone's key for the link, as "<match id>:<secret>"; "" when it holds none. Read at most once in 5 s: the scorecard draws again every second. */
let seen: { code: string; at: number; value: string } | null = null;
function heldKey(code: string): string {
  const now = Date.now();
  if (seen && seen.code === code && now - seen.at < 5_000) return seen.value;
  let value = "";
  try {
    for (const [id, l] of Object.entries(loadLinks().links)) if (l.code === code) value = `${id}:${l.secret}`;
  } catch {
    /* blocked storage: this phone holds no key */
  }
  seen = { code, at: now, value };
  return value;
}
const never = () => () => {};

/** Whether this account started the link, kept for the tab so a reload does not ask again. */
const KEPT = "tt_live_mine_v1";
function kept(key: string): boolean | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(KEPT) ?? "{}") as Record<string, unknown>;
    return typeof x[key] === "boolean" ? (x[key] as boolean) : null;
  } catch {
    return null;
  }
}
function keep(key: string, mine: boolean) {
  try {
    const x = JSON.parse(sessionStorage.getItem(KEPT) ?? "{}") as Record<string, unknown>;
    const next = Object.fromEntries([...Object.entries(x).filter(([k]) => k !== key).slice(-30), [key, mine]]);
    sessionStorage.setItem(KEPT, JSON.stringify(next));
  } catch {
    /* blocked storage: asked again on the next load */
  }
}

export function OwnerDelete({
  code,
  names,
  what,
  onDeleted,
  className = "",
}: {
  code: string;
  /** "Titans vs Kings", for the line that says which scorecard this is. */
  names: string;
  what: RemoveWhat;
  onDeleted: () => void;
  className?: string;
}) {
  const { user, settled, getToken } = useAuth();
  const token = useRef(getToken);
  useEffect(() => {
    token.current = getToken;
  });
  const held = useSyncExternalStore(never, () => heldKey(code), () => "");
  const [asked, setAsked] = useState<{ for: string; mine: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LiveRemoveError | null>(null);

  const who = settled && user ? `${user.id}:${code}` : null;
  useEffect(() => {
    if (held || !who) return;
    let alive = true;
    void (async () => {
      try {
        const t = await token.current();
        if (!alive || !("token" in t)) return;
        const before = kept(who);
        if (before !== null) return setAsked({ for: who, mine: before });
        const res = await fetch(liveMineUrl(code), { cache: "no-store", headers: { Authorization: `Bearer ${t.token}` } });
        if (!res.ok) return;
        const m = readMine(await res.json());
        // Not kept while the database has no such function yet: it is asked again once it has.
        if (!m.off) keep(who, m.mine && m.can);
        if (alive) setAsked({ for: who, mine: m.mine && m.can });
      } catch {
        /* offline, or the route failed: nobody is offered Delete on the strength of a read that did not happen */
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, held, who]);

  const byAccount = !!who && asked?.for === who && asked.mine;
  if (!held && !byAccount) return null;

  const send = async (): Promise<"ok" | LiveRemoveError> => {
    const [id, secret] = held ? held.split(":") : [];
    let r: "ok" | LiveRemoveError = "forbidden";
    if (secret) {
      const res = await fetch(`/api/live/${code}`, { method: "DELETE", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret }) });
      r = readRemoved(res.status, await res.json().catch(() => null));
      if (r === "ok" || r === "gone") {
        // The tool on this phone learns its link is off, as when it turns it off itself.
        const rec = loadLinks().links[id];
        if (rec) saveLink(id, { ...rec, on: false, stopped: "off" });
        seen = null;
        return r;
      }
    }
    // No key here, or the key was refused: as the account that started it.
    if (!who) return secret ? r : "login";
    const t = await token.current();
    if (!("token" in t)) return "login";
    const res = await fetch(liveMineUrl(code), { method: "DELETE", cache: "no-store", headers: { Authorization: `Bearer ${t.token}` } });
    return readRemoved(res.status, await res.json().catch(() => null));
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    let r: "ok" | LiveRemoveError;
    try {
      r = await send();
    } catch {
      r = typeof navigator !== "undefined" && navigator.onLine === false ? "network" : "unavailable";
    }
    // Already off is done too: there is nothing of it left on TapTurf.
    if (r === "ok" || r === "gone") {
      if (who) keep(who, false);
      setOpen(false);
      setBusy(false);
      onDeleted();
      return;
    }
    setBusy(false);
    setError(r);
  };

  const lines = removeLiveLines(what);
  return (
    <>
      <div data-live-owner="" className={`flex items-center justify-between gap-2 rounded-2xl border border-primary-200 bg-white pl-4 pr-1.5 ${className}`}>
        <p className="py-2 text-[14px] leading-snug text-primary-600">{W.yours}</p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          aria-label={W.openSays}
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-hot-600 transition-colors hover:bg-red-50 focus-neon"
        >
          <Trash2 className="h-4 w-4" aria-hidden /> {W.open}
        </button>
      </div>

      {open && (
        <Sheet labelledBy="delete-live-h" onClose={() => setOpen(false)} locked={busy}>
          <div className="flex items-start justify-between gap-3">
            <h2 id="delete-live-h" className="text-[20px] font-bold leading-tight text-primary-900">
              {W.title}
            </h2>
            <button type="button" onClick={() => setOpen(false)} disabled={busy} aria-label={W.close} className="-mr-2 -mt-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-primary-100 disabled:opacity-50">
              <X className="h-5 w-5 text-primary-700" aria-hidden />
            </button>
          </div>
          <p className="mt-1 text-[15px] font-medium leading-snug text-primary-700 break-words">{names}</p>
          <p className="mt-4 rounded-2xl bg-primary-50 px-4 py-3 text-[15px] font-semibold leading-snug text-primary-900">{lines[0]}</p>
          <ul className="mt-3 space-y-2 pl-1">
            {lines.slice(1).map((line) => (
              <li key={line} className="flex items-start gap-2.5 text-[15px] leading-snug text-primary-700">
                <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-primary-300" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          {error && (
            <p role="alert" className="mt-3 text-[14px] font-medium text-hot-600">
              {W.errors[error]}
            </p>
          )}
          <button
            type="button"
            onClick={confirm}
            disabled={busy}
            data-live-delete=""
            className="mt-5 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-hot-600 text-[16px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
            {busy ? W.deleting : W.confirm}
          </button>
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className="mt-2 h-12 w-full cursor-pointer rounded-full text-[16px] font-semibold text-primary-800 hover:bg-primary-100 disabled:opacity-50">
            {W.keep}
          </button>
        </Sheet>
      )}
    </>
  );
}
