"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { gameFill, sendInvite } from "@/lib/ready/client";
import { INVITE_COPY as C, pastPlayerLine, readyPlayerLine, sendProblem, type FillResponse } from "@/lib/ready/invites";
import { indiaDay } from "@/lib/ready/ready";
import { Avatar } from "./Avatar";

/**
 * "Fill your open spots": the host's card on their own game, while it is
 * open, has not started and has a spot free (lib/ready/invites.ts). Closed
 * until the host taps Find players (or arrives from an alert at #fill), so
 * a host's page view is not a read. Then: the players who said they are
 * ready to play in this city and sport, the people from the host's earlier
 * games, and everyone invited so far with their answer. A ready player is
 * a first name and initials, never a photo or a number. An invite holds no
 * spot.
 */
export function GameFill({ gameId, cityLabel, spots }: { gameId: string; cityLabel: string; spots: number }) {
  const { getToken } = useAuth();
  const token = useRef(getToken);
  useEffect(() => {
    token.current = getToken;
  });
  const [seen, setSeen] = useState<{ gameId: string; fill: FillResponse | null; today: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const fill = await gameFill(() => token.current(), gameId);
    setSeen({ gameId, fill, today: indiaDay(Date.now()) });
    setLoading(false);
  }, [gameId]);

  // From an alert ("... can't make it", "players are ready"): the card opens by itself.
  useEffect(() => {
    const open = () => {
      if (window.location.hash === "#fill") void load();
    };
    const t = setTimeout(open, 0);
    window.addEventListener("hashchange", open);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", open);
    };
  }, [load]);

  const view = seen && seen.gameId === gameId ? seen : null;
  const fill = view?.fill ?? null;
  const today = view?.today ?? "";

  const invite = async (kind: "ready" | "past", ref: string) => {
    if (busy) return;
    setBusy(ref);
    setNote("");
    const r = await sendInvite(() => token.current(), gameId, kind, ref);
    setBusy(null);
    if (r.r === "ok") {
      setSent((s) => new Set(s).add(ref));
      // Read again: they leave both lists and join "Invited", and the counts are the database's own.
      await load();
    } else {
      setNote(sendProblem(r));
      // The list is stale (they joined, turned Ready off, the game filled): read it again.
      if (r.r === "no" || r.r === "away" || r.r === "full" || r.r === "closed") void load();
    }
  };

  const button = (kind: "ready" | "past", ref: string) =>
    sent.has(ref) ? (
      <span className="inline-flex h-11 shrink-0 items-center rounded-full bg-primary-100 px-4 text-[14px] font-semibold text-primary-600">{C.invited}</span>
    ) : (
      <button
        type="button"
        disabled={busy !== null || (fill?.left ?? 0) <= 0}
        onClick={() => void invite(kind, ref)}
        className="press-tight inline-flex h-11 shrink-0 items-center rounded-full bg-accent-600 px-4 text-[14px] font-semibold text-white hover:bg-accent-700 disabled:opacity-60"
      >
        {busy === ref ? C.inviting : C.invite}
      </button>
    );

  return (
    <section id="fill" aria-labelledby="fill-h" className="rounded-2xl border border-primary-200 bg-white p-4" style={{ scrollMarginTop: "4.5rem" }}>
      <h2 id="fill-h" className="flex items-center gap-2 text-[16px] font-bold text-primary-900">
        <UserPlus className="h-5 w-5 shrink-0 text-accent-700" aria-hidden />
        {C.title(fill ? fill.spots : spots)}
      </h2>
      <p className="mt-1 text-[14px] leading-snug text-primary-600">{C.lead}</p>

      {!view && (
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="press-tight mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-primary-900 px-5 text-[15px] font-semibold text-white hover:bg-primary-800 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {loading ? C.loading : C.find}
        </button>
      )}

      {view && !fill && (
        <p role="alert" className="mt-3 text-[14px] text-primary-700">
          {C.failed}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold text-accent-700 underline underline-offset-2">
            Try again
          </button>
        </p>
      )}

      {fill && !fill.on && <p className="mt-3 text-[14px] text-primary-600">{C.notYet}</p>}

      {fill && fill.on && (
        <div className="mt-3 space-y-4">
          {!fill.open && fill.why && <p className="rounded-2xl bg-primary-50 px-4 py-3 text-[14px] leading-snug text-primary-800">{C.why[fill.why]}</p>}

          {fill.open && (
            <div>
              <h3 className="text-[14px] font-bold text-primary-900">
                {C.readyTitle} <span className="font-normal text-primary-500">in {cityLabel}</span>
              </h3>
              {fill.why ? (
                <p className="mt-1 text-[13px] text-primary-500">{C.why[fill.why]}</p>
              ) : fill.ready.length === 0 ? (
                <p className="mt-1 text-[13px] text-primary-500">{C.readyNone}</p>
              ) : (
                <>
                  <p className="mt-0.5 text-[12px] text-primary-500">{C.readyHint}</p>
                  <ul className="mt-2 space-y-2">
                    {fill.ready.map((p) => (
                      <li key={p.ref} className="flex items-center gap-3 rounded-2xl border border-primary-200 p-3">
                        {/* Initials only: a ready player's photo is never sent (lib/ready/invites.ts). */}
                        <Avatar name={p.name} size={40} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-primary-900">{p.name}</p>
                          <p className="text-[13px] leading-snug text-primary-600 break-words">{readyPlayerLine(p, today, cityLabel)}</p>
                          {(p.fits || p.near) && <p className="mt-0.5 text-[12px] font-semibold text-accent-700">{[p.fits ? C.fits : "", p.near ? C.near : ""].filter(Boolean).join(" · ")}</p>}
                        </div>
                        {button("ready", p.ref)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {fill.open && (
            <div>
              <h3 className="text-[14px] font-bold text-primary-900">{C.pastTitle}</h3>
              {fill.past.length === 0 ? (
                <p className="mt-1 text-[13px] text-primary-500">{C.pastNone}</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {fill.past.map((p) => (
                    <li key={p.ref} className="flex items-center gap-3 rounded-2xl border border-primary-200 p-3">
                      <Avatar src={p.photo} name={p.name} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold text-primary-900">{p.name}</p>
                        <p className="text-[13px] leading-snug text-primary-600">{pastPlayerLine(p)}</p>
                        {p.series && <p className="mt-0.5 text-[12px] font-semibold text-accent-700">{C.seriesTag}</p>}
                      </div>
                      {button("past", p.ref)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {fill.invites.length > 0 && (
            <div>
              <h3 className="text-[14px] font-bold text-primary-900">{C.sentTitle}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {fill.invites.map((i, n) => (
                  <li key={`${i.at}-${n}`} className="inline-flex items-center gap-2 rounded-full border border-primary-200 py-1 pl-1 pr-3">
                    <Avatar src={i.photo} name={i.name} size={28} />
                    <span className="text-[13px] font-semibold text-primary-900">{i.name}</span>
                    <span className={`text-[12px] font-semibold ${i.status === "yes" ? "text-accent-700" : "text-primary-500"}`}>{C.status[i.status]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {fill.open && <p className="text-[12px] text-primary-500">{C.left(fill.left, fill.waiting)}</p>}
        </div>
      )}

      {note && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-primary-800">
          {note}
        </p>
      )}
    </section>
  );
}
