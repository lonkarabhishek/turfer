"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Download, Share2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { saveFile, sharesFile } from "@/components/ui/canvasFile";
import {
  VideoUnsupported,
  makeVideo,
  videoWay,
  type VideoSize,
} from "@/components/auction/results/videoEncode";
import { useOpenOnArrival } from "@/components/ui/useOpenOnArrival";
import { logoUrl } from "@/lib/logo/logo";
import { awardRows, type AwardLeaders } from "@/lib/tournament/awards";
import {
  REEL,
  REEL_SMALL,
  reelBlurb,
  reelFileName,
  reelMs,
  reelScenes,
} from "@/lib/tournament/reel";
import type { Resolution } from "@/lib/tournament/standings";
import type { TournamentSummary } from "@/lib/tournament/summary";
import type { Tournament } from "@/lib/tournament/types";
import { drawReelFrame, reelPreviewMs, type ReelImages } from "./reelDraw";

/**
 * "Reel" on a tournament's page (the site owner, 24 Dec 2026: "Can we make highlight reels for tournaments as
 * well?", "Even more nicer", "Sexier"): anyone following can make it, part of the way ("so far") or at the end. It
 * is made from what the page already has (the table and results, the awards, the Summary), drawn and encoded on
 * this phone (the auction video's encoder, components/auction/results/videoEncode.ts) and handed to the share sheet
 * or saved; never uploaded or kept by TapTurf.
 */

type Props = {
  t: Tournament;
  res: Resolution;
  leaders: AwardLeaders;
  summary: TournamentSummary | null;
  over: boolean;
  logo: number;
};

type Made = { file: File; url: string; shares: boolean };
type State =
  | { at: "ready" }
  | { at: "making"; part: number }
  | { at: "made"; made: Made }
  | { at: "failed"; why: "unsupported" | "error" };

/** startOpen: the page was opened at /video/tournament/<code> (the phone app's link), so the sheet opens by itself. */
export function TournamentReelButton({
  startOpen = false,
  ...p
}: Props & { startOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  useOpenOnArrival(startOpen && p.res.played > 0, () => setOpen(true));
  if (p.res.played === 0) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="press-tight shrink-0 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-white/10 text-white text-[14px] font-bold hover:bg-white/15"
      >
        <Clapperboard className="w-4 h-4" aria-hidden /> Reel
      </button>
      {open && <TournamentReelSheet {...p} onClose={() => setOpen(false)} />}
    </>
  );
}

function loadLogo(code: string, v: number): Promise<HTMLImageElement | null> {
  if (v <= 0 || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 6000);
    img.onload = () => (
      clearTimeout(timer),
      resolve(img.naturalWidth > 0 ? img : null)
    );
    img.onerror = () => (clearTimeout(timer), resolve(null));
    img.src = logoUrl("tournament", code, v);
  });
}

