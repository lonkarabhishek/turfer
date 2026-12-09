"use client";

import { useState } from "react";
import { VisibilityChoice } from "@/components/live/VisibilityChoice";
import Link from "next/link";
import { LISTED_COPY as W, listedLine, type AuctionListed } from "@/lib/auction/browse";
import { HOST_COPY } from "@/lib/auction/host";
import { setListed } from "../api";
import type { DeskCtx } from "./types";

/**
 * Public or Private for this auction, on the desk's Share tab
 * (lib/auction/browse.ts has the rule and every word): public is on
 * TapTurf's Auctions page for anyone to find, private opens by its link
 * only. Drawn only once the desk has read how it stands (before the
 * Auctions page is set up there is nothing to choose). The pick shows at
 * once and is put back if it could not be saved.
 */
export function ListedChoice({ desk }: { desk: DeskCtx }) {
  const stored = desk.manage?.listed ?? null;
  // What this desk picked last, until the desk's own read says the same.
  const [picked, setPicked] = useState<AuctionListed | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: "good" | "bad" } | null>(null);
  if (!stored) return null;
  const now = picked ?? stored;

  const change = async (listed: boolean) => {
    if (busy) return;
    const was = now;
    setBusy(true);
    setNote(null);
    setPicked({ listed, chosen: true });
    const saved = await setListed(desk.live.auction.code, desk.secret, listed);
    setBusy(false);
    if (!saved) {
      setPicked(was);
      setNote({ text: W.failed, tone: "bad" });
      return;
    }
    setPicked(saved);
    setNote({ text: listed ? W.saved.public : W.saved.private, tone: "good" });
    desk.reload();
  };

  return (
    <section className="mt-4 rounded-2xl border border-primary-200 bg-white p-4 shadow-soft sm:p-5" aria-label={W.label}>
      <VisibilityChoice kind="match" label={W.label} line={listedLine(now)} value={now.listed} onChange={(v) => void change(v)} disabled={busy} note={note} className="max-w-md" />
      {now.listed && (
        <p className="mt-3 max-w-md text-[13px] leading-relaxed text-primary-500" data-host-note="">
          {HOST_COPY.note}{" "}
          <Link href={HOST_COPY.link.href} prefetch={false} className="font-semibold text-primary-800 underline underline-offset-2">
            {HOST_COPY.link.label}
          </Link>
        </p>
      )}
    </section>
  );
}
