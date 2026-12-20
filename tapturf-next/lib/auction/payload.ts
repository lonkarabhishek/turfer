import { toSettings } from "./read";
import { settingsWhy } from "./rules";
import { readAt } from "./when";
import {
  AUCTION_SECRET_RE,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  MAX_AMOUNT,
  MAX_IMPORT,
  MAX_TEAMS,
  MIN_TEAMS,
  NAME_MAX,
  NOTE_MAX,
  OWNER_MAX,
  OWNER_TOKEN_RE,
  PLAYER_MAX,
  ROLES,
  SET_MAX,
  SHORT_MAX,
  STAT_MAX,
  TEAM_MAX,
  type CreateBody,
  type Op,
  type PlayerInput,
  type Role,
  type Settings,
  type Stats,
  type TeamInput,
} from "./types";

/**
 * What the routes take from a browser, read strictly: a body that is not
 * exactly an auction's is refused with the field that was off, before the
 * database is asked. The database checks everything again. Pure, relative
 * imports only (npm run test:auction).
 */

type Bad = { error: "bad"; field: string };
const bad = (field: string): Bad => ({ error: "bad", field });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Typed text made tidy: one line, single spaces, no control or direction characters. null when empty or too long. */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length >= 1 && s.length <= max ? s : null;
}

const optional = (v: unknown, max: number): string | null | undefined => {
  if (v === null || v === undefined || v === "") return null;
  return cleanText(v, max) ?? undefined;
};

const whole = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= lo && v <= hi ? v : null);

export function readSettings(v: unknown): Settings | Bad {
  // toSettings reads the auction day kindly (an old auction has none); one sent here that is no day is refused, not dropped.
  if (isObj(v) && v.at !== null && v.at !== undefined && readAt(v.at) === null) return bad("at");
  const s = toSettings(v);
  if (!s) return bad("settings");
  const why = settingsWhy(s);
  return why ? bad(why) : s;
}

export function readStats(v: unknown): Stats | null {
  if (v === null || v === undefined) return {};
  if (!isObj(v)) return null;
  const out: Stats = {};
  for (const k of ["matches", "runs", "wickets"] as const) {
    if (v[k] === null || v[k] === undefined) continue;
    const n = whole(v[k], 0, STAT_MAX);
    if (n === null) return null;
    out[k] = n;
  }
  const note = optional(v.note, NOTE_MAX);
  if (note === undefined) return null;
  if (note) out.note = note;
  return out;
}

export function readRole(v: unknown): Role | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  return typeof v === "string" && (ROLES as readonly string[]).includes(v) ? (v as Role) : undefined;
}

/**
 * A name that is no person's name: broken characters (what a picture or other non-text file turns into when it is read
 * as text) or markup. The site owner, 19 Dec 2026: an auction got 400 "players" read out of an image file.
 */
export function junkName(name: string): boolean {
  return /[\uFFFD<>]/.test(name);
}

export function readPlayer(v: unknown): PlayerInput | Bad {
  if (!isObj(v)) return bad("player");
  const name = cleanText(v.name, PLAYER_MAX);
  if (!name || junkName(name)) return bad("name");
  const role = readRole(v.role);
  if (role === undefined) return bad("role");
  const set = optional(v.set, SET_MAX);
  if (set === undefined) return bad("set");
  const base = v.base === null || v.base === undefined ? null : whole(v.base, 1, MAX_AMOUNT);
  if (v.base !== null && v.base !== undefined && base === null) return bad("base");
  const stats = readStats(v.stats);
  if (!stats) return bad("stats");
  const username = v.username === null || v.username === undefined || v.username === "" ? null : typeof v.username === "string" && /^[a-z0-9_]{3,20}$/.test(v.username) ? v.username : undefined;
  if (username === undefined) return bad("username");
  return { name, role, set, base, stats, username };
}

