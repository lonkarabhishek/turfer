"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Activity, ChevronRight, RotateCcw, Settings2, Volume2, VolumeX } from "lucide-react";
import { trackTool } from "@/lib/analytics/tools";
import { STATUS_H } from "@/lib/tools/tossSim";
import { funnelStep } from "@/lib/tools/tossFunnel";
import { tossPageCount } from "@/lib/tools/tossPage";
import {
  COIN_KEY,
  HANDOFF_KEY,
  NAME_MAX,
  SCORER_PATH,
  scorerHrefFor,
  tossForOf,
  tossRefOf,
  type TossFor,
  HAPTIC_KEY,
  HISTORY_KEY,
  LAND_BUZZ,
  TEAMS_KEY,
  TOSS_COPY,
  coinStyleOf,
  decisionLine,
  handoffOf,
  teamName,
  toTeams,
  winnerOf,
  type CoinStyle,
  type TossRecord,
  type TossTeams,
} from "@/lib/tools/tossMatch";
import { loadHandoff, takeHandoff } from "@/lib/tournament/store";
import { ToolCta } from "./ToolCta";
import { TossCoin, type TossCoinHandle } from "./TossCoin";
import { CoinSettings, MatchFields, ShortcutHint, TossShare } from "./toss/TossExtras";
import { TossTotal } from "./toss/TossTotal";
import type { BeforeInstallPromptEvent } from "@/components/install/InstallGuide";

// The install steps, fetched only if someone taps "Add to home screen".
const InstallGuide = dynamic(() => import("@/components/install/InstallGuide").then((m) => m.InstallGuide), { ssr: false });

const TOOL = "toss";
/** Where a toss leads: the match itself. Shown once the coin has landed. */
/** Tosses in this visit before the home screen hint shows. */
const SHORTCUT_FROM = 3;
const NO_TEAMS: TossTeams = { a: "", b: "", caller: "a" };

/** One value kept on this phone; nothing happens when storage is blocked. */
function keep(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private window or storage off: the toss works the same.
  }
}
type Side = "heads" | "tails";
type Pick = "bat" | "bowl";
type Phase = "idle" | "flying" | "landed";

// Coin sound: off by default, remembered on this device.
const SOUND_KEY = "tapturf.toss.sound";
const soundListeners = new Set<() => void>();
let soundMemory: boolean | null = null; // when storage is blocked
function readSound(): boolean {
  if (soundMemory != null) return soundMemory;
  try {
    return localStorage.getItem(SOUND_KEY) === "1";
  } catch {
    return false;
  }
}
function writeSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    soundMemory = on;
  }
  soundListeners.forEach((f) => f());
}
function subscribeSound(f: () => void) {
  soundListeners.add(f);
  return () => {
    soundListeners.delete(f);
  };
}

function reducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Call it, flip it, pick bat or bowl. Thumb-sized buttons for the turf. */
export function CricketToss({ cta }: { cta: { label: string; href: string } }) {
  const [call, setCall] = useState<Side | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [face, setFace] = useState<Side>("heads");
  const [pick, setPick] = useState<Pick | null>(null);
  const [nudged, setNudged] = useState(false);
  const [tosses, setTosses] = useState(0);
  /** Tosses that landed in this page load: each adds one to the counter above the card (lib/tools/tossTotal.ts). */
  const [landings, setLandings] = useState(0);
  // Everything below is optional and off until asked for (lib/tools/tossMatch.ts): Match Mode, the coin's look.
  const [matchOn, setMatchOn] = useState(false);
  const [teams, setTeams] = useState<TossTeams>(NO_TEAMS);
  const [record, setRecord] = useState<TossRecord | null>(null);
  /** Opened from a tournament match's card: the toss is for that match, and the scorer link opens it (lib/tools/tossMatch.ts TossFor). */
  const [tossFor, setTossFor] = useState<TossFor | null>(null);
  const [coinStyle, setCoinStyle] = useState<CoinStyle>("gold");
  const [buzz, setBuzz] = useState(false);
  const [canBuzz, setCanBuzz] = useState(false);
  const [settings, setSettings] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [guide, setGuide] = useState<"ios" | "android" | null>(null);
  const installEvent = useRef<BeforeInstallPromptEvent | null>(null);
  const sound = useSyncExternalStore(subscribeSound, readSound, () => false);
  const coin = useRef<TossCoinHandle>(null);
  const calls = useRef<HTMLDivElement>(null);

  useEffect(() => {
    trackTool("tool_opened", TOOL);
    // What this phone kept, read after mount so the server and the first paint agree.
    const t = setTimeout(() => {
      // The list of earlier tosses is no longer kept or shown (the site owner, 2 Dec 2026): what a phone still has is cleared.
      keep(HISTORY_KEY, null);
      try {
        const kept = JSON.parse(localStorage.getItem(TEAMS_KEY) ?? "null") as { on?: unknown } | null;
        const keptTeams = toTeams(kept);
        if (keptTeams) {
          setTeams(keptTeams);
          setMatchOn(kept?.on === true);
        }
        // A tournament match's toss: its two teams, Match Mode on. Not kept as this phone's own teams.
        const ref = tossRefOf(window.location.search);
        const ask = tossForOf(ref, ref ? takeHandoff(loadHandoff(), ref.tournament, ref.fixture, Date.now()) : null);
        if (ask) {
          setTossFor(ask);
          setTeams({ a: ask.a.slice(0, NAME_MAX), b: ask.b.slice(0, NAME_MAX), caller: "a" });
          setMatchOn(true);
        }
        setCoinStyle(coinStyleOf(localStorage.getItem(COIN_KEY)));
        setBuzz(localStorage.getItem(HAPTIC_KEY) === "1");
      } catch {
        // Storage blocked or not JSON: a plain quick toss.
      }
      setCanBuzz(typeof navigator.vibrate === "function");
      // The home screen hint is for a phone's browser, not for TapTurf already opened from the home screen.
      let standalone = false;
      try {
        standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      } catch {
        // No matchMedia: treat as a browser tab.
      }
      setCanInstall(!standalone && /android|iphone|ipad|ipod/i.test(navigator.userAgent));
    }, 0);
    const onInstall = (e: Event) => {
      e.preventDefault();
      installEvent.current = e as BeforeInstallPromptEvent;
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onInstall);
    };
  }, []);

  const saveTeams = (next: TossTeams, on: boolean) => {
    setTeams(next);
    setMatchOn(on);
    keep(TEAMS_KEY, JSON.stringify({ ...next, on }));
  };

  // Stable, so calling heads or tails doesn't re-render the coin.
  const callNow = useRef(call);
  const latest = useRef({ matchOn, teams, buzz });
  useEffect(() => {
    callNow.current = call;
    latest.current = { matchOn, teams, buzz };
  }, [call, matchOn, teams, buzz]);
  const onResult = useCallback((result: Side) => {
    setFace(result);
    setPhase("landed");
    setLandings((n) => n + 1);
    const l = latest.current;
    trackTool("tool_result_generated", TOOL, { result, won: result === callNow.current, match: l.matchOn });
    if (!callNow.current) return;
    // The toss as it is shared; the step everything after it is counted from.
    const at = Date.now();
    const rec: TossRecord = { at, face: result, call: callNow.current, pick: null, teams: l.matchOn ? l.teams : null };
    setRecord(rec);
    funnelStep("toss", at);
    // The page's own count: the first toss finished in this page load (lib/tools/tossPage.ts).
    if (!firstCounted.current) {
      firstCounted.current = true;
      tossPageCount("first");
    }
    if (l.buzz) {
      try {
        navigator.vibrate?.(LAND_BUZZ);
      } catch {
        // No vibration on this device.
      }
    }
  }, []);

  /** Bat or bowl, chosen by whoever won: the toss that is shared follows. */
  const choose = (p: Pick) => {
    setPick(p);
    if (record) setRecord({ ...record, pick: p });
  };

  // `forced` is the test hook below; it may interrupt a toss, and the coin lands the first one.
  const flip = (forced?: Side): number => {
    if (phase === "flying" && !forced) return 0;
    if (!call) {
      // Call first: point at the two buttons instead of flipping.
      setNudged(true);
      if (!reducedMotion()) {
        calls.current?.animate([{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], { duration: 320, easing: "ease-in-out" });
      }
      return 0;
    }
    trackTool("tool_used", TOOL, { call });
    let result: Side;
    if (forced) result = forced;
    else {
      // Crypto randomness where available, Math.random otherwise.
      let bit: number;
      try {
        bit = crypto.getRandomValues(new Uint8Array(1))[0] & 1;
      } catch {
        bit = Math.random() < 0.5 ? 0 : 1;
      }
      result = bit === 0 ? "heads" : "tails";
    }
    // Decided before the coin moves; the coin is thrown to land on it.
    const ms = coin.current?.toss(result) ?? 0;
    setPhase("flying");
    setPick(null);
    setRecord(null);
    setNudged(false);
    setTosses((n) => n + 1);
    return ms;
  };

  // End-to-end hook for local test builds only: window.__tossTo('heads' | 'tails') -> ms to the result.
  // The page's own counts (lib/tools/tossPage.ts): that it was opened, once a page load.
  const firstCounted = useRef(false);
  const viewCounted = useRef(false);
  useEffect(() => {
    if (viewCounted.current) return;
    viewCounted.current = true;
    tossPageCount("view");
  }, []);

  const flipRef = useRef(flip);
  useEffect(() => {
    flipRef.current = flip;
  });
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_E2E_AUTH !== "1") return;
    const w = window as unknown as { __tossTo?: (f: Side) => number };
    w.__tossTo = (f: Side) => flipRef.current(f);
    return () => {
      delete w.__tossTo;
    };
  }, []);

  const reset = () => {
    setCall(null);
    setPick(null);
    setRecord(null);
    setNudged(false);
    setPhase("idle");
  };

  const landed = phase === "landed";
  const won = landed && face === call;
  const flying = phase === "flying";
  // Match Mode: the names as shown, who calls, and once it lands who won.
  const callerName = matchOn ? teamName(teams, teams.caller) : null;
  const winner = matchOn && record?.teams ? winnerOf(record) : null;
  const winnerName = winner && record?.teams ? teamName(record.teams, winner) : null;
  const handoff = record ? handoffOf(record, record.at) : null;

  const install = () => {
    trackTool("tool_cta_clicked", TOOL, { href: "install" });
    const e = installEvent.current;
    if (e) {
      installEvent.current = null;
      void e.prompt().catch(() => {});
      return;
    }
    setGuide(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "android");
  };

  return (
    <>
    {/* The quiet counter of every toss finished on TapTurf (lib/tools/tossTotal.ts), above the card. On a phone it
        takes 8px more than the page left there, and the card gives those 8px back (its top padding and the space
        above the controls, 4px each), so the Flip button is exactly where it was. */}
    <TossTotal mine={landings} />
    {/* Clipped across only (clip, not hidden): the turning light layers' corners can't widen a 360px page, and the coin still rises freely. */}
    <div className="relative overflow-x-clip rounded-3xl border border-primary-200 bg-white px-4 pb-4 pt-1 sm:p-6 shadow-soft" data-toss data-state={phase} data-face={face}>
      <button
        type="button"
        aria-pressed={sound}
        aria-label="Coin sound"
        onClick={() => writeSound(!sound)}
        className={`absolute right-2 top-2 z-10 grid h-10 w-10 place-items-center rounded-full border bg-white transition-colors ${sound ? "border-primary-300 text-primary-900" : "border-primary-200 text-primary-400"}`}
      >
        {sound ? <Volume2 className="h-[18px] w-[18px]" aria-hidden /> : <VolumeX className="h-[18px] w-[18px]" aria-hidden />}
      </button>
      <button
        type="button"
        aria-expanded={settings}
        aria-label="Coin settings"
        onClick={() => setSettings((v) => !v)}
        className={`absolute right-[52px] top-2 z-10 grid h-10 w-10 place-items-center rounded-full border bg-white transition-colors ${settings ? "border-primary-300 text-primary-900" : "border-primary-200 text-primary-400"}`}
      >
        <Settings2 className="h-[18px] w-[18px]" aria-hidden />
      </button>

      {/* Coin stage, with the status line in the headroom the flight passes through. */}
      <div className="relative">
        <TossCoin ref={coin} onResult={onResult} sound={sound} look={coinStyle} />
        <div
          aria-live="polite"
          className={`absolute inset-x-11 top-0 flex flex-col items-center justify-end pb-1 text-center transition-opacity duration-150 ${flying ? "opacity-0" : "opacity-100"}`}
          style={{ height: STATUS_H }}
        >
          {landed ? (
            <div key={tosses} className="toss-pop">
              <p className="text-[27px] font-extrabold leading-[1.15] tracking-tight text-primary-900">It&rsquo;s {face}.</p>
              <p className={`mt-1 text-[19px] leading-snug ${won || winnerName ? "font-bold text-accent-500" : "font-semibold text-primary-500"}`}>{winnerName ? `${winnerName} won the toss.` : won ? "You won the toss." : "You lost the toss."}</p>
            </div>
          ) : (
            <p className="text-[16px] leading-snug text-primary-600">{flying ? "In the air…" : nudged ? "Call it first: heads or tails?" : call ? `${callerName ?? "You"} called ${call}. Flip it.` : callerName ? `${callerName} to call: heads or tails?` : "Call it: heads or tails?"}</p>
          )}
        </div>
      </div>

      {/* Controls: one thumb, bottom of the card */}
      <div className="space-y-3 sm:mt-1">
        {!landed && (
          <>
            <div ref={calls} role="radiogroup" aria-label="Your call" className="grid grid-cols-2 gap-3">
              {(["heads", "tails"] as Side[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={call === s}
                  disabled={flying}
                  onClick={() => {
                    setCall(s);
                    setNudged(false);
                  }}
                  className={`press-tight h-14 rounded-2xl text-[16px] font-bold capitalize border-2 transition-colors ${call === s ? "border-accent-500 bg-accent-50 text-accent-800" : "border-primary-200 bg-white text-primary-800 hover:border-accent-400"}`}
                >
                  {s}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => flip()}
              disabled={flying}
              className="press-tight w-full h-14 rounded-full bg-primary-900 text-white text-[16px] font-bold tracking-wide hover:bg-accent-600 disabled:opacity-45 transition-colors"
            >
              {flying ? "In the air…" : "Flip coin"}
            </button>
            {/* Optional, under the flip so the coin and its two buttons never move: the two teams, for a result that reads as theirs. */}
            <div>
              <button
                type="button"
                aria-expanded={matchOn}
                disabled={flying}
                onClick={() => {
                  saveTeams(teams, !matchOn);
                  trackTool("tool_action", TOOL, { action: matchOn ? "match_mode_off" : "match_mode_on" });
                }}
                className="w-full min-h-11 text-center text-[14px] font-semibold text-accent-700 hover:underline disabled:opacity-50"
              >
                {matchOn ? `${TOSS_COPY.matchOn}: on. Turn off` : `${TOSS_COPY.matchOn}: add team names`}
              </button>
              {matchOn && <MatchFields teams={teams} onChange={(t) => saveTeams(t, true)} disabled={flying} />}
              {tossFor && matchOn && (
                <p data-toss-for="" className="mt-2 rounded-xl bg-accent-50 px-3 py-2 text-center text-[13px] leading-snug text-accent-900">
                  {TOSS_COPY.forMatch(tossFor.a, tossFor.b)}
                </p>
              )}
            </div>
          </>
        )}

        {landed && (won || winnerName) && pick == null && (
          <div role="radiogroup" aria-label={winnerName ? `${winnerName} chose to` : "Bat or bowl"} className="grid grid-cols-2 gap-3">
            {(["bat", "bowl"] as Pick[]).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={false} onClick={() => choose(p)} className="press-tight h-14 rounded-2xl border-2 border-primary-200 bg-white text-[16px] font-bold capitalize text-primary-800 hover:border-accent-400 transition-colors">
                {p}
              </button>
            ))}
          </div>
        )}
        {landed && (won || winnerName) && pick && <p className="text-center text-[15px] font-semibold text-accent-700">{record ? decisionLine(record) : `You won the toss and chose to ${pick}.`}</p>}
        {landed && !won && !winnerName && <p className="text-center text-[14px] text-primary-500">The other side decides whether to bat or bowl.</p>}

        {/* The result to the group: WhatsApp text, or a picture. */}
        {landed && record && <TossShare record={record} />}

        {landed && (
          <button type="button" onClick={reset} className="press-tight w-full h-12 rounded-full border border-primary-200 bg-white text-[15px] font-semibold text-primary-800 hover:border-accent-400 inline-flex items-center justify-center gap-2 transition-colors">
            <RotateCcw className="w-4 h-4" aria-hidden /> New toss
          </button>
        )}

        {/* After the toss comes the match: one tap to the scorer. Only once the coin has landed, so it never competes with Flip. */}
        {landed && (
          <div data-toss-next className="toss-pop">
            <Link
              href={scorerHrefFor(tossFor)}
              onClick={() => {
                trackTool("tool_cta_clicked", TOOL, { href: SCORER_PATH, match: !!handoff, ...(tossFor ? { from: "tournament" } : {}) });
                funnelStep("scorer");
                // Match Mode: the scorer's new match starts with these teams and who bats first (this tab only).
                try {
                  if (handoff) sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(handoff));
                } catch {
                  // Storage blocked: the scorer just opens.
                }
              }}
              className="press-tight flex items-center gap-3 min-h-[64px] rounded-2xl border border-accent-500/40 bg-accent-50 px-3.5 py-2.5 hover:border-accent-500 transition-colors"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white border border-accent-500/30">
                <Activity className="h-5 w-5 text-accent-600" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug text-primary-900 break-words">{handoff ? TOSS_COPY.scoreWith(handoff.teamA, handoff.teamB) : TOSS_COPY.score}</span>
                <span className="block text-[13px] leading-snug text-primary-600">{tossFor ? TOSS_COPY.scoreSubMatch : TOSS_COPY.scoreSub}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
            </Link>
          </div>
        )}
      </div>

      {/* Quiet rows under the toss, each closed until tapped. */}
      <div className="mt-4 space-y-2">
        {settings && (
          <CoinSettings
            coin={coinStyle}
            onCoin={(c) => {
              setCoinStyle(c);
              keep(COIN_KEY, c);
              trackTool("tool_action", TOOL, { action: "coin", look: c });
            }}
            buzz={buzz}
            onBuzz={(on) => {
              setBuzz(on);
              keep(HAPTIC_KEY, on ? "1" : "0");
              if (on) {
                try {
                  navigator.vibrate?.(LAND_BUZZ);
                } catch {
                  // No vibration on this device.
                }
              }
            }}
            canBuzz={canBuzz}
          />
        )}
        {canInstall && tosses >= SHORTCUT_FROM && <ShortcutHint onOpen={install} />}
      </div>
      {guide && <InstallGuide device={guide} onClose={() => setGuide(null)} />}

      <ToolCta tool={TOOL} label={cta.label} href={cta.href} />
    </div>
    </>
  );
}
