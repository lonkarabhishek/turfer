"use client";

import { useState } from "react";
import { Award } from "lucide-react";
import { trackTool } from "@/lib/analytics/tools";
import { POTM_COPY, potmCardOf } from "@/lib/cricket/potmCard";
import type { MatchView } from "@/lib/cricket/scoring";
import { cardBlob } from "@/components/tools/session/drawSessionCard";
import { drawPotmCard } from "./drawPotmCard";

/**
 * "Share Player of the Match card" under the stars of a finished match, in
 * the scorer and on the live score page alike (it needs only the match on
 * screen). One tap draws the picture on the phone and opens the share
 * sheet with it; where pictures can't be shared it is saved instead, as
 * the session card is (SessionSummary.tsx). Nothing for a match whose pick
 * is one of the scorer's placeholder names.
 */
export function PotmShare({ view, tool }: { view: MatchView; tool: string }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const card = potmCardOf(view);
  if (!card) return null;

  const share = async () => {
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      const canvas = document.createElement("canvas");
      const blob = drawPotmCard(canvas, card) ? await cardBlob(canvas) : null;
      if (!blob) {
        setNote(POTM_COPY.failed);
        return;
      }
      trackTool("tool_cta_clicked", tool, { href: "potm_card", status: view.status });
      const file = new File([blob], card.fileName, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], text: card.shareText });
        } catch {
          /* closed the share sheet */
        }
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setNote(POTM_COPY.saved);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      <button type="button" onClick={() => void share()} disabled={busy} className="press-tight w-full inline-flex items-center justify-center gap-2 min-h-12 px-4 rounded-full bg-primary-900 text-white text-[15px] font-bold hover:bg-primary-800 disabled:opacity-70">
        <Award className="w-4 h-4 text-amber-300" aria-hidden /> {POTM_COPY.share}
      </button>
      <p role="status" className="mt-1.5 min-h-4 text-center text-[13px] text-primary-500">
        {note}
      </p>
    </div>
  );
}
