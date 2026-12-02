"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, MessageCircle, Share2, Undo2 } from "lucide-react";
import { trackTool } from "@/lib/analytics/tools";
import { ToolCta } from "./ToolCta";
import { SecondaryButton } from "./inputs";
import {
  BUZZ,
  DEFAULT_PREFS,
  PREFS_KEY,
  RULE_LIMITS,
  SHARE_LINK_TAPS,
  TAP_LABELS,
  TAP_MARKS,
  TOOL_PATH,
  UMPIRE_COPY as C,
  UMPIRE_KEY,
  WORKER_URL,
  activityText,
  countOf,
  extrasWords,
  newState,
  parsePrefs,
  parseState,
  placeWords,
  rulesWords,
  stateJson,
  withRules,
  withTap,
  type TapKind,
  type UmpirePrefs,
  type UmpireRules,
  type UmpireState,
} from "@/lib/umpire/counter";

/**
 * The Umpire Counter (the site owner, 2 Dec 2026; every rule and word is
 * lib/umpire/counter.ts): one big Ball button for the thumb, Wide, No ball
 * and Wicket under it, Undo under those. What is kept is the list of taps
 * with their times, written to this browser on every tap (UMPIRE_KEY), and
 * the count is always worked out from it; the same list is the Activity an
 * umpire can show or send when a ball is argued about. Nothing tapped is
 * sent to TapTurf. The page registers its own service worker
 * (public/umpire-sw.js, for this path alone) so it opens with no network.
 */

const TOOL = "umpire_counter";
/** Rows of the activity shown before "Show all". */
const SHOWN = 40;

const KEY = "press-tight touch-manipulation select-none inline-flex items-center justify-center rounded-2xl font-bold transition-colors disabled:opacity-40";
const PLAIN = `${KEY} bg-white border-2 border-primary-300 text-primary-900 active:bg-primary-100`;
const select = "h-11 rounded-xl border border-primary-200 bg-primary-50 px-3 text-[16px] text-primary-900 focus:outline-none focus:ring-2 focus:ring-accent-500/40";

const range = ([lo, hi]: readonly [number, number]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const timeOf = (at: number) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
const dayOf = (at: number) => new Date(at).toDateString();

function keep(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private window or storage full: the counter still counts, it just is not kept.
  }
}

