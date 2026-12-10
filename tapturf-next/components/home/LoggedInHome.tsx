"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Target, Plus, Search, Zap, Gamepad2, LogOut, Compass, Wrench } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { quietToken } from "@/lib/account/client";
import {
  getAvailableGames,
  getGameLines,
  getMyRequests,
  getPendingRequestsFor,
  getUserGames,
  getUserJoinedGames,
} from "@/lib/queries/games";
import { guessCityFromAddress } from "@/lib/city";
import type { CityLineProps } from "@/lib/cityLine";
import type { HomeScope } from "@/lib/home/select";
import { CityLine } from "@/components/city/CityLine";
import { UserAvatar } from "@/components/account/UserAvatar";
import { AssignedUsernameCard } from "@/components/account/AssignedUsernameCard";
import { askUsernameEdit } from "@/components/account/useAssignedUsername";
import { StreakNudge } from "@/components/profile/StreakNudge";
import { StatsGlance } from "@/components/profile/StatsGlance";
import { usePlayed } from "@/components/profile/usePlayed";
import { useMyStats } from "@/components/profile/useMyStats";
import { PlayersBar } from "@/components/game/PlayersBar";
import { joinedOnTapTurf, speedOf } from "@/lib/games/progress";
import {
  filterNonExpiredGames,
  sortGamesByDateTime,
  formatDate,
  formatTimeSlot,
  gameCity,
  getGameStatus,
} from "@/lib/utils/game";
import type { Game } from "@/types/game";
import { gamePath } from "@/lib/utils/gamePath";
import { useMeHome } from "@/components/me/useMeHome";
import { NEXT_NONE, nextItems, type NextGame, type NextRequests } from "@/lib/me/home";
import { NextForYou } from "@/components/home/me/NextForYou";
import { ContactedTurfs } from "@/components/home/me/ContactedTurfs";

/**
 * The signed-in home. Made over on 6 Dec 2026 (the site owner: "show
 * whatever is happening for the person next ... which Turf the person has
 * contacted as well"), and made plain on 10 Dec 2026 ("make the Me Section
 * and Home section for users little cleaner ... Make it ultra simple to
 * see stats ... rn our tournament is ended but i still see it"). Top to
 * bottom, each thing once: a short greeting; "Next for you", one list of
 * everything live or still to come for them (their games, a match being
 * scored, an auction, a tournament with matches left, join requests:
 * lib/me/home.ts nextItems; never anything that is over), three rows and
 * "Show more"; their numbers at a glance (components/profile/StatsGlance.tsx,
 * the same card the Me tab leads with); the weekly streak's nudge; four
 * quick actions; the turfs they contacted; open games nearby. Their own
 * games are in the one list, not in a section of their own. A brand-new
 * account with no history gets "Start exploring" instead of a wall of zeros.
 */
