"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Users, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { squadChange, squadOf } from "@/lib/ready/client";
import { SQUAD_COPY as C, squadProblem, type SquadCandidate, type SquadMember } from "@/lib/ready/squads";
import { Avatar } from "./Avatar";

type Squad = { active: boolean; max: number; squad: SquadMember[]; can: SquadCandidate[] };

/**
 * "Regulars": a repeat's host keeps the people who usually play
 * (lib/ready/squads.ts). Closed until the host taps Manage regulars, so a
 * page view is not a read. The regulars are asked before each game and
 * reminded once; the card says so. Add from the people of the host's
 * earlier games; take anyone off. A row is a first name and a photo.
 */
export function GameSquad({ seriesId }: { seriesId: string }) {
  const { getToken } = useAuth();
  const token = useRef(getToken);
  useEffect(() => {
    token.current = getToken;
  });
  const [seen, setSeen] = useState<{ seriesId: string; data: Squad | "off" | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const r = await squadOf(() => token.current(), seriesId);
    setSeen({ seriesId, data: !r ? null : "host" in r ? { active: r.active, max: r.max, squad: r.squad, can: r.can } : "off" });
    setLoading(false);
  }, [seriesId]);

  const view = seen && seen.seriesId === seriesId ? seen.data : undefined;
  const data = view && view !== "off" ? view : null;

  const change = async (c: { add: string } | { remove: string }, ref: string) => {
    if (busy) return;
    setBusy(ref);
    setNote("");
    const r = await squadChange(() => token.current(), seriesId, c);
    setBusy(null);
    if (r.r !== "ok") setNote(squadProblem(r));
    await load();
  };

  return (
    <section aria-labelledby="squad-h" className="rounded-2xl border border-primary-200 bg-white p-4">
      <h2 id="squad-h" className="flex items-center gap-2 text-[16px] font-bold text-primary-900">
        <Users className="h-5 w-5 shrink-0 text-accent-700" aria-hidden />
        {C.title}
        {data && <span className="text-[13px] font-normal text-primary-500">{C.count(data.squad.length)}</span>}
      </h2>
      <p className="mt-1 text-[14px] leading-snug text-primary-600">{C.lead}</p>

      {view === undefined && (
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="press-tight mt-3 inline-flex h-11 items-center gap-2 rounded-full border border-primary-300 bg-white px-5 text-[15px] font-semibold text-primary-900 hover:bg-primary-50 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {loading ? C.loading : C.manage}
        </button>
      )}
      {view === null && (
        <p role="alert" className="mt-3 text-[14px] text-primary-700">
          {C.failed}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold text-accent-700 underline underline-offset-2">
            Try again
          </button>
        </p>
      )}
      {view === "off" && <p className="mt-3 text-[14px] text-primary-600">{C.notYet}</p>}

      {data && (
        <div className="mt-3 space-y-4">
          {data.squad.length === 0 ? (
            <p className="text-[13px] text-primary-500">{C.none}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {data.squad.map((m) => (
                <li key={m.ref} className="inline-flex items-center gap-2 rounded-full border border-primary-200 py-1 pl-1 pr-1">
                  <Avatar src={m.photo} name={m.name} size={28} />
                  <span className="text-[13px] font-semibold text-primary-900">{m.name}</span>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void change({ remove: m.ref }, m.ref)}
                    aria-label={C.remove(m.name)}
                    className="grid size-11 -my-2 -mr-1 place-items-center rounded-full text-primary-500 hover:bg-primary-100 disabled:opacity-50"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div>
            <h3 className="text-[14px] font-bold text-primary-900">{C.addTitle}</h3>
            {!data.active ? (
              <p className="mt-1 text-[13px] text-primary-500">{C.stopped}</p>
            ) : data.can.length === 0 ? (
              <p className="mt-1 text-[13px] text-primary-500">{C.addNone}</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {data.can.map((p) => (
                  <li key={p.ref} className="flex items-center gap-3 rounded-2xl border border-primary-200 p-3">
                    <Avatar src={p.photo} name={p.name} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-primary-900">{p.name}</p>
                      <p className="text-[13px] text-primary-600">
                        {C.games(p.games)}
                        {p.series ? ` · ${C.seriesTag}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy !== null || data.squad.length >= data.max}
                      onClick={() => void change({ add: p.ref }, p.ref)}
                      className="press-tight inline-flex h-11 shrink-0 items-center rounded-full bg-primary-900 px-4 text-[14px] font-semibold text-white hover:bg-primary-800 disabled:opacity-60"
                    >
                      {C.add}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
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
