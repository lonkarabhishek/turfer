"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Download, Share2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { useOpenOnArrival } from "@/components/ui/useOpenOnArrival";
import { saveFile, sharesFile } from "@/components/ui/canvasFile";
import { highlights } from "@/lib/auction/highlights";
import type { Auction, HistoryItem } from "@/lib/auction/types";
import {
  VIDEO,
  VIDEO_SMALL,
  lengthWords,
  videoFileName,
  videoMs,
  videoScenes,
} from "@/lib/auction/video";
import { readHistory } from "../api";
import {
  drawVideoFrame,
  loadVideoImages,
  previewMs,
  type VideoImages,
} from "./videoDraw";
import {
  VideoUnsupported,
  makeVideo,
  videoWay,
  type VideoSize,
} from "./videoEncode";

/**
 * "Highlights video" on an auction's page: anyone watching can make it, during the auction ("so far") or after it
 * (the site owner, 22 to 23 Dec 2026; lib/auction/video.ts has what is in it). The auction and its history are what
 * the page already reads; the video is drawn and encoded on this phone and handed to the share sheet or saved. It is
 * never uploaded, and TapTurf keeps nothing of it.
 */

type Made = { file: File; url: string; shares: boolean; rev: number };
type State =
  | { at: "ready" }
  | { at: "making"; part: number }
  | { at: "made"; made: Made }
  | { at: "failed"; why: "unsupported" | "error" };

/**
 * startOpen: the page was opened at /video/auction/<code> (the app's "Make a highlights video", the site owner, 24 Dec
 * 2026: "make sure that the button of highlight reel is clicked when going to the web"), so the sheet opens by itself
 * once the page is running, as a tap would open it; the video is still made on its own tap.
 */