export function LoggedInHome({ scope, line }: { scope: HomeScope; line: CityLineProps }) {
  const { user, logout, signedInWith } = useAuth();
  const router = useRouter();
  // The city this page was rendered for (server props): no pref listener,
  // a city change re-renders the page with new props.
  const city = scope.kind === "city" ? { id: scope.id, label: scope.label } : null;
  const scopeId = city?.id ?? null;
  const [upcoming, setUpcoming] = useState<Game[]>([]);
  const [everPlayed, setEverPlayed] = useState(false);
  const [tonight, setTonight] = useState<Game[]>([]);
  // Join requests waiting: on them as a host, and ones they sent. They arrive after the page (a read of their own).
  const [requests, setRequests] = useState<NextRequests>({ incoming: 0, sent: 0 });
  const [loading, setLoading] = useState(true);
  // Played games only (the passport's counts) and their cricket: what the stats card shows, shared with the Me tab.
  const played = usePlayed();
  const { career } = useMyStats();
  // Their auctions, the turfs they contacted, live matches and tournaments (GET /api/me/home), shared with the Me tab.
  const me = useMeHome();
  // Read once per mount (this page is drawn in the browser only, once the sign-in is known).
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    // Read quietly: the home never signs anyone out.
    const token = quietToken(signedInWith);
    (async () => {
      const [hosted, joined, reqs, allOpen] = await Promise.all([
        getUserGames(user.id),
        getUserJoinedGames(user.id),
        getMyRequests(token),
        getAvailableGames({}),
      ]);
      if (cancelled) return;

      const mine = [...(hosted.data ?? []), ...(joined.data ?? [])];
      const seen = new Set<string>();
      const upcomingMine = sortGamesByDateTime(
        filterNonExpiredGames(mine).filter((g) => {
          if (seen.has(g.id)) return false;
          seen.add(g.id);
          // A game called off is not coming up.
          return g.status !== "cancelled";
        })
      );

      const active = sortGamesByDateTime(filterNonExpiredGames(allOpen.data ?? []));
      // City filter — falls back to guessing from turf.address for
      // games whose turf hasn't been backfilled yet.
      const inCity = (g: Game) => {
        if (!scopeId) return true;
        // A venue its host typed (no turf) is in its own city.
        const c = g.turfs ? ((g.turfs as { city?: string }).city ?? guessCityFromAddress(g.turfs.address)) : gameCity(g);
        return c === scopeId;
      };
      const notMine = active.filter((g) => !seen.has(g.id) && inCity(g)).slice(0, 3);

      setUpcoming(upcomingMine);
      setEverPlayed(mine.length > 0);
      setTonight(notMine);
      setLoading(false);

      // Who waits: players on the games they host that are not over, and their own requests no host has
      // answered, for games that are still to come (a request for a game that is over or gone waits on nobody).
      const hosting = (hosted.data ?? []).filter((g) => getGameStatus(g) !== "expired" && g.status !== "cancelled").map((g) => g.id);
      const asked = [...new Set((reqs.data ?? []).filter((r) => r.status === "pending").map((r) => r.game_id))];
      try {
        const [inc, lines] = await Promise.all([getPendingRequestsFor(token, hosting), asked.length > 0 ? getGameLines(asked) : Promise.resolve({ data: [], error: null })]);
        if (cancelled) return;
        const open = new Set((lines.data ?? []).filter((g) => getGameStatus(g) !== "expired").map((g) => g.id));
        setRequests({ incoming: inc.data.length, sent: (reqs.data ?? []).filter((r) => r.status === "pending" && open.has(r.game_id)).length });
      } catch {
        // Not read: nothing is said about requests.
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, scopeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Their games still to play, in the words "Next for you" needs.
  const nextGames = useMemo<NextGame[]>(
    () =>
      upcoming.map((g) => {
        const kickoff = new Date(`${g.date}T${g.start_time}`);
        const place = (g.turfs?.address || g.venue_address || "").split(",")[0].trim();
        return {
          href: gamePath(g),
          title: `${g.sport} · ${g.turfs?.name || g.venue_name || g.title}`,
          line: [formatKickoff(kickoff), formatTime(kickoff), place].filter(Boolean).join(" · "),
          kickoff: kickoff.getTime(),
        };
      }),
    [upcoming],
  );
  const home = me?.home ?? null;
  const next = useMemo(() => nextItems(home, nextGames, now, requests), [home, nextGames, now, requests]);

  if (!user) return null;

  const firstName = user.name?.split(" ")[0] || "there";
  const today = new Date(now);
  const dayLabel = today.toLocaleDateString("en-IN", { weekday: "long" });
  const dateLabel = today.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  // Both reads are in (the second answers null when it can't be read, never hangs the page).
  const ready = !loading && me !== null;
  const contacted = home?.contacted ?? [];
  const hasActivity =
    ready && (
      everPlayed ||
      (played?.games ?? 0) > 0 ||
      (played?.medals.length ?? 0) > 0 ||
      career !== null ||
      next.length > 0 ||
      contacted.length > 0
    );

  return (
    <div
      className="min-h-0 bg-white pb-8"
      style={{ background: "linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 40%)" }}
    >
      {/* Same gutter and left edge as every shared section below. */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-8">
        <div className="max-w-3xl">
        {/* ─── Greeting ─────────────────────────────────────── */}
        <header className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-primary-500">{`${dayLabel} · ${dateLabel}${city ? ` · ${city.label}` : ""}`}</p>
            <h1 className="mt-0.5 font-display text-[30px] font-bold leading-tight tracking-tight text-primary-900 sm:text-4xl">
              Hey <span className="text-accent-700 [overflow-wrap:anywhere]">{firstName}</span>
            </h1>
          </div>
          <Link href="/dashboard" aria-label="Open Me" className="shrink-0 rounded-full ring-2 ring-accent-500/30 transition-shadow hover:ring-accent-500/60 focus-neon">
            <UserAvatar src={user.profile_image_url} name={user.name} size={48} />
          </Link>
        </header>
        <div className="mb-5">
          <CityLine {...line} />
        </div>

        {/* ─── "Your username is @asha_rao": Keep it or Change ─── */}
        {/* The same card as the Me tab's, here because home is the page people land on after signing in
            (the site owner, 29 Nov 2026: recent accounts had a username waiting and none had kept it).
            Shown to its person only, nothing drawn once they have chosen; Not now hides it here and on Me. */}
        <AssignedUsernameCard
          className="mb-6"
          onChange={() => {
            // The Profile section, with the cursor in its username box.
            askUsernameEdit();
            router.push("/dashboard?tab=profile");
          }}
        />

        {/* ─── Loading skeleton ─────────────────────────────── */}
        {!ready ? (
          <>
            <div className="h-40 rounded-2xl bg-primary-100 animate-pulse mb-4" />
            <div className="h-24 rounded-2xl bg-primary-100 animate-pulse mb-4" />
          </>
        ) : hasActivity ? (
          <>
            {/* ─── Next for you: what is live and what is coming, never what is over ─── */}
            {next.length > 0 ? (
              <NextForYou items={next} more={{ href: "/dashboard", label: "All in Me" }} />
            ) : (
              <NothingNext />
            )}

            {/* ─── Their numbers at a glance: the Me tab's own card ─── */}
            <StatsGlance className="mb-4" play={{ href: "/dashboard?tab=passport" }} cricket={{ href: "/dashboard?tab=matches#stats" }} />

            {/* ─── The weekly streak, only when it needs a game this week (the number itself is on the card above) ─── */}
            <StreakNudge className="mb-4" atRisk />

            {/* ─── Quick actions ────────────────────────────── */}
            <div className="grid grid-cols-4 gap-2 sm:gap-3 mb-8">
              <QuickAction href="/game/create" icon={<Plus className="w-5 h-5" strokeWidth={2.75} />} label="Host" primary />
              <QuickAction href="/games" icon={<Gamepad2 className="w-5 h-5" strokeWidth={2.25} />} label="Games" />
              <QuickAction href="/turfs" icon={<Search className="w-5 h-5" strokeWidth={2.25} />} label="Turfs" />
              <QuickAction href="/tools" icon={<Wrench className="w-5 h-5" strokeWidth={2.25} />} label="Tools" />
            </div>

            {/* ─── Turfs they tapped Call or WhatsApp on ─────── */}
            <ContactedTurfs turfs={contacted} now={now} />

            {/* ─── Discover: open games nearby ───────── */}
            <Section title={city ? `Open games in ${city.label}` : "Open games across India"} more={tonight.length > 0 ? { href: "/games", label: "All games" } : null}>
              {tonight.length === 0 ? (
                <EmptyLine>
                  Nothing open right now.{" "}
                  <Link href="/game/create" className="font-bold text-accent-700 hover:text-accent-800">
                    Host one
                  </Link>
                </EmptyLine>
              ) : (
                <ul className="divide-y divide-primary-100 overflow-hidden rounded-2xl border border-primary-200 bg-white">
                  {tonight.map((g) => <OpenGameRow key={g.id} game={g} />)}
                </ul>
              )}
            </Section>
          </>
        ) : (
          /* ─── First-timer empty state ──────────────────── */
          <StartExploring firstName={firstName} city={city} />
        )}

        {/* ─── Profile / logout chip ────────────────────────── */}
        <div className="mt-8 mb-10 flex items-center justify-between border-t border-primary-200 pt-5">
          <Link href="/dashboard?tab=profile" className="flex min-h-11 items-center gap-2.5 min-w-0 rounded-xl focus-neon hover:opacity-90">
            <UserAvatar src={user.profile_image_url} name={user.name} size={36} />
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-primary-800 leading-none">{user.name}</p>
              <p className="text-[11px] text-primary-500 mt-0.5 truncate">{user.phone || user.email}</p>
            </div>
          </Link>
          <button
            onClick={async () => { await logout(); window.location.href = "/"; }}
            className="inline-flex min-h-11 items-center gap-1 text-[12px] font-semibold text-primary-500 hover:text-hot-600 border border-primary-200 rounded-full px-3 py-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log out
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}

/** Nothing is on for them: one quiet way in to the games list. */
function NothingNext() {
  return (
    <Link href="/games" className="group mb-6 flex min-h-[64px] items-center justify-between gap-3 rounded-2xl border border-dashed border-primary-300 bg-white px-4 py-3 transition-colors hover:border-accent-500 focus-neon">
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-primary-500">{NEXT_NONE.title}</span>
        <span className="block text-[15px] font-semibold text-primary-900 group-hover:text-accent-700">{NEXT_NONE.line}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-primary-400" aria-hidden />
    </Link>
  );
}

// ────────────────────────────────────────────────────────────
// Section wrapper
// ────────────────────────────────────────────────────────────

function Section({ title, more, children }: { title: string; more?: { href: string; label: string } | null; children: React.ReactNode }) {
  return (
    <section className="mb-7">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold leading-none text-primary-900">{title}</h2>
        {more && (
          <Link href={more.href} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-accent-700 hover:underline">
            {more.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-primary-300 bg-white p-4">
      <p className="text-[13px] text-primary-600 text-center">{children}</p>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// One open game, as a row of the list
// ────────────────────────────────────────────────────────────

function OpenGameRow({ game }: { game: Game }) {
  const spotsLeft = game.max_players - game.current_players;
  const isFull = spotsLeft <= 0;
  const status = getGameStatus(game);
  // Read once per mount (this row is drawn in the browser only, after the games are fetched).
  const [rowNow] = useState(() => Date.now());

  return (
    <li>
      <Link href={gamePath(game)} className="group block px-4 py-3 transition-colors hover:bg-primary-50 focus-neon">
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-[15px] font-semibold leading-snug text-primary-900 group-hover:text-accent-700">
            {game.turfs?.name || game.venue_name || game.title}
          </span>
          <span className={`shrink-0 text-[12px] font-bold ${status === "live" ? "text-hot-600" : isFull ? "text-primary-500" : "text-accent-700"}`}>
            {status === "live" ? "On now" : isFull ? "Full" : `${spotsLeft} left`}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[13px] leading-snug text-primary-600">
          {[game.sport, formatDate(game.date), formatTimeSlot(game.start_time, game.end_time), game.price_per_player > 0 ? `₹${game.price_per_player}` : "Free"].join(" · ")}
        </span>
        {/* Players: the count, and the shared bar ("Filling fast" only when it is: lib/games/progress.ts). */}
        <span className="mt-2 flex items-center gap-2">
          <span className="w-10 shrink-0 text-[11px] tabular-nums text-primary-500">
            {game.current_players}/{game.max_players}
          </span>
          <PlayersBar
            current={game.current_players}
            max={game.max_players}
            size="tile"
            className="flex-1 min-w-0 !h-5"
            speed={speedOf({
              current: game.current_players,
              max: game.max_players,
              closed: status !== "upcoming" || game.status === "cancelled" || game.status === "completed",
              now: rowNow,
              createdAt: game.created_at,
              joined: joinedOnTapTurf(game),
            })}
          />
        </span>
      </Link>
    </li>
  );
}

// ────────────────────────────────────────────────────────────
// Reusable bits
// ────────────────────────────────────────────────────────────

function QuickAction({ href, icon, label, primary = false }: { href: string; icon: React.ReactNode; label: string; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-3 px-2 min-h-[68px] transition-colors focus-neon ${
        primary
          ? "bg-accent-600 hover:bg-accent-700 text-white"
          : "bg-white border border-primary-200 text-primary-800 hover:border-accent-500"
      }`}
    >
      <span>{icon}</span>
      <span className={`text-[12px] font-bold ${primary ? "text-white" : "text-primary-800"}`}>
        {label}
      </span>
    </Link>
  );
}

// ────────────────────────────────────────────────────────────
// Start exploring (new user empty state)
// ────────────────────────────────────────────────────────────

function StartExploring({ firstName, city }: { firstName: string; city: { id: string; label: string } | null }) {
  return (
    <>
      <div className="rounded-3xl border border-accent-500/30 bg-accent-50 p-6 sm:p-8 mb-6">
        <p className="text-[11px] font-mono text-accent-700 mb-2">
          Fresh account
        </p>
        <h2 className="font-display text-3xl sm:text-4xl text-primary-800 leading-[0.9] tracking-tight mb-3">
          Let&apos;s find you<br />
          <span className="text-accent-600">your first game.</span>
        </h2>
        <p className="text-[14px] text-primary-700 mb-5 max-w-md">
          {firstName}, you&apos;re one tap away from your squad.
          Host a game if you already have friends, or join one to meet new players.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <Link
            href="/games"
            className="inline-flex items-center justify-center gap-2 bg-primary-800 hover:bg-primary-900 text-white font-bold text-sm px-5 py-3 rounded-full transition-colors focus-neon"
          >
            <Gamepad2 className="w-4 h-4" strokeWidth={2.5} />
            Find a game
          </Link>
          <Link
            href="/game/create"
            className="inline-flex items-center justify-center gap-2 bg-white border border-primary-300 hover:border-primary-800 text-primary-800 font-bold text-sm px-5 py-3 rounded-full transition-colors focus-neon"
          >
            <Plus className="w-4 h-4" strokeWidth={2.75} />
            Host a game
          </Link>
        </div>
      </div>

      <Section title="Explore">
        <div className="grid grid-cols-2 gap-3">
          <ExploreCard
            href={city ? `/${city.id}` : "/turfs"}
            label={city ? `All turfs in ${city.label}` : "All turfs"}
            sublabel="Compare and call"
            icon={<Search className="w-5 h-5" />}
          />
          <ExploreCard href="/sport/box-cricket" label="Box Cricket" sublabel="6 to 8 a side" icon={<Target className="w-5 h-5" />} />
          <ExploreCard href="/sport/football" label="Football" sublabel="5v5 + 7v7" icon={<Compass className="w-5 h-5" />} />
          <ExploreCard href="/games" label="Open games" sublabel="Join or watch" icon={<Zap className="w-5 h-5" />} />
        </div>
      </Section>
    </>
  );
}

function ExploreCard({ href, label, sublabel, icon }: { href: string; label: string; sublabel: string; icon: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-primary-200 bg-white p-4 hover:border-accent-500 transition-colors focus-neon flex flex-col justify-between min-h-[100px]"
    >
      <span className="w-9 h-9 rounded-lg bg-accent-50 border border-accent-500/30 text-accent-600 flex items-center justify-center">
        {icon}
      </span>
      <div className="mt-3">
        <p className="text-[14px] font-bold text-primary-800 leading-tight group-hover:text-accent-600 transition-colors">
          {label}
        </p>
        <p className="text-[11px] text-primary-500 mt-0.5">{sublabel}</p>
      </div>
    </Link>
  );
}

// ────────────────────────────────────────────────────────────
// helpers
// ────────────────────────────────────────────────────────────

function formatKickoff(d: Date): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayStart = new Date(d);
  dayStart.setHours(0, 0, 0, 0);
  const diffDays = Math.round((dayStart.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

function formatTime(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  const hh = h % 12 || 12;
  const ampm = h < 12 ? "AM" : "PM";
  return `${hh}:${m.toString().padStart(2, "0")} ${ampm}`;
}
