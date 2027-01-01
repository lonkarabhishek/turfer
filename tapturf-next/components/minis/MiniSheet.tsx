"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Download, Share2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { saveFile, sharesFile } from "@/components/ui/canvasFile";
import { VideoUnsupported, makeVideo, soundWay, videoWay } from "@/components/auction/results/videoEncode";
import { matchStory, type MiniStory } from "@/lib/minis/story";
import { boardStory, type BoardStory } from "@/lib/minis/boardStory";
import { isLiveBoard, type LiveMatch } from "@/lib/live/match";
import { SOUND_LOOK_BYTES, soundOk } from "@/lib/video/soundTrack";
import { loadMiniFonts, playStory } from "./play";
import { playBoardStory } from "./playBoard";
import { storySound } from "./sound";

/**
 * "Make a Mini" on a finished cricket scorecard (the site owner, 26 Dec 2026, of his own TapTurf Minis design: "BRO I
 * LOVE THE VIDEOS", "PLEASE ADD SOUND AS WELL", "AND ADD THE BUTTONS LINK IN THE APP TOO"): the whole match as his
 * cartoon cricket, about three minutes, drawn and encoded on this phone with TapTurf's own sounds and handed to the share sheet
 * or saved; never uploaded or kept by TapTurf. The story is lib/minis/story.ts, every name and number the scorecard's.
 */

/** The film is drawn at 720 x 1280; 2 Mbps keeps a three-minute Mini near 45 MB. */
const SIZE = { width: 720, height: 1280, bitrate: 2_000_000 };
const FPS = 30;
export const MINI_HONEST = "Every name, score and over is from the scorecard. The players, the shots and how each catch is taken are animated.";
/** The same line for a scoreboard sport's Mini (lib/minis/boardStory.ts): its names and scores are the board's. */
export const BOARD_HONEST = "Every name and score is from the scoreboard. The players and the play are animated.";

type Made = { file: File; url: string; shares: boolean; silent: boolean; poster: string | undefined };
type State = { at: "ready" } | { at: "making"; part: number; sound: boolean; stage: "sound" | "video" } | { at: "made"; made: Made } | { at: "failed"; why: "unsupported" | "error" };

const fileName = (a: string, b: string) => `TapTurf-Mini-${`${a}-v-${b}`.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}.mp4`;
const minutes = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

