"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { canvasPng, saveFile, sharesFile } from "@/components/ui/canvasFile";
import type { Auction } from "@/lib/auction/types";
import { TeamMark } from "../ui";
import { NO_IMAGES, POSTER_H, POSTER_W, drawSquadPoster, drawTeamsPoster, loadPosterImages, posterFileName, type PosterImages } from "./poster";

/**
 * A poster to share: one team's squad, or every team. It is drawn on the
 * phone (results/poster.ts) the moment the sheet opens and kept as a PNG
 * file, so the tap on Share hands it straight to the phone's share sheet
 * (iOS Safari only opens that from the tap itself) and Save image
 * downloads the same file. Nothing is uploaded.
 */

/** Which poster: a team's id, or "all" for every team. */
export type PosterPick = number | "all";

type Made = { key: string; file: File | null; shares: boolean };

export function PosterSheet({ auction, pick, onPick, onClose }: { auction: Auction; pick: PosterPick; onPick: (p: PosterPick) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const team = pick === "all" ? null : (auction.teams.find((t) => t.id === pick) ?? null);
  const key = `${auction.rev}:${team ? team.id : "all"}`;
  const [made, setMade] = useState<Made | null>(null);
  const [note, setNote] = useState("");
  const ready = made && made.key === key ? made : null;

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    let off = false;
    const draw = (images: PosterImages) => (team ? drawSquadPoster(cv, auction, team, images) : drawTeamsPoster(cv, auction, images));
    // At once with letters for every picture, so the preview is never blank; again when the photos are in.
    draw(NO_IMAGES);
    loadPosterImages(auction, team).then((images) => {
      if (off) return;
      const ok = draw(images);
      const file = ok ? canvasPng(cv, posterFileName(auction, team)) : null;
      setMade({ key, file, shares: file ? sharesFile(file) : false });
    });
    return () => {
      off = true;
    };
  }, [auction, team, key]);

  // The picked poster's chip is brought into view (a team's Poster button opens the sheet on a chip far along the row).
  useEffect(() => {
    chips.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pick]);

  const save = () => {
    if (!ready?.file) return;
    saveFile(ready.file);
    setNote("Saved to your downloads.");
  };

  // No await before navigator.share: the share sheet must open from the tap itself.
  const share = () => {
    if (!ready?.file) return;
    setNote("");
    navigator.share({ files: [ready.file] }).catch(() => {
      /* closed the share sheet */
    });
  };

  const failed = ready !== null && ready.file === null;
  const title = team ? `${team.name} squad poster` : "All teams poster";
  return (
    <Sheet labelledBy="auction-poster-title" onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="auction-poster-title" className="break-words text-lg font-bold leading-tight text-primary-900">
            {title}
          </h2>
          <p className="mt-0.5 text-[13px] text-primary-600">A picture to post on WhatsApp or Instagram.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-50">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div ref={chips} role="radiogroup" aria-label="Which poster" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <Chip on={pick === "all"} onClick={() => (setNote(""), onPick("all"))}>
          All teams
        </Chip>
        {auction.teams.map((t) => (
          <Chip key={t.id} on={pick === t.id} onClick={() => (setNote(""), onPick(t.id))}>
            <TeamMark code={auction.code} team={t} size={22} />
            <span className="max-w-[9rem] truncate">{t.name}</span>
          </Chip>
        ))}
      </div>

      <div className="mt-3 flex justify-center rounded-2xl bg-primary-50 p-2">
        <canvas
          ref={canvas}
          width={POSTER_W}
          height={POSTER_H}
          role="img"
          aria-label={team ? `Poster of ${team.name}'s squad in ${auction.name}` : `Poster of every team in ${auction.name}`}
          className="h-auto max-h-[52dvh] w-auto max-w-full rounded-xl shadow-elevated"
          style={{ aspectRatio: `${POSTER_W} / ${POSTER_H}` }}
        />
      </div>

      <div className={`mt-4 grid gap-2 ${ready?.shares ? "grid-cols-2" : "grid-cols-1"}`}>
        {ready?.shares && (
          <button type="button" onClick={share} className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary-600 px-3 text-[15px] font-semibold text-white hover:bg-primary-700">
            <Share2 className="h-4 w-4" aria-hidden /> Share
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={!ready?.file}
          className={`inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-[15px] font-semibold disabled:opacity-60 ${ready?.shares ? "border border-primary-200 bg-white text-primary-800 hover:bg-primary-50" : "bg-primary-600 text-white hover:bg-primary-700"}`}
        >
          <Download className="h-4 w-4" aria-hidden /> Save image
        </button>
      </div>
      <p role="status" className="mt-2 min-h-[1.25rem] text-center text-[13px] text-primary-600">
        {failed ? "The picture couldn't be made here. Try another browser." : note || (ready ? (ready.shares ? "Share opens your phone's share sheet with the picture." : "") : "Getting the picture ready...")}
      </p>
    </Sheet>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-[14px] font-semibold ${on ? "border-primary-600 bg-primary-600 text-white" : "border-primary-200 bg-white text-primary-700 hover:bg-primary-50"}`}>
      {children}
    </button>
  );
}