export function HighlightsVideoButton({ auction, startOpen = false }: { auction: Auction; startOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  useOpenOnArrival(startOpen, () => setOpen(true));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-white/90 hover:bg-white/10"
      >
        <Clapperboard className="h-4 w-4" aria-hidden />
        Highlights video
      </button>
      {open && (
        <HighlightsVideoSheet
          auction={auction}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function HighlightsVideoSheet({
  auction,
  onClose,
}: {
  auction: Auction;
  onClose: () => void;
}) {
  // The auction as it was when the sheet opened: a video of a live auction is "so far", and does not change under the maker.
  const [frozen] = useState(auction);
  const [history, setHistory] = useState<HistoryItem[] | null | undefined>(
    undefined,
  );
  const [images, setImages] = useState<VideoImages | null>(null);
  // How this browser makes it, and at which size: the Reel's 1080 x 1920 where the phone can, else 720p.
  const [plan, setPlan] = useState<
    (VideoSize & { how: "encoder" | "recorder" }) | null | undefined
  >(undefined);
  const way = plan === undefined ? undefined : (plan?.how ?? null);
  const [state, setState] = useState<State>({ at: "ready" });
  const preview = useRef<HTMLCanvasElement>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let off = false;
    readHistory(frozen.code)
      .catch(() => null)
      .then((h) => !off && setHistory(h));
    videoWay([VIDEO, VIDEO_SMALL], VIDEO.fps).then((w) => !off && setPlan(w));
    return () => {
      off = true;
    };
  }, [frozen.code]);

  // Without the history the video is still made (no bidding war, no bid count), as the phone app's story does.
  const scenes = useMemo(
    () =>
      history === undefined ? null : videoScenes(highlights(frozen, history)),
    [frozen, history],
  );
  const total = scenes ? videoMs(scenes) : 0;

  useEffect(() => {
    if (!scenes?.length) return;
    let off = false;
    loadVideoImages(frozen, scenes).then((img) => !off && setImages(img));
    return () => {
      off = true;
    };
  }, [frozen, scenes]);

  // The preview: the first top buy (or the title) as it looks once it has come in.
  useEffect(() => {
    const cv = preview.current;
    if (!cv || !scenes?.length || !images) return;
    const c = cv.getContext("2d");
    if (!c) return;
    drawVideoFrame(
      c,
      cv.width,
      cv.height,
      frozen,
      scenes,
      previewMs(scenes),
      images,
    );
  }, [frozen, scenes, images]);

  // Closing the sheet stops a video being made; a finished one's address is let go when it is replaced or closed.
  useEffect(() => () => stop.current?.abort(), []);
  const madeUrl = state.at === "made" ? state.made.url : null;
  useEffect(
    () => () => void (madeUrl && URL.revokeObjectURL(madeUrl)),
    [madeUrl],
  );

  const make = async () => {
    if (!scenes?.length || !images || !plan) return;
    const cv = work.current ?? document.createElement("canvas");
    work.current = cv;
    cv.width = plan.width;
    cv.height = plan.height;
    const c = cv.getContext("2d");
    if (!c) return setState({ at: "failed", why: "error" });
    const ctl = new AbortController();
    stop.current = ctl;
    setState({ at: "making", part: 0 });
    try {
      const v = await makeVideo({
        canvas: cv,
        fps: VIDEO.fps,
        totalMs: total,
        bitrate: plan.bitrate,
        signal: ctl.signal,
        draw: (ms) =>
          drawVideoFrame(c, cv.width, cv.height, frozen, scenes, ms, images),
        onProgress: (part) =>
          setState((s) => (s.at === "making" ? { at: "making", part } : s)),
      });
      const file = new File([v.blob], videoFileName(frozen.name), {
        type: v.mime,
      });
      setState({
        at: "made",
        made: {
          file,
          url: URL.createObjectURL(v.blob),
          shares: sharesFile(file),
          rev: frozen.rev,
        },
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError")
        return setState({ at: "ready" });
      setState({
        at: "failed",
        why: e instanceof VideoUnsupported ? "unsupported" : "error",
      });
    } finally {
      stop.current = null;
    }
  };

  const share = () => {
    if (state.at !== "made") return;
    // From the tap itself, with nothing awaited before it (iOS Safari opens the share sheet only from a tap).
    navigator.share({ files: [state.made.file] }).catch(() => {});
  };

  const done = frozen.status === "done";
  const nothing = scenes !== null && scenes.length === 0;
  const busy = state.at === "making";
  const title = done ? "Highlights video" : "Highlights video, so far";

  return (
    <Sheet
      labelledBy="auction-video-title"
      onClose={() => (stop.current?.abort(), onClose())}
      locked={busy}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2
            id="auction-video-title"
            className="break-words text-lg font-bold leading-tight text-primary-900"
          >
            {title}
          </h2>
          <p className="mt-0.5 text-[13px] text-primary-600">
            {nothing
              ? "It's ready to make once a player is sold."
              : scenes
                ? `About ${lengthWords(total)}: the top buys, ${scenes.some((s) => s.kind === "war") ? "the biggest bidding war, " : ""}and every team's squad. Made on this phone, never uploaded.`
                : "Getting the auction ready..."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => (stop.current?.abort(), onClose())}
          aria-label="Close"
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-50"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {!nothing && (
        <div className="mt-3 flex justify-center rounded-2xl bg-primary-50 p-2">
          {state.at === "made" ? (
            <video
              src={state.made.url}
              controls
              playsInline
              className="h-auto max-h-[52dvh] w-auto max-w-full rounded-xl shadow-elevated"
              style={{ aspectRatio: `${VIDEO.width} / ${VIDEO.height}` }}
            />
          ) : (
            <canvas
              ref={preview}
              width={360}
              height={640}
              role="img"
              aria-label={`A frame of the highlights video of ${frozen.name}`}
              className="h-auto max-h-[52dvh] w-auto max-w-full rounded-xl shadow-elevated"
              style={{ aspectRatio: `${VIDEO.width} / ${VIDEO.height}` }}
            />
          )}
        </div>
      )}

      {state.at === "making" && (
        <div className="mt-4">
          <div
            className="h-2 overflow-hidden rounded-full bg-primary-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(state.part * 100)}
            aria-label="Making the video"
          >
            <div
              className="h-full rounded-full bg-primary-600 transition-[width]"
              style={{ width: `${Math.round(state.part * 100)}%` }}
            />
          </div>
        </div>
      )}

      <div
        className={`mt-4 grid gap-2 ${state.at === "made" && state.made.shares ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {state.at === "made" ? (
          <>
            {state.made.shares && (
              <button
                type="button"
                onClick={share}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary-600 px-3 text-[15px] font-semibold text-white hover:bg-primary-700"
              >
                <Share2 className="h-4 w-4" aria-hidden /> Share
              </button>
            )}
            <button
              type="button"
              onClick={() => saveFile(state.made.file)}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-[15px] font-semibold ${state.made.shares ? "border border-primary-200 bg-white text-primary-800 hover:bg-primary-50" : "bg-primary-600 text-white hover:bg-primary-700"}`}
            >
              <Download className="h-4 w-4" aria-hidden /> Save video
            </button>
          </>
        ) : busy ? (
          <button
            type="button"
            onClick={() => stop.current?.abort()}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-primary-200 bg-white px-3 text-[15px] font-semibold text-primary-800 hover:bg-primary-50"
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void make()}
            disabled={
              !scenes?.length || !images || way === null || way === undefined
            }
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary-600 px-3 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
          >
            <Clapperboard className="h-4 w-4" aria-hidden /> Make the video
          </button>
        )}
      </div>
      <p
        role="status"
        className="mt-2 min-h-[1.25rem] text-center text-[13px] text-primary-600"
      >
        {state.at === "making"
          ? `Making the video... ${Math.round(state.part * 100)}%${way === "recorder" ? ". This takes as long as the video runs." : ". Keep this page open."}`
          : state.at === "made"
            ? state.made.shares
              ? "Share opens your phone's share sheet with the video."
              : "Saved videos go to your downloads."
            : state.at === "failed" || way === null
              ? state.at === "failed" && state.why === "error"
                ? "The video couldn't be made here. Try again, or try Chrome."
                : "This browser can't make videos. Try Chrome, or share the posters instead."
              : ""}
      </p>
    </Sheet>
  );
}
