"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useAuth } from "@/components/auth/AuthProvider";
import { clearMyImport } from "@/lib/stats/client";
import { IMPORT_COPY } from "@/lib/stats/imported";
import { ImportedStats } from "./ImportedStats";
import { useMyStats } from "./useMyStats";

// The form, its screenshot shrinker and the reader's client are fetched on the first tap.
const ImportSheet = dynamic(() => import("./ImportSheet").then((m) => m.ImportSheet), { ssr: false });

const BTN = "inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-primary-300 bg-white px-4 text-[14px] font-semibold text-primary-800 transition-colors hover:border-primary-500 focus-neon disabled:cursor-default disabled:opacity-50";

/**
 * The player's self-declared CricHeroes numbers on the Me tab's Matches
 * (lib/stats/imported.ts). place "top": the set itself, under their
 * TapTurf stats, with Change and Take off; drawn only for a player who
 * has one. place "foot": the way in, for a player with none. Nothing at
 * all while this part is not available (before the database has it, or
 * a failed read), so the tab looks as it did.
 */
export function MyImport({ place, className = "" }: { place: "top" | "foot"; className?: string }) {
  const { getToken } = useAuth();
  const { userId, imported } = useMyStats();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (!userId || imported === undefined) return null;
  const sheet = open && <ImportSheet userId={userId} current={imported} onClose={(saved) => (setOpen(false), setNote(saved ? IMPORT_COPY.saved : null))} />;

  if (place === "foot") {
    // The set shows at the top once there is one; a note said here would be said twice.
    if (imported) return sheet || null;
    return (
      <section aria-labelledby="me-import-h" className={className}>
        <div className="rounded-2xl border border-primary-200 bg-white px-4 py-4">
          <h2 id="me-import-h" className="text-[16px] font-semibold text-primary-900">
            {IMPORT_COPY.inviteTitle}
          </h2>
          <p className="mt-1 text-[14px] leading-snug text-primary-600">{IMPORT_COPY.inviteLine}</p>
          <button type="button" onClick={() => (setNote(null), setOpen(true))} className={`${BTN} mt-3`}>
            {IMPORT_COPY.inviteCta}
          </button>
          {note && (
            <p role="status" className="mt-2 text-[13px] font-medium text-primary-600">
              {note}
            </p>
          )}
        </div>
        {sheet}
      </section>
    );
  }

  if (!imported) return null;

  async function takeOff() {
    if (!userId || busy) return;
    setBusy(true);
    const ok = await clearMyImport(userId, getToken);
    setBusy(false);
    setAsking(false);
    if (!ok) setNote(IMPORT_COPY.failed);
  }

  return (
    <section id="cricheroes" aria-label={IMPORT_COPY.sheetTitle} className={`scroll-mt-24 ${className}`}>
      <ImportedStats imported={imported}>
        {asking ? (
          <div role="group" aria-label={IMPORT_COPY.removeAsk} className="w-full">
            <p className="text-[14px] font-semibold text-primary-900">{IMPORT_COPY.removeAsk}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => void takeOff()} disabled={busy} className={`${BTN} border-red-300 text-red-700 hover:border-red-500`}>
                {IMPORT_COPY.removeYes}
              </button>
              <button type="button" onClick={() => setAsking(false)} disabled={busy} className={BTN}>
                Keep them
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" onClick={() => (setNote(null), setOpen(true))} className={BTN}>
              {IMPORT_COPY.edit}
            </button>
            <button type="button" onClick={() => (setNote(null), setAsking(true))} className={BTN}>
              {IMPORT_COPY.remove}
            </button>
          </>
        )}
      </ImportedStats>
      {note && (
        <p role="status" className="mt-2 px-1 text-[13px] font-medium text-primary-600">
          {note}
        </p>
      )}
      {sheet}
    </section>
  );
}
