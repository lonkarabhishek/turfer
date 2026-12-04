"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Heart, Lock, Play, RotateCcw, Share2, Volume2, VolumeX } from "lucide-react";
import { gaEvent } from "@/lib/analytics/ga";
import { afterGame, BALLS, BATS, BATTER, KEPT_KEY, LIVES, multOf, newGame, newlyUnlocked, nextUnlock, NOTHING_KEPT, rageOf, readKept, shareText, SHOUTS, SLIPPERS_AT, tap, tick, unlocked, type Ev, type Gear, type Kept, type State } from "@/lib/arcade/smash";
import { canvasPng, sharesFile } from "@/components/ui/canvasFile";
import { burst, drawScene, newFx, type Fx } from "./smashDraw";
import { createSmashSound, type SmashSound } from "./smashSound";

const GLASS = ["#bae6fd", "#e0f2fe", "#7dd3fc", "#ffffff"];
const CLAY = ["#c2410c", "#9a3412", "#16a34a", "#7c2d12"];
const TEMPER = ["Uncle is calm", "Uncle is annoyed", "Uncle is angry", "Uncle is furious", "Chappal time"];

type Hud = { score: number; combo: number; lives: number; hits: number; level: number; windows: number };
type Result = { score: number; windows: number; bestCombo: number; hits: number; best: boolean; won: Gear[] };

const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* no buzz on this phone */
  }
};

/**
 * Smash the Neighbour's Window (/arcade/smash-the-window): the screen for
 * lib/arcade/smash.ts, which is the game. A tap on the picture is a ball
 * hit at that spot; this file shows and sounds what the rules say
 * happened, keeps the best score, the windows smashed in all and the ball
 * and bat picked on this phone (tapturf_smash_v1, nothing sent anywhere),
 * and shares the last frame with the score. The game runs on its own
 * clock, which stops while the tab is hidden, so nothing lands on you
 * while you are away.
 */