export function readTeam(v: unknown, needPurse = false): TeamInput | Bad {
  if (!isObj(v)) return bad("team");
  const name = cleanText(v.name, TEAM_MAX);
  if (!name) return bad("team_name");
  const rawShort = typeof v.short === "string" ? v.short.trim().toUpperCase() : v.short;
  const short = rawShort === null || rawShort === undefined || rawShort === "" ? null : typeof rawShort === "string" && new RegExp(`^[A-Z0-9]{1,${SHORT_MAX}}$`).test(rawShort) ? rawShort : undefined;
  if (short === undefined) return bad("short");
  const color = typeof v.color === "string" && /^#[0-9a-fA-F]{6}$/.test(v.color) ? v.color.toLowerCase() : null;
  if (!color) return bad("color");
  const owner = optional(v.owner, OWNER_MAX);
  if (owner === undefined) return bad("owner");
  const purse = v.purse === null || v.purse === undefined ? null : whole(v.purse, 0, MAX_AMOUNT);
  if ((v.purse !== null && v.purse !== undefined && purse === null) || (needPurse && purse === null)) return bad("purse");
  return { name, short, color, owner, purse };
}

/** No two teams with the same name, in any case. */
function namesClash(teams: TeamInput[]): boolean {
  const seen = new Set<string>();
  for (const t of teams) {
    const k = t.name.toLowerCase();
    if (seen.has(k)) return true;
    seen.add(k);
  }
  return false;
}

export function readCreate(v: unknown): { ok: CreateBody } | Bad {
  if (!isObj(v)) return bad("body");
  if (typeof v.secret !== "string" || !AUCTION_SECRET_RE.test(v.secret)) return bad("secret");
  const name = cleanText(v.name, NAME_MAX);
  if (!name) return bad("name");
  const settings = readSettings(v.settings);
  if ("error" in settings) return settings;
  if (!Array.isArray(v.teams) || v.teams.length < MIN_TEAMS || v.teams.length > MAX_TEAMS) return bad("teams");
  const teams: TeamInput[] = [];
  for (const t of v.teams) {
    const team = readTeam(t);
    if ("error" in team) return team;
    teams.push(team);
  }
  if (namesClash(teams)) return bad("team_names");
  return { ok: { secret: v.secret, name, settings, teams } };
}

