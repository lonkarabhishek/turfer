"use client";

import { useRef, useState } from "react";
import { Play, Volume2 } from "lucide-react";
import { AUCTION_NIGHT, clipFiles, clipLength, type AuctionClip } from "@/lib/auction/home";

/**
 * Clips from a real auction night, on /auction under the hero. The words and
 * the list are lib/auction/home.ts (AUCTION_NIGHT). A clip is only a still
 * until someone taps it: nothing of the video is fetched before that
 * (preload none), it never starts by itself, and starting one stops the
 * other. It plays where it is, with the browser's own controls and the
 * room's sound.
 */

const MARK = "data-auction-clip";

function Clip({ clip }: { clip: AuctionClip }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const { video, still } = clipFiles(clip);
  const length = clipLength(clip.seconds);

  const start = () => {
    setStarted(true);
    // In the tap itself, so the browser lets it play with sound.
    void ref.current?.play().catch(() => {});
  };
  const stopOthers = () => {
    document.querySelectorAll<HTMLVideoElement>(`video[${MARK}]`).forEach((v) => {
      if (v !== ref.current) v.pause();
    });
  };

  return (
    <figure className="min-w-0">
      <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-[#070a14] shadow-elevated ring-1 ring-primary-900/10">
        <video ref={ref} {...{ [MARK]: clip.key }} className="h-full w-full object-cover" src={video} poster={still} preload="none" playsInline controls={started} onPlay={stopOthers} aria-label={`${clip.caption}. Video, ${clip.seconds} seconds, with sound.`} />
        {!started && (
          <button type="button" onClick={start} aria-label={`Play: ${clip.caption} (${clip.seconds} seconds, with sound)`} className="group absolute inset-0 flex cursor-pointer items-center justify-center bg-gradient-to-t from-black/55 via-transparent to-transparent focus-visible:outline-none">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-primary-900 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.7)] transition-transform duration-200 group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-[#f5c451] motion-reduce:transition-none" aria-hidden>
              <Play className="ml-1 h-7 w-7 fill-current" />
            </span>
            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-1 text-[12px] font-semibold tabular-nums text-white" aria-hidden>
              <Volume2 className="h-3.5 w-3.5" /> {length}
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 text-[14px] leading-snug text-primary-700 sm:text-[15px]">{clip.caption}</figcaption>
    </figure>
  );
}

export function AuctionNight() {
  return (
    <section aria-labelledby="au-night" className="border-b border-primary-200 bg-white">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-7 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:gap-14">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent-600">{AUCTION_NIGHT.eyebrow}</p>
          <h2 id="au-night" className="mt-1 font-display text-[26px] leading-[1.12] tracking-tight text-primary-900 sm:text-4xl">
            {AUCTION_NIGHT.title}
          </h2>
          <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-primary-700">{AUCTION_NIGHT.line}</p>
        </div>
        <div className="mx-auto grid w-full max-w-[34rem] grid-cols-2 gap-3 sm:gap-5">
          {AUCTION_NIGHT.clips.map((c) => (
            <Clip key={c.key} clip={c} />
          ))}
        </div>
      </div>
    </section>
  );
}