export function SmashGame() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<State>(newGame(1, 0));
  const fx = useRef<Fx>(newFx());
  const sound = useRef<SmashSound | null>(null);
  const kept = useRef<Kept>({ ...NOTHING_KEPT });
  const mode = useRef<"ready" | "play" | "over">("ready");
  /** The game's clock: the page's, less the time spent hidden. */
  const away = useRef({ total: 0, since: 0 });
  const clock = () => performance.now() - away.current.total;

  const [screen, setScreen] = useState<"ready" | "play" | "over">("ready");
  const [hud, setHud] = useState<Hud>({ score: 0, combo: 0, lives: LIVES, hits: 0, level: 1, windows: 0 });
  const [mine, setMine] = useState<Kept>({ ...NOTHING_KEPT });
  const [result, setResult] = useState<Result | null>(null);
  const [calm, setCalm] = useState(false);

  const save = (k: Kept) => {
    kept.current = k;
    setMine(k);
    try {
      localStorage.setItem(KEPT_KEY, JSON.stringify(k));
    } catch {
      /* storage blocked: it lasts for this visit */
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const k = readKept(localStorage.getItem(KEPT_KEY));
        kept.current = k;
        setMine(k);
      } catch {
        /* storage blocked: start from nothing */
      }
      setCalm(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    }, 0);
    gaEvent("arcade_opened", { game: "smash" });
    return () => clearTimeout(t);
  }, []);

  const finish = useCallback(() => {
    if (mode.current !== "play") return;
    const s = game.current;
    s.over = true;
    mode.current = "over";
    const before = kept.current;
    const next = afterGame(before, s);
    save(next);
    setResult({ score: s.score, windows: s.windows, bestCombo: s.bestCombo, hits: s.hits, best: s.score > before.best && s.score > 0, won: newlyUnlocked(before.total, next.total) });
    setScreen("over");
    gaEvent("arcade_over", { game: "smash", score: s.score, hits: s.hits, level: s.building.level });
  }, []);

  /** What the rules said happened, shown and sounded. */
  const show = useCallback(
    (evs: Ev[], now: number) => {
      const f = fx.current;
      const s = game.current;
      const snd = sound.current;
      const pop = (x: number, y: number, text: string, color = "#ffffff", big = false) => f.pops.push({ x, y, text, color, born: now, big });
      const shake = (amp: number, ms: number) => {
        f.shakeAmp = amp;
        f.shakeUntil = now + ms;
      };
      const shout = (stage: number) => {
        const lines = SHOUTS[stage];
        f.bubble = { text: lines[Math.floor(Math.random() * lines.length)], until: now + 1300 };
      };
      for (const e of evs) {
        switch (e.t) {
          case "smash":
            burst(f, e.x, e.y, now, e.kind === "pot" ? CLAY : GLASS, e.kind === "pot" ? 9 : 14);
            pop(e.x, e.y, `+${e.pts}`, e.kind === "golden" ? "#fde047" : "#ffffff");
            if (e.kind === "pot") snd?.pot();
            else snd?.glass(e.kind === "golden");
            shake(0.008, 110);
            buzz(8);
            if (s.hits % 7 === 0) {
              shout(rageOf(s.hits));
              snd?.shout(rageOf(s.hits));
            }
            break;
          case "car":
            pop(e.x, e.y - 0.05, `+${e.pts}`);
            snd?.alarm();
            shake(0.01, 160);
            buzz(12);
            break;
          case "bonk":
            pop(e.x, e.y + 0.06, `BONK +${e.pts}`, "#fde047", true);
            f.bubble = { text: "Aaah!", until: now + 1200 };
            snd?.shout(4);
            shake(0.014, 200);
            buzz([15, 20, 15]);
            break;
          case "deflect":
            burst(f, e.x, e.y, now, ["#2563eb", "#93c5fd", "#ffffff"], 8);
            pop(e.x, e.y, `+${e.pts}`, "#93c5fd");
            shake(0.008, 110);
            buzz(8);
            break;
          case "miss":
            pop(e.x, e.y, "miss", "#d4d4d8");
            snd?.miss();
            break;
          case "combo":
            pop(0.5, 0.47, `${e.n} in a row  x${e.mult}`, "#fde047", true);
            snd?.combo(e.mult);
            shake(0.012, 180);
            break;
          case "rage":
            shout(e.stage);
            snd?.shout(e.stage);
            if (e.stage === 4) pop(0.5, 0.4, "Chappal time. Tap them away", "#fca5a5", true);
            break;
          case "throw":
            snd?.whoosh();
            break;
          case "ouch":
            f.flashUntil = now + 300;
            snd?.ouch();
            shake(0.03, 280);
            buzz([40, 30, 40]);
            break;
          case "cleared":
            pop(0.5, 0.36, `Building smashed  +${e.bonus}`, "#86efac", true);
            snd?.fanfare();
            break;
          case "over":
            finish();
            break;
          default:
            break;
        }
      }
    },
    [finish],
  );

  // One loop for the whole visit: the rules' clock, the picture, and the numbers above it when they change.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let shown = "";
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(el.clientWidth * dpr));
      const h = Math.max(1, Math.round(el.clientHeight * dpr));
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
    };
    const frame = () => {
      raf = requestAnimationFrame(frame);
      size();
      const now = clock();
      const s = game.current;
      if (mode.current === "play") show(tick(s, now), now);
      const k = kept.current;
      drawScene(ctx, el.width, el.height, s, fx.current, now, { ball: BALLS.find((g) => g.id === k.ball) ?? BALLS[0], bat: BATS.find((g) => g.id === k.bat) ?? BATS[0] }, calm);
      const key = `${s.score}|${s.combo}|${s.lives}|${s.hits}|${s.building.level}`;
      if (key !== shown) {
        shown = key;
        setHud({ score: s.score, combo: s.combo, lives: s.lives, hits: s.hits, level: s.building.level, windows: s.windows });
      }
    };
    raf = requestAnimationFrame(frame);
    const hidden = () => {
      if (document.hidden) away.current.since = performance.now();
      else if (away.current.since) {
        away.current.total += performance.now() - away.current.since;
        away.current.since = 0;
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [show, calm]);

  useEffect(
    () => () => {
      sound.current?.close();
    },
    [],
  );

  // The page behind does not scroll while a game is on.
  useEffect(() => {
    if (screen !== "play") return;
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = was;
    };
  }, [screen]);

  const start = () => {
    if (!kept.current.mute && !sound.current) sound.current = createSmashSound();
    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) | 0;
    fx.current = newFx();
    game.current = newGame(seed, clock());
    mode.current = "play";
    setResult(null);
    setScreen("play");
    gaEvent("arcade_played", { game: "smash" });
  };

  const hit = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode.current !== "play") return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const now = clock();
    const f = fx.current;
    f.swingAt = now;
    if (f.balls.length < 12) f.balls.push({ x0: BATTER.x, y0: BATTER.y - 0.12, x1: x, y1: y, born: now, dur: 110 });
    sound.current?.bat();
    show(tap(game.current, x, y, now), now);
  };

  const toggleSound = () => {
    const mute = !kept.current.mute;
    save({ ...kept.current, mute });
    if (mute) {
      sound.current?.close();
      sound.current = null;
    } else sound.current = createSmashSound();
  };

  /** The last frame with the score across it, sent with the share line; the line alone where pictures cannot be shared. */
  const share = () => {
    if (!result) return;
    const text = shareText(result);
    gaEvent("arcade_shared", { game: "smash", score: result.score });
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    let file: File | null = null;
    const src = canvas.current;
    if (src) {
      const card = document.createElement("canvas");
      card.width = 1080;
      card.height = 1512;
      const c = card.getContext("2d");
      if (c) {
        c.drawImage(src, 0, 0, card.width, card.height);
        const g = c.createLinearGradient(0, 1000, 0, 1512);
        g.addColorStop(0, "rgba(24,24,27,0)");
        g.addColorStop(0.45, "rgba(24,24,27,0.92)");
        c.fillStyle = g;
        c.fillRect(0, 1000, 1080, 512);
        c.fillStyle = "#ffffff";
        c.textAlign = "center";
        c.font = "800 150px system-ui, sans-serif";
        c.fillText(String(result.score), 540, 1300);
        c.font = "700 50px system-ui, sans-serif";
        c.fillText(`${result.windows} ${result.windows === 1 ? "window" : "windows"} smashed`, 540, 1375);
        c.fillStyle = "#fde047";
        c.font = "700 42px system-ui, sans-serif";
        c.fillText("Smash the Neighbour's Window  ·  tapturf.in/arcade", 540, 1450);
        file = canvasPng(card, "tapturf-smash.png");
      }
    }
    if (file && sharesFile(file)) void nav.share!({ files: [file], text }).catch(() => {});
    else if (typeof nav.share === "function") void nav.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  const rage = rageOf(hud.hits);
  const mult = multOf(hud.combo);
  const next = nextUnlock(mine.total);
  const pick = (kind: "ball" | "bat", id: string) => save({ ...kept.current, [kind]: id });

  return (
    // While a game is on it takes the whole screen, over the site's header and bottom bar: a tap near the bottom must hit the car, not a menu.
    <div className={screen === "play" ? "fixed inset-0 z-[9999] flex flex-col bg-white select-none" : "mx-auto w-full max-w-[460px] select-none"} style={screen === "play" ? { padding: "max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom))" } : undefined}>
      <div className={`flex items-center justify-between gap-3 px-1 pb-2 shrink-0 ${screen === "play" ? "mx-auto w-full max-w-[520px]" : ""}`}>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-primary-500">Score</p>
          <p className="text-[28px] leading-none font-extrabold tabular-nums text-primary-900" aria-live="off">
            {hud.score}
          </p>
        </div>
        <div className="min-w-0 flex-1">
          {hud.hits >= SLIPPERS_AT ? (
            <p className="flex items-center justify-center gap-1" aria-label={`${hud.lives} of ${LIVES} lives left`}>
              {Array.from({ length: LIVES }, (_, i) => (
                <Heart key={i} className={`w-6 h-6 ${i < hud.lives ? "fill-red-500 text-red-500" : "text-primary-300"}`} aria-hidden />
              ))}
            </p>
          ) : (
            <div>
              <p className="text-center text-[11px] font-bold uppercase tracking-wide text-primary-500">{TEMPER[rage]}</p>
              <div className="mt-1 h-2 rounded-full bg-primary-100 overflow-hidden" role="progressbar" aria-label="Hits until the slippers start" aria-valuemin={0} aria-valuemax={SLIPPERS_AT} aria-valuenow={hud.hits}>
                <div className="h-full rounded-full bg-red-500 transition-[width] duration-150" style={{ width: `${Math.min(100, hud.hits)}%` }} />
              </div>
            </div>
          )}
        </div>
        <p className={`shrink-0 rounded-full px-2.5 py-1 text-[15px] font-extrabold tabular-nums ${mult > 1 ? "bg-amber-300 text-amber-950" : "bg-primary-100 text-primary-500"}`} aria-label={`Combo ${hud.combo}, points times ${mult}`}>
          x{mult}
        </p>
        <button type="button" onClick={toggleSound} aria-label={mine.mute ? "Turn sound on" : "Turn sound off"} aria-pressed={!mine.mute} className="press-tight shrink-0 w-11 h-11 inline-flex items-center justify-center rounded-full border border-primary-200 bg-white text-primary-700">
          {mine.mute ? <VolumeX className="w-5 h-5" aria-hidden /> : <Volume2 className="w-5 h-5" aria-hidden />}
        </button>
      </div>

      <div className={`relative w-full overflow-hidden rounded-2xl border border-primary-200 bg-primary-100 ${screen === "play" ? "flex-1 min-h-0 mx-auto max-w-[520px]" : ""}`} style={screen === "play" ? undefined : { aspectRatio: "5 / 7", maxHeight: "calc(100dvh - 215px)", minHeight: 320 }}>
        <canvas ref={canvas} onPointerDown={hit} role="img" aria-label="A building with windows, flowerpots and a parked car, and an uncle on the roof. Tap a window to hit a ball at it." className="absolute inset-0 w-full h-full" style={{ touchAction: "none", WebkitTapHighlightColor: "transparent" }} />

        {screen === "ready" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-primary-900/55 p-5 text-center">
            <p className="text-[26px] leading-tight font-extrabold text-white">Smash the Neighbour&rsquo;s Window</p>
            <p className="max-w-[280px] text-[14px] leading-snug text-white/90">Tap a window to hit a ball at it. Keep hitting without a miss for a combo. At {SLIPPERS_AT} hits uncle throws his chappals: tap them away.</p>
            <button type="button" onClick={start} className="press-tight inline-flex items-center gap-2 h-14 px-8 rounded-full bg-accent-500 text-white text-[18px] font-extrabold shadow-elevated hover:bg-accent-600">
              <Play className="w-5 h-5 fill-current" aria-hidden /> Play
            </button>
            {mine.best > 0 && <p className="text-[13px] font-semibold text-white/90">Your best: {mine.best}</p>}
          </div>
        )}

        {screen === "over" && result && (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-primary-900/70 p-5 text-center overflow-y-auto">
            <p className="text-[13px] font-bold uppercase tracking-wide text-amber-300">{result.hits >= SLIPPERS_AT ? "Uncle's chappal got you" : "Stumps"}</p>
            <p className="text-[56px] leading-none font-extrabold tabular-nums text-white">{result.score}</p>
            {result.best && <p className="rounded-full bg-amber-300 px-3 py-1 text-[13px] font-extrabold text-amber-950">New best</p>}
            <p className="text-[14px] text-white/90">
              {result.windows} {result.windows === 1 ? "window" : "windows"} smashed{result.bestCombo >= 5 ? ` · best combo ${result.bestCombo}` : ""}
              {!result.best && mine.best > 0 ? ` · your best ${mine.best}` : ""}
            </p>
            {result.won.length > 0 && <p className="rounded-xl bg-white/15 px-3 py-2 text-[14px] font-semibold text-white">Unlocked: {result.won.map((g) => g.name).join(", ")}</p>}
            {next && (
              <p className="text-[13px] text-white/80">
                {next.left} more {next.left === 1 ? "window" : "windows"} for the {next.gear.name}
              </p>
            )}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={start} className="press-tight inline-flex items-center gap-2 min-h-[52px] px-7 rounded-full bg-accent-500 text-white text-[17px] font-extrabold shadow-elevated hover:bg-accent-600">
                <RotateCcw className="w-5 h-5" aria-hidden /> Play again
              </button>
              <button type="button" onClick={share} className="press-tight inline-flex items-center gap-2 min-h-[52px] px-6 rounded-full bg-white text-primary-900 text-[16px] font-bold">
                <Share2 className="w-5 h-5" aria-hidden /> Share
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={`mt-2 flex items-center justify-between gap-3 px-1 min-h-11 shrink-0 ${screen === "play" ? "mx-auto w-full max-w-[520px]" : ""}`}>
        <p className="text-[12px] text-primary-500">
          Building {hud.level} · {mine.total + (screen === "play" ? hud.windows : 0)} windows smashed in all
        </p>
        {screen === "play" && (
          <button type="button" onClick={finish} className="press-tight min-h-11 px-3 text-[13px] font-semibold text-primary-600 underline underline-offset-2">
            Stop here
          </button>
        )}
      </div>

      {screen !== "play" && (
        <div className="mt-3 space-y-3">
          {(
            [
              ["ball", "Ball", BALLS, mine.ball],
              ["bat", "Bat", BATS, mine.bat],
            ] as const
          ).map(([kind, label, list, on]) => (
            <div key={kind}>
              <p className="text-[13px] font-semibold text-primary-800 mb-1.5">{label}</p>
              <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
                {list.map((g) => {
                  const open = unlocked(list, mine.total).includes(g);
                  return (
                    <button key={g.id} type="button" role="radio" aria-checked={on === g.id} disabled={!open} onClick={() => pick(kind, g.id)} className={`press-tight inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full border text-[13px] font-semibold ${on === g.id ? "border-primary-900 bg-primary-900 text-white" : open ? "border-primary-200 bg-white text-primary-800" : "border-primary-100 bg-primary-50 text-primary-400"}`}>
                      {open ? <span className="w-3.5 h-3.5 rounded-full border" style={{ background: g.fill, borderColor: g.line }} aria-hidden /> : <Lock className="w-3.5 h-3.5" aria-hidden />}
                      {g.name}
                      {!open && <span className="tabular-nums">· {g.at}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="text-[12px] text-primary-500">New balls and bats open up as you smash more windows. Your best score and what you have unlocked are kept on this phone.</p>
        </div>
      )}
    </div>
  );
}
