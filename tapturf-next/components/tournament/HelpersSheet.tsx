"use client";

import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { LinkPlayer } from "@/components/auction/desk/players/PlayerSheet";
import { Sheet } from "@/components/tools/scorer/ui";
import { PrimaryButton } from "@/components/tools/inputs";
import { UserAvatar } from "@/components/account/UserAvatar";
import { HELPER_COPY, helperErrorText, helperName, type Helper, type HelperRole } from "@/lib/tournament/helpers";
import type { PlayerHit } from "@/lib/account/types";
import { tournamentHelpers, type HelpersAsk } from "./api";

/**
 * "Managers and scorers" under Manage, for the tournament's organiser alone
 * (lib/tournament/helpers.ts has the rules and every word): who helps, each
 * with their role, a way to take them off or change the role, and adding a
 * TapTurf player found by name or @username. Every change goes with the
 * organiser's own secret and answers the list as it is after it; the person
 * added is told in the app, and their phone gets its access when they open
 * the tournament signed in.
 */
export function HelpersSheet({ code, secret, onClose }: { code: string; secret: string; onClose: () => void }) {
  const uid = useId();
  const [list, setList] = useState<Helper[] | null>(null);
  const [max, setMax] = useState(8);
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [pick, setPick] = useState<PlayerHit | null>(null);
  const [role, setRole] = useState<HelperRole>("scorer");

  /** One call; the list is taken from its answer. True when it went through. */
  const ask = async (a: HelpersAsk): Promise<boolean> => {
    const r = await tournamentHelpers(code, secret, a);
    if ("error" in r) {
      if (r.error === "off") setOff(true);
      else setError(helperErrorText(r.error, max));
      return false;
    }
    setList(r.list);
    setMax(r.max);
    return true;
  };

  useEffect(() => {
    let on = true;
    void tournamentHelpers(code, secret, { do: "list" }).then((r) => {
      if (!on) return;
      if ("error" in r) {
        if (r.error === "off") setOff(true);
        else setError(helperErrorText(r.error));
        setList([]);
        return;
      }
      setList(r.list);
      setMax(r.max);
    });
    return () => {
      on = false;
    };
  }, [code, secret]);

  const run = async (a: HelpersAsk, done: string) => {
    setBusy(true);
    setError(null);
    setSaid(null);
    const ok = await ask(a);
    setBusy(false);
    if (ok) setSaid(done);
    return ok;
  };

  const add = async () => {
    if (!pick) return;
    if (await run({ do: "add", username: pick.u, role }, HELPER_COPY.added(pick.name || `@${pick.u}`, role))) setPick(null);
  };

  const full = (list?.length ?? 0) >= max;
  return (
    <Sheet title={HELPER_COPY.title} subtitle={HELPER_COPY.subtitle} onClose={onClose}>
      <div className="px-4 pt-3 space-y-4" data-helpers-sheet="">
        <p className="text-[13px] leading-snug text-primary-600">{HELPER_COPY.intro}</p>
        {off ? (
          <p className="rounded-xl bg-primary-50 px-3.5 py-3 text-[14px] text-primary-700">{HELPER_COPY.notOn}</p>
        ) : list === null ? (
          <div className="h-16 rounded-xl bg-primary-50 motion-safe:animate-pulse" aria-hidden />
        ) : (
          <>
            {list.length === 0 ? (
              <p className="text-[14px] text-primary-600">{HELPER_COPY.empty}</p>
            ) : (
              <ul className="rounded-2xl border border-primary-200 divide-y divide-primary-100 overflow-hidden">
                {list.map((h) => {
                  const name = helperName(h);
                  const other: HelperRole = h.role === "scorer" ? "manager" : "scorer";
                  return (
                    <li key={h.n} className="px-3 py-2.5" data-helper={h.n}>
                      <div className="flex items-center gap-3">
                        <UserAvatar src={h.photo} name={h.name ?? "?"} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-primary-900">{name}</p>
                          <p className="truncate text-[13px] text-primary-500">
                            {h.username && h.name ? `@${h.username} · ` : ""}
                            {h.on ? HELPER_COPY.on : HELPER_COPY.waiting}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${h.role === "manager" ? "bg-accent-50 text-accent-800" : "bg-primary-100 text-primary-800"}`}>{HELPER_COPY.roles[h.role].name}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void run({ do: "set", n: h.n, role: other }, HELPER_COPY.roleNow(name, other))}
                          className="inline-flex h-10 items-center rounded-full border border-primary-200 px-3.5 text-[13px] font-semibold text-primary-800 hover:border-accent-500 disabled:opacity-50"
                        >
                          {HELPER_COPY.makeRole(other)}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(HELPER_COPY.removeAsk(name))) void run({ do: "set", n: h.n, role: "none" }, HELPER_COPY.removed(name));
                          }}
                          className="inline-flex h-10 items-center rounded-full border border-red-200 px-3.5 text-[13px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          {HELPER_COPY.remove}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {full ? (
              <p className="text-[13px] text-primary-600">{HELPER_COPY.full(max)}</p>
            ) : (
              <div className="space-y-3 rounded-2xl border border-primary-200 p-3">
                <LinkPlayer uid={uid} username={pick?.u ?? null} label={HELPER_COPY.find} hint={HELPER_COPY.findHint} optional={false} onPick={(hit) => (setPick(hit), setError(null), setSaid(null))} onClear={() => setPick(null)} />
                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-semibold text-primary-700">{HELPER_COPY.roleLabel}</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["scorer", "manager"] as const).map((r) => (
                      <label key={r} className={`flex min-h-[52px] cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 ${role === r ? "border-accent-500 bg-accent-50" : "border-primary-200"}`}>
                        <input type="radio" name={`${uid}-role`} checked={role === r} onChange={() => setRole(r)} className="mt-1 h-4 w-4 shrink-0 accent-accent-600" />
                        <span className="min-w-0">
                          <span className="block text-[15px] font-semibold text-primary-900">{HELPER_COPY.roles[r].name}</span>
                          <span className="block text-[12px] leading-snug text-primary-500">{HELPER_COPY.roles[r].line}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <PrimaryButton onClick={() => void add()} disabled={busy || !pick} className="w-full">
                  {busy && <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden />} {HELPER_COPY.add(role)}
                </PrimaryButton>
              </div>
            )}
          </>
        )}
        <div aria-live="polite">
          {error && (
            <p role="alert" className="text-[13px] font-medium text-red-700">
              {error}
            </p>
          )}
          {said && !error && <p className="text-[13px] font-medium text-accent-800">{said}</p>}
        </div>
      </div>
    </Sheet>
  );
}
