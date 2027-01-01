"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Clapperboard } from "lucide-react";
import { useOpenOnArrival } from "@/components/ui/useOpenOnArrival";
import type { LiveMatch } from "@/lib/live/match";

// The sheet carries the film's drawing and the sound: fetched on the first tap, never with the score page.
const MiniSheet = dynamic(() => import("./MiniSheet").then((m) => m.MiniSheet), { ssr: false });

/**
 * The way into a Mini on a finished cricket scorecard, or a finished scoreboard of a sport that has one
 * (lib/minis/boardStory.ts BOARD_MINI_SPORTS). startOpen: the page was opened at /video/match/<code> (the phone app's
 * link), so the sheet opens by itself.
 */
export function MiniButton({ match, startOpen = false, className = "" }: { match: LiveMatch; startOpen?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  useOpenOnArrival(startOpen, () => setOpen(true));
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="press-tight flex w-full items-center gap-3 rounded-2xl border border-[#B5A2DC] bg-[#EFEAF8] px-3.5 py-3 text-left min-h-[56px]"
      >
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#B5A2DC] text-[#1F1538]">
          <Clapperboard className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold text-[#1F1538]">Make a Mini</span>
          <span className="block text-[12px] font-semibold text-[#3A2D5C]">This match as a cartoon video with sound, made on your phone</span>
        </span>
      </button>
      {open && <MiniSheet match={match} onClose={() => setOpen(false)} />}
    </div>
  );
}

