"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ImageIcon, Link2, LogIn, Play, Plus, Trash2 } from "lucide-react";
import { derive, toScorecard, type Match, type MatchView } from "@/lib/cricket/scoring";
import { trackTool } from "@/lib/analytics/tools";
import { START_CODE_WAIT_MS, within } from "@/lib/tools/usage";
import { ToolCta } from "./ToolCta";
import { SecondaryButton } from "./inputs";
import { Setup, type SetupLive } from "./scorer/Setup";
import { ScoringScreen, TOOL } from "./scorer/ScoringScreen";
import type { ShareLive } from "./scorer/Sheets";
import { deleteMatch, loadIndex, loadMatch, metaOf, saveMatch, setCurrent, type MatchMeta, type ScorerIndex } from "./scorer/storage";
import { writeHandoff } from "./scorer/handoff";
import { canKeepLink, linkUrl, readReminder, shortUrl, startStep, useLiveSync, type LiveInfo } from "./scorer/live";
import { keepFinished } from "./scorer/accountSave";
import { SaveOffer } from "@/components/matches/SaveOffer";
import { keepPick, takePick } from "./scorer/links";
import { useWatchers } from "@/components/live/useWatchers";
import { useLiveViews } from "@/components/live/useLiveViews";
import { viewsLabel } from "@/lib/live/views";
import { useAuth } from "@/components/auth/AuthProvider";
import { askLiveLogin, liveReturn, takeLiveAsk } from "./scorer/liveLogin";
import { liveToken } from "./scorer/liveToken";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { bindScoreLink, takeTournamentAsk, useScoreLink } from "@/components/tournament/useScoreLink";
import { withSquadTags } from "@/lib/cricket/squadTags";
import type { ScoreHandoff } from "@/lib/tournament/store";
import { HANDOFF_KEY, TOSS_COPY, handoffNote, readHandoff, tossFirstFor, type TossHandoff } from "@/lib/tools/tossMatch";
import { funnelStep } from "@/lib/tools/tossFunnel";

/** A live match touched within this long is reopened straight into scoring on reload. */
const RESUME_MS = 12 * 60 * 60 * 1000;
const HISTORY_FLAG = "tapturfScorer";