export function UmpireCounter({ cta }: { cta: { label: string; href: string } }) {
  const [state, setState] = useState<UmpireState>(newState);
  const [prefs, setPrefs] = useState<UmpirePrefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState(false);
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [offline, setOffline] = useState(false);
  const [can, setCan] = useState({ buzz: true, awake: true, share: false });
  /** The state as of the latest tap, so two quick taps never work from the same one. */
  const latest = useRef(state);
  const used = useRef(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      trackTool("tool_opened", TOOL);
      let kept = newState();
      let keptPrefs = { ...DEFAULT_PREFS };
      try {
        kept = parseState(window.localStorage.getItem(UMPIRE_KEY));
        keptPrefs = parsePrefs(window.localStorage.getItem(PREFS_KEY));
      } catch {
        // Storage blocked: a fresh counter.
      }
      latest.current = kept;
      setState(kept);
      setPrefs(keptPrefs);
      setCan({ buzz: typeof navigator.vibrate === "function", awake: "wakeLock" in navigator, share: typeof navigator.share === "function" });
      setReady(true);
    }, 0);
    return () => {
      clearTimeout(t);
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  // The page's own worker, in a real build only (a dev server's files change under the same names; the local
  // browser test turns it on with its own flag). Once it is running it is told which build files this page
  // loaded, and answers when all of them are kept.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_E2E_AUTH !== "1") return;
    if (!("serviceWorker" in navigator)) return;
    let gone = false;
    let later: ReturnType<typeof setTimeout> | null = null;
    const onMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === "tt-umpire-kept") setOffline(true);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    const tell = (reg: ServiceWorkerRegistration) => {
      if (gone || !reg.active) return;
      const mine = `${window.location.origin}/_next/static/`;
      const urls = performance
        .getEntriesByType("resource")
        .map((r) => r.name)
        .filter((n) => n.startsWith(mine));
      reg.active.postMessage({ type: "tt-umpire-keep", urls });
    };
    navigator.serviceWorker
      .register(WORKER_URL, { scope: TOOL_PATH, updateViaCache: "none" })
      .then((reg) => {
        const coming = reg.installing ?? reg.waiting;
        if (reg.active) tell(reg);
        else coming?.addEventListener("statechange", () => coming.state === "activated" && tell(reg));
        // Once more a little later, for the files a page loads after it opens.
        later = setTimeout(() => tell(reg), 8000);
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (later) clearTimeout(later);
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);

  // The screen stays on while the page is in front, where the browser allows it; the lock is asked for again when the page comes back.
  useEffect(() => {
    if (!ready || !prefs.awake || !("wakeLock" in navigator)) return;
    let gone = false;
    let lock: WakeLockSentinel | null = null;
    const take = async () => {
      if (gone || document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (gone) void got.release().catch(() => {});
        else lock = got;
      } catch {
        // Low battery or not allowed: the screen behaves as usual.
      }
    };
    const onShow = () => void take();
    void take();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onShow);
      void lock?.release().catch(() => {});
    };
  }, [ready, prefs.awake]);

  const c = useMemo(() => countOf(state), [state]);
  const rules = state.rules;
  const place = placeWords(c, rules);
  const done = c.inningsDone;

  const buzz = (pattern: number[]) => {
    if (!prefs.buzz) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // No buzz on this phone.
    }
  };
  /** The new state, kept at once: a tap is on the phone before the screen has redrawn. */
  const apply = (next: UmpireState) => {
    latest.current = next;
    keep(UMPIRE_KEY, stateJson(next));
    setState(next);
  };
  const tap = (k: TapKind) => {
    if (!ready || countOf(latest.current).inningsDone) return;
    if (!used.current) {
      used.current = true;
      trackTool("tool_used", TOOL);
    }
    const next = withTap(latest.current, k, Date.now());
    const after = countOf(next);
    apply(next);
    buzz(after.inningsDone ? BUZZ.innings : after.overDone && k !== "dead" ? BUZZ.over : k === "wicket" || k === "wicketOnly" ? BUZZ.wicket : k === "ball" ? BUZZ.ball : BUZZ.extra);
  };
  const undo = () => {
    if (!ready || !countOf(latest.current).canUndo) return;
    apply(withTap(latest.current, "undo", Date.now()));
    buzz(BUZZ.undo);
  };
  const nextInnings = () => {
    if (!ready) return;
    apply(withTap(latest.current, "innings", Date.now()));
    buzz(BUZZ.innings);
  };
  const newMatch = () => {
    apply({ rules: latest.current.rules, taps: [] });
    setAsking(false);
    setAll(false);
    buzz(BUZZ.innings);
  };
  const setRule = (patch: Partial<UmpireRules>) => apply(withRules(latest.current, { ...latest.current.rules, ...patch }, Date.now()));
  const setPref = (patch: Partial<UmpirePrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    keep(PREFS_KEY, JSON.stringify(next));
  };

  // A tap of another day than the newest one carries its date, so a long list never mixes two evenings up.
  const newest = state.taps.length ? dayOf(state.taps[state.taps.length - 1].at) : "";
  const clock = (at: number) => (dayOf(at) === newest ? timeOf(at) : `${new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ${timeOf(at)}`);
  const rows = useMemo(() => [...c.activity].reverse(), [c.activity]);
  const shown = all ? rows : rows.slice(0, SHOWN);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(activityText(state, clock));
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      // No clipboard here: the list is on the screen to read out.
    }
  };
  const share = async () => {
    try {
      await navigator.share({ text: activityText(state, clock) });
    } catch {
      // Closed without sharing.
    }
  };
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(activityText(state, clock, SHARE_LINK_TAPS))}`;

  // The over as a row: what was bowled, then a ring for each ball still to come.
  const left = Math.max(0, rules.ballsPerOver - (c.overDone ? rules.ballsPerOver : c.ball));

  return (
    <div data-umpire-ready={ready ? "1" : "0"}>
      <div className="rounded-3xl bg-primary-900 text-white p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-3 text-[13px] text-white/60">
          <p className="font-semibold uppercase tracking-wide">Innings {c.innings}</p>
          <p className="tabular-nums" data-umpire="overs">
            {c.overs} overs{rules.overs !== null ? ` of ${rules.overs}` : ""}
          </p>
        </div>
        <div className="mt-2 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p data-umpire="over" className="font-display text-[30px] font-bold leading-none">
              {place.over}
            </p>
            <p data-umpire="ball" className="mt-2 text-[20px] font-semibold leading-none text-accent-300">
              {place.ball}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[13px] text-white/60">Wickets</p>
            <p data-umpire="wickets" className="font-display text-[30px] font-bold leading-none tabular-nums">
              {c.wickets}
              {rules.wickets !== null && <span className="text-[16px] font-semibold text-white/50">/{rules.wickets}</span>}
            </p>
          </div>
        </div>
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="This over" data-umpire="this-over">
          {c.thisOver.map((k, i) => (
            <li key={i} className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-[13px] font-bold ${k === "wicket" || k === "wicketOnly" ? "bg-red-500 text-white" : k === "ball" ? "bg-accent-400 text-accent-950" : "bg-amber-300 text-amber-950"}`}>
              <span aria-hidden>{TAP_MARKS[k]}</span>
              <span className="sr-only">{TAP_LABELS[k]}</span>
            </li>
          ))}
          {Array.from({ length: left }, (_, i) => (
            <li key={`left-${i}`} aria-hidden className="h-7 w-7 rounded-full border-2 border-white/25" />
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-white/70" data-umpire="extras">
          {extrasWords(c)}
        </p>
        <p className="sr-only" role="status">
          {place.over}. {place.ball}. {c.wickets} wickets.
        </p>
      </div>

      {done ? (
        <div role="status" className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-amber-100 px-4 py-3">
          <p className="text-[15px] font-bold text-amber-950">{C.inningsDone[done]}</p>
          <button type="button" onClick={nextInnings} data-umpire-tap="innings" className={`${KEY} h-11 px-4 bg-amber-950 text-white text-[14px]`}>
            {C.newInnings}
          </button>
        </div>
      ) : c.freeHit ? (
        <p role="status" className="mt-3 rounded-2xl bg-amber-300 px-4 py-2.5 text-center text-[15px] font-extrabold uppercase tracking-wide text-amber-950">
          {C.freeHit}
        </p>
      ) : null}

      <button type="button" onClick={() => tap("ball")} disabled={!ready || !!done} data-umpire-tap="ball" className={`${KEY} mt-3 h-28 w-full rounded-3xl bg-accent-600 text-[30px] text-white active:bg-accent-800 [@media(max-height:700px)]:h-24`}>
        {C.ball}
      </button>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => tap("wide")} disabled={!ready || !!done} data-umpire-tap="wide" className={`${PLAIN} h-16 text-[17px]`}>
          {TAP_LABELS.wide}
        </button>
        <button type="button" onClick={() => tap("noBall")} disabled={!ready || !!done} data-umpire-tap="noBall" className={`${PLAIN} h-16 text-[17px]`}>
          {TAP_LABELS.noBall}
        </button>
        <button type="button" onClick={() => tap("wicket")} disabled={!ready || !!done} data-umpire-tap="wicket" className={`${KEY} h-16 bg-red-600 text-[17px] text-white active:bg-red-800`}>
          {TAP_LABELS.wicket}
        </button>
      </div>
      <button type="button" onClick={undo} disabled={!ready || !c.canUndo} data-umpire-tap="undo" className={`${PLAIN} mt-2 h-14 w-full gap-2 text-[16px]`}>
        <Undo2 className="h-5 w-5" aria-hidden />
        {c.canUndo ? `${C.undo}: ${c.canUndo}` : C.nothingToUndo}
      </button>

      {more ? (
        <div className="mt-2">
          <div className="grid grid-cols-3 gap-2">
            {(["bye", "legBye", "dead"] as const).map((k) => (
              <button key={k} type="button" onClick={() => tap(k)} disabled={!ready || !!done} data-umpire-tap={k} className={`${PLAIN} h-12 text-[15px]`}>
                {TAP_LABELS[k]}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => tap("wicketOnly")} disabled={!ready || !!done} data-umpire-tap="wicketOnly" className={`${PLAIN} mt-2 h-12 w-full text-[15px]`}>
            {TAP_LABELS.wicketOnly}
          </button>
          <p className="mt-1.5 text-[13px] text-primary-500">{C.wicketOnlyHint}</p>
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} data-umpire-more className="mt-2 h-11 w-full rounded-2xl text-[14px] font-semibold text-accent-700 hover:underline">
          {C.more}
        </button>
      )}

      <p className="mt-3 text-[13px] text-primary-500">
        {C.saved}
        {offline && <span data-umpire-offline> {C.offline}</span>}
      </p>

      <section className="mt-6 rounded-2xl border border-primary-200 bg-white p-4" aria-labelledby="umpire-activity">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="umpire-activity" className="text-[17px] font-semibold text-primary-900">
            {C.activity}
          </h2>
          {rows.length > 0 && <p className="text-[13px] text-primary-500">{rows.length} taps</p>}
        </div>
        <p className="mt-0.5 text-[13px] text-primary-500">{C.activityNote}</p>
        {rows.length === 0 ? (
          <p className="mt-3 text-[14px] text-primary-500">{C.noActivity}</p>
        ) : (
          <>
            <ol className="mt-3 divide-y divide-primary-100" data-umpire="activity">
              {shown.map((l) => (
                <li key={l.n} className="flex items-baseline gap-3 py-2 text-[14px]">
                  <span className="w-[5.5rem] shrink-0 tabular-nums text-primary-500">{clock(l.at)}</span>
                  <span className={`min-w-0 flex-1 ${l.undone ? "text-primary-400 line-through" : "font-semibold text-primary-900"}`}>{l.label}</span>
                  <span className="shrink-0 text-right text-[13px] text-primary-500">{l.undone && l.k !== "undo" ? C.takenBack : l.where}</span>
                </li>
              ))}
            </ol>
            {!all && rows.length > SHOWN && (
              <button type="button" onClick={() => setAll(true)} className="mt-2 text-[14px] font-semibold text-accent-700 hover:underline">
                Show all {rows.length}
              </button>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <SecondaryButton onClick={copy}>
                {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copied ? C.copied : C.copy}
              </SecondaryButton>
              {can.share && (
                <SecondaryButton onClick={share}>
                  <Share2 className="h-4 w-4" aria-hidden />
                  {C.share}
                </SecondaryButton>
              )}
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="press-tight inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-primary-200 bg-white px-4 text-[14px] font-semibold text-primary-800 hover:border-accent-400 hover:text-accent-700">
                <MessageCircle className="h-4 w-4" aria-hidden />
                {C.whatsapp}
              </a>
            </div>
          </>
        )}
      </section>

      <section className="mt-4 rounded-2xl border border-primary-200 bg-white p-4" aria-labelledby="umpire-rules">
        <h2 id="umpire-rules" className="text-[17px] font-semibold text-primary-900">
          {C.rules}
        </h2>
        <p className="mt-0.5 text-[13px] text-primary-500" data-umpire="rules">
          {rulesWords(rules)}. {C.rulesNote}
        </p>
        <div className="mt-3 divide-y divide-primary-100 text-[15px] text-primary-900">
          <label className="flex min-h-14 items-center justify-between gap-3 py-2">
            <span>{C.ballsPerOver}</span>
            <select className={select} value={rules.ballsPerOver} onChange={(e) => setRule({ ballsPerOver: Number(e.target.value) })} data-umpire-rule="ballsPerOver">
              {range(RULE_LIMITS.ballsPerOver).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-14 items-center justify-between gap-3 py-2">
            <span>{C.overs}</span>
            <select className={select} value={rules.overs ?? ""} onChange={(e) => setRule({ overs: e.target.value === "" ? null : Number(e.target.value) })} data-umpire-rule="overs">
              <option value="">{C.noLimit}</option>
              {range(RULE_LIMITS.overs).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-14 items-center justify-between gap-3 py-2">
            <span>{C.wickets}</span>
            <select className={select} value={rules.wickets ?? ""} onChange={(e) => setRule({ wickets: e.target.value === "" ? null : Number(e.target.value) })} data-umpire-rule="wickets">
              <option value="">{C.noLimit}</option>
              {range(RULE_LIMITS.wickets).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <Switch label={C.wideRebowled} on={rules.wideRebowled} onChange={(v) => setRule({ wideRebowled: v })} name="wideRebowled" />
          <Switch label={C.noBallRebowled} on={rules.noBallRebowled} onChange={(v) => setRule({ noBallRebowled: v })} name="noBallRebowled" />
          <Switch label={C.freeHitRule} on={rules.freeHit} onChange={(v) => setRule({ freeHit: v })} name="freeHit" />
          <Switch label={C.haptics} note={can.buzz ? undefined : C.noHaptics} on={prefs.buzz && can.buzz} disabled={!can.buzz} onChange={(v) => setPref({ buzz: v })} name="buzz" />
          <Switch label={C.awake} note={can.awake ? undefined : C.noAwake} on={prefs.awake && can.awake} disabled={!can.awake} onChange={(v) => setPref({ awake: v })} name="awake" />
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <SecondaryButton onClick={nextInnings} disabled={!ready || c.deliveries + c.dead + c.wickets === 0}>
          {C.nextInnings}
        </SecondaryButton>
        {!asking && (
          <SecondaryButton onClick={() => setAsking(true)} disabled={!ready || state.taps.length === 0}>
            {C.newMatch}
          </SecondaryButton>
        )}
      </div>
      {asking && (
        <div role="alertdialog" aria-label={C.newMatch} className="mt-2 rounded-2xl bg-primary-50 p-4">
          <p className="text-[15px] text-primary-900">{C.newMatchAsk}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={newMatch} data-umpire-clear className={`${KEY} h-11 rounded-full bg-red-600 px-5 text-[14px] text-white`}>
              {C.newMatchYes}
            </button>
            <SecondaryButton onClick={() => setAsking(false)}>{C.keep}</SecondaryButton>
          </div>
        </div>
      )}

      <ToolCta tool={TOOL} label={cta.label} href={cta.href} />
    </div>
  );
}

function Switch({ label, note, on, onChange, disabled = false, name }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean; name: string }) {
  return (
    <label className={`flex min-h-14 items-center justify-between gap-3 py-2 ${disabled ? "text-primary-400" : ""}`}>
      <span>
        {label}
        {note && <span className="block text-[13px] text-primary-500">{note}</span>}
      </span>
      <input type="checkbox" className="h-6 w-6 shrink-0 accent-accent-600" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} data-umpire-rule={name} />
    </label>
  );
}
