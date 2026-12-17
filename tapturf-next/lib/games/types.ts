import type { Game, GameRequest } from "../../types/game";
import type { Notification } from "../../types/notification";
import type { Repeat, RepeatEnds, RepeatRule } from "./repeat";

/**
 * The games API (lib/games/server.ts has the routes, lib/games/client.ts
 * the browser's calls). Every write and every private read goes through
 * it for the signed-in caller; the browser never names a user id.
 *
 *   POST   /api/games                     create (CreateGameBody)
 *   PATCH  /api/games/[id]                the host's edit, a venue move too (GameChanges)
 *   POST   /api/games/[id]/cancel         the host calls it off
 *   GET    /api/games/[id]/removal        the host: what deleting it would do (lib/games/remove.ts Removal)
 *   DELETE /api/games/[id]                the host deletes it: called off if it hasn't started (its players are told), then hidden from everyone
 *   GET    /api/games/[id]/tags           the host: the tagged players still to answer; anyone else: whether they are one
 *   POST   /api/games/[id]/tags           { answer }: a tagged player's answer: "yes" | "no" before the game, "played" | "not_played" once it is over
 *   POST   /api/games/[id]/updates        { text }: the host posts an update (its players and waiting requests are told)
 *   DELETE /api/games/[id]/updates/[u]    the host takes one back
 *   GET    /api/games/[id]/requests       the host: every request; anyone else: their own
 *   POST   /api/games/[id]/requests       ask to join ({ note })
 *   PATCH  /api/game-requests/[id]        the host: { action: "accept" | "decline" }
 *   DELETE /api/game-requests/[id]        the requester takes back a pending one
 *   GET    /api/game-requests?mine=1      my requests; ?incoming=1: pending ones on my games
 *   GET    /api/notifications             mine, and the unread count; ?count=unread: the count only
 *   POST   /api/notifications             { read: <id> | "all" }
 *   POST   /api/game-series               start a repeat (CreateSeriesBody): its first games go up
 *   GET    /api/game-series               my repeats; ready: false until the database has them
 *   POST   /api/game-series/[id]/stop     { cancel }: no more games; cancel: also its games not started yet
 * A game page reads its repeat itself (public.game_series_public, the anon key), as it reads the game.
 */

/**
 * A venue not on TapTurf, as its host typed it (lib/games/otherVenue.ts,
 * 20261103_game_other_venue.sql): name, address and city; the area and a
 * Google Maps link may be left out.
 */
export type TypedVenueFields = {
  venue_name: string;
  venue_address: string;
  venue_area?: string | null;
  /** A city id ("pune") when it is one, else the host's words. */
  venue_city: string;
  venue_maps_url?: string | null;
};

/** What a create sends: the games columns the host picks, and a place: a listed turf (turf_id) or a typed venue, never both. */
export type CreateGameBody = Partial<TypedVenueFields> & {
  turf_id?: string;
  sport: string;
  skill_level: Game["skill_level"];
  max_players: number;
  date: string;
  start_time: string;
  end_time: string;
  price_per_player: number;
  description?: string | null;
  turf_booked?: boolean;
  /** "" or +91 and 10 digits: the number players can WhatsApp. */
  host_phone?: string;
} & ConfirmedFields;

/**
 * Already confirmed (lib/games/confirmed.ts, 20261117_game_confirmed.sql): friends' names as the host typed them,
 * how many more without a name, and TapTurf players to tag by their public username. All take a spot at once.
 */
export type ConfirmedFields = Partial<{
  confirmed_names: string[];
  confirmed_extra: number;
  confirmed_tags: string[];
}>;

/**
 * A tagged player still to answer, as the game's host reads them. u: their public username, when tagging is still on.
 * shown (20261118_game_tags_shown.sql): the page names them to everyone; false for a tag from before that file or a
 * player who turned tagging off since; absent before the file.
 */
export type GameTag = { id: string; name: string; photo: string | null; u: string | null; shown?: boolean };

