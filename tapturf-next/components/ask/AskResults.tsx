"use client";

import Link from "next/link";
import { useAsk } from "./AskProvider";
import { BlogAnswerCard } from "./BlogAnswer";
import { ListingForm } from "./ListingForm";
import { ArrowRight, Clock, ExternalLink, LocateFixed, Loader2, MapPin, Star, Users } from "lucide-react";
import { googleMapsUrl } from "@/lib/utils/bookingApps";
import { HideOnErrorImg } from "@/components/ui/HideOnErrorImg";
import { OwnerMark } from "@/components/turf/OwnerMark";
import { cardPhotoSrc, turfPhotos } from "@/lib/utils/images";
import { summarisePrice, type PriceSummary } from "@/lib/utils/prices";
import { areaFor } from "@/lib/utils/area";
import { formatDistance } from "@/lib/utils/location";
import { formatDate, formatTimeSlot, gameVenue } from "@/lib/utils/game";
import { labelFor, isCity } from "@/lib/city";
import { citySportHref, sportBySlug } from "@/lib/sports";
import type { Turf } from "@/types/turf";
import type { Game } from "@/types/game";
import type { AskResponse } from "./AskProvider";
import { turfPath } from "@/lib/utils/turfPath";
import { cardPriceOf, visualsToDraw } from "@/lib/ask/visuals";
import { openAtWords } from "@/lib/ai/openAt";
import { CompareTableView, HostCardView, PriceChartView, ResultsMapView } from "./AskVisuals";
import { AskViews } from "./AskViews";
import { FreeHoursLine } from "@/components/turf/FreeHoursLine";
import { FREE_FILTER_LABEL, freeHref, freeLine, parseFreeCard, type FreeLine } from "@/lib/availability/free";
import { useEffect, useState } from "react";
import { gamePath } from "@/lib/utils/gamePath";

/** Compact cards for inside the chat. Horizontal snap row on phones. */

/**
 * n: the card's number on the answer's map, shown before its name.
 * price: the price the comparison's table shows above the card, or a
 * search's price for the sport asked (the chart's), so the two agree;
 * null when none is listed. Else its own (summarisePrice).
 */
export function TurfMiniCard({
  turf,
  priority = false,
  n,
  price: shown,
  free = null,
}: {
  turf: Turf & { distanceKm?: number };
  priority?: boolean;
  n?: number;
  price?: Pick<PriceSummary, "label" | "kind"> | null;
  /** A free hours answer: the times its owner marked free (the card then opens the page at its free slots). */
  free?: FreeLine | null;
}) {
  const img = turfPhotos(turf)[0] ?? null;
  const price = shown === undefined ? summarisePrice(turf) : (shown ?? { label: "Prices not listed yet", kind: "unknown" });
  const area = areaFor(turf);
  return (
    <Link
      href={free ? freeHref(turfPath(turf)) : turfPath(turf)}
      className="group snap-start shrink-0 w-[196px] sm:w-[208px] rounded-2xl bg-white border border-primary-100 shadow-soft overflow-hidden hover:border-primary-200 hover:shadow-elevated transition-[box-shadow,border-color] duration-200 cursor-pointer"
    >
      <div className="relative aspect-[4/3] bg-primary-100">
        {img ? (
          <HideOnErrorImg
            src={cardPhotoSrc(img)}
            alt={turf.name}
            className="w-full h-full object-cover"
            loading={priority ? "eager" : "lazy"}
            referrerPolicy="no-referrer"
          />
        ) : null}
        {turf.total_reviews > 0 && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 h-6 text-[12px] font-semibold text-primary-900 shadow-soft">
            <Star className="w-3 h-3 fill-current text-amber-500" /> {Number(turf.rating).toFixed(1)}
          </span>
        )}
        {turf.distanceKm != null && (
          <span className="absolute right-2 top-2 rounded-full bg-primary-900/85 text-white px-2 h-6 inline-flex items-center text-[11px] font-medium">
            {formatDistance(turf.distanceKm)}
          </span>
        )}
      </div>
      <div className="p-3">
        {/* relative: the claimed mark's sr-only words stay in the card. Placed by the chat's
            thread instead, a claimed card off the end of a row made the thread scroll sideways. */}
        <p className="relative flex min-w-0 items-center gap-1 text-[14px] font-semibold text-primary-900 leading-tight group-hover:text-accent-700 transition-colors">
          {n != null && (
            <span aria-hidden className="mr-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent-600 px-1 text-[11px] font-bold tabular-nums text-white">
              {n}
            </span>
          )}
          <span className="truncate">{turf.name}</span>
          {turf.claimed && (
            <>
              <OwnerMark size={14} />
              <span className="sr-only">, claimed by its owner</span>
            </>
          )}
        </p>
        <p className="text-[12px] text-primary-500 truncate mt-0.5">{area ?? turf.address}</p>
        <p className="text-[12px] mt-1.5">
          {price.kind === "real" ? (
            <span className="font-semibold text-primary-900">{price.label}</span>
          ) : price.kind === "unknown" ? (
            // Chat cards carry no phone, so no "Call for rates": many of these turfs list none.
            <span className="text-primary-400">Prices not listed yet</span>
          ) : (
            <span className="text-primary-600">{price.label}</span>
          )}
        </p>
        {free && <FreeHoursLine line={free} compact />}
      </div>
    </Link>
  );
}

