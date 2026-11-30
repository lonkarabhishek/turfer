"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LISTING_COPY as W, type ListingKind } from "@/lib/admin/liveListing";

/**
 * The site owner's button on the admin's Live links and Tournaments
 * tables: take a match or a tournament off TapTurf's lists, or put it back
 * (lib/admin/liveListing.ts has the rule and every word). Taking one off
 * asks first. Then the table is read again.
 */
export function LiveTakeDown({ kind, code, off }: { kind: ListingKind; code: string; off: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  const go = async () => {
    if (busy || (!off && !window.confirm(W.sure[kind]))) return;
    setBusy(true);
    setNote(null);
    let failed: string | null = W.failed;
    try {
      const r = await fetch("/api/admin/live-listing", {
        method: "POST",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, code, hidden: !off }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (r.ok && j.ok === true) failed = null;
      else if (j.error === "not_set_up") failed = W.notSetUp;
      else if (j.error === "gone") failed = W.gone;
    } catch {
      /* said below */
    }
    setBusy(false);
    setNote(failed ? { text: failed, bad: true } : { text: off ? W.done.back : W.done.off, bad: false });
    if (!failed) router.refresh();
  };

  return (
    <span className="mt-1 block" data-live-takedown={off ? "off" : "on"}>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className={`inline-flex min-h-[36px] items-center rounded-full border px-3 text-[12px] font-semibold disabled:opacity-60 focus-neon cursor-pointer ${
          off ? "border-primary-300 bg-white text-primary-800 hover:border-primary-400" : "border-hot-500/40 bg-white text-hot-600 hover:bg-hot-500/10"
        }`}
      >
        {busy ? "…" : off ? W.putBack : W.takeOff}
      </button>
      {note && (
        <span role="status" className={`mt-1 block max-w-[14rem] whitespace-normal text-[12px] leading-snug ${note.bad ? "font-medium text-red-700" : "text-primary-500"}`}>
          {note.text}
        </span>
      )}
    </span>
  );
}