export function MiniSheet({ match, onClose }: { match: LiveMatch; onClose: () => void }) {
  // The match as it was when the sheet opened: it holds still while the Mini is made.
  const [frozen] = useState(() => match);
  // A scoreboard sport (football, padel, tennis, badminton, table tennis, pickleball) has its own story and drawing.
  const board = isLiveBoard(frozen) ? frozen : null;
  const story = useMemo<MiniStory | BoardStory | null>(() => (isLiveBoard(frozen) ? boardStory(frozen) : matchStory(frozen)), [frozen]);
  const teams = useMemo(() => ({ a: (frozen.setup.teamA || "Team A").toUpperCase(), b: (frozen.setup.teamB || "Team B").toUpperCase() }), [frozen]);
  const [plan, setPlan] = useState<{ how: "encoder" | "recorder"; sound: "encoder" | "recorder" | null } | null | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State>({ at: "ready" });
  const preview = useRef<HTMLCanvasElement>(null);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let off = false;
    loadMiniFonts().then(() => !off && setReady(true));
    Promise.all([videoWay([SIZE], FPS), soundWay(48000, 2)]).then(([w, s]) => {
      if (off) return;
      // A sound track the encoder can't encode is recorded in real time with the video (videoEncode's makeVideo).
      setPlan(w ? { how: w.how === "encoder" && s === "recorder" ? "recorder" : w.how, sound: s } : null);
    });
    return () => {
      off = true;
    };
  }, []);

  // A frame of the first six (or the title card) while nothing is made yet.
  useEffect(() => {
    const cv = preview.current;
    const c = cv?.getContext("2d");
    if (!cv || !c || !story || !ready) return;
    const p = playOf(c);
    let at = 0;
    let shown = 1600;
    for (const s of story.steps) {
      // The first six; on a scoreboard, the first goal, rally or run of points, a moment into it.
      if ((s.kind === "six" && "from" in s && s.from === 0) || s.kind === "goal" || s.kind === "rally" || s.kind === "run") {
        shown = at + (s.kind === "six" ? 4900 : 1300);
        break;
      }
      at += s.ms;
    }
    p.draw(Math.min(shown, p.totalMs - 1));
    // playOf is made from story and teams, which are in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, ready, teams]);

  // The drawing for this story: the cricket film, or the scoreboard sports' (components/minis/playBoard.ts).
  const layer = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const playOf = (c: CanvasRenderingContext2D) => (board ? playBoardStory(c, layer, story as BoardStory) : playStory(c, layer, story as MiniStory, teams));

  useEffect(() => () => stop.current?.abort(), []);
  const madeUrl = state.at === "made" ? state.made.url : null;
  useEffect(() => () => void (madeUrl && URL.revokeObjectURL(madeUrl)), [madeUrl]);

  const make = async () => {
    if (!story || !plan || !ready) return;
    // Made in the tap, before anything is awaited: iOS Safari starts sound only from a tap (the real-time way).
    const ac = plan.how === "recorder" && plan.sound && typeof AudioContext !== "undefined" ? new AudioContext() : undefined;
    void ac?.resume().catch(() => {});
    const ctl = new AbortController();
    stop.current = ctl;
    // The preview frame becomes the finished video's cover (a video shows black until it plays).
    let poster: string | undefined;
    try {
      poster = preview.current?.toDataURL("image/jpeg", 0.8);
    } catch {
      poster = undefined;
    }
    setState({ at: "making", part: 0, sound: !!plan.sound, stage: plan.sound ? "sound" : "video" });
    try {
      const cv = document.createElement("canvas");
      cv.width = SIZE.width;
      cv.height = SIZE.height;
      const c = cv.getContext("2d");
      if (!c) throw new Error("no canvas");
      const p = playOf(c);
      // The sound first: TapTurf's own synthesised sounds on every ball.
      const audio = plan.sound ? await storySound(story).catch(() => undefined) : undefined;
      if (ctl.signal.aborted) throw new DOMException("stopped", "AbortError");
      setState((s) => (s.at === "making" ? { ...s, stage: "video" } : s));
      const v = await makeVideo({
        canvas: cv,
        fps: FPS,
        totalMs: p.totalMs,
        bitrate: SIZE.bitrate,
        signal: ctl.signal,
        draw: (ms) => p.draw(ms),
        audio,
        audioContext: ac,
        onProgress: (part) => setState((s) => (s.at === "making" ? { ...s, part } : s)),
      });
      const file = new File([v.blob], fileName(frozen.setup.teamA, frozen.setup.teamB), { type: v.mime });
      // The file itself is asked whether it has a sound track a player can use: a Mini with none is never just offered
      // as done (the site owner's iPhone, 26 Dec 2026: the speaker greyed out in Photos).
      const ends = await Promise.all([v.blob.slice(0, SOUND_LOOK_BYTES).arrayBuffer(), v.blob.slice(Math.max(0, v.blob.size - SOUND_LOOK_BYTES)).arrayBuffer()]);
      const heard = !!audio && soundOk(new Uint8Array(ends[0]), new Uint8Array(ends[1]));
      setState({ at: "made", made: { file, url: URL.createObjectURL(v.blob), shares: sharesFile(file), silent: !heard, poster } });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return setState({ at: "ready" });
      setState({ at: "failed", why: e instanceof VideoUnsupported ? "unsupported" : "error" });
    } finally {
      stop.current = null;
      void ac?.close().catch(() => {});
    }
  };

  // From the tap itself, with nothing awaited before it (iOS Safari opens the share sheet only from a tap).
  const share = () => state.at === "made" && navigator.share({ files: [state.made.file] }).catch(() => {});
  const busy = state.at === "making";
  const close = () => (stop.current?.abort(), onClose());

  return (
    <Sheet labelledBy="mini-title" onClose={close} locked={busy}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="mini-title" className="break-words text-lg font-bold leading-tight text-primary-900">
            Make a Mini
          </h2>
          <p className="mt-0.5 text-[13px] text-primary-600">
            {story ? `${frozen.setup.teamA} v ${frozen.setup.teamB} as a cartoon, about ${minutes(story.totalMs)}, with sound. Made on this phone, never uploaded.` : board ? "There is nothing to make yet: this scoreboard's match isn't finished." : "There is nothing to make yet: this scorecard has no balls."}
          </p>
        </div>
        <button type="button" onClick={close} aria-label="Close" className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-50">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {story && (
        <div className="mt-3 flex justify-center rounded-2xl bg-primary-50 p-2">
          {state.at === "made" ? (
            <video src={state.made.url} poster={state.made.poster} controls playsInline className="h-auto max-h-[52dvh] w-auto max-w-full rounded-xl shadow-elevated" style={{ aspectRatio: "720 / 1280" }} />
          ) : (
            <canvas ref={preview} width={720} height={1280} role="img" aria-label={`A frame of the Mini of ${frozen.setup.teamA} v ${frozen.setup.teamB}`} className="h-auto max-h-[52dvh] w-auto max-w-full rounded-xl shadow-elevated" style={{ aspectRatio: "720 / 1280" }} />
          )}
        </div>
      )}
      {story && <p className="mt-2 text-center text-[12px] text-primary-500">{board ? BOARD_HONEST : MINI_HONEST}</p>}
      {state.at === "made" && state.made.silent && (
        <p role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[14px] font-semibold text-amber-900">
          This video has no sound: this browser couldn&rsquo;t add it. Chrome on a computer can make it with sound (on an iPhone every browser works like Safari).
        </p>
      )}

      {busy && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-primary-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.part * 100)} aria-label="Making the Mini">
          <div className="h-full rounded-full bg-primary-600 transition-[width]" style={{ width: `${Math.round(state.part * 100)}%` }} />
        </div>
      )}

      <div className={`mt-3 grid gap-2 ${state.at === "made" && state.made.shares ? "grid-cols-2" : "grid-cols-1"}`}>
        {state.at === "made" ? (
          <>
            {state.made.shares && (
              <button type="button" onClick={share} className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary-600 px-3 text-[15px] font-semibold text-white hover:bg-primary-700">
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
          <button type="button" onClick={() => stop.current?.abort()} className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-primary-200 bg-white px-3 text-[15px] font-semibold text-primary-800 hover:bg-primary-50">
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void make()}
            disabled={!story || !plan || !ready}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary-600 px-3 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
          >
            <Clapperboard className="h-4 w-4" aria-hidden /> Make the Mini
          </button>
        )}
      </div>
      <p role="status" className="mt-2 min-h-[1.25rem] text-center text-[13px] text-primary-600">
        {busy
          ? state.stage === "sound"
            ? "Making the sound... Keep this page open."
            : `Making the Mini... ${Math.round(state.part * 100)}%${plan?.how === "recorder" ? ". This takes as long as the Mini runs." : ". Keep this page open."}`
          : state.at === "made"
            ? state.made.shares
                ? "Share opens your phone's share sheet with the video."
                : "Saved videos go to your downloads."
            : state.at === "failed" && state.why === "error"
              ? "The Mini couldn't be made here. Try again, or try Chrome on a computer."
              : state.at === "failed" || plan === null
                ? "This browser can't make videos. Try Chrome on a computer."
                : plan && !plan.sound
                  ? "This browser can make the video but not its sound. Chrome on a computer can add it."
                  : ""}
      </p>
    </Sheet>
  );
}
