import { cleanText, junkName } from "./payload";
import { PHOTO_LINK_HEADING, photoLinkOf } from "./photoLink";
import { MAX_AMOUNT, MAX_IMPORT, NOTE_MAX, PLAYER_MAX, SET_MAX, STAT_MAX, type PlayerInput, type Role } from "./types";
import type { Cell } from "./xlsx";

/**
 * A sheet of players (a CSV, or an Excel file's first sheet) read into
 * players to add. The first row may be headings, in any order and in
 * everyday words ("Player Name", "Base Price", "Category"); with no
 * headings the columns are name, role, base price, set. A row that cannot
 * be a player is skipped and said so, never guessed. A "Photo Link" column
 * (photoLink.ts) gives a web link to the player's picture: it is read here
 * and fetched after the players are added, and a link that cannot be used
 * costs the player only the photo, never their row. Pure, relative imports
 * only (npm run test:auction).
 */

/** CSV as rows of text: quoted fields, doubled quotes, commas, semicolons or tabs between fields, any line ending. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.slice(0, src.search(/\r|\n|$/));
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const sep = count("\t") > count(",") && count("\t") >= count(";") ? "\t" : count(";") > count(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Blank rows stay where they are, so a row's number here is its number in the sheet; only trailing ones go.
  while (rows.length > 0 && rows[rows.length - 1].every((c) => c.trim() === "")) rows.pop();
  return rows;
}

type Column = "name" | "role" | "base" | "set" | "matches" | "runs" | "wickets" | "note" | "photo";

const HEADINGS: [Column, RegExp][] = [
  ["name", /^(player|players?\s*name|name|full\s*name|player\s*full\s*name)$/],
  ["role", /^(role|playing\s*role|type|skill|speciali[sz]ation|player\s*type)$/],
  ["base", /^(base|base\s*price|price|base\s*value|starting\s*price|base\s*points?|points)$/],
  ["set", /^(set|category|group|auction\s*set|pool|grade|tier)$/],
  ["matches", /^(matches|mat|m|games|played)$/],
  ["runs", /^(runs|r|total\s*runs)$/],
  ["wickets", /^(wickets|wkts?|w|total\s*wickets)$/],
  ["note", /^(note|notes|about|remarks?|comment|info|team|club|area)$/],
  ["photo", /^((player\s*|profile\s*|your\s*)?(photo|photograph|picture|pic|image|dp)s?(\s*(link|url|address))?|upload\s*(your\s*|player\s*)?(photo|picture|image)|(photo|image)\s*upload)$/],
];

/** A heading as plain lower-case words; "(Optional)" after one says nothing about which column it is. */
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/ (optional|if any)$/, "");

/** Which column is which, when the row reads as headings (it must name the name column). */
export function readHeadings(row: string[]): Partial<Record<Column, number>> | null {
  const map: Partial<Record<Column, number>> = {};
  row.forEach((cell, i) => {
    const h = norm(cell);
    for (const [col, re] of HEADINGS) {
      if (map[col] === undefined && re.test(h)) {
        map[col] = i;
        break;
      }
    }
  });
  return map.name === undefined ? null : map;
}

/** "Batsman", "all rounder", "WK", "keeper": the role it means, or null. */
export function readRoleText(v: string): Role | null {
  const s = norm(v);
  if (!s) return null;
  if (/keep|^wk|wicket\s*k/.test(s)) return "wk";
  if (/all|^ar$/.test(s)) return "all";
  if (/bowl|pace|spin|fast/.test(s)) return "bowl";
  if (/bat|opener/.test(s)) return "bat";
  return null;
}

/** "2,000", "₹2000", "2k", "1.5 L", "2 lakh", "1 cr", "1.25 crore": the whole number it means, or null. */
export function readAmount(v: string | number | null | undefined): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 && Math.round(v) <= MAX_AMOUNT ? Math.round(v) : null;
  if (typeof v !== "string") return null;
  const s = v.toLowerCase().replace(/[₹,\s]|rs\.?|inr|pts?|points?/g, "");
  const m = /^([0-9]*\.?[0-9]+)(k|l|lac|lakh|lakhs|cr|crore|crores|m)?$/.exec(s);
  if (!m) return null;
  const mult = m[2] === "k" ? 1_000 : m[2] === "m" ? 1_000_000 : m[2]?.startsWith("l") ? 100_000 : m[2]?.startsWith("c") ? 10_000_000 : 1;
  const n = Math.round(parseFloat(m[1]) * mult);
  return Number.isSafeInteger(n) && n >= 0 && n <= MAX_AMOUNT ? n : null;
}

const count = (v: string): number | undefined => {
  const n = readAmount(v);
  return n !== null && n <= STAT_MAX ? n : undefined;
};

export type SheetRead = {
  players: PlayerInput[];
  /** Rows left out, by their number in the sheet (from 1), and why. */
  skipped: { row: number; why: string }[];
  /** Whether the first row was read as headings. */
  headed: boolean;
  /** Rows past the limit, not read. */
  over: number;
  /** Each player's photo link, in the players' own order: the https address to fetch, or null for none. */
  photos: (string | null)[];
  /** Rows whose photo cell is no link that can be opened: the player is added, without a photo. */
  badPhotos: { row: number; name: string }[];
};

/**
 * Why a chosen file can't be a players sheet, from its first bytes, name and type, or null when it may be one (a CSV,
 * a text file or an Excel workbook). The site owner, 19 Dec 2026: a picture chosen in the import was read as text and
 * became 400 "players". Pictures, PDFs and other files that aren't text are refused here, before anything is read.
 */