/**
 * The clock a free hours answer's cards are shown at: moved on every minute
 * while the answer has any, so an hour drops off once it starts (and a
 * thread opened later shows only what is still to come). Null for an
 * answer without free hours.
 */
function useFreeClock(on: boolean): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [on]);
  return on ? now : null;
}

export function GameMiniCard({ game }: { game: Game & { distanceKm?: number } }) {
  const spots = Math.max(0, game.max_players - game.current_players);
  // A venue its host typed (not on TapTurf): its own name and city.
  const typed = !game.turfs ? gameVenue(game) : null;
  return (
    <Link
      href={gamePath(game)}
      className="snap-start shrink-0 w-[248px] rounded-2xl bg-white border border-primary-100 shadow-soft p-3.5 hover:border-primary-200 hover:shadow-elevated transition-[box-shadow,border-color] duration-200 cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold uppercase tracking-wide text-accent-700">{game.sport}</span>
        <span className={`text-[11px] font-semibold rounded-full px-2 h-5 inline-flex items-center ${spots === 0 ? "bg-primary-100 text-primary-500" : spots <= 2 ? "bg-amber-100 text-amber-800" : "bg-accent-50 text-accent-700"}`}>
          {spots === 0 ? "Full" : `${spots} spot${spots === 1 ? "" : "s"} left`}
        </span>
      </div>
      <p className="mt-1.5 text-[14px] font-semibold text-primary-900 leading-tight truncate">{game.turfs?.name ?? typed?.name ?? game.title}</p>
      <p className="mt-1.5 text-[12px] text-primary-600 inline-flex items-center gap-1.5">
        <Clock className="w-3.5 h-3.5 text-primary-400" /> {formatDate(game.date)} · {formatTimeSlot(game.start_time, game.end_time)}
      </p>
      <p className="mt-1 text-[12px] text-primary-500 inline-flex items-center gap-1.5 w-full">
        <MapPin className="w-3.5 h-3.5 text-primary-400 shrink-0" />
        <span className="truncate">{typed ? typed.cityLabel || typed.address : game.turfs?.city && isCity(game.turfs.city) ? labelFor(game.turfs.city) : game.turfs?.address ?? ""}</span>
        {game.distanceKm != null && <span className="ml-auto shrink-0 text-primary-400">{formatDistance(game.distanceKm)}</span>}
      </p>
      <p className="mt-1.5 text-[12px] text-primary-600 inline-flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5 text-primary-400" /> {game.current_players}/{game.max_players}
        {game.price_per_player > 0 && <span className="text-primary-900 font-semibold">· ₹{game.price_per_player} each</span>}
      </p>
    </Link>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 px-4 scroll-px-4 flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-1" role="list">
      {children}
    </div>
  );
}

