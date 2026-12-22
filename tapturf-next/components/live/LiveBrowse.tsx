"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, MapPin, Trophy } from "lucide-react";
import {
  LIVE_BROWSE_POLL_MS,
  LIVE_BROWSE_URL,
  LIVE_PAGE as W,
  TOURNAMENT_SORTS,
  browseEmpty,
  canSortTournaments,
  readBrowse,
  sortTournaments,
  tournamentArchived,
  tournamentCard,
  type BrowseMatch,
  type BrowseTournament,
  type LiveBrowseResponse,
  type TournamentSort,
} from "@/lib/live/browse";
import { linkLine, linkTitle, linkWhen, sportWord } from "@/lib/matches/links";
import { LIVE_LABEL } from "@/lib/tournament/turfEvents";

/**
 * The Live page's lists (lib/live/browse.ts has every word, the parse and
 * the timers): matches being scored now, tournaments that are on and the
 * last week's results, read in the browser from GET /api/live/browse, one
 * copy everyone shares. Read when the page opens and again every minute,
 * only while the page is on screen; a read that fails keeps what is
 * shown. Nothing here is in the server's HTML, and nothing says who
 * started anything.
 */
export function LiveBrowse() {
  const [data, setData] = useState<LiveBrowseResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [sort, setSort] = useState<TournamentSort>("updated");
  const lastAsk = useRef(0);
  const tournaments = useMemo(() => (data ? sortTournaments(data.tournaments, sort) : []), [data, sort]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      lastAsk.current = Date.now();
      try {
        const res = await fetch(LIVE_BROWSE_URL, { headers: { accept: "application/json" } });
        const body = res.ok ? readBrowse(await res.json()) : null;
        if (!alive) return;
        if (body) setData(body);
        setFailed(!body);
      } catch {
        if (alive) setFailed(true);
      }
    };
    void load();
    const timer = setInterval(() => void load(), LIVE_BROWSE_POLL_MS);
    // Back on screen after a while away: ask now rather than wait out the minute.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastAsk.current >= LIVE_BROWSE_POLL_MS / 2) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!data) {
    return (
      <div data-nosnippet="" aria-busy={!failed}>
        <p role="status" className="text-[15px] text-primary-500">
          {failed ? W.failed : W.loading}
        </p>
        {!failed && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-hidden>
            <div className="h-28 animate-pulse rounded-3xl bg-primary-100" />
            <div className="h-28 animate-pulse rounded-3xl bg-primary-100" />
          </div>
        )}
      </div>
    );
  }

  if (browseEmpty(data)) {
    return (
      <div data-nosnippet="" className="rounded-3xl border border-primary-200 bg-white p-6 text-center shadow-soft" data-live-browse="empty">
        <p className="font-display text-[22px] font-bold text-primary-900">{W.emptyTitle}</p>
        <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-primary-600">{W.emptyLine}</p>
      </div>
    );
  }

  const now = data.at;
  const shown = tournaments.filter((t) => !tournamentArchived(t, now));
  const archived = tournaments.filter((t) => tournamentArchived(t, now));
  return (
    <div data-nosnippet="" data-live-browse="full" className="space-y-10">
      <section aria-labelledby="live-now">
        <h2 id="live-now" className="mb-3 flex items-center gap-2 font-display text-[22px] font-bold text-primary-900">
          {data.live.length > 0 && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden />}
          {W.live}
        </h2>
        {data.live.length ? <Matches list={data.live} now={now} live /> : <p className="text-[15px] text-primary-500">{W.noneLive}</p>}
      </section>

      {shown.length > 0 && (
        <section aria-labelledby="live-tournaments">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 id="live-tournaments" className="font-display text-[22px] font-bold text-primary-900">
              {W.tournaments}
            </h2>
            {canSortTournaments(shown) && (
              <div className="flex items-center gap-1" role="group" aria-label={W.sortLabel}>
                <span className="text-[13px] font-semibold text-primary-500" aria-hidden>
                  {W.sortLabel}
                </span>
                {TOURNAMENT_SORTS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={sort === k}
                    onClick={() => setSort(k)}
                    data-live-sort={k}
                    className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[14px] font-semibold transition-colors focus-neon ${sort === k ? "bg-primary-100 text-primary-900" : "text-primary-600 hover:bg-primary-50"}`}
                  >
                    {W.sorts[k]}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {shown.map((t) => (
              <Tournament key={t.code} t={t} now={now} />
            ))}
          </div>
        </section>
      )}

      {data.results.length > 0 && (
        <section aria-labelledby="live-results">
          <h2 id="live-results" className="font-display text-[22px] font-bold text-primary-900">
            {W.results}
          </h2>
          <p className="mb-3 text-[14px] text-primary-500">{W.resultsSub}</p>
          <Matches list={data.results} now={now} />
        </section>
      )}

      {archived.length > 0 && (
        <details data-live-archived="" className="group rounded-3xl border border-primary-200 bg-white shadow-soft">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-3 px-4 py-3 focus-neon [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[20px] font-bold text-primary-900">
                {W.archived} <span className="text-primary-500">({archived.length})</span>
              </span>
              <span className="block text-[14px] text-primary-500">{W.archivedSub}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-primary-400 transition-transform group-open:rotate-90" aria-hidden />
          </summary>
          <div className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-2">
            {archived.map((t) => (
              <Tournament key={t.code} t={t} now={now} />
            ))}
          </div>
        </details>
      )}

      {failed && (
        <p role="status" className="text-[13px] text-primary-500">
          {W.failed}
        </p>
      )}
    </div>
  );
}

function Matches({ list, now, live = false }: { list: readonly BrowseMatch[]; now: number; live?: boolean }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {list.map((m) => {
        const title = linkTitle(m);
        const line = linkLine(m, now);
        const when = linkWhen(m, now);
        return (
          <li key={m.code}>
            <Link
              href={`/live/${m.code}`}
              prefetch={false}
              aria-label={`${title}${line ? `: ${line}` : ""}. ${W.openMatch}`}
              className={`flex h-full min-h-[44px] items-center gap-3 rounded-3xl border bg-white p-4 shadow-soft transition-colors hover:border-primary-300 focus-neon ${live ? "border-red-600/25" : "border-primary-200"}`}
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold">
                  {live && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-red-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden />
                      {LIVE_LABEL}
                    </span>
                  )}
                  <span className="text-primary-500">{sportWord(m)}</span>
                </span>
                <span className="mt-1 block text-[17px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">{title}</span>
                {line && <span className="mt-0.5 block text-[15px] font-semibold leading-snug text-primary-800 [overflow-wrap:anywhere]">{line}</span>}
                <span className="mt-1 block text-[13px] leading-snug text-primary-500 [overflow-wrap:anywhere]">{[m.tournament ? W.partOf(m.tournament.name) : m.title || null, when || null].filter(Boolean).join(" · ")}</span>
              </span>
              <ChevronRight className={`h-5 w-5 shrink-0 ${live ? "text-red-700" : "text-primary-400"}`} aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Tournament({ t, now }: { t: BrowseTournament; now: number }) {
  const c = tournamentCard(t, now);
  return (
    <article className="flex flex-col rounded-3xl border border-primary-200 bg-white p-4 shadow-soft">
      <h3 className="flex items-start gap-2 text-[18px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">
        <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" aria-hidden />
        <span className="min-w-0 line-clamp-2">{c.name}</span>
      </h3>
      {c.venue && (
        <p className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug text-primary-500">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{c.venue}</span>
        </p>
      )}
      {c.live.length > 0 && (
        <ul className="mt-3 space-y-2">
          {c.live.map((l) => (
            <li key={l.href}>
              <Link href={l.href} prefetch={false} aria-label={l.says} className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-red-600/25 bg-red-50 px-3 py-2 text-[15px] font-semibold leading-snug text-primary-900 focus-neon">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="text-red-700">{LIVE_LABEL}</span> · {l.sides}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-red-700" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[14px] leading-snug text-primary-600 [overflow-wrap:anywhere]">{c.facts.join(" · ")}</p>
      {c.next && <p className="mt-1 text-[14px] leading-snug text-primary-600 [overflow-wrap:anywhere]">{c.next}</p>}
      {c.dates && (
        <p data-live-dates="" className="mt-1 text-[13px] leading-snug text-primary-500 [overflow-wrap:anywhere]">
          {c.dates}
        </p>
      )}
      <Link href={c.href} prefetch={false} aria-label={c.linkSays} className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-1.5 self-start rounded-full border-2 border-primary-200 px-4 text-[14px] font-bold text-primary-800 hover:border-primary-300 focus-neon">
        {c.link} <ChevronRight className="h-4 w-4" aria-hidden />
      </Link>
    </article>
  );
}