export function notASheet(head: Uint8Array, name: string, type: string): string | null {
  const b = (i: number) => head[i] ?? -1;
  const ascii = (from: number, s: string) => [...s].every((c, i) => b(from + i) === c.charCodeAt(0));
  const picture =
    /^image\//i.test(type) ||
    /\.(png|jpe?g|gif|webp|heic|heif|bmp|svg|ico|tiff?)$/i.test(name) ||
    (b(0) === 0x89 && ascii(1, "PNG")) ||
    (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) ||
    ascii(0, "GIF8") ||
    (ascii(0, "RIFF") && ascii(8, "WEBP")) ||
    ascii(4, "ftyp");
  if (picture) return "That's a picture, not a players sheet. Choose the .csv or .xlsx file with your players' names.";
  if (ascii(0, "%PDF") || /\.pdf$/i.test(name)) return "That's a PDF. Save the players' list as .csv or .xlsx and choose that.";
  return null;
}

/** Whether text read from a file is really something else: a picture drawn in SVG or HTML, or bytes that aren't text. */
export function notSheetText(text: string): string | null {
  const start = text.replace(/^\uFEFF/, "").trimStart().slice(0, 300).toLowerCase();
  if (/^<(\?xml|svg|!doctype|html)/.test(start) || start.includes("<svg")) return "That's a picture, not a players sheet. Choose the .csv or .xlsx file with your players' names.";
  const sample = text.slice(0, 20000);
  const broken = (sample.match(/[\uFFFD\u0000]/g) ?? []).length;
  if (broken > 0 && broken / Math.max(1, sample.length) > 0.002) return "That file isn't a players sheet. Choose a .csv or .xlsx file with your players' names.";
  return null;
}

/** The sheet's rows as players. Names already on the list (pass them, lower case) are skipped as doubles, as are doubles inside the sheet. */
export function sheetPlayers(rows: (string | Cell)[][], have: Set<string> = new Set()): SheetRead {
  const text = rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c))));
  const first = text[0] ?? [];
  const headings = readHeadings(first);
  const cols: Partial<Record<Column, number>> = headings ?? { name: 0, role: 1, base: 2, set: 3 };
  const body = headings ? text.slice(1) : text;
  const offset = headings ? 2 : 1;
  const players: PlayerInput[] = [];
  const skipped: SheetRead["skipped"] = [];
  const photos: SheetRead["photos"] = [];
  const badPhotos: SheetRead["badPhotos"] = [];
  const seen = new Set(have);
  let over = 0;
  body.forEach((r, i) => {
    const at = (c: Column) => (cols[c] === undefined ? "" : (r[cols[c] as number] ?? "").trim());
    if (r.every((c) => c.trim() === "")) return;
    const rowNo = i + offset;
    const name = cleanText(at("name"), PLAYER_MAX);
    if (!name) return void skipped.push({ row: rowNo, why: at("name") ? "The name is too long." : "No name." });
    if (junkName(name)) return void skipped.push({ row: rowNo, why: "That row isn't a name." });
    if (seen.has(name.toLowerCase())) return void skipped.push({ row: rowNo, why: `${name} is already on the list.` });
    if (players.length >= MAX_IMPORT) return void over++;
    const baseText = at("base");
    const base = baseText === "" ? null : readAmount(baseText);
    if (baseText !== "" && (base === null || base < 1)) return void skipped.push({ row: rowNo, why: `${name}: "${baseText.slice(0, 20)}" is not a price.` });
    const stats: PlayerInput["stats"] = {};
    const m = count(at("matches"));
    const runs = count(at("runs"));
    const w = count(at("wickets"));
    const note = cleanText(at("note"), NOTE_MAX);
    if (m !== undefined) stats.matches = m;
    if (runs !== undefined) stats.runs = runs;
    if (w !== undefined) stats.wickets = w;
    if (note) stats.note = note;
    const link = photoLinkOf(at("photo"));
    if (link === "bad") badPhotos.push({ row: rowNo, name });
    photos.push(link === "bad" ? null : link);
    seen.add(name.toLowerCase());
    players.push({ name, role: readRoleText(at("role")), set: cleanText(at("set"), SET_MAX), base, stats, username: null });
  });
  return { players, skipped, headed: headings !== null, over, photos, badPhotos };
}

/** A sheet to start from: the headings and two rows to type over. The photo cells are empty: a made-up link would only fail to open. */
export const SAMPLE_ROWS: Cell[][] = [
  ["Name", "Role", "Base price", "Set", "Matches", "Runs", "Wickets", "Note", PHOTO_LINK_HEADING],
  ["Rohan Patil", "Batter", 2000, "Set A", 24, 610, 2, "Opens the batting", ""],
  ["Imran Shaikh", "All-rounder", 3000, "Marquee", 31, 420, 28, "", ""],
];
/** The sample's column widths in Excel, one per heading. */
export const SAMPLE_WIDTHS = [24, 14, 12, 12, 10, 10, 10, 28, 44];
/** The columns the reader knows, as the import screen lists them. */
export const SHEET_COLUMNS = "Name, Role, Base price, Set, Matches, Runs, Wickets, Note, Photo Link";

/** Rows as CSV text: every field that needs quotes gets them; a leading = + - @ is made plain text so a sheet app runs no formula. */
export function toCsv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    if (v === null) return "";
    if (typeof v === "number") return String(v);
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
