"use client";

import { CertificateSheet } from "./CertificateSheet";
import { FIXTURES_COPY, FixturesImageSheet } from "./FixturesImageSheet";
import { CERT_COPY, certWhen, certificatesReady } from "@/lib/tournament/certificate";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Award, BarChart3, CalendarDays, Coins, Crown, Gavel, ImagePlus, MapPin, ListPlus, MoreHorizontal, Pencil, Plus, Radio, ScrollText, Settings2, Share2, ShieldCheck, Trash2, Trophy, Users } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { trackTool } from "@/lib/analytics/tools";
import { CONTACT_EMAIL } from "@/lib/contact";
import { formatNrr, formatOvers } from "@/lib/cricket/overs";
import { oversFor, ownOvers } from "@/lib/tournament/overs";
import { setTournamentActor } from "@/lib/ask/pageActor";
import { doneReply, roundsReply } from "@/lib/ask/tournamentManage";
import { actionOp, roundsPlan } from "@/lib/tournament/actionOp";
import { viewsLabel } from "@/lib/live/views";
import { turfPath } from "@/lib/utils/turfPath";
import { aboutOf, scoredLiveCount } from "@/lib/tournament/about";
import { awardsHeading } from "@/lib/tournament/awards";
import { activityWhen, sameActivity, takenDownLine } from "@/lib/tournament/activity";
import { dayLabel, fixtureTitle, groupFixtures, timeLabel, whenLabel } from "@/lib/tournament/format";
import { hostNote, sameHost } from "@/lib/tournament/host";
import { formatLabel, qualifyWord, resolve, type Resolution, type Resolved } from "@/lib/tournament/standings";
import { kindLabel } from "@/lib/cricket/kind";
import { forgetEntry, loadStore, newSecret, saveEntry, saveHandoff } from "@/lib/tournament/store";
import { HELPER_COPY, mayDo, powers, toRole, type Role } from "@/lib/tournament/helpers";
import { TOURNAMENT_LIVE_POLL_MS, TOURNAMENT_POLL_MS, TOURNAMENT_POLL_TIMEOUT_MS, tournamentUrl, type Op, type Playoffs, type Team, type Tournament, type TournamentGetResponse } from "@/lib/tournament/types";
import { countStats, changeTournament, claimTournament, errorText, readTournament } from "./api";
import { TournamentAwards, useAwardLeaders } from "./TournamentAwards";
import { TournamentSummary, useTournamentSummary } from "./TournamentSummary";
import { TournamentReelButton } from "./reel/TournamentReel";
import { MatchActionsSheet, ScorerDesk } from "./MatchActions";
import { SCORING_COPY, deskOf } from "@/lib/tournament/scoring";
import { STATS_COUNT_COPY, countedLine } from "@/lib/stats/tournament";
import { AutoFixturesSheet, AwardsSheet, FixtureSheet, HostLine, ManageRow, ResultSheet, SettingsSheet, TeamSheet } from "./OrganiserSheets";
import { TOSS_PATH, tossHref } from "@/lib/tools/tossMatch";
import { AUTO_COPY, autoFits } from "@/lib/tournament/autoFixtures";
import { HelpersSheet } from "./HelpersSheet";
import { EventLogo } from "@/components/logo/EventLogo";
import { LogoPicker } from "@/components/logo/LogoPicker";
import { Sheet } from "@/components/tools/scorer/ui";
import { LOGO_COPY } from "@/lib/logo/logo";
import { ShareSheet } from "./ShareSheet";
import { TournamentActivity } from "./TournamentActivity";
import { TournamentAbout } from "./TournamentAbout";
import { TournamentAsk } from "./TournamentAsk";
import { TournamentFaq } from "./TournamentFaq";
import { TournamentSquads, useAuctionTags, useTournamentAuction } from "./TournamentSquads";
import { OWNER_COPY, namesWithOwner, ownerLine, ownerOf } from "@/lib/tournament/owners";
import { SQUAD_COPY, squadOf } from "@/lib/tournament/squads";
import { TeamSquads } from "./TeamSquads";
import { auctionSquads, squadNames, squadProfiles } from "@/lib/auction/squads";
import { useTournamentViews } from "./useTournamentViews";

const TOOL = "live_tournament";
type Tab = "table" | "matches" | "playoffs" | "manage" | "activity";
type Open = { kind: "share" } | { kind: "certificate" } | { kind: "fixtures" } | { kind: "result"; r: Resolved } | { kind: "match"; id: number } | { kind: "fixture"; r: Resolved | null } | { kind: "auto" } | { kind: "helpers" } | { kind: "settings" } | { kind: "logo" } | { kind: "awards" } | { kind: "team"; team: Team } | null;

// A colour per team, so a team is found at a glance in the table and the fixtures.
const MARKS = ["bg-accent-500 text-white", "bg-primary-900 text-white", "bg-amber-400 text-amber-950", "bg-sky-500 text-white", "bg-rose-500 text-white", "bg-violet-500 text-white", "bg-teal-600 text-white", "bg-orange-500 text-white"];

function TeamMark({ team, size = "md" }: { team: Team | null; size?: "sm" | "md" }) {
  const s = size === "sm" ? "w-6 h-6 text-[9px]" : "w-8 h-8 text-[11px]";
  if (!team) return <span className={`${s} shrink-0 rounded-full border-2 border-dashed border-primary-300`} aria-hidden />;
  const text = team.short ?? team.name.replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span className={`${s} shrink-0 inline-flex items-center justify-center rounded-full font-extrabold tracking-tight ${MARKS[(team.id - 1) % MARKS.length]}`} aria-hidden>
      {text || "?"}
    </span>
  );
}

function LivePill() {
  return (
    <span className="shrink-0 inline-flex items-center gap-1 h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold tracking-wide">
      <span className="w-1.5 h-1.5 rounded-full bg-white motion-safe:animate-pulse" aria-hidden />
      LIVE
    </span>
  );
}

/** A side's score on a fixture card: done from its result, live from the scorecard. */
function scoreOf(r: Resolved, side: "a" | "b"): { score: string; overs: string } | null {
  if (r.state === "live" && r.live) return r.live[side];
  if (r.state !== "done" || !r.match || r.outcome === "nr") return null;
  const inn = r.match[side];
  return { score: `${inn.runs}/${inn.wickets}`, overs: formatOvers(inn.balls) };
}

/**
 * A live tournament's page, /tournament/<code>: the table, the fixtures and
 * results in the order of play (by day when days are set), the playoffs, and the matches being scored live
 * with their score, kept up to date by polling GET /api/tournament/<code>
 * while the page is on screen (every TOURNAMENT_LIVE_POLL_MS with a match
 * live, else TOURNAMENT_POLL_MS; never while hidden). Followers need no
 * sign-in. The masthead's foot says who started it (only an organiser
 * with a public profile, as the server's read and every poll say:
 * lib/tournament/host.ts) and when, how long it has been running and when
 * it last changed (TournamentAbout). In the organiser's browser (it holds the secret) it is also
 * where they run it: results, live scoring, fixtures, teams and settings.
 * On a phone the parts are tabs; on a wide screen the table and the
 * fixtures sit side by side. Activity (TournamentActivity: what happened
 * and when, from the same polls) is the last tab and the last section.
 */