function when(ts: number, now: number): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const day = new Date(now);
  if (d.toDateString() === day.toDateString()) return `Today, ${time}`;
  day.setDate(day.getDate() - 1);
  if (d.toDateString() === day.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

const urlOf = (info: LiveInfo) => (info.on && info.link ? linkUrl(info.link.code) : null);

/**
 * Ball-by-ball scorer. The page shows the setup (or the match to carry
 * on) and the saved matches; scoring itself opens full screen, so the
 * pad sits under the thumb with nothing else to scroll. Back closes it.
 * Every tap is saved to this browser, and sent to the match's live link
 * when one is on (liveLinks: the site has them; without, none of it shows).
 */
export function LiveScorer({ cta, liveLinks = false }: { cta: { label: string; href: string }; liveLinks?: boolean }) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [index, setIndex] = useState<ScorerIndex>({ v: 1, current: null, list: [] });
  const [match, setMatch] = useState<Match | null>(null);
  const [open, setOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [now, setNow] = useState(0);
  /** From a game reminder (?venue, ?from=game): start a new match there rather than resume. */
  const [prefill, setPrefill] = useState({ venue: "", live: false });
  /** From a live tournament's "Score live" (?tournament, ?fixture): the new match is that fixture's, its teams and overs filled in. */
  const [fixtureAsk, setFixtureAsk] = useState<ScoreHandoff | null>(null);
  /** From the Cricket Toss's Match Mode ("Start scoring A vs B"): the new match has the toss's teams and who bats first. */
  const [tossAsk, setTossAsk] = useState<TossHandoff | null>(null);
  /** A tournament match whose toss was just made from its card: who bats first (lib/tools/tossMatch.ts tossFirstFor). */
  const [fixtureFirst, setFixtureFirst] = useState<"a" | "b" | null>(null);
  /** The link last copied from the page card: one turned on since shows "Copy link" again. */
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const live = useLiveSync(liveLinks, { load: loadMatch, token: liveToken });
  const auth = useAuth();
  /** Back from the live link login (?live=1): the match whose link to turn on once auth has settled. */
  const loginAsk = useRef<string | null>(null);
  // The eye count by the LIVE pill: only while scoring a match whose link is on. The scorer listens, never counts in.
  const watchLink = liveLinks && open && match ? live.info(match.id) : null;
  const watchers = useWatchers(watchLink?.on && watchLink.link ? watchLink.link.code : null, { track: false });
  // How many times the follower page was viewed, while the match's link is on: read only, the scorer is never counted.
  const viewLink = liveLinks && match ? live.info(match.id) : null;
  const views = useLiveViews(viewLink?.on && viewLink.link ? viewLink.link.code : null, { count: false, refresh: true });
  // A tournament fixture this match is scored for, and whether the fixture is linked to its live link yet.
  const scoreLink = useScoreLink(liveLinks ? (match?.id ?? null) : null, live.codeNow);
  const pushed = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  const openScorer = () => {
    setOpen(true);
    try {
      const st = (window.history.state ?? {}) as Record<string, unknown>;
      if (!st[HISTORY_FLAG]) {
        window.history.pushState({ ...st, [HISTORY_FLAG]: true }, "");
        pushed.current = true;
      }
    } catch {
      /* history not available: Back just leaves the page, the match is saved anyway */
    }
  };
  const closeScorer = () => {
    const st = (typeof window !== "undefined" ? window.history.state : null) as Record<string, unknown> | null;
    if (st?.[HISTORY_FLAG]) window.history.back();
    else setOpen(false);
  };

  useEffect(() => {
    // Read here, not with useSearchParams: the page is static.
    const { venue, fromGame, rest: afterReminder } = readReminder(window.location.search);
    const { returning, rest: afterLogin } = liveReturn(afterReminder);
    const fixture = takeTournamentAsk(afterLogin, Date.now());
    const rest = fixture.rest;
    trackTool("tool_opened", TOOL, fromGame ? { from: "game" } : fixture.ask ? { from: "tournament" } : {});
    // Restore after mount so the server and first client render agree.
    const t = setTimeout(() => {
      // Take the reminder out of the address, so a reload mid-match resumes it. Here, not above, so Strict Mode's
      // second run still reads it; and before openScorer, whose pushState would carry it on.
      if (venue || fromGame || returning || fixture.asked) {
        try {
          window.history.replaceState(window.history.state, "", window.location.pathname + rest + window.location.hash);
        } catch {
          /* history not available: a reload just offers the new match again */
        }
      }
      const ix = loadIndex();
      const t0 = Date.now();
      setNow(t0);
      setIndex(ix);
      if (venue || fromGame) {
        setPrefill({ venue, live: fromGame });
        setNewOpen(true);
      }
      // A tournament fixture to score: a new match with its teams and overs, the live link on.
      if (fixture.ask) {
        setFixtureAsk(fixture.ask);
        setPrefill({ venue: fixture.ask.venue, live: true });
        setNewOpen(true);
      }
      // The toss's hand-off, taken once: this tab only, and only for half an hour after the toss.
      let toss: TossHandoff | null = null;
      try {
        toss = readHandoff(window.sessionStorage.getItem(HANDOFF_KEY), t0);
        window.sessionStorage.removeItem(HANDOFF_KEY);
      } catch {
        /* storage blocked: a plain new match */
      }
      // A tournament match takes only who bats first from its own toss; its teams and overs are the fixture's.
      if (fixture.ask) setFixtureFirst(tossFirstFor(toss, fixture.ask.teamA, fixture.ask.teamB));
      else if (toss) {
        setTossAsk(toss);
        setNewOpen(true);
      }
      const ask = returning ? takeLiveAsk("cricket", t0) : null;
      loginAsk.current = ask;
      const m = ix.current ? loadMatch(ix.current) : null;
      if (m) {
        setMatch(m);
        const meta = ix.list.find((x) => x.id === m.id);
        // A login return opens its own match below.
        if (!ask && !venue && !fromGame && !fixture.ask && !toss && meta && meta.status === "live" && t0 - meta.updatedAt < RESUME_MS) openScorer();
      }
      setHydrated(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Back button closes the scorer instead of leaving the page.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const st = (e.state ?? {}) as Record<string, unknown>;
      setOpen(!!st[HISTORY_FLAG]);
      setNow(Date.now());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Another tab scored on the same match: take its copy, so the next tap here does not wipe those balls.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && !e.key.startsWith("tapturf_scorer")) return;
      setIndex(loadIndex());
      setMatch((cur) => (cur ? (loadMatch(cur.id) ?? cur) : cur));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // No page scroll behind the full-screen scorer; back on the page, land on the tool.
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) rootRef.current?.scrollIntoView({ block: "start" });
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [open]);

  const persist = (m: Match, v?: MatchView) => {
    const view = v ?? derive(m);
    const saved = saveMatch(m, metaOf(m, view, Date.now()));
    setIndex(saved.index);
    // Old matches dropped to make room can no longer be opened to turn their links off: those go off now.
    for (const id of saved.dropped) live.remove(id);
    // After the save: a live send reads the match from storage.
    live.changed(m.id, view);
    // Signed in, and the match is finished: its scorecard is kept with the account too (lib/matches/saved.ts). Never for a guest, never awaited.
    keepFinished({ userId: auth.user?.id, id: m.id, status: view.status, headline: view.headline, events: m.events.length, match: m, token: liveToken });
  };

  /** Whether the saved match is still being played: liveFor's inPlay, for a link closed by this phone's clock. */
  const inPlayOf = (id: string) => {
    const m = loadMatch(id);
    return !!m && derive(m).status === "live";
  };

  const loginForLink = (id: string) => {
    trackTool("tool_action", TOOL, { action: "live_link_login" });
    // Looks signed in here, but the server turned that sign-in down: the login page must not bounce straight back.
    // A link closed after 2 hours does not catch up: that login is for a new one.
    askLiveLogin("cricket", id, undefined, !!auth.user, live.info(id, inPlayOf(id)).closed);
  };

  /** listed: the Public or Private pick from the share sheet; left out, the one kept across a sign-in, else public. */
  const startLink = async (id: string, listed?: boolean) => {
    // Sharing needs a login (Google first, then phone); scoring does not. The match is saved, so the trip loses nothing.
    // The server asking for one again (fault login) goes the same way. Read as the sheet shows it: a link this phone's
    // clock has closed is not on, and start() turns it off before the new one.
    const step = startStep(live.info(id, inPlayOf(id)), !!auth.user);
    if (step === "login") {
      // The pick waits in this tab for the way back (components/tools/scorer/links.ts).
      if (listed !== undefined) keepPick(id, listed);
      loginForLink(id);
      return;
    }
    // Already on and taking updates: it sends what waited.
    if (step === "on") {
      live.resume(id);
      return;
    }
    const fault = await live.start(id, listed ?? takePick(id));
    trackTool("tool_action", TOOL, fault ? { action: "live_link_failed", reason: fault } : { action: "live_link_on" });
  };

  const stopLink = async (id: string) => {
    if (await live.stop(id)) trackTool("tool_action", TOOL, { action: "live_link_off" });
  };

  /** inPlay: the match is not finished (LiveInfo's closed). */
  const liveFor = (id: string, inPlay: boolean): ShareLive => {
    const info = live.info(id, inPlay);
    return {
      info,
      url: urlOf(info),
      onStart: (listed) => void startLink(id, listed),
      onListed: async (listed) => {
        const r = await live.setListed(id, listed);
        if (r === "ok") trackTool("tool_action", TOOL, { action: listed ? "live_public" : "live_private" });
        return r;
      },
      onStop: () => void stopLink(id),
      loginFirst: !auth.user || info.fault === "login",
      onLogin: () => loginForLink(id),
      views: id === match?.id ? views : null,
    };
  };

  const onChange = (m: Match) => {
    setMatch(m);
    persist(m);
  };

  const start = (made: Match, opts: SetupLive) => {
    const prev = match;
    // A tournament fixture's match: its players whom the auction links to a TapTurf profile start tagged (the names
    // as the scorer left them: one changed on the setup sheet is no longer that player), and the fixture is linked
    // once its live link has a code (useScoreLink).
    const m = fixtureAsk ? withSquadTags(made, { a: fixtureAsk.profilesA, b: fixtureAsk.profilesB }, Date.now()) : made;
    if (fixtureAsk) {
      bindScoreLink(fixtureAsk, m.id);
      setFixtureAsk(null);
    }
    setFixtureFirst(null);
    setTossAsk(null);
    // A match started after a toss in this tab is one step of the toss's funnel (lib/tools/tossFunnel.ts); otherwise nothing is sent.
    funnelStep("match");
    setMatch(m);
    persist(m);
    setNewOpen(false);
    // The start carries the match's live link code for the admin's list of tool users (never sent to GA),
    // so with a new link it waits for the link a moment (START_CODE_WAIT_MS), never longer: past that it
    // goes without the code, which the match's end then carries.
    const used = { action: "match_started", overs: m.setup.overs, players: m.setup.playersPerSide, named: m.setup.players.a.length + m.setup.players.b.length > 0, live: liveLinks && opts.on };
    const trackStart = () => {
      const code = live.codeNow(m.id);
      trackTool("tool_used", TOOL, code ? { ...used, code } : used);
    };
    if (liveLinks && opts.on) {
      if (opts.keep && prev && live.move(prev.id, m.id)) {
        trackStart();
        trackTool("tool_action", TOOL, { action: "live_link_kept" });
      } else void within(startLink(m.id), START_CODE_WAIT_MS).then(trackStart);
    } else trackStart();
    openScorer();
  };

  const resume = (id: string) => {
    const m = id === match?.id ? match : loadMatch(id);
    if (!m) {
      setIndex(deleteMatch(id));
      return;
    }
    setMatch(m);
    setIndex(setCurrent(id));
    openScorer();
  };

  // Back from the login: open that match and turn its link on. Logged in or not, the ask is used up.
  const loginDone = useRef<(id: string) => void>(() => {});
  useEffect(() => {
    loginDone.current = (id: string) => {
      if (!auth.user || !loadMatch(id)) return;
      resume(id);
      void startLink(id);
    };
  });
  useEffect(() => {
    const id = loginAsk.current;
    if (!hydrated || !id || auth.loading) return;
    loginAsk.current = null;
    loginDone.current(id);
  }, [hydrated, auth.loading]);

  const remove = (meta: MatchMeta) => {
    // Live, done or closed: once the match is gone nothing here could turn its link off.
    const linkNow = live.info(meta.id);
    const stopsLink = liveLinks && (linkNow.on || linkNow.closed);
    if (!window.confirm(`Delete ${meta.teamA} vs ${meta.teamB}? This cannot be undone.${stopsLink ? " Its live link turns off too." : ""}`)) return;
    live.remove(meta.id);
    setIndex(deleteMatch(meta.id));
    if (match?.id === meta.id) setMatch(null);
  };

  const resultCard = (v: MatchView) => {
    // A client side navigation fires no pagehide: send the last ball now.
    if (match) live.flush(match.id);
    writeHandoff(toScorecard(v), Date.now());
    trackTool("tool_cta_clicked", TOOL, { href: "/tools/cricket-scorecard-maker", status: v.status });
    // Swap out the scorer's own history entry, so Back from the card lands on this page once.
    const flagged = !!(window.history.state as Record<string, unknown> | null)?.[HISTORY_FLAG];
    setOpen(false);
    const url = "/tools/cricket-scorecard-maker?from=live-scorer";
    if (flagged) router.replace(url);
    else router.push(url);
  };

  const newMatch = () => {
    setNewOpen(true);
    closeScorer();
  };

  if (!hydrated) {
    return <div className="rounded-3xl border border-primary-200 bg-white p-6 shadow-soft min-h-[420px]" aria-busy="true" />;
  }

  const view = match ? derive(match) : null;
  const inPlay = view?.status === "live";
  // The match in progress has its own card above; finished ones stay listed so they can be deleted.
  const others = index.list.filter((m) => !(inPlay && m.id === match?.id));
  const cardLink = liveLinks && match ? live.info(match.id, inPlay) : null;
  const cardUrl = cardLink ? urlOf(cardLink) : null;
  const copied = cardUrl !== null && copiedUrl === cardUrl;
  const cardPaused = cardLink?.fault === "login";
  const keepFrom = view && canKeepLink(cardLink?.link, now) ? `${view.setup.teamA} vs ${view.setup.teamB}` : null;

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      trackTool("tool_cta_clicked", TOOL, { href: "share", how: "live_copy", status: view?.status ?? "none" });
    } catch {
      setCopiedUrl(null);
    }
  };

  return (
    <div ref={rootRef} className="scroll-mt-24 rounded-3xl border border-primary-200 bg-white p-4 sm:p-6 shadow-soft">
      {match && view && (
        <div className="mb-5 rounded-2xl bg-primary-900 text-white p-4">
          <p className="text-[12px] font-bold uppercase tracking-wide text-accent-300">{inPlay ? "Match in progress" : "Last match"}</p>
          <p className="mt-1 text-[15px] text-white/80 truncate">
            {view.setup.teamA} vs {view.setup.teamB}
          </p>
          <p className="text-[22px] font-bold leading-tight">{view.headline}</p>
          {inPlay && view.innings.length > 1 && <p className="text-[14px] text-white/70">{view.innings[0].summary}</p>}
          {cardUrl && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/10 pl-3 pr-1 py-1">
              {/* Paused while the server wants a login again (fault login): followers see the score up to here until then. */}
              <span className={`w-2 h-2 rounded-full shrink-0 ${cardPaused ? "bg-amber-400" : "bg-green-400"}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold">{cardPaused ? "Live link paused, log in again" : "Live link on"}</span>
                <span className="block text-[12px] text-white/70 truncate">{shortUrl(cardUrl)}</span>
                {/* Its own line: the link is cut to fit, the count never is. */}
                {!!views && <span className="block text-[12px] text-white/70 tabular-nums">{viewsLabel(views)}</span>}
              </span>
              {cardPaused ? (
                <button type="button" onClick={() => loginForLink(match.id)} className="press-tight shrink-0 inline-flex items-center gap-1.5 h-12 px-4 rounded-full bg-amber-300 text-amber-950 text-[14px] font-bold hover:bg-amber-200">
                  <LogIn className="w-4 h-4" aria-hidden /> Log in
                </button>
              ) : (
                <button type="button" onClick={() => copyLink(cardUrl)} className="press-tight shrink-0 inline-flex items-center gap-1.5 h-12 px-4 rounded-full bg-white/15 text-[14px] font-bold hover:bg-white/25">
                  {copied ? <Check className="w-4 h-4" aria-hidden /> : <Link2 className="w-4 h-4" aria-hidden />} {copied ? "Copied" : "Copy link"}
                </button>
              )}
              <span className="sr-only" aria-live="polite">
                {copied ? "Link copied" : ""}
              </span>
            </div>
          )}
          {scoreLink && (
            <Link href={`/tournament/${scoreLink.code}`} className="mt-2 flex items-center gap-2 rounded-2xl bg-white/10 px-3 py-2.5 hover:bg-white/15">
              <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold truncate">{scoreLink.title}</span>
                <span className="block text-[12px] text-white/70">{scoreLink.linked ? "On the tournament page: the score and result go there" : "Goes on the tournament page once the live link is on"}</span>
              </span>
            </Link>
          )}
          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <button type="button" onClick={() => resume(match.id)} className="press-tight inline-flex items-center justify-center gap-2 h-14 px-6 rounded-full bg-accent-500 text-white text-[17px] font-bold hover:bg-accent-600">
              <Play className="w-5 h-5" aria-hidden /> {inPlay ? "Continue scoring" : "Open scorecard"}
            </button>
            {!inPlay && (
              <button type="button" onClick={() => resultCard(view)} className="press-tight inline-flex items-center justify-center gap-2 h-12 px-5 rounded-full bg-white/10 text-white text-[15px] font-bold hover:bg-white/20">
                <ImageIcon className="w-4 h-4" aria-hidden /> Make the result card
              </button>
            )}
          </div>
        </div>
      )}

      {match && inPlay && !newOpen ? (
        <SecondaryButton onClick={() => setNewOpen(true)} className="w-full">
          <Plus className="w-4 h-4" aria-hidden /> Start a new match instead
        </SecondaryButton>
      ) : (
        <div>
          {match && <h2 className="text-[18px] font-bold text-primary-900 mb-3">New match</h2>}
          {fixtureAsk && (
            <p className="mb-3 flex items-start gap-2 rounded-2xl bg-accent-50 border border-accent-500/30 px-3.5 py-2.5 text-[14px] text-accent-900">
              <Trophy className="w-4 h-4 mt-0.5 shrink-0 text-accent-700" aria-hidden />
              <span>
                Scoring <strong>{fixtureAsk.title}</strong>. With the live link on, the tournament page shows the score as you go and the result when it ends.
                {(fixtureAsk.playersA || fixtureAsk.playersB) && " Both squads from the player auction are filled in under Player names: change who is playing there."}
                {(fixtureAsk.profilesA || fixtureAsk.profilesB) && " Players the auction links to a TapTurf profile start tagged, so this match counts on their stats."}
                {fixtureFirst && ` ${TOSS_COPY.fromToss(fixtureFirst === "a" ? fixtureAsk.teamA : fixtureAsk.teamB)}`}
              </span>
            </p>
          )}
          {tossAsk && !fixtureAsk && (
            <p className="mb-3 rounded-2xl bg-accent-50 border border-accent-500/30 px-3.5 py-2.5 text-[14px] text-accent-900">{handoffNote(tossAsk)} Change anything below before you start.</p>
          )}
          <Setup
            key={fixtureAsk ? `t:${fixtureAsk.code}:${fixtureAsk.fixture}:${fixtureFirst ?? ""}` : tossAsk ? `toss:${tossAsk.at}` : "new"}
            onStart={start}
            initialVenue={prefill.venue}
            initial={fixtureAsk ? { teamA: fixtureAsk.teamA, teamB: fixtureAsk.teamB, overs: fixtureAsk.overs, title: fixtureAsk.title, kind: fixtureAsk.kind ?? null, ...(fixtureFirst ? { first: fixtureFirst } : {}), ...(fixtureAsk.playersA ? { namesA: fixtureAsk.playersA } : {}), ...(fixtureAsk.playersB ? { namesB: fixtureAsk.playersB } : {}) } : tossAsk ? { teamA: tossAsk.teamA, teamB: tossAsk.teamB, overs: 6, title: "", ...(tossAsk.first ? { first: tossAsk.first } : {}) } : undefined}
            live={liveLinks ? { on: prefill.live, keepFrom: fixtureAsk ? null : keepFrom, loginFirst: !auth.user } : undefined}
          />
        </div>
      )}

      {others.length > 0 && (
        <section className="mt-8" aria-labelledby="ls-matches">
          <h2 id="ls-matches" className="text-[16px] font-bold text-primary-900 mb-2">
            Saved matches
          </h2>
          <ul className="divide-y divide-primary-100 rounded-2xl border border-primary-200">
            {others.map((m) => (
              <li key={m.id} className="flex items-center gap-2 pl-4 pr-2 py-2">
                <button type="button" onClick={() => resume(m.id)} className="flex-1 min-w-0 text-left py-1">
                  <span className="block text-[15px] font-semibold text-primary-900 truncate">
                    {m.teamA} vs {m.teamB}
                  </span>
                  <span className="block text-[13px] text-primary-500 truncate">
                    {m.status === "live" ? "In progress: " : ""}
                    {m.headline} · {when(m.updatedAt, now)}
                  </span>
                </button>
                <button type="button" onClick={() => resume(m.id)} className="shrink-0 h-11 px-3 rounded-full text-[14px] font-bold text-accent-700 hover:bg-accent-50">
                  {m.status === "live" ? "Resume" : "View"}
                </button>
                <button type="button" onClick={() => remove(m)} aria-label={`Delete ${m.teamA} vs ${m.teamB}`} className="shrink-0 w-11 h-11 inline-flex items-center justify-center rounded-full text-primary-400 hover:text-red-600 hover:bg-red-50">
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-primary-500">{liveLinks ? "Kept in this browser only, unless you turn on a live link. Clearing site data removes them." : "Kept in this browser only. Clearing site data removes them."}</p>
        </section>
      )}

      {/* Optional sign-in to keep match history and player stats: only once there is a match on this phone. */}
      {index.list.length > 0 && <SaveOffer className="mt-6" />}

      <ToolCta tool={TOOL} label={cta.label} href={cta.href} />

      {open && match && <ScoringScreen key={match.id} match={match} onChange={onChange} onExit={closeScorer} onNewMatch={newMatch} onResultCard={resultCard} live={liveLinks ? liveFor(match.id, inPlay) : undefined} watchers={watchers} />}
    </div>
  );
}