/** A row per heading (the closest names in the player's city, then the venue named), sliced from the cards in order. */
function HeadedRows({ turfs, rows }: { turfs: (Turf & { distanceKm?: number })[]; rows: NonNullable<AskResponse["rows"]> }) {
  const starts = rows.map((_, k) => rows.slice(0, k).reduce((n, r) => n + r.count, 0));
  return (
    <>
      {rows.map((row, k) => {
        const part = turfs.slice(starts[k], starts[k] + row.count);
        if (!part.length) return null;
        return (
          <div key={`${k}:${row.label}`} className={k ? "mt-3" : undefined}>
            {/* A long name is cut short, never the place: "Champion’s Field Turf and Pickle… in Pune". */}
            <p className="mb-1.5 flex min-w-0 text-[12px] font-semibold text-primary-500">
              <span className="truncate">{row.label}</span>
              {row.place && <span className="shrink-0 whitespace-pre"> in {row.place}</span>}
            </p>
            <Row>
              {part.map((t, i) => (
                <TurfMiniCard key={t.id} turf={t} priority={starts[k] + i < 2} />
              ))}
            </Row>
          </div>
        );
      })}
    </>
  );
}

function MoreLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-accent-700 hover:text-accent-800 cursor-pointer">
      {label} <ArrowRight className="w-3.5 h-3.5" />
    </Link>
  );
}

function moreLink(r: AskResponse): string {
  const { city, sport } = r.filters;
  // r.total counts this city's venues for the sport, so the page exists.
  const citySport = city && isCity(city) && sport ? citySportHref(city, sport, r.total) : null;
  if (citySport) return citySport;
  if (city && isCity(city)) return `/${city}`;
  if (sport && sportBySlug(sport)) return `/sport/${sport}`;
  return "/turfs";
}

export function FilterChips({ res }: { res: AskResponse }) {
  const f = res.filters;
  const out: string[] = [];
  if (f.sport) out.push(sportBySlug(f.sport)?.name ?? f.sport);
  for (const a of f.areas) out.push(a);
  if (f.city && isCity(f.city) && f.areas.length === 0) out.push(labelFor(f.city));
  if (f.wantsNearby) out.push("Near you");
  if (f.maxPrice != null) out.push(`Under ₹${f.maxPrice.toLocaleString("en-IN")}${res.intent === "find_game" ? "" : "/hr"}`);
  if (f.when) out.push({ today: "Today", tomorrow: "Tomorrow", weekend: "This weekend", this_week: "This week" }[f.when] ?? f.when);
  if (f.skill) out.push(f.skill.replace(/^\w/, (c) => c.toUpperCase()));
  if (f.time && res.intent === "find_turf") out.push({ morning: "Morning", afternoon: "Afternoon", evening: "Evening", late_night: "Late night" }[f.time] ?? f.time);
  if (f.open24x7) out.push("Open 24 hours");
  for (const n of f.needs) out.push(n.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase()));
  // Router v10's (none on a v9 answer), each only where it was applied: a game
  // search's players are the spots it needs; the turf ones are no game's, nor the game ones a turf's.
  const game = res.intent === "find_game";
  if (f.players) out.push(res.router === 10 && game ? `${f.players}+ spot${f.players === 1 ? "" : "s"} left` : `${f.players} players`);
  if (f.freeHours) out.push(FREE_FILTER_LABEL);
  if (!game) {
    if (f.claimed) out.push("Claimed");
    if (f.ownerPrices) out.push("Owner's prices");
    if (f.withPhotos) out.push("With photos");
    if (f.playerReviews) out.push("Player reviews");
    const open = openAtWords(f.openAt);
    if (open) out.push(open.replace(/^\w/, (c) => c.toUpperCase()));
  } else {
    if (f.freeToJoin) out.push("Free");
    if (f.turfBooked) out.push("Turf booked");
  }
  if (!out.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mb-2.5">
      {out.map((c) => (
        <span key={c} className="h-6 px-2 inline-flex items-center rounded-full bg-accent-50 text-accent-800 text-[11px] font-semibold">
          {c}
        </span>
      ))}
    </div>
  );
}