export function TournamentReelSheet({
  t,
  res,
  leaders,
  summary,
  over,
  logo,
  onClose,
}: Props & { onClose: () => void }) {
  // The tournament as it was when the sheet opened: a reel of one still going is "so far", and holds still while it is made.
  const [frozen] = useState(() => ({ t, res, leaders, summary, over }));
  const [images, setImages] = useState<ReelImages | null>(null);
  const [plan, setPlan] = useState<
    (VideoSize & { how: "encoder" | "recorder" }) | null | undefined
  >(undefined);
  const [state, setState] = useState<State>({ at: "ready" });
  const preview = useRef<HTMLCanvasElement>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const stop = useRef<AbortController | null>(null);
  const way = plan === undefined ? undefined : (plan?.how ?? null);

  const scenes = useMemo(() => {
    const f = frozen;
    const teamName = (id: number | null) =>
      f.t.teams.find((x) => x.id === id)?.name ?? null;
    const awards = awardRows(
      f.t.settings.awards,
      f.t.settings.format,
      f.leaders,
      { over: f.over, teamName },
    );
    return reelScenes({
      t: { ...f.t, code: f.t.code },
      res: f.res,
      summary: f.summary,
      awards,
    });
  }, [frozen]);
  const total = reelMs(scenes);

  useEffect(() => {
    let off = false;
    loadLogo(frozen.t.code, logo).then(
      (pic) => !off && setImages({ logo: pic }),
    );
    videoWay([REEL, REEL_SMALL], REEL.fps).then((w) => !off && setPlan(w));
    return () => {
      off = true;
    };
  }, [frozen.t.code, logo]);

  useEffect(() => {
    const cv = preview.current;
    if (!cv || !scenes.length || !images) return;
    const c = cv.getContext("2d");
    if (c)
      drawReelFrame(
        c,
        cv.width,
        cv.height,
        frozen.t.name,
        scenes,
        reelPreviewMs(scenes),
        images,
      );
  }, [frozen, scenes, images]);

  useEffect(() => () => stop.current?.abort(), []);
  const madeUrl = state.at === "made" ? state.made.url : null;
  useEffect(
    () => () => void (madeUrl && URL.revokeObjectURL(madeUrl)),
    [madeUrl],
  );

  const make = async () => {
    if (!scenes.length || !images || !plan) return;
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
        fps: REEL.fps,
        totalMs: total,
        bitrate: plan.bitrate,
        signal: ctl.signal,
        draw: (ms) =>
          drawReelFrame(
            c,
            cv.width,
            cv.height,
            frozen.t.name,
            scenes,
            ms,
            images,
          ),
        onProgress: (part) =>
          setState((s) => (s.at === "making" ? { at: "making", part } : s)),
      });
      const file = new File([v.blob], reelFileName(frozen.t.name), {
        type: v.mime,
      });
      setState({
        at: "made",
        made: {
          file,
          url: URL.createObjectURL(v.blob),
          shares: sharesFile(file),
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

  // From the tap itself, with nothing awaited before it (iOS Safari opens the share sheet only from a tap).
  const share = () =>
    state.at === "made" &&
    navigator.share({ files: [state.made.file] }).catch(() => {});
  const busy = state.at === "making";
  const done = frozen.res.champion !== null;
  const close = () => (stop.current?.abort(), onClose());
  const seconds = Math.round(total / 1000);

  return (
    <Sheet labelledBy="tournament-reel-title" onClose={close} locked={busy}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2
            id="tournament-reel-title"
            className="break-words text-lg font-bold leading-tight text-primary-900"
          >
            {done ? "Highlights reel" : "Highlights reel, so far"}
          </h2>
          <p className="mt-0.5 text-[13px] text-primary-600">
            {scenes.length
              ? `About ${seconds < 60 ? `${seconds} seconds` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`}: ${reelBlurb(scenes)}. Made on this phone, never uploaded.`
              : "It's ready to make once a match has a result."}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-50"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {scenes.length > 0 && (
        <div className="mt-3 flex justify-center rounded-2xl bg-primary-50 p-2">
          {state.at === "made" ? (
            <video
              src={state.made.url}
              controls
              playsInline
              className="h-auto max-h-[52dvh] w-auto max-w-full rounded-xl shadow-elevated"
              style={{ aspectRatio: `${REEL.width} / ${REEL.height}` }}
            />
          ) : (
            <canvas
              ref={preview}
              width={360}
              height={640}
              role="img"
              aria-label={`A frame of the highlights reel of ${frozen.t.name}`}
              className="h-auto max-h-[52dvh] w-auto max-w-full rounded-xl shadow-elevated"
              style={{ aspectRatio: `${REEL.width} / ${REEL.height}` }}
            />
          )}
        </div>
      )}

      {busy && (
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-primary-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(state.part * 100)}
          aria-label="Making the reel"
        >
          <div
            className="h-full rounded-full bg-primary-600 transition-[width]"
            style={{ width: `${Math.round(state.part * 100)}%` }}
          />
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
            disabled={!scenes.length || !images || !way}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary-600 px-3 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
          >
            <Clapperboard className="h-4 w-4" aria-hidden /> Make the reel
          </button>
        )}
      </div>
      <p
        role="status"
        className="mt-2 min-h-[1.25rem] text-center text-[13px] text-primary-600"
      >
        {busy
          ? `Making the reel... ${Math.round(state.part * 100)}%${way === "recorder" ? ". This takes as long as the reel runs." : ". Keep this page open."}`
          : state.at === "made"
            ? state.made.shares
              ? "Share opens your phone's share sheet with the video."
              : "Saved videos go to your downloads."
            : state.at === "failed" && state.why === "error"
              ? "The reel couldn't be made here. Try again, or try Chrome."
              : state.at === "failed" || way === null
                ? "This browser can't make videos. Try Chrome."
                : ""}
      </p>
    </Sheet>
  );
}