/** What the edit sheet can change. A move: another listed turf (turf_id), or a typed venue (all its fields at once, never with turf_id). */
export type GameChanges = Partial<TypedVenueFields> & Partial<{
  date: string;
  start_time: string;
  end_time: string;
  max_players: number;
  price_per_player: number;
  description: string | null;
  turf_booked: boolean;
  skill_level: Game["skill_level"];
  /** A move: another listed turf. */
  turf_id: string;
  /** Waiting tags to take back, by id (GameTag.id). */
  confirmed_untag: string[];
}> & ConfirmedFields;

/** Starting a repeat: the first game (its date is the first day) and how it repeats (lib/games/repeat.ts). */
export type CreateSeriesBody = { game: CreateGameBody; repeat: Repeat };

/** A repeat as its host reads it (20261102_game_series.sql game_series_json; the venue keys from 20261103_game_other_venue.sql). */
export type GameSeries = {
  id: string;
  /** Null for a repeat at a typed venue. */
  turf_id: string | null;
  venue_name?: string | null;
  venue_address?: string | null;
  venue_area?: string | null;
  venue_city?: string | null;
  venue_maps_url?: string | null;
  sport: string;
  skill_level: Game["skill_level"];
  max_players: number;
  start_time: string;
  end_time: string;
  price_per_player: number;
  rule: RepeatRule;
  starts_on: string;
  ends: RepeatEnds;
  /** Still putting games up. ended: why not: the host stopped it, or it had no day left. */
  active: boolean;
  ended: "stopped" | "done" | null;
  stopped_at: string | null;
  created_at: string;
  /** In the host's list: its games still to play, how many of them have not started (what a stop that cancels calls off), and the soonest. */
  upcoming?: number;
  unstarted?: number;
  next?: { id: string; date: string; start_time: string } | null;
};

/** What any game page shows of its repeat. */
export type SeriesInfo = Pick<GameSeries, "id" | "rule" | "starts_on" | "ends" | "start_time" | "end_time" | "active">;

/**
 * Why a games route said no (the body's reason, next to its error).
 * many: 3 repeats running already; not_ready: the database has no repeats yet;
 * venue_off: the database takes no typed venues yet (before 20261103_game_other_venue.sql);
 * confirmed_off: nor confirmed people (before 20261117_game_confirmed.sql);
 * updates_off: nor updates (before 20261118_game_updates.sql); updates_full: the game has 20 already;
 * others: a game played with other people can't be deleted (players: how many);
 * remove_off: the database deletes no games yet (before 20261122_game_remove.sql).
 */
export type GameRefusal = "gone" | "not_host" | "own" | "closed" | "full" | "joined" | "pending" | "answered" | "too_few" | "venue" | "many" | "not_ready" | "venue_off" | "confirmed_off" | "updates_off" | "updates_full" | "others" | "remove_off" | "abusive_text";

export type GameErrorBody = { error: string; reason?: GameRefusal; field?: string; players?: number; status?: string };

export type GameResponse = { r: "ok"; game: Game; notified?: number };
export type RequestsForResponse =
  | { host: true; requests: GameRequest[] }
  | { host: false; mine: { id: string; status: GameRequest["status"] } | null };
export type TagsForResponse = { host: true; tags: GameTag[] } | { host: false; mine: "pending" | null; shown?: boolean };
export type UpdatesResponse = { r: "ok"; updates: { id: string; at: string; text: string }[]; notified?: number };
export type TagAnsweredResponse = { r: "ok"; status: "yes" | "no"; current_players: number | null };
export type RequestSentResponse = { r: "ok"; request: { id: string; status: GameRequest["status"]; created_at: string } };
export type RequestAnsweredResponse = { r: "ok"; status: "accepted" | "declined"; current_players: number };
export type RequestsResponse = { requests: GameRequest[] };
export type NotificationsResponse = { notifications: Notification[]; unread: number };
export type UnreadResponse = { unread: number };
export type MarkedResponse = { r: "ok"; marked: number };
export type SeriesCreatedResponse = { r: "ok"; series: GameSeries; games: Game[]; made: number };
export type SeriesListResponse = { ready: boolean; series: GameSeries[] };
export type SeriesStoppedResponse = { r: "ok"; series: GameSeries; cancelled: number };