/** Everything that renders under an assistant reply. */
export function AskResultBody({
  res,
  onUseLocation,
  locating,
}: {
  res: AskResponse;
  onUseLocation: () => void;
  locating: boolean;
}) {
  const turfs = res.turfs ?? [];
  const games = res.games ?? [];
  // The pictures the server picked for this answer; none on a reply saved before them.
  const drawn = visualsToDraw(res.visuals);
  const v = res.visuals;
  const numbered = drawn.includes("map");
  const compared = drawn.includes("compare") ? v?.compare : undefined;
  // A free hours answer: each card's marked free times, at the clock now.
  const freeNow = useFreeClock(!!res.freeSlots);
  const freeOf = (id: string) => (res.freeSlots && freeNow != null ? freeLine(parseFreeCard(res.freeSlots[id]), freeNow) : null);

  return (
    <div className="mt-2.5">
      {/* Headed rows say where each row is; a city chip over both would say one. */}
      {(res.intent === "find_turf" || res.intent === "find_game") && !res.rows?.length && <FilterChips res={res} />}

      {res.needsLocation && (
        <button
          type="button"
          onClick={onUseLocation}
          disabled={locating}
          className="mb-3 inline-flex items-center gap-2 h-10 px-4 rounded-full bg-accent-500 hover:bg-accent-600 text-white text-[13px] font-semibold cursor-pointer transition-colors"
        >
          {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
          Use my location
        </button>
      )}

      {res.intent === "create_game" && (drawn.includes("host") && v?.host ? <HostCardView host={v.host} draft={res.draft} /> : res.draft && <CreateGameCard draft={res.draft} />)}
      {res.intent === "tool" && res.tool && <ToolCard tool={res.tool} />}
      {res.intent === "owner" && res.owner && <OwnerHelpCard owner={res.owner} />}
      {/* A tournament answer's numbers, worked out on the server from the scorecards: tiles, bars and tables. */}
      {res.intent === "tournament" && <AskViews views={res.views} />}

      {res.intent === "find_turf" && turfs.length > 0 && (
        <>
          {res.rows?.length ? (
            <HeadedRows turfs={turfs} rows={res.rows} />
          ) : (
            <Row>
              {turfs.map((t, i) => (
                // With a sport, the price the chart reads (none sent: its own, as on a reply saved before them).
                <TurfMiniCard key={t.id} turf={t} priority={i < 2} n={numbered ? i + 1 : undefined} price={cardPriceOf(res.cardPrices, t.id)} free={freeOf(t.id)} />
              ))}
            </Row>
          )}
          {res.total > turfs.length && <MoreLink href={moreLink(res)} label={`See all ${res.total}`} />}
          {drawn.map((k) =>
            k === "prices" && v?.prices ? (
              <div key={k} className="mt-5">
                <PriceChartView chart={v.prices} turfs={turfs} />
              </div>
            ) : k === "map" && v?.map ? (
              <div key={k} className="mt-5">
                <ResultsMapView map={v.map} turfs={turfs} />
              </div>
            ) : null,
          )}
        </>
      )}

      {res.intent === "find_game" &&
        (games.length > 0 ? (
          <>
            <Row>
              {games.map((g) => (
                <GameMiniCard key={g.id} game={g} />
              ))}
            </Row>
            <MoreLink href="/games" label={res.total > games.length ? `See all ${res.total} games` : "All open games"} />
          </>
        ) : (
          <>
            {turfs.length > 0 && (
              <Row>
                {turfs.map((t, i) => (
                  <TurfMiniCard key={t.id} turf={t} priority={i < 2} />
                ))}
              </Row>
            )}
            <div className="flex flex-wrap gap-2">
              <Link href="/game/create" className="inline-flex items-center h-9 px-4 rounded-full bg-primary-900 text-white text-[13px] font-semibold cursor-pointer hover:bg-primary-800 transition-colors">
                Host a game
              </Link>
              <Link href="/games" className="inline-flex items-center h-9 px-4 rounded-full bg-primary-100 text-primary-900 text-[13px] font-semibold cursor-pointer hover:bg-primary-200 transition-colors">
                See all open games
              </Link>
            </div>
          </>
        ))}

      {res.intent === "compare" &&
        (compared ? (
          <>
            <CompareTableView res={res} table={compared} />
            <div className="mt-3">
              <Row>
                {turfs.map((t) => {
                  // The table's price (the sport's own when one was asked), so card and table agree.
                  const venue = compared.venues.find((c) => c.id === t.id);
                  return <TurfMiniCard key={t.id} turf={t} price={venue ? venue.price : undefined} />;
                })}
              </Row>
            </div>
          </>
        ) : (
          <CompareBlock res={res} />
        ))}
      {res.intent === "blog" && res.blog && <BlogAnswerCard blog={res.blog} />}

      {res.intent === "question" && (
        <>
          {res.answer && <AnswerCard answer={res.answer} />}
          {turfs.length > 0 && (
            <Row>
              {turfs.map((t) => (
                <TurfMiniCard key={t.id} turf={t} />
              ))}
            </Row>
          )}
        </>
      )}
    </div>
  );
}

/** The answer about one venue; under one about what people say, a link to its Google reviews (Google Maps only, as the turf page links them). */
function AnswerCard({ answer }: { answer: NonNullable<AskResponse["answer"]> }) {
  const href = answer.link ? googleMapsUrl(answer.link.href) : null;
  return (
    <div className="rounded-2xl bg-accent-50 px-4 py-3 mb-3">
      <p className="text-[15px] text-primary-900 leading-relaxed">{answer.answer}</p>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 inline-flex items-center gap-1 min-h-8 text-[13px] font-semibold text-accent-700 hover:text-accent-800 cursor-pointer"
        >
          {answer.link?.label ?? "Read Google reviews"} <ExternalLink className="w-3.5 h-3.5" aria-hidden />
        </a>
      )}
    </div>
  );
}