/** A picture as a browser sends it: a type we serve and base64 that decodes to real image bytes of that type. */
export function readImage(mime: unknown, data: unknown): { mime: string; data: string } | null {
  if (typeof mime !== "string" || !(IMAGE_TYPES as readonly string[]).includes(mime)) return null;
  if (typeof data !== "string" || data.length < 24 || data.length > Math.ceil((IMAGE_MAX_BYTES * 4) / 3) + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4 !== 0) return null;
  const head = decodeHead(data);
  if (!head) return null;
  const is = (sig: number[], at = 0) => sig.every((b, i) => head[at + i] === b);
  const ok = mime === "image/jpeg" ? is([0xff, 0xd8, 0xff]) : mime === "image/png" ? is([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) : is([0x52, 0x49, 0x46, 0x46]) && is([0x57, 0x45, 0x42, 0x50], 8);
  return ok ? { mime, data } : null;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
/** The first 12 bytes of base64 text, with no Buffer or atob (this file runs in both places). */
function decodeHead(data: string): number[] | null {
  const out: number[] = [];
  for (let i = 0; i + 4 <= 16 && i + 4 <= data.length; i += 4) {
    const n = [0, 1, 2, 3].map((j) => B64.indexOf(data[i + j]));
    if (n[0] < 0 || n[1] < 0) return null;
    out.push((n[0] << 2) | (n[1] >> 4));
    if (n[2] >= 0) out.push(((n[1] & 15) << 4) | (n[2] >> 2));
    if (n[3] >= 0) out.push(((n[2] & 3) << 6) | n[3]);
  }
  return out.length >= 12 ? out : null;
}

const id = (v: unknown, hi: number) => whole(v, 1, hi);

/** One change from the organiser's desk: the secret and the op, read whole. */
export function readOp(v: unknown): { ok: { secret: string; op: Op } } | Bad {
  if (!isObj(v)) return bad("body");
  if (typeof v.secret !== "string" || !AUCTION_SECRET_RE.test(v.secret)) return bad("secret");
  const secret = v.secret;
  const done = (op: Op) => ({ ok: { secret, op } });
  switch (v.op) {
    case "settings": {
      const name = cleanText(v.name, NAME_MAX);
      if (!name) return bad("name");
      const settings = readSettings(v.settings);
      if ("error" in settings) return settings;
      return done({ op: "settings", name, settings, ...(v.purseAll === true ? { purseAll: true } : {}) });
    }
    case "link": {
      if (v.tournament === null || v.tournament === undefined) return done({ op: "link", tournament: null });
      return typeof v.tournament === "string" && /^[a-z0-9]{12}$/.test(v.tournament) ? done({ op: "link", tournament: v.tournament }) : bad("tournament");
    }
    case "team_add": {
      const t = readTeam(v);
      return "error" in t ? t : done({ op: "team_add", ...t });
    }
    case "team_edit": {
      const tid = id(v.id, MAX_TEAMS);
      const t = readTeam(v, true);
      if (tid === null) return bad("id");
      return "error" in t ? t : done({ op: "team_edit", id: tid, ...t, purse: t.purse as number });
    }
    case "team_remove":
    case "team_token": {
      const tid = id(v.id, MAX_TEAMS);
      return tid === null ? bad("id") : done({ op: v.op, id: tid });
    }
    case "team_owner_plays": {
      const tid = id(v.id, MAX_TEAMS);
      if (tid === null) return bad("id");
      return typeof v.plays === "boolean" ? done({ op: "team_owner_plays", id: tid, plays: v.plays }) : bad("plays");
    }
    case "team_tag": {
      const tid = id(v.id, MAX_TEAMS);
      if (tid === null) return bad("id");
      if (v.username === null || v.username === undefined || v.username === "") return done({ op: "team_tag", id: tid, username: null });
      return typeof v.username === "string" && /^[a-z0-9_]{3,20}$/.test(v.username) ? done({ op: "team_tag", id: tid, username: v.username }) : bad("username");
    }
    case "player_add": {
      const p = readPlayer(v);
      return "error" in p ? p : done({ op: "player_add", ...p });
    }
    case "players_add": {
      if (!Array.isArray(v.players) || v.players.length < 1 || v.players.length > MAX_IMPORT) return bad("players");
      const players: PlayerInput[] = [];
      for (const raw of v.players) {
        const p = readPlayer(raw);
        if ("error" in p) return p;
        players.push(p);
      }
      return done({ op: "players_add", players });
    }
    case "player_edit": {
      const pid = id(v.id, 5000);
      const p = readPlayer(v);
      if (pid === null) return bad("id");
      return "error" in p ? p : done({ op: "player_edit", id: pid, ...p });
    }
    case "player_remove":
    case "release": {
      const pid = id(v.id, 5000);
      return pid === null ? bad("id") : done({ op: v.op, id: pid });
    }
    case "approve":
    case "reject": {
      if (!Array.isArray(v.ids) || v.ids.length < 1 || v.ids.length > 500) return bad("ids");
      const ids = v.ids.map((x) => id(x, 5000));
      if (ids.some((x) => x === null)) return bad("ids");
      return done({ op: v.op, ids: ids as number[] });
    }
    case "retain": {
      const pid = id(v.id, 5000);
      const team = id(v.team, MAX_TEAMS);
      const price = whole(v.price, 0, MAX_AMOUNT);
      if (pid === null || team === null || price === null) return bad("retain");
      return done({ op: "retain", id: pid, team, price });
    }
    case "photo": {
      const kind = v.kind === "p" || v.kind === "t" ? v.kind : null;
      const pid = id(v.id, kind === "t" ? MAX_TEAMS : 5000);
      const img = readImage(v.mime, v.data);
      if (!kind || pid === null) return bad("id");
      if (!img) return bad("photo");
      return done({ op: "photo", kind, id: pid, ...img });
    }
    case "photo_clear": {
      const kind = v.kind === "p" || v.kind === "t" ? v.kind : null;
      const pid = id(v.id, kind === "t" ? MAX_TEAMS : 5000);
      if (!kind || pid === null) return bad("id");
      return done({ op: "photo_clear", kind, id: pid });
    }
    case "start":
    case "finish":
    case "again":
    case "remove":
    case "pause":
    case "resume":
    case "back":
      return done({ op: v.op });
    case "undo": {
      if (v.expect === undefined || v.expect === null) return done({ op: "undo" });
      const expect = whole(v.expect, 1, Number.MAX_SAFE_INTEGER);
      return expect === null ? bad("expect") : done({ op: "undo", expect });
    }
    case "open": {
      const player = id(v.player, 5000);
      return player === null ? bad("player") : done({ op: "open", player });
    }
    case "draw": {
      const set = optional(v.set, SET_MAX);
      return set === undefined ? bad("set") : done({ op: "draw", set });
    }
    case "bid": {
      const player = id(v.player, 5000);
      const team = id(v.team, MAX_TEAMS);
      const amount = whole(v.amount, 1, MAX_AMOUNT);
      if (player === null || team === null || amount === null) return bad("bid");
      return done({ op: "bid", player, team, amount });
    }
    case "sold":
    case "unsold": {
      const player = id(v.player, 5000);
      return player === null ? bad("player") : done({ op: v.op, player });
    }
    case "extend": {
      const seconds = whole(v.seconds, 1, 300);
      return seconds === null ? bad("seconds") : done({ op: "extend", seconds });
    }
    default:
      return bad("op");
  }
}

/** The op as the database function takes it: its name and its data. */
export function opData(op: Op): { p_op: string; p_data: Record<string, unknown> } {
  const { op: name, ...rest } = op;
  return { p_op: name, p_data: rest };
}

/** A bid from a team owner's phone. */
export function readBid(v: unknown): { ok: { token: string; player: number; amount: number } } | Bad {
  if (!isObj(v)) return bad("body");
  if (typeof v.token !== "string" || !OWNER_TOKEN_RE.test(v.token)) return bad("token");
  const player = id(v.player, 5000);
  const amount = whole(v.amount, 1, MAX_AMOUNT);
  if (player === null || amount === null) return bad("bid");
  return { ok: { token: v.token, player, amount } };
}

/** A player's own registration: a name, and whatever else they gave. */
export function readRegister(v: unknown): { ok: { name: string; role: Role | null; stats: Stats; photo?: { mime: string; data: string }; profile?: true } } | Bad {
  if (!isObj(v)) return bad("body");
  const name = cleanText(v.name, PLAYER_MAX);
  if (!name) return bad("name");
  // A name is a name: no link and no phone number reaches a public page through it.
  if (/https?:|www\.|\.com|\.in\b/i.test(name) || /\d{5,}/.test(name.replace(/\s/g, ""))) return bad("name");
  const role = readRole(v.role);
  if (role === undefined) return bad("role");
  const stats = readStats(v.stats);
  if (!stats) return bad("stats");
  if (stats.note && (/https?:|www\./i.test(stats.note) || /\d{7,}/.test(stats.note.replace(/[\s-]/g, "")))) return bad("note");
  // Asked for by the player: their own public TapTurf profile and medals on their card. Only a plain true is asking.
  const profile = v.profile === true ? { profile: true as const } : {};
  if (v.photo === null || v.photo === undefined) return { ok: { name, role, stats, ...profile } };
  if (!isObj(v.photo)) return bad("photo");
  const photo = readImage(v.photo.mime, v.photo.data);
  if (!photo) return bad("photo");
  return { ok: { name, role, stats, photo, ...profile } };
}
