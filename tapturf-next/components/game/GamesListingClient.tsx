"use client";

import { useState, useSyncExternalStore } from "react";
import { Search, Plus, SlidersHorizontal, Gamepad2, Zap, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { GameCard } from "./GameCard";
import { filterNonExpiredGames, gameVenue, oneGamePerRepeat, skillInfo } from "@/lib/utils/game";
import { useAuth } from "@/components/auth/AuthProvider";
import { CityLine } from "@/components/city/CityLine";
import { ReadyBand } from "@/components/ready/ReadyBand";
import { type CityScope } from "@/lib/city";
import type { CityLineProps } from "@/lib/cityLine";
import type { Game } from "@/types/game";

const SPORTS = ["All", "Cricket", "Box Cricket", "Football", "Basketball", "Tennis", "Pickleball"];
const SKILL_LEVELS = ["all", "beginner", "intermediate", "advanced"];

const noop = () => () => {};

/** The game's city in words: its turf's, or the typed venue's (the host's words for a town TapTurf has no city for). */
function cityLabelOf(g: Game): string | undefined {
  return gameVenue(g)?.cityLabel || undefined;
}

/**
 * /games: the open games the server rendered for this page (one city's,
 * or every city's), filtered in memory by sport, skill and search. No
 * fetch on load. In a city view, games elsewhere sit below under their
 * own heading. A repeat shows once, its soonest game (that game's page
 * lists its next ones).
 */
export function GamesListingClient({
  initialGames,
  otherGames,
  scope,
  line,
  renderedAt,
}: {
  initialGames: Game[];
  otherGames: Game[];
  scope: CityScope;
  line: CityLineProps;
  /** When the server rendered this list: dates read relative to it until hydration. */
  renderedAt: number;
}) {
  const { user, login } = useAuth();
  const [sport, setSport] = useState("All");
  const [skillLevel, setSkillLevel] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const cityLabel = scope.kind === "city" ? scope.label : null;

  // The HTML can be up to a minute old (ISR). Until hydration, render
  // exactly what the server did (same list, dates relative to the render
  // time). After it, drop games that kicked off since and read dates
  // against now. Both sides read times in IST (lib/utils/game.ts), so
  // this only changes anything when the clock really moved on.
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const now = hydrated ? undefined : renderedAt;
  const fresh = (list: Game[]) => (hydrated ? filterNonExpiredGames(list) : list);

  // The old Supabase query's predicates; sport ignores case, since games
  // store "football" while the chip says "Football".
  const matches = (g: Game) => {
    if (sport !== "All" && (g.sport ?? "").toLowerCase() !== sport.toLowerCase()) return false;
    if (skillLevel !== "all" && g.skill_level !== skillLevel) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const v = gameVenue(g);
    return [v?.name, v?.address, v?.area, v?.cityLabel, g.sport, g.host_name]
      .filter(Boolean)
      .some((field) => field!.toLowerCase().includes(q));
  };
  const filteredGames = oneGamePerRepeat(fresh(initialGames).filter(matches));
  const filteredOthers = oneGamePerRepeat(fresh(otherGames).filter(matches));

  const handleHostClick = (e: React.MouseEvent) => {
    if (!user) {
      e.preventDefault();
      login();
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-8">
      {/* Page header */}
      <div className="flex items-end justify-between mb-5 gap-3">
        <div>
          <p className="text-[11px] font-mono text-accent-600 mb-2">
            On the pitch
          </p>
          <h1 className="font-display text-3xl md:text-5xl text-primary-800 leading-[0.92] tracking-tight">
            Open games
          </h1>
          <div className="mt-1">
            <CityLine {...line} />
          </div>
          <p className="text-sm text-primary-500 max-w-md">
            Join a squad tonight, or host your own.
          </p>
        </div>
        <Link
          href={user ? "/game/create" : "#"}
          onClick={handleHostClick}
          className="hidden sm:inline-flex items-center gap-2 h-12 bg-accent-600 hover:bg-accent-700 text-white text-[15px] font-semibold px-5 rounded-full shadow-soft transition-colors focus-neon"
        >
          <Plus className="w-4 h-4" strokeWidth={2.75} />
          Host game
        </Link>
      </div>

      {/* Ready to Play: how many players are ready here, and the player's own switch (lib/ready/ready.ts). */}
      <ReadyBand cityId={scope.kind === "city" ? scope.id : null} cityLabel={cityLabel} />

      {/* Search bar */}
      <div className="relative mb-3">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-primary-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Turf, sport, host name…"
          className="w-full pl-11 pr-14 py-3.5 min-h-[52px] bg-white border-2 border-primary-200 rounded-full text-sm text-primary-800 placeholder:text-primary-400 focus:outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 transition-all"
        />
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`absolute right-1.5 top-1/2 -translate-y-1/2 size-11 grid place-items-center rounded-full transition-colors ${
            showFilters ? "bg-primary-900 text-white" : "text-primary-500 hover:bg-primary-100"
          }`}
          aria-label="Skill level filter"
          aria-expanded={showFilters}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Sport chips */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide mb-4 -mx-4 px-4">
        {SPORTS.map((s) => (
          <button
            key={s}
            onClick={() => setSport(s)}
            aria-pressed={sport === s}
            className={`flex-shrink-0 h-11 px-4 rounded-full text-[14px] font-semibold border transition-colors focus-neon ${
              sport === s
                ? "bg-primary-900 text-white border-primary-900"
                : "bg-white text-primary-800 border-primary-200 hover:border-primary-400"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Skill level filter */}
      {showFilters && (
        <div className="mb-4 p-4 bg-primary-50 border border-primary-200 rounded-2xl">
          <p className="text-[10px] font-semibold text-primary-500 mb-2.5">
            Skill level
          </p>
          <div className="flex gap-2 flex-wrap">
            {SKILL_LEVELS.map((level) => (
              <button
                key={level}
                onClick={() => setSkillLevel(level)}
                aria-pressed={skillLevel === level}
                className={`h-11 px-4 rounded-full text-[14px] font-semibold border transition-colors ${
                  skillLevel === level
                    ? "bg-primary-900 text-white border-primary-900"
                    : "bg-white text-primary-800 border-primary-200 hover:border-primary-400"
                }`}
              >
                {level === "all" ? "Anyone" : skillInfo(level).chip}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {filteredGames.length === 0 ? (
        cityLabel && !searchQuery && sport === "All" && skillLevel === "all" ? (
          <div className="mt-4 rounded-2xl border border-primary-200 bg-white p-5 flex flex-wrap items-center gap-3">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-accent-50 text-accent-700 inline-flex items-center justify-center">
              <Gamepad2 className="w-5 h-5" />
            </span>
            <p className="flex-1 min-w-[12rem] text-[15px] font-semibold text-primary-900">No open games in {cityLabel} yet.</p>
            <Link
              href={user ? "/game/create" : "#"}
              onClick={handleHostClick}
              className="h-11 px-5 inline-flex items-center gap-2 rounded-full bg-primary-900 hover:bg-primary-800 text-white text-[14px] font-semibold press-tight focus-neon"
            >
              <Zap className="w-4 h-4" strokeWidth={2.5} />
              Host a game
            </Link>
            {filteredOthers.length > 0 && (
              <a
                href="#other-city-games"
                className="basis-full inline-flex items-center gap-1 h-11 text-[14px] font-semibold text-accent-700 hover:text-accent-800 focus-neon"
              >
                {filteredOthers.length.toLocaleString("en-IN")} open in other cities <ArrowUpRight className="w-4 h-4" />
              </a>
            )}
          </div>
        ) : (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-white border border-primary-200 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <Gamepad2 className="w-7 h-7 text-primary-400" />
            </div>
            <p className="font-display text-2xl text-primary-800 mb-1">{searchQuery ? "No games match" : "No upcoming games"}</p>
            <p className="text-sm text-primary-500 mb-8">
              {searchQuery ? "Try a different search" : "Be the first to host one."}
            </p>
            <Link
              href={user ? "/game/create" : "#"}
              onClick={handleHostClick}
              className="inline-flex items-center gap-2 h-12 bg-accent-600 hover:bg-accent-700 text-white text-[15px] font-semibold px-6 rounded-full shadow-soft transition-colors focus-neon"
            >
              <Zap className="w-4 h-4" strokeWidth={2.75} />
              Host a game
            </Link>
          </div>
        )
      ) : (
        <>
          <h2 className="text-[13px] font-semibold text-primary-500 mb-4 mt-4">
            {cityLabel
              ? `${filteredGames.length} open game${filteredGames.length !== 1 ? "s" : ""} in ${cityLabel}`
              : `${filteredGames.length} open game${filteredGames.length !== 1 ? "s" : ""} across India`}{" "}
            · Sorted by kickoff
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGames.map((game, i) => (
              <GameCard key={game.id} game={game} now={now} cityLabel={cityLabel ? undefined : cityLabelOf(game)} eager={i < 2} />
            ))}
          </div>
        </>
      )}

      {cityLabel && filteredOthers.length > 0 && (
        <section id="other-city-games" className="mt-12" style={{ scrollMarginTop: "4.5rem" }} aria-labelledby="other-city-games-h">
          <h2 id="other-city-games-h" className="font-display text-2xl md:text-3xl text-primary-800 tracking-tight">
            Open games in other cities
          </h2>
          <p className="text-[13px] text-primary-500 mt-1 mb-4">
            {filteredOthers.length} game{filteredOthers.length !== 1 ? "s" : ""} · Sorted by kickoff
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredOthers.map((game) => (
              <GameCard key={game.id} game={game} now={now} cityLabel={cityLabelOf(game)} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile host CTA fallback */}
      <div className="sm:hidden mt-8 text-center">
        <Link
          href={user ? "/game/create" : "#"}
          onClick={handleHostClick}
          className="inline-flex items-center gap-2 h-12 bg-accent-600 hover:bg-accent-700 text-white text-[15px] font-semibold px-6 rounded-full shadow-soft"
        >
          <Plus className="w-4 h-4" strokeWidth={2.75} />
          Host game
        </Link>
      </div>
    </div>
  );
}