export function TournamentFollow({ code, initial, openReel = false }: { code: string; initial: TournamentGetResponse; /** /video/tournament/<code>: the highlights reel sheet opens by itself. */ openReel?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<Tab>("table");
  const [secret, setSecret] = useState<string | null>(null);
  // Whose secret this phone holds: the organiser's own, or a manager's or a scorer's the organiser added (lib/tournament/helpers.ts).
  const [role, setRole] = useState<Role>("host");
  // Whether this phone's own record has been read yet (the "get access" line waits for it).
  const [known, setKnown] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [note, setNote] = useState<string | null>(null);
  // Counting the finished matches on players' stats (lib/stats/tournament.ts): under way, and what came of it.
  const [counting, setCounting] = useState(false);
  const [statsNote, setStatsNote] = useState<string | null>(null);
  const [trouble, setTrouble] = useState(false);
  const [fresh, setFresh] = useState(false);
  const latest = useRef(initial);
  const views = useTournamentViews(code);
  // "2 h ago" is worked out from the server's own clock on the first render (so it hydrates as served), then this device's, minute by minute.
  const [now, setNow] = useState(initial.at);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const every = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, []);

  const t = data.tournament;
  const res: Resolution = useMemo(() => resolve(t, data.live), [t, data.live]);
  // Who leads the awards, from the scorecards: asked only when the tournament gives awards and a match was scored live.
  const leaders = useAwardLeaders(code, t.settings.awards, t.fixtures, res.played);
  // Every match played: the tournament is done, and the leaderboard below is its summary.
  const over = res.total > 0 && res.played >= res.total;
  // The leaderboard is asked for from the first match played (the site owner, 10 Dec 2026: "show leaderboard from start as well instead of at the last"), again when a match ends, never on a timer.
  const started = res.played > 0;
  const summary = useTournamentSummary(code, started, res.played);
  const anyLive = res.fixtures.some((r) => r.state === "live" && !r.live?.closed);
  const live = useRef(anyLive);
  live.current = anyLive;
  const about = useMemo(
    () => aboutOf({ createdAt: t.createdAt, updatedAt: t.updatedAt, starts: t.settings.starts, ends: t.settings.ends, played: res.played, total: res.total, scoredLive: scoredLiveCount(res.fixtures) }, now),
    [t.createdAt, t.updatedAt, t.settings.starts, t.settings.ends, res, now],
  );
  // What this phone may do here: score (any role), manage (the organiser and a manager), and the organiser's own (take it down, choose who helps).
  const can = powers(secret ? role : null);
  const organiser = can.manage;
  const url = tournamentUrl(typeof window === "undefined" ? "https://www.tapturf.in" : window.location.origin, code);
  // The logo this page shows: its version from the page's own read, or the one just set here (0: taken off).
  const logo = data.logo ?? 0;
  const setLogo = useCallback((v: number) => {
    latest.current = { ...latest.current, logo: v };
    setData(latest.current);
  }, []);

  const take = useCallback((next: TournamentGetResponse) => {
    const cur = latest.current;
    // The highest rev wins; the live scores, who is named as starting it and the log of changes can move without one.
    if (next.tournament.rev < cur.tournament.rev) return;
    // An answer whose log could not be asked keeps the one the page has.
    if (!next.activity && cur.activity) next = { ...next, activity: cur.activity };
    // The same for its logo's version (lib/logo/logo.ts), which is no part of the rev either.
    if (next.logo === undefined && cur.logo !== undefined) next = { ...next, logo: cur.logo };
    if (next.tournament.rev === cur.tournament.rev && JSON.stringify(next.live) === JSON.stringify(cur.live) && sameHost(next.host, cur.host) && sameActivity(next.activity, cur.activity) && next.logo === cur.logo) return;
    latest.current = next;
    setData(next);
  }, []);

  // This browser's secret, and the hand-off from the create page (?new=1) or the Me tab (?manage=1).
  useEffect(() => {
    trackTool("tool_opened", TOOL, { from: "follow" });
    const q = new URLSearchParams(window.location.search);
    const isNew = q.get("new") === "1";
    const manage = q.get("manage") === "1";
    // Now, not in the timer: coming from the Me tab the sign-in is known already, and the effect below reads this in the same commit.
    if (manage) {
      try {
        sessionStorage.setItem(`tt_manage_${code}`, "1");
      } catch {
        /* no storage: the Me tab's link asks again */
      }
    }
    const timer = setTimeout(() => {
      const e = loadStore().list[code];
      setSecret(e?.secret ?? null);
      setRole(toRole(e?.role));
      setKnown(true);
      if (isNew) setFresh(true);
    }, 0);
    if (isNew || manage) {
      try {
        window.history.replaceState(window.history.state, "", window.location.pathname);
      } catch {
        /* the address keeps its query: a reload shows the banner again */
      }
    }
    return () => clearTimeout(timer);
  }, [code]);

  /** This phone asks for its access: the organiser's own account on another phone, or a manager or a scorer the organiser added. */
  const getAccess = useCallback(
    (userId: string) => {
      const s = newSecret();
      void claimTournament(code, s).then((r) => {
        if ("kept" in r.body) {
          const as = toRole(r.body.role);
          saveEntry(code, { secret: s, name: latest.current.tournament.name, at: Date.now(), acct: userId, ...(as !== "host" ? { role: as } : {}) });
          setSecret(s);
          setRole(as);
          setNote(as === "host" ? "This phone can manage the tournament now." : HELPER_COPY.phoneNow(as));
        } else setNote(r.body.error === "forbidden" ? HELPER_COPY.notAdded : errorText(r.body.error));
      });
    },
    [code],
  );

  /** A helper's phone asks what it still is to the tournament: the role may have changed, or they were taken off. */
  const checkHelper = useCallback(
    (userId: string) => {
      const entry = loadStore().list[code];
      if (!entry?.role || entry.acct !== userId) return;
      void claimTournament(code, entry.secret).then((r) => {
        if ("kept" in r.body) {
          const as = toRole(r.body.role);
          if (as === "host" || as === entry.role) return;
          saveEntry(code, { ...entry, role: as });
          setRole(as);
        } else if (r.body.error === "forbidden") {
          forgetEntry(code);
          setSecret(null);
          setRole("host");
          setNote(HELPER_COPY.ended);
        }
      });
    },
    [code],
  );

  // Signed in: the tournament is kept with the account (once), and from the Me tab another phone of that account can manage it.
  useEffect(() => {
    if (!user) return;
    const entry = loadStore().list[code];
    // A helper's phone: once per page load it asks whether it still helps, and as what.
    if (entry?.role) return checkHelper(user.id);
    if (entry && entry.acct !== user.id) {
      void claimTournament(code, entry.secret).then((r) => {
        if ("kept" in r.body) saveEntry(code, { ...entry, acct: user.id });
      });
      return;
    }
    let asked = false;
    try {
      asked = sessionStorage.getItem(`tt_manage_${code}`) === "1";
      sessionStorage.removeItem(`tt_manage_${code}`);
    } catch {
      /* no storage */
    }
    if (!entry && asked) getAccess(user.id);
  }, [user, code, getAccess, checkHelper]);

  // Polling: one at a time, only while the page is on screen.
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let busy = false;
    const poll = async () => {
      if (stopped || busy) return;
      if (document.visibilityState === "hidden") return;
      busy = true;
      const ctrl = new AbortController();
      const cut = setTimeout(() => ctrl.abort(), TOURNAMENT_POLL_TIMEOUT_MS);
      try {
        const r = await fetch(`/api/tournament/${code}`, { cache: "no-store", signal: ctrl.signal });
        if (r.ok) {
          take((await r.json()) as TournamentGetResponse);
          setTrouble(false);
        } else setTrouble(r.status >= 500);
      } catch {
        setTrouble(true);
      } finally {
        clearTimeout(cut);
        busy = false;
        schedule();
      }
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      if (!stopped) timer = setTimeout(poll, live.current ? TOURNAMENT_LIVE_POLL_MS : TOURNAMENT_POLL_MS);
    };
    const wake = () => {
      if (document.visibilityState === "visible") void poll();
    };
    schedule();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [code, take]);

  /** One change by the organiser; the answer carries the tournament as it is now. */
  const send = useCallback(
    async (op: Op): Promise<string | null> => {
      if (!secret) return errorText("forbidden");
      // What this role may not change is not sent (the database would refuse it).
      if (!mayDo(role, op.op)) return role === "scorer" ? "A scorer can score matches and enter results. Ask the organiser for anything else." : "Only the organiser can take the tournament down.";
      const r = await changeTournament(code, secret, op);
      if (!("ok" in r.body)) {
        // A helper refused: the organiser changed their role or took them off since this page loaded.
        if (r.body.error === "forbidden" && role !== "host") {
          if (user) checkHelper(user.id);
          return "Your access to this tournament has changed. Try again in a moment.";
        }
        return errorText(r.body.error, (r.body as { field?: string }).field);
      }
      trackTool("tool_action", TOOL, { action: op.op });
      // A view from before this change (a read already under way) is not taken: read it again.
      if (r.body.view && r.body.view.tournament.rev >= r.body.rev) take(r.body.view);
      else {
        const again = await readTournament(code, r.body.rev);
        if ("tournament" in again.body) take(again.body);
      }
      return null;
    },
    [code, secret, take, role, user, checkHelper],
  );

  // Ask on this page can make a change it was asked for, when this phone runs the tournament (lib/ask/pageActor.ts):
  // the page makes it with its own key, through the same change as the pencil and Settings.
  useEffect(() => {
    if (!organiser || t.status !== "on") return;
    setTournamentActor(async (a) => {
      if (a.code !== code) return null;
      // "Each pair plays N times" is several changes: one match added at a time, then the format's own count of rounds.
      if (a.do === "rounds") {
        const plan = roundsPlan(a.times, t);
        if (!plan) return null;
        let made = 0;
        for (const op of plan.ops) {
          const e = await send(op);
          if (e) return made === 0 ? `I could not save that: ${e}` : roundsReply(plan.times, Math.min(made, plan.adds), plan.adds);
          made++;
        }
        return roundsReply(plan.times, plan.adds, plan.adds);
      }
      const op = actionOp(a, t);
      if (!op) return null;
      const e = await send(op);
      return e ? `I could not save that: ${e}` : doneReply(a, t.settings.overs);
    });
    return () => setTournamentActor(null);
  }, [organiser, t, code, send]);

  // The player auction held for this tournament, if any (the same account's): its squads show under the table, and start the scorer's name lists.
  const auction = useTournamentAuction(code);
  // The auction's teams whose owner also plays (one small read, kept a minute; none without an auction).
  const auctionTags = useAuctionTags(auction);
  const auctionPlays = auctionTags.plays;

  /** The match as the scorer is handed it (Score live, or after a toss made for it): kept on this phone for half an hour. */
  const handToScorer = (r: Resolved, title: string): boolean => {
    if (r.home === null || r.away === null || !r.homeName || !r.awayName) return false;
    // Each side's names: the auction's squad when there is one, with an owner who also plays (the auction's own, or the
    // one this tournament names for the team) at the head of the list.
    // Without an auction squad for the team, the players the organiser typed for it (lib/tournament/squads.ts).
    const squad = (name: string, team: number) => {
      const sold = auction ? squadNames(auction, name, auctionPlays) : [];
      return sold.length ? sold : squadOf(t.settings, team);
    };
    const playersA = namesWithOwner(squad(r.homeName, r.home), ownerOf(t.settings, r.home));
    const playersB = namesWithOwner(squad(r.awayName, r.away), ownerOf(t.settings, r.away));
    const profilesA = auction ? squadProfiles(auction, r.homeName, auctionTags.players, auctionTags.owners, auctionPlays) : [];
    const profilesB = auction ? squadProfiles(auction, r.awayName, auctionTags.players, auctionTags.owners, auctionPlays) : [];
    saveHandoff({
      code,
      fixture: r.fixture.id,
      title: `${t.name} · ${title}`.slice(0, 60),
      teamA: r.homeName,
      teamB: r.awayName,
      // The match's own overs when it has them (a 7 over final in a 6 over tournament), else the tournament's.
      overs: oversFor(t.settings, r.fixture.id) ?? 6,
      venue: (t.settings.venue?.name ?? "").slice(0, 48),
      home: r.filled ? r.home : null,
      away: r.filled ? r.away : null,
      at: Date.now(),
      ...(t.settings.kind ? { kind: t.settings.kind } : {}),
      ...(playersA.length ? { playersA } : {}),
      ...(playersB.length ? { playersB } : {}),
      // Of those, the ones the auction links to a public TapTurf profile: the scorer tags them as the match starts, so
      // it counts on their stats without anyone tagging by hand (the site owner, 10 Dec 2026: nine matches had counted for nobody).
      ...(profilesA.length ? { profilesA } : {}),
      ...(profilesB.length ? { profilesB } : {}),
    });
    return true;
  };
  const scoreLive = (r: Resolved, title: string) => {
    if (!handToScorer(r, title)) return;
    trackTool("tool_cta_clicked", TOOL, { href: "/tools/cricket-live-scorer", action: "score_live" });
    router.push(`/tools/cricket-live-scorer?tournament=${code}&fixture=${r.fixture.id}`);
  };
  /** The organiser has the finished matches counted on the stats of the players the auction links to a profile. */
  const countMatches = () => {
    if (counting || !secret || !window.confirm(STATS_COUNT_COPY.ask)) return;
    setCounting(true);
    void countStats(code, secret).then((r) => {
      setCounting(false);
      setStatsNote("error" in r ? (r.error === "none" ? STATS_COUNT_COPY.none : r.error === "forbidden" ? STATS_COUNT_COPY.forbidden : STATS_COUNT_COPY.failed) : countedLine(r));
    });
  };
  // The toss first (the site owner, 7 Dec 2026: "at a start of a new match, give a toss option and link it"): the toss
  // opens with this match's two teams, and its "Start scoring" opens this match in the scorer with who bats first.
  const tossFirst = (r: Resolved, title: string) => {
    if (!handToScorer(r, title)) return;
    trackTool("tool_cta_clicked", TOOL, { href: TOSS_PATH, action: "toss_first" });
    router.push(tossHref({ tournament: code, fixture: r.fixture.id }));
  };

  if (t.status === "removed") {
    const off = takenDownLine(t.updatedAt);
    const offWhen = off && activityWhen(off, now);
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <section className="rounded-3xl bg-primary-900 text-white p-6">
          <p className="text-[12px] font-bold uppercase tracking-wide text-accent-300">Tournament</p>
          <h1 className="mt-1 text-[22px] font-bold leading-tight">This tournament has been taken down</h1>
          <p className="mt-2 text-[15px] text-white/75">The organiser took it off TapTurf. If it is still on, ask them for a new link.</p>
          {offWhen && (
            <p data-nosnippet className="mt-3 text-[13px] text-white/60">
              <time dateTime={offWhen.iso}>Taken down {offWhen.ago ? `${offWhen.ago} · ${offWhen.stamp}` : offWhen.stamp}</time>
            </p>
          )}
        </section>
        <Ctas venue={null} />
      </div>
    );
  }

  const teamOf = (id: number | null) => t.teams.find((x) => x.id === id) ?? null;
  const titleOf = (r: Resolved) => fixtureTitle(r.fixture, t.fixtures, t.settings.playoffs);
  /** The name on a match's card: its title, with its own overs when it has them ("Final · 7 overs", lib/tournament/overs.ts). */
  const cardTitle = (r: Resolved) => (ownOvers(t.settings, r.fixture.id) ? `${titleOf(r)} · ${ownOvers(t.settings, r.fixture.id)} overs` : titleOf(r));
  /** A finished match's player of the match, for a tournament that names one: the organiser's typed name, else its scorecard's own. */
  const potmOf = (r: Resolved): string | null => (t.settings.awards?.has.includes("match") && r.state === "done" ? (r.fixture.result?.potm ?? leaders.match[String(r.fixture.id)] ?? null) : null);
  const liveNow = res.fixtures.filter((r) => r.state === "live" && r.live && !r.live.closed);
  const hasPlayoffs = res.fixtures.some((r) => r.fixture.stage !== "league");
  const groups = groupFixtures(res.fixtures, t.settings.playoffs);
  const order = res.fixtures.map((r) => r.fixture.id);
  // The matches as the list shows them, top to bottom: what the scorer's desk and a match's "More" go by (lib/tournament/scoring.ts).
  const shownList = groups.flatMap((g) => g.items);
  const desk = deskOf(shownList);
  const moreFor = (r: Resolved) => setOpen({ kind: "match", id: r.fixture.id });
  const when = whenLabel(t.settings);
  const champion = res.champion && "id" in res.champion ? teamOf(res.champion.id) : null;
  const tabs: { key: Tab; label: string }[] = [
    { key: "table", label: t.settings.format === "bilateral" ? "Series" : "Table" },
    { key: "matches", label: "Matches" },
    ...(hasPlayoffs ? [{ key: "playoffs" as const, label: "Playoffs" }] : []),
    ...(organiser ? [{ key: "manage" as const, label: "Manage" }] : []),
    { key: "activity", label: "Activity" },
  ];
  // Five tabs (an organiser's, with playoffs) on a narrow phone: each as wide as its word, and a size smaller on the narrowest, so every word fits whole.
  const tight = tabs.length >= 5 ? "max-[389px]:flex-auto max-[339px]:text-[13px]" : "";
  const shown = (k: Tab) => (tab === k ? "" : "hidden lg:block");

  return (
    <div className="mx-auto max-w-3xl lg:max-w-6xl px-4 sm:px-6 pt-3 pb-24 sm:py-6">
      {/* ─── The tournament ─── */}
      <header className="relative overflow-hidden rounded-3xl bg-primary-900 text-white p-5 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full bg-accent-500/25 blur-2xl" />
        <div className="relative flex items-center justify-between gap-2">
          <p className="min-w-0 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white/10 text-[11px] sm:text-[12px] font-bold text-accent-300 whitespace-nowrap">
            <Trophy className="hidden min-[360px]:block w-3.5 h-3.5 shrink-0" aria-hidden /> <span className="truncate">{formatLabel(t.settings)}{t.settings.kind ? ` · ${kindLabel(t.settings.kind)}` : ""}</span>
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {/* The highlights reel, made on this phone (the site owner, 24 Dec 2026: "Can we make highlight reels for tournaments as well?"); once a match has a result. */}
            <TournamentReelButton t={t} res={res} leaders={leaders} summary={summary.summary} over={over} logo={logo} startOpen={openReel} />
          <button
              type="button"
              onClick={() => {
                setOpen({ kind: "share" });
                trackTool("tool_cta_clicked", TOOL, { href: "share" });
              }}
              className="press-tight shrink-0 inline-flex items-center gap-1.5 h-10 px-3.5 sm:px-4 rounded-full bg-white text-primary-900 text-[14px] font-bold hover:bg-accent-50"
            >
              <Share2 className="w-4 h-4" aria-hidden /> Share
            </button>
          </div>
        </div>
        <div className="relative mt-3 flex items-center gap-3 sm:gap-4">
          <EventLogo kind="tournament" code={code} v={logo} name={t.name} size={72} sizeClass="h-14 w-14 sm:h-[72px] sm:w-[72px]" />
          <h1 className="min-w-0 font-display text-[28px] sm:text-[40px] leading-[1.05] break-words">{t.name}</h1>
        </div>
        <div className="relative mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] text-white/80">
          {t.settings.venue && (
            <Link href={turfPath({ id: t.settings.venue.id, slug: t.settings.venue.slug })} className="inline-flex items-center gap-1.5 hover:text-white underline-offset-2 hover:underline">
              <MapPin className="w-4 h-4 text-accent-300 shrink-0" aria-hidden />
              {t.settings.venue.name}
              {t.settings.venue.area ? `, ${t.settings.venue.area}` : ""}
            </Link>
          )}
          {when && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-accent-300" aria-hidden /> {when}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-4 h-4 text-accent-300" aria-hidden /> {t.teams.length} teams{t.settings.overs ? ` · ${t.settings.overs} overs a side` : ""}
          </span>
        </div>
        <div className="relative mt-4">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="font-semibold">{about?.progress ?? `${res.played} of ${res.total} played`}</span>
            {views !== null && views > 0 && <span className="text-white/60 tabular-nums">{viewsLabel(views)}</span>}
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-white/15 overflow-hidden" aria-hidden>
            <div className="h-full rounded-full bg-accent-400" style={{ width: `${res.total ? Math.round((res.played / res.total) * 100) : 0}%` }} />
          </div>
        </div>
        {(champion || res.champion) && (
          <p className="relative mt-4 inline-flex items-center gap-2 rounded-2xl bg-amber-300 text-amber-950 px-3.5 py-2 text-[15px] font-bold">
            <Crown className="w-5 h-5" aria-hidden /> {champion ? `Champions: ${champion.name}` : "Title shared"}
          </p>
        )}
        {/* Once it is over: a certificate for any team, or a player of it, to download (lib/tournament/certificate.ts). */}
        {certificatesReady(res) && t.teams.length > 0 && (
          <div className="relative mt-3">
            <button
              type="button"
              onClick={() => {
                trackTool("tool_cta_clicked", TOOL, { href: "certificate", how: "open" });
                setOpen({ kind: "certificate" });
              }}
              className="press-tight inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-white/10 text-white text-[14px] font-bold hover:bg-white/20"
            >
              <ScrollText className="w-4 h-4" aria-hidden /> {CERT_COPY.open}
            </button>
          </div>
        )}
        {about && <TournamentAbout about={about} host={data.host ?? null} onProfile={() => trackTool("tool_cta_clicked", TOOL, { href: "/u" })} />}
      </header>

      {trouble && (
        <p role="status" className="mt-3 text-[13px] font-semibold text-red-700">
          Can&rsquo;t get the latest scores. Trying again.
        </p>
      )}
      {note && (
        <p role="status" className="mt-3 rounded-2xl bg-accent-50 border border-accent-500/30 px-3.5 py-2.5 text-[14px] text-accent-800">
          {note}
        </p>
      )}

      {secret && role !== "host" && (
        <p data-helper-role={role} className="mt-3 rounded-2xl bg-primary-50 px-3.5 py-2.5 text-[13px] text-primary-700">
          {HELPER_COPY.youAre(role)}
        </p>
      )}

      {organiser && fresh && (
        <section className="mt-4 rounded-3xl border-2 border-accent-500 bg-accent-50 p-4 sm:p-5">
          <h2 className="text-[18px] font-bold text-primary-900">Your tournament is live</h2>
          <p className="mt-1 text-[14px] text-primary-700">Send the link to your players. They see the table, the fixtures and every match you score live, without signing in.</p>
          <p className="mt-1 text-[14px] text-primary-700" data-squads-hint="">
            {SQUAD_COPY.created}
          </p>
          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <button type="button" onClick={() => setOpen({ kind: "share" })} className="press-tight inline-flex items-center justify-center gap-2 h-12 px-5 rounded-full bg-accent-500 text-white text-[15px] font-bold hover:bg-accent-600">
              <Share2 className="w-4 h-4" aria-hidden /> Share the link
            </button>
            <button type="button" onClick={() => setFresh(false)} className="h-12 px-4 rounded-full text-[14px] font-semibold text-primary-600 hover:bg-white">
              Later
            </button>
          </div>
          {!user && (
            <p className="mt-3 text-[12px] text-primary-600">
              This phone can manage it.{" "}
              <Link href={`/login?next=${encodeURIComponent(`/tournament/${code}`)}`} className="font-semibold text-accent-700 underline">
                Sign in
              </Link>{" "}
              to manage it from any phone.
            </p>
          )}
        </section>
      )}

      {/* ─── Live now ─── */}
      {liveNow.length > 0 && (
        <section aria-label="Live now" className="mt-4 space-y-2 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3">
          {liveNow.map((r) => (
            <Link
              key={r.fixture.id}
              href={`/live/${r.fixture.live}`}
              onClick={() => trackTool("tool_cta_clicked", TOOL, { href: "/live" })}
              className="press-tight block rounded-2xl bg-white border-2 border-red-600/80 p-3.5 hover:bg-red-50/40"
            >
              <div className="flex items-center gap-2 text-[12px] font-semibold text-primary-500">
                <LivePill /> {titleOf(r)}
              </div>
              <div className="mt-2 space-y-1.5">
                {(["a", "b"] as const).map((side) => {
                  const team = teamOf(side === "a" ? r.home : r.away);
                  const s = r.live?.[side];
                  return (
                    <div key={side} className="flex items-center gap-2.5">
                      <TeamMark team={team} size="sm" />
                      <span className={`min-w-0 flex-1 truncate text-[15px] ${r.live?.batting === side ? "font-bold text-primary-900" : "text-primary-700"}`}>{team?.name}</span>
                      {s && (
                        <span className="tabular-nums text-[15px] font-bold text-primary-900">
                          {s.score} <span className="text-[12px] font-medium text-primary-500">({s.overs})</span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              {/* The chase's equation; in the first innings the headline is just the score above. */}
              {r.live?.headline && r.live.a && r.live.b && <p className="mt-2 text-[13px] text-primary-600 line-clamp-2">{r.live.headline}</p>}
              <p className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-red-700">
                Ball by ball <ArrowRight className="w-3.5 h-3.5" aria-hidden />
              </p>
            </Link>
          ))}
        </section>
      )}

      {/* The scorer's desk: the match to score next, for a phone that may score (never in the server's HTML). */}
      {can.score && <ScorerDesk desk={desk} titleOf={titleOf} onScore={(r) => scoreLive(r, titleOf(r))} onToss={(r) => tossFirst(r, titleOf(r))} onMore={moreFor} className="mt-4" />}

      {/* ─── Tabs (a phone) ─── */}
      <div role="tablist" aria-label="Tournament" className="lg:hidden sticky top-[60px] z-20 -mx-4 px-4 py-2 mt-3 bg-white/90 backdrop-blur-sm">
        <div className="flex gap-1 p-1 rounded-2xl bg-primary-100">
          {tabs.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)} className={`flex-1 h-10 rounded-xl text-[14px] font-bold transition-colors ${tight} ${tab === x.key ? "bg-white text-primary-900 shadow-soft" : "text-primary-600"}`}>
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-6 lg:items-start">
        <div className="space-y-6 min-w-0">
          <section aria-labelledby="t-table" className={shown("table")}>
            <h2 id="t-table" className="hidden lg:block text-[20px] font-bold text-primary-900 mb-3">
              {t.settings.format === "bilateral" ? "Series" : "Points table"}
            </h2>
            {res.series ? <SeriesCard res={res} teams={t.teams} /> : <PointsTable res={res} teams={t.teams} playoffs={t.settings.playoffs} />}
            <p className="mt-2 text-[12px] text-primary-500">
              Win {t.settings.points.win}, tie {t.settings.points.tie}, no result {t.settings.points.nr}
              {t.settings.points.loss ? `, loss ${t.settings.points.loss}` : ""}. Level on points: net run rate, then wins.
              {t.settings.overs ? ` A side bowled out counts the full ${t.settings.overs} overs.` : ""}
            </p>
            {t.settings.awards && (
              <div className="mt-5">
                <h2 id="t-awards" className="text-[16px] lg:text-[20px] font-bold text-primary-900 mb-2 lg:mb-3">
                  {awardsHeading(t.settings.awards)}
                </h2>
                <TournamentAwards awards={t.settings.awards} format={t.settings.format} leaders={leaders} over={over} teamName={(id) => teamOf(id)?.name ?? null} onManage={organiser ? () => setOpen({ kind: "awards" }) : undefined} />
              </div>
            )}
            {res.total > 0 && <TournamentSummary name={t.name} url={url} summary={summary.summary} failed={summary.failed} over={over} started={started} />}
          </section>

          {hasPlayoffs && (
            <section aria-labelledby="t-playoffs" className={shown("playoffs")}>
              <h2 id="t-playoffs" className="hidden lg:block text-[20px] font-bold text-primary-900 mb-3">
                Playoffs
              </h2>
              <Bracket res={res} playoffs={t.settings.playoffs} potmOf={potmOf} teamOf={teamOf} titleOf={titleOf} cardTitle={cardTitle} leagueDone={res.leagueDone} organiser={organiser} scorer={can.score} onResult={(r) => setOpen({ kind: "result", r })} onScore={scoreLive} onToss={tossFirst} onEdit={(r) => setOpen({ kind: "fixture", r })} onMore={moreFor} />
            </section>
          )}

          {organiser && (
            <section aria-labelledby="t-manage" className={shown("manage")}>
              <h2 id="t-manage" className="text-[20px] font-bold text-primary-900 mb-3 hidden lg:block">
                Manage
              </h2>
              <div className="rounded-2xl border border-primary-200 bg-white divide-y divide-primary-100 overflow-hidden">
                <ManageRow icon={<Share2 className="w-5 h-5" />} title="Share the link" sub={url.replace(/^https?:\/\/(www\.)?/, "")} onClick={() => setOpen({ kind: "share" })} />
                <ManageRow icon={<Plus className="w-5 h-5" />} title="Add a match" sub="Any two teams" onClick={() => setOpen({ kind: "fixture", r: null })} />
                {/* The league's fixtures made from matches per team, for a tournament already running (lib/tournament/autoFixtures.ts). */}
                {autoFits(t) && <ManageRow icon={<ListPlus className="w-5 h-5" />} title={AUTO_COPY.row} sub={AUTO_COPY.rowSub} onClick={() => setOpen({ kind: "auto" })} />}
                <ManageRow icon={<Settings2 className="w-5 h-5" />} title="Settings" sub="Name, overs, points, venue and dates" onClick={() => setOpen({ kind: "settings" })} />
                <ManageRow icon={<ImagePlus className="w-5 h-5" />} title={LOGO_COPY.row} sub={LOGO_COPY.rowSub(logo > 0)} onClick={() => setOpen({ kind: "logo" })} />
                <ManageRow icon={<Award className="w-5 h-5" />} title="Awards" sub={t.settings.awards ? "Which ones, their names, and the winners" : "MVP, best batter, your own awards and more"} onClick={() => setOpen({ kind: "awards" })} />
                {/* Managers and scorers: the organiser's own to choose (lib/tournament/helpers.ts). */}
                {can.host && <ManageRow icon={<Users className="w-5 h-5" />} title={HELPER_COPY.row} sub={HELPER_COPY.rowSubUnknown} onClick={() => setOpen({ kind: "helpers" })} />}
                {/* The matches already played, counted on the stats of the players the auction links to a profile: the organiser's tap, and only where there is an auction to go by. */}
                {can.host && auction && res.played > 0 && <ManageRow icon={<BarChart3 className="w-5 h-5" />} title={STATS_COUNT_COPY.row} sub={counting ? STATS_COUNT_COPY.busy : (statsNote ?? STATS_COUNT_COPY.rowSub)} onClick={countMatches} />}
                {/* A player auction for this tournament (/auction): the one already held, or a new one that knows this tournament. */}
                <ManageRow
                  icon={<Gavel className="w-5 h-5" />}
                  title="Player auction"
                  sub={auction ? "Open the auction held for this tournament" : "Pick the teams by auction: purses, bids and a big screen"}
                  onClick={() => router.push(auction ? `/auction/${auction.code}` : `/auction/new?tournament=${code}`)}
                />
                {t.teams.map((team) => (
                  <ManageRow key={team.id} icon={<TeamMark team={team} size="sm" />} title={team.name} sub={[ownerOf(t.settings, team.id) ? ownerLine(ownerOf(t.settings, team.id)!) : null, squadOf(t.settings, team.id).length ? SQUAD_COPY.count(squadOf(t.settings, team.id).length) : null].filter(Boolean).join(" · ") || SQUAD_COPY.rowNone} onClick={() => setOpen({ kind: "team", team })} />
                ))}
                {can.host && (
                  <ManageRow
                    icon={<Trash2 className="w-5 h-5" />}
                    tone="danger"
                    title="Take the tournament down"
                    sub="Its link stops showing it"
                    onClick={() => {
                      if (!window.confirm(`Take ${t.name} down? Everyone with the link sees it was taken down. This can't be undone.`)) return;
                      void send({ op: "remove" }).then((e) => e && setNote(e));
                    }}
                  />
                )}
              </div>
              <div className="mt-3 rounded-2xl bg-primary-50 px-4 py-3 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-accent-600 shrink-0 mt-0.5" aria-hidden />
                {!can.host ? (
                  <p className="text-[13px] text-primary-700">The organiser added you as a manager. Sign in on another phone and open it from the Me tab to manage it there too.</p>
                ) : user ? (
                  <p className="text-[13px] text-primary-700">Kept with your account. Sign in on another phone and open it from the Me tab to manage it there too.</p>
                ) : (
                  <p className="text-[13px] text-primary-700">
                    Only this phone can manage it.{" "}
                    <Link href={`/login?next=${encodeURIComponent(`/tournament/${code}`)}`} className="font-semibold text-accent-700 underline">
                      Sign in
                    </Link>{" "}
                    to keep it with your account and manage it from any phone.
                  </p>
                )}
              </div>
              {can.host && <HostLine note={hostNote(data.host, user ? { username: user.username, taggable: user.taggable } : null)} named={!!data.host} />}
            </section>
          )}
        </div>

        <section aria-labelledby="t-matches" className={`min-w-0 ${shown("matches")}`}>
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 id="t-matches" className="hidden lg:block text-[20px] font-bold text-primary-900">
              Matches
            </h2>
            {organiser && (
              <button type="button" onClick={() => setOpen({ kind: "fixture", r: null })} className="ml-auto inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800 hover:border-accent-500">
                <Plus className="w-4 h-4" aria-hidden /> Add a match
              </button>
            )}
            {/* The matches as a picture to share or save, for anyone on the page (lib/tournament/fixturesImage.ts). */}
            {res.fixtures.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  trackTool("tool_cta_clicked", TOOL, { href: "fixtures", how: "open" });
                  setOpen({ kind: "fixtures" });
                }}
                className={`${organiser ? "" : "ml-auto "}inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800 hover:border-accent-500`}
              >
                <Share2 className="w-4 h-4" aria-hidden /> {FIXTURES_COPY.open}
              </button>
            )}
          </div>
          <div className="space-y-5">
            {groups.map((g) => (
              // On a wide screen the playoffs have their own column beside the table: not listed twice.
              <div key={g.key} className={g.key.startsWith("p:") ? "lg:hidden" : undefined}>
                {/* One list of league matches under the Matches tab needs no heading of its own. */}
                {(groups.length > 1 || g.key !== "r:all") && <h3 className="text-[13px] font-bold uppercase tracking-wide text-primary-500 mb-2">{g.title}</h3>}
                <div className="space-y-2">
                  {g.items.map((r) => (
                    <FixtureCard key={r.fixture.id} r={r} title={cardTitle(r)} potm={potmOf(r)} teamOf={teamOf} organiser={organiser} scorer={can.score} onResult={() => setOpen({ kind: "result", r })} onEdit={() => setOpen({ kind: "fixture", r })} onScore={() => scoreLive(r, titleOf(r))} onToss={() => tossFirst(r, titleOf(r))} onMore={() => moreFor(r)} />
                  ))}
                </div>
              </div>
            ))}
            {groups.length === 0 && <p className="text-[14px] text-primary-500">No matches yet.</p>}
          </div>
        </section>
      </div>

      <TeamOwners t={t} className={shown("table")} />

      <TournamentSquads auction={auction} ownerPlays={auctionPlays} className={shown("table")} />
      {/* The players the organiser typed for each team, until a player auction has sold some (its squads then show above). */}
      {!(auction && auctionSquads(auction).length > 0) && <TeamSquads t={t} className={shown("table")} />}

      <TournamentActivity code={code} data={data} res={res} now={now} className={shown("activity")} />

      {/* The questions people ask about a tournament's page, answered for this one (lib/tournament/faq.ts); Ask below says the same. */}
      <TournamentFaq input={{ series: t.settings.format === "bilateral", points: t.settings.points, qualify: res.qualify, awards: !!t.settings.awards, once: t.settings.awards?.once === true }} />

      {/* Ask TapTurf about this tournament: under the table and the matches, clear of the masthead and the tabs. */}
      <TournamentAsk code={code} res={res} format={t.settings.format} />

      <Ctas venue={t.settings.venue ? { id: t.settings.venue.id, slug: t.settings.venue.slug, name: t.settings.venue.name } : null} code={code} />

      {/* Someone the organiser added as a manager or a scorer, on a phone that has no access yet: one tap asks for it. */}
      {known && !secret && (
        <p className="mt-3 text-center text-[13px] text-primary-400" data-nosnippet data-helper-ask="">
          {HELPER_COPY.ask}{" "}
          {user ? (
            <button type="button" onClick={() => getAccess(user.id)} className="inline-block py-2 font-semibold text-primary-600 underline">
              {HELPER_COPY.askLink}
            </button>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(`/tournament/${code}?manage=1`)}`} prefetch={false} className="inline-block py-2 font-semibold text-primary-600 underline">
              {HELPER_COPY.askSignIn}
            </Link>
          )}
        </p>
      )}

      {open?.kind === "share" && <ShareSheet name={t.name} url={url} tool={TOOL} onClose={() => setOpen(null)} />}
      {open?.kind === "fixtures" && <FixturesImageSheet t={t} fixtures={res.fixtures} tool={TOOL} onClose={() => setOpen(null)} />}
      {open?.kind === "certificate" && (
        <CertificateSheet
          code={code}
          name={t.name}
          teams={t.teams.map((x) => ({ id: x.id, name: x.name, champion: champion?.id === x.id }))}
          format={formatLabel(t.settings)}
          venue={t.settings.venue?.name ?? null}
          when={certWhen(t.settings.starts, t.settings.ends, when, t.updatedAt)}
          organiser={data.host?.name ?? null}
          tool={TOOL}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === "match" &&
        (() => {
          // Looked up again on every render, so the sheet follows the match as it is moved or linked.
          const r = res.fixtures.find((x) => x.fixture.id === open.id);
          if (!r) return null;
          return (
            <MatchActionsSheet
              r={r}
              title={cardTitle(r)}
              code={code}
              shown={shownList}
              order={order}
              canOrder={organiser}
              titleOf={titleOf}
              send={send}
              onScore={(x) => scoreLive(x, titleOf(x))}
              onToss={(x) => tossFirst(x, titleOf(x))}
              onResult={(x) => setOpen({ kind: "result", r: x })}
              onEdit={(x) => setOpen({ kind: "fixture", r: x })}
              onClose={() => setOpen(null)}
            />
          );
        })()}
      {open?.kind === "result" && <ResultSheet t={t} r={open.r} title={titleOf(open.r)} send={send} onClose={() => setOpen(null)} />}
      {open?.kind === "fixture" && <FixtureSheet t={t} r={open.r} order={order} title={open.r ? titleOf(open.r) : "match"} send={send} onClose={() => setOpen(null)} />}
      {open?.kind === "auto" && <AutoFixturesSheet t={t} send={send} onClose={() => setOpen(null)} />}
      {open?.kind === "helpers" && secret && <HelpersSheet code={code} secret={secret} onClose={() => setOpen(null)} />}
      {open?.kind === "settings" && <SettingsSheet t={t} send={send} onClose={() => setOpen(null)} />}
      {open?.kind === "awards" && <AwardsSheet t={t} leaders={leaders} send={send} onClose={() => setOpen(null)} />}
      {open?.kind === "logo" && (
        <Sheet title={LOGO_COPY.title} subtitle={LOGO_COPY.subtitle("tournament")} onClose={() => setOpen(null)}>
          <div className="px-4 pt-3 pb-2">
            <LogoPicker kind="tournament" code={code} name={t.name} v={logo} secret={secret} onChange={setLogo} />
          </div>
        </Sheet>
      )}
      {open?.kind === "team" && <TeamSheet t={t} team={open.team} send={send} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** The points table: P W L T NR Pts NRR, the places that go through marked. T and NR fold away on the narrowest phones. */
function PointsTable({ res, teams, playoffs }: { res: Resolution; teams: Team[]; playoffs: Playoffs }) {
  const byId = new Map(teams.map((x) => [x.id, x]));
  const thin = "hidden min-[360px]:table-cell";
  // Before the first result every team is level: listed as entered, and nobody is marked as going through yet.
  const started = res.table.some((s) => s.played > 0);
  const rows = started ? res.table : [...res.table].sort((a, b) => a.id - b.id);
  const qualify = started ? res.qualify : 0;
  return (
    <div className="rounded-2xl border border-primary-200 bg-white overflow-hidden">
      <div className="overflow-x-auto scrollbar-hide">
        <table className="min-w-full text-[13px] sm:text-[14px]">
          <thead>
            <tr className="text-left text-[12px] text-primary-500 border-b border-primary-200 bg-primary-50">
              <th className="sticky left-0 bg-primary-50 pl-3 pr-2 py-2 font-semibold">Team</th>
              {["P", "W", "L", "T", "NR", "Pts", "NRR"].map((h) => (
                <th key={h} className={`px-1.5 sm:px-2 py-2 font-semibold text-right ${h === "Pts" ? "text-primary-900" : ""} ${h === "T" || h === "NR" ? thin : ""} ${h === "NRR" ? "pr-3" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => {
              const q = i < qualify;
              return (
                <tr key={s.id} className={`border-b border-primary-100 last:border-0 ${q ? "bg-accent-50/40" : ""}`}>
                  <td className={`sticky left-0 pl-3 pr-2 py-2.5 ${q ? "bg-[#f6fdf8] shadow-[inset_3px_0_0_var(--color-accent-500)]" : "bg-white"}`}>
                    <span className="flex items-center gap-2 max-w-[150px] sm:max-w-[220px]">
                      <span className="w-4 text-right text-[12px] font-bold text-primary-400 tabular-nums shrink-0">{i + 1}</span>
                      <TeamMark team={byId.get(s.id) ?? null} size="sm" />
                      <span className="truncate font-semibold text-primary-900">{s.team}</span>
                    </span>
                  </td>
                  <td className="px-1.5 sm:px-2 py-2.5 text-right tabular-nums">{s.played}</td>
                  <td className="px-1.5 sm:px-2 py-2.5 text-right tabular-nums">{s.won}</td>
                  <td className="px-1.5 sm:px-2 py-2.5 text-right tabular-nums">{s.lost}</td>
                  <td className={`px-1.5 sm:px-2 py-2.5 text-right tabular-nums ${thin}`}>{s.tied}</td>
                  <td className={`px-1.5 sm:px-2 py-2.5 text-right tabular-nums ${thin}`}>{s.nr}</td>
                  <td className="px-1.5 sm:px-2 py-2.5 text-right tabular-nums font-bold text-primary-900">{s.points}</td>
                  <td className={`pl-1.5 pr-3 py-2.5 text-right tabular-nums ${s.nrr != null && s.nrr < 0 ? "text-red-600" : "text-accent-700"}`}>{formatNrr(s.nrr)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {res.qualify > 0 && (
        <p className="px-3 py-2 border-t border-primary-100 text-[12px] text-primary-500 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-sm bg-accent-500" aria-hidden /> Top {res.qualify} go to the {qualifyWord(playoffs, res.qualify)}
        </p>
      )}
    </div>
  );
}

function SeriesCard({ res, teams }: { res: Resolution; teams: Team[] }) {
  const s = res.series!;
  return (
    <div className="rounded-2xl bg-white border border-primary-200 p-4 text-center">
      <p className="text-[12px] font-bold uppercase tracking-wide text-primary-500">Series</p>
      <div className="mt-2 flex items-center justify-center gap-4">
        <span className="flex flex-col items-center gap-1 min-w-0 flex-1">
          <TeamMark team={teams[0] ?? null} />
          <span className="text-[14px] font-semibold text-primary-900 truncate max-w-full">{teams[0]?.name}</span>
        </span>
        <span className="font-display text-[40px] leading-none tabular-nums text-primary-900">
          {s.a}
          <span className="text-primary-300 mx-1">-</span>
          {s.b}
        </span>
        <span className="flex flex-col items-center gap-1 min-w-0 flex-1">
          <TeamMark team={teams[1] ?? null} />
          <span className="text-[14px] font-semibold text-primary-900 truncate max-w-full">{teams[1]?.name}</span>
        </span>
      </div>
      <p className="mt-2 text-[13px] text-primary-500">
        {res.leagueDone
          ? s.leader
            ? `${s.leader} won the series`
            : "Series drawn"
          : s.leader
            ? `${s.leader} lead${s.leader.endsWith("s") ? "" : "s"}`
            : res.played
              ? "All square"
              : "No matches yet"}
        {s.tied || s.nr ? ` · ${[s.tied ? `${s.tied} tied` : "", s.nr ? `${s.nr} no result` : ""].filter(Boolean).join(", ")}` : ""}
      </p>
      {res.table.length === 2 && <p className="mt-1 text-[12px] text-primary-400">NRR: {res.table.map((x) => `${x.team} ${formatNrr(x.nrr)}`).join(" · ")}</p>}
    </div>
  );
}

/** Each team's owner, and whether the owner also plays (lib/tournament/owners.ts): shown to everyone, only when one is named. */
function TeamOwners({ t, className = "" }: { t: Tournament; className?: string }) {
  const rows = t.teams.map((team) => ({ team, owner: ownerOf(t.settings, team.id) })).filter((x) => x.owner !== null);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="t-owners" data-team-owners="" className={`mx-auto mt-6 max-w-5xl px-4 ${className}`}>
      <h2 id="t-owners" className="mb-2 text-[17px] font-bold text-primary-900">
        {OWNER_COPY.title}
      </h2>
      <ul className="divide-y divide-primary-100 overflow-hidden rounded-2xl border border-primary-200 bg-white">
        {rows.map(({ team, owner }) => (
          <li key={team.id} className="flex items-center gap-3 px-4 py-2.5">
            <TeamMark team={team} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-primary-900">{team.name}</span>
              <span className="block truncate text-[13px] text-primary-500">
                {owner!.name}
                {owner!.u && (
                  <>
                    {" · "}
                    <Link href={`/u/${owner!.u}`} prefetch={false} className="font-semibold text-accent-700 underline-offset-2 hover:underline">
                      @{owner!.u}
                    </Link>
                  </>
                )}
              </span>
            </span>
            {owner!.plays && <span className="shrink-0 rounded-full bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-800">{OWNER_COPY.plays}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FixtureCard({ r, title, potm = null, teamOf, organiser, scorer, onResult, onEdit, onScore, onToss, onMore }: { r: Resolved; title: string; potm?: string | null; teamOf: (id: number | null) => Team | null; organiser: boolean; scorer: boolean; onResult: () => void; onEdit: () => void; onScore: () => void; onToss: () => void; /** Everything else a scorer does with the match (components/tournament/MatchActions.tsx). */ onMore: () => void }) {
  const f = r.fixture;
  const when = [f.day ? dayLabel(f.day) : null, f.time ? timeLabel(f.time) : null].filter(Boolean).join(", ");
  const live = r.state === "live" && r.live && !r.live.closed;
  const stalled = r.state === "live" && r.live?.closed;
  const playable = r.home !== null && r.away !== null;
  // Scoring and results are the scorer's too; the pencil (a match's teams, day and time) is the organiser's and a manager's.
  const canScore = scorer && playable && !f.result && (r.state === "scheduled" || stalled || r.live?.status === "off");
  // The fixture's live scorecard is there to open: being scored, stopped part of the way, or finished with the result it gave.
  const hasCard = !!f.live && (live || stalled || (r.state === "done" && r.source === "live"));
  return (
    <article className={`rounded-2xl border bg-white p-3.5 ${live ? "border-red-600/70" : "border-primary-200"}`}>
      <div className="flex items-center gap-2 text-[12px] text-primary-500">
        <span className="font-semibold text-primary-700">{title}</span>
        {when && <span className="truncate">· {when}</span>}
        <span className="ml-auto shrink-0">
          {live ? <LivePill /> : r.state === "done" ? <span className="font-semibold text-accent-700">Result</span> : stalled ? <span className="font-semibold text-amber-700">Paused</span> : null}
        </span>
      </div>
      <div className="mt-2 space-y-1.5">
        {(["a", "b"] as const).map((side) => {
          const id = side === "a" ? r.home : r.away;
          const team = teamOf(id);
          const s = scoreOf(r, side);
          const won = r.state === "done" && ((side === "a" && r.outcome === "a") || (side === "b" && r.outcome === "b"));
          return (
            <div key={side} className="flex items-center gap-2.5 min-h-[32px]">
              <TeamMark team={team} size="sm" />
              <span className={`min-w-0 flex-1 truncate text-[15px] ${won ? "font-bold text-primary-900" : team ? "text-primary-800" : "text-primary-400 italic"}`}>
                {r.seeds && team && <span className="mr-1.5 text-[11px] not-italic font-bold text-primary-400">{r.seeds[side === "a" ? 0 : 1]}</span>}
                {team ? team.name : side === "a" ? r.homeLabel : r.awayLabel}
              </span>
              {s && (
                <span className={`tabular-nums text-[15px] ${won ? "font-bold text-primary-900" : "text-primary-700"}`}>
                  {s.score} <span className="text-[12px] text-primary-400">({s.overs})</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {r.state === "done" && r.text && <p className="mt-2 text-[13px] font-semibold text-accent-700">{r.text}</p>}
      {potm && (
        <p className="mt-1 text-[13px] text-primary-600" data-nosnippet>
          <span className="font-semibold text-primary-800">Player of the match:</span> {potm}
        </p>
      )}
      {live && r.live?.headline && r.live.a && r.live.b && <p className="mt-2 text-[13px] text-primary-600 line-clamp-2">{r.live.headline}</p>}
      {stalled && <p className="mt-2 text-[13px] text-amber-800">The live scorecard stopped updating.</p>}
      {hasCard || (scorer && playable) ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {hasCard && (
            <Link href={`/live/${f.live}`} className={`inline-flex items-center gap-1 h-9 px-3 rounded-full text-[13px] font-bold ${live ? "bg-red-600 text-white" : "bg-primary-100 text-primary-800"}`}>
              {live ? "Watch live" : stalled ? "Scorecard so far" : "Scorecard"} <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </Link>
          )}
          {canScore && (
            <button type="button" onClick={onScore} className="press-tight inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-accent-500 text-white text-[13px] font-bold hover:bg-accent-600">
              <Radio className="w-4 h-4" aria-hidden /> Score live
            </button>
          )}
          {/* Before a match that has not started: the toss, which then opens this match in the scorer (lib/tools/tossMatch.ts). */}
          {canScore && r.state === "scheduled" && (
            <button type="button" onClick={onToss} className="press-tight inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800 hover:border-accent-400">
              <Coins className="w-4 h-4" aria-hidden /> Toss
            </button>
          )}
          {scorer && live && (
            <Link href="/tools/cricket-live-scorer" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800">
              Open the scorer
            </Link>
          )}
          {scorer && playable && (
            <button type="button" onClick={onResult} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800 hover:border-accent-500">
              {f.result ? "Edit result" : r.state === "done" ? "Correct result" : "Enter result"}
            </button>
          )}
          {/* Start again, use a scorecard already started, take one off, exchange places: one sheet. */}
          {scorer && playable && (
            <button type="button" onClick={onMore} aria-label={SCORING_COPY.moreFor(title)} data-match-more="" className="ml-auto inline-flex items-center justify-center w-9 h-9 rounded-full text-primary-600 hover:bg-primary-100">
              <MoreHorizontal className="w-5 h-5" aria-hidden />
            </button>
          )}
          {organiser && (
            <button type="button" onClick={onEdit} aria-label={`Edit ${title}`} className={`${scorer && playable ? "" : "ml-auto "}inline-flex items-center justify-center w-9 h-9 rounded-full text-primary-500 hover:bg-primary-100`}>
              <Pencil className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : organiser ? (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={onEdit} aria-label={`Edit ${title}`} className="inline-flex items-center justify-center w-9 h-9 rounded-full text-primary-500 hover:bg-primary-100">
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ) : null}
    </article>
  );
}

/**
 * The playoffs: semi-finals then the final, each place named until the
 * table or the semis fill it. The IPL's way reads top to bottom:
 * Qualifier 1 and the Eliminator, then Qualifier 2 and the final.
 */
function Bracket({
  res,
  playoffs,
  potmOf,
  teamOf,
  titleOf,
  cardTitle,
  leagueDone,
  organiser,
  scorer,
  onResult,
  onScore,
  onToss,
  onEdit,
  onMore,
}: {
  res: Resolution;
  playoffs: Playoffs;
  potmOf: (r: Resolved) => string | null;
  teamOf: (id: number | null) => Team | null;
  titleOf: (r: Resolved) => string;
  /** The name on the card: the title, with the match's own overs when it has them. */
  cardTitle: (r: Resolved) => string;
  leagueDone: boolean;
  organiser: boolean;
  /** This phone may score a match and enter its result (the organiser, a manager or a scorer). */
  scorer: boolean;
  onResult: (r: Resolved) => void;
  onScore: (r: Resolved, title: string) => void;
  onToss: (r: Resolved, title: string) => void;
  onEdit: (r: Resolved) => void;
  onMore: (r: Resolved) => void;
}) {
  const ipl = playoffs === "ipl";
  const semiStage = res.fixtures.filter((r) => r.fixture.stage === "semi");
  // The IPL's Qualifier 2 (a playoff with no slot) is played after the other two, and sits with the final it feeds.
  const semis = ipl ? semiStage.filter((r) => r.fixture.slot) : semiStage;
  const finals = [...(ipl ? semiStage.filter((r) => !r.fixture.slot) : []), ...res.fixtures.filter((r) => r.fixture.stage === "final")];
  const champion = res.champion && "id" in res.champion ? teamOf(res.champion.id) : null;
  const card = (r: Resolved) => <FixtureCard key={r.fixture.id} r={r} title={cardTitle(r)} potm={potmOf(r)} teamOf={teamOf} organiser={organiser} scorer={scorer} onResult={() => onResult(r)} onEdit={() => onEdit(r)} onScore={() => onScore(r, titleOf(r))} onToss={() => onToss(r, titleOf(r))} onMore={() => onMore(r)} />;
  return (
    <div className="space-y-3">
      {!leagueDone && <p className="text-[13px] text-primary-500">The places fill in from the table once every league match has a result.</p>}
      {ipl && <p className="text-[13px] text-primary-500">Qualifier 1&apos;s winner goes straight to the final. Its loser plays the Eliminator&apos;s winner in Qualifier 2 for the other place.</p>}
      <div className={semis.length ? "sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-3 space-y-3 sm:space-y-0" : ""}>
        {semis.length > 0 && <div className="space-y-2">{semis.map(card)}</div>}
        {semis.length > 0 && (
          <div className="hidden sm:flex flex-col items-center text-primary-300" aria-hidden>
            <span className="w-6 border-t-2 border-primary-200" />
          </div>
        )}
        <div className="space-y-2">
          {finals.map(card)}
          <div className={`rounded-2xl p-3.5 flex items-center gap-3 ${champion || res.champion ? "bg-amber-300 text-amber-950" : "bg-primary-50 text-primary-500 border border-dashed border-primary-300"}`}>
            <Crown className="w-6 h-6 shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block text-[12px] font-bold uppercase tracking-wide">Champions</span>
              <span className="block text-[16px] font-bold truncate">{champion ? champion.name : res.champion ? "Title shared" : "To be decided"}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * One quiet line at the foot of the page: start a tournament of your own,
 * the venue (or a turf to play at), and the way to report this one. It
 * was a card with two big buttons until the site owner found it
 * distracting on a page people open to follow a tournament (3 Dec 2026:
 * "make this smaller in one line only").
 */
function Ctas({ venue, code }: { venue: { id: string; slug: string | null; name: string } | null; code?: string }) {
  return (
    <nav aria-label="More on TapTurf" className="mt-8 flex flex-wrap items-center justify-center gap-x-1 text-[13px] text-primary-400">
      <FootLink href="/tournament/new">Start your own tournament</FootLink>
      <span aria-hidden>·</span>
      <FootLink href={venue ? turfPath(venue) : "/sport/box-cricket"}>{venue ? "See the venue" : "Find a turf"}</FootLink>
      {code && (
        <>
          <span aria-hidden>·</span>
          <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Report tournament ${code}`)}`} aria-label="Report this tournament" className={FOOT_LINK}>
            Report
          </a>
        </>
      )}
    </nav>
  );
}

const FOOT_LINK = "inline-flex items-center min-h-11 px-1.5 text-primary-600 underline underline-offset-2 hover:text-primary-900";

function FootLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} onClick={() => trackTool("tool_cta_clicked", TOOL, { href })} className={FOOT_LINK}>
      {children}
    </Link>
  );
}