/** A comparison saved before 30 Oct, whose table the model wrote (rows), as it showed then; or the cards alone. */
function CompareBlock({ res }: { res: AskResponse }) {
  const turfs = res.turfs ?? [];
  const c = res.compare?.rows?.length ? { ...res.compare, rows: res.compare.rows } : null;
  if (turfs.length < 2) {
    return turfs.length ? (
      <Row>
        {turfs.map((t) => (
          <TurfMiniCard key={t.id} turf={t} />
        ))}
      </Row>
    ) : null;
  }
  return (
    <div>
      {c && <p className="text-[15px] text-primary-900 leading-relaxed rounded-2xl bg-accent-50 px-4 py-3 mb-3">{c.verdict}</p>}
      {c && (
        <div className="rounded-2xl border border-primary-100 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse min-w-[360px]">
              <thead>
                <tr className="bg-primary-50">
                  <th className="sticky left-0 bg-primary-50 text-left px-3 py-2 w-[96px] text-[11px] font-semibold uppercase tracking-wide text-primary-400" />
                  {turfs.map((t) => (
                    <th key={t.id} className="text-left px-3 py-2 font-semibold text-primary-900 align-bottom">
                      <Link href={turfPath(t)} className="hover:text-accent-700 cursor-pointer">
                        {t.name}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.rows.map((row) => (
                  <tr key={row.label} className="align-top border-t border-primary-100">
                    <td className="sticky left-0 bg-white px-3 py-2 text-primary-500 font-medium">{row.label}</td>
                    {turfs.map((t, i) => (
                      <td key={t.id} className="px-3 py-2 text-primary-800">
                        {row.values[i] ?? "Not listed"}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="align-top border-t border-primary-100 bg-accent-50/60">
                  <td className="sticky left-0 bg-accent-50 px-3 py-2 text-primary-500 font-medium">Best for</td>
                  {turfs.map((t, i) => (
                    <td key={t.id} className="px-3 py-2 font-semibold text-accent-800">
                      {c.best_for[i] ?? ""}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          {c.caveats && <p className="px-3 py-2 text-[11px] text-primary-400 border-t border-primary-100">{c.caveats}</p>}
        </div>
      )}
      <div className="mt-3">
        <Row>
          {turfs.map((t) => (
            <TurfMiniCard key={t.id} turf={t} />
          ))}
        </Row>
      </div>
    </div>
  );
}

/** Hand the sentence to the game wizard, which drafts the form from it. */
function CreateGameCard({ draft }: { draft: string }) {
  const { closePanel } = useAsk();
  return (
    <Link
      href={`/game/create?draft=${encodeURIComponent(draft)}`}
      onClick={closePanel}
      className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-accent-500 hover:bg-accent-600 text-white text-[14px] font-semibold transition-colors"
    >
      Set up this game <ArrowRight className="w-4 h-4" />
    </Link>
  );
}

/**
 * A turf owner's answer (lib/ask/ownerHelp.ts): the steps myTapturf has, then
 * its buttons. A claim link or myTapturf opens in place of the chat; the
 * email is a plain mailto. For a turf we don't list it also offers the form
 * that sends its details to the team (ListingForm).
 */
function OwnerHelpCard({ owner }: { owner: NonNullable<AskResponse["owner"]> }) {
  const { closePanel } = useAsk();
  const pill = (primary?: boolean) =>
    `press-tight inline-flex items-center gap-1.5 min-h-11 py-2 px-4 rounded-full text-[14px] font-semibold leading-snug cursor-pointer transition-colors ${
      primary ? "bg-accent-500 hover:bg-accent-600 text-white" : "bg-primary-100 hover:bg-primary-200 text-primary-900"
    }`;
  return (
    <div className="rounded-2xl border border-primary-200 bg-white px-4 py-3.5 space-y-3">
      {owner.steps.length > 0 && (
        <ol className="space-y-2">
          {owner.steps.map((s, i) => (
            <li key={s} className="flex gap-2.5 text-[14px] text-primary-800 leading-snug">
              <span aria-hidden className="mt-px size-5 shrink-0 rounded-full bg-accent-50 text-accent-800 text-[11px] font-semibold inline-flex items-center justify-center">
                {i + 1}
              </span>
              <span className="min-w-0">{s}</span>
            </li>
          ))}
        </ol>
      )}
      {owner.notes.map((n) => (
        <p key={n} className="text-[13px] text-primary-600 leading-snug">
          {n}
        </p>
      ))}
      {owner.send && <ListingForm name={owner.send.name} city={owner.send.city} startOpen={owner.send.open} />}
      <div className="flex flex-wrap gap-2 pt-0.5">
        {owner.links.map((l) =>
          l.href.startsWith("/") ? (
            <Link key={l.href} href={l.href} onClick={closePanel} className={pill(l.primary)}>
              {l.label} {l.primary && <ArrowRight className="w-4 h-4 shrink-0" />}
            </Link>
          ) : (
            <a key={l.href} href={l.href} className={pill(l.primary)}>
              {l.label}
            </a>
          ),
        )}
      </div>
    </div>
  );
}

/** One of the free cricket tools, or the player auction, opened in place of the chat. */
function ToolCard({ tool }: { tool: { slug: string; name: string; tagline: string; href: string; note?: string } }) {
  const { closePanel } = useAsk();
  return (
    <Link href={tool.href} onClick={closePanel} className="press-tight flex items-center gap-3 rounded-2xl border border-primary-200 bg-white px-4 py-3 hover:border-accent-400 transition-colors">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-primary-900 text-[15px]">{tool.name}</span>
        <span className="block text-[13px] text-primary-500">{tool.tagline} {tool.note ?? "Free, no sign-in."}</span>
      </span>
      <ArrowRight className="w-4 h-4 text-accent-600 shrink-0" />
    </Link>
  );
}
