"use client";

import { useEffect, useId, useState } from "react";
import { Check, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import type { Waiting } from "@/lib/auction/types";
import { errorText, waitingImage } from "../../api";
import { PlayerPhoto, statsLine } from "../../ui";
import type { DeskCtx } from "../types";
import { ErrorLine, RolePill, SheetHead, primaryBtn, whenText } from "./bits";

/**
 * Players who put their own name down on the registration link and wait
 * for the organiser's yes. Their photo is private until then: it is read
 * with the desk's secret and shown from memory.
 */

/** A waiting player's photo, read with the secret; their letters when there is none. */
function WaitingPhoto({ code, secret, who, size = 52 }: { code: string; secret: string; who: Waiting; size?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const has = who.photo > 0;
  useEffect(() => {
    if (!has) return;
    let on = true;
    let made: string | null = null;
    void waitingImage(code, secret, who.id).then((u) => {
      if (!u) return;
      if (!on) return URL.revokeObjectURL(u);
      made = u;
      setUrl(u);
    });
    return () => {
      on = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [code, secret, who.id, has]);
  if (has && url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-2xl object-cover" style={{ width: size, height: size }} />;
  }
  return <PlayerPhoto code={code} player={{ id: who.id, name: who.name, photo: 0 }} size={size} />;
}

export function Registrations({ desk, onClose }: { desk: DeskCtx; onClose: () => void }) {
  const { auction } = desk.live;
  const uid = useId();
  const [err, setErr] = useState("");
  const [acting, setActing] = useState<string | null>(null);
  const [showAway, setShowAway] = useState(false);
  const all = desk.manage?.pending ?? [];
  const waiting = all.filter((w) => w.status === "pending");
  const away = all.filter((w) => w.status === "rejected");
  const locked = acting !== null || desk.busy;

  const decide = async (op: "approve" | "reject", ids: number[], what: string) => {
    if (locked || ids.length === 0) return;
    setErr("");
    setActing(`${op}:${ids.length === 1 ? ids[0] : "all"}`);
    const r = await desk.run({ op, ids }, { quiet: true });
    setActing(null);
    if (!r.ok) return setErr(r.error === "limit" ? "The list is full: 500 players at most." : errorText(r.error, r.field));
    if (!r.manage) desk.reload();
    desk.say(what, "ok");
  };

  const title = `${uid}-title`;
  return (
    <Sheet labelledBy={title} onClose={onClose} locked={acting !== null}>
      <SheetHead
        id={title}
        title={waiting.length === 0 ? "Nobody is waiting" : `${waiting.length} waiting for approval`}
        sub="Players who signed up on the registration link. Approved players join the list at the base price, and you can edit them after."
        onClose={onClose}
        locked={acting !== null}
      />

      {desk.manage === null ? (
        <p className="py-6 text-center text-[14px] text-primary-500" role="status">
          Reading the registrations
        </p>
      ) : (
        <div className="space-y-4">
          {waiting.length > 1 && (
            <button type="button" disabled={locked} onClick={() => void decide("approve", waiting.map((w) => w.id), `${waiting.length} players approved. They are on the list.`)} className={`${primaryBtn} w-full`}>
              <Check className="h-4 w-4" aria-hidden /> {acting === "approve:all" ? "Approving" : `Approve all ${waiting.length}`}
            </button>
          )}

          {waiting.length > 0 && (
            <ul className="space-y-2.5">
              {waiting.map((w) => {
                const stats = statsLine(w);
                return (
                  <li key={w.id} className="rounded-2xl border border-primary-200 p-3">
                    <div className="flex items-start gap-3">
                      <WaitingPhoto code={auction.code} secret={desk.secret} who={w} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="min-w-0 break-words text-[16px] font-semibold leading-tight text-primary-900">{w.name}</span>
                          <RolePill role={w.role} long />
                        </p>
                        {stats && <p className="mt-0.5 text-[13px] text-primary-600">{stats}</p>}
                        {w.stats.note && <p className="mt-0.5 break-words text-[13px] text-primary-600">&ldquo;{w.stats.note}&rdquo;</p>}
                        <p className="mt-0.5 text-[12px] text-primary-400">Registered {whenText(w.at)}</p>
                      </div>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button type="button" disabled={locked} onClick={() => void decide("reject", [w.id], `${w.name} was turned away.`)} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-primary-200 bg-white px-3 text-[14px] font-semibold text-primary-800 hover:bg-primary-50 disabled:opacity-50">
                        <X className="h-4 w-4" aria-hidden /> {acting === `reject:${w.id}` ? "Turning away" : "Turn away"}
                      </button>
                      <button type="button" disabled={locked} onClick={() => void decide("approve", [w.id], `${w.name} is on the list.`)} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-accent-600 px-3 text-[14px] font-semibold text-white hover:bg-accent-700 disabled:opacity-50">
                        <Check className="h-4 w-4" aria-hidden /> {acting === `approve:${w.id}` ? "Approving" : "Approve"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <ErrorLine>{err}</ErrorLine>

          {away.length > 0 && (
            <div className="rounded-2xl bg-primary-50 px-4 py-1">
              <button type="button" aria-expanded={showAway} onClick={() => setShowAway((v) => !v)} className="flex min-h-[44px] w-full items-center justify-between text-left text-[14px] font-semibold text-primary-800">
                Turned away ({away.length})
                <span className="text-[13px] font-semibold text-accent-700">{showAway ? "Hide" : "Show"}</span>
              </button>
              {showAway && (
                <ul className="pb-3 text-[14px] text-primary-600">
                  {away.map((w) => (
                    <li key={w.id} className="break-words py-1">
                      {w.name} <span className="text-[12px] text-primary-400">· registered {whenText(w.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <p className="text-[13px] leading-snug text-primary-500">
            The registration link to send to players is on the{" "}
            <a href="?tab=share" onClick={onClose} className="inline-flex min-h-[44px] items-center font-semibold text-accent-700 underline underline-offset-2">
              Share tab
            </a>
            .
          </p>
        </div>
      )}
    </Sheet>
  );
}
