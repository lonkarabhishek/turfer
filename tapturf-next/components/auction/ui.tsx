"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import { money } from "@/lib/auction/rules";
import { ROLE_LABEL, ROLE_SHORT, type Auction, type Player, type Role, type Team, type Unit } from "@/lib/auction/types";
import { atLine, atMs, indiaDay } from "@/lib/auction/when";
import { imageUrl } from "./api";

/**
 * The auction room's small parts, shared by every screen so a team, a
 * player, an amount and the clock look the same on the projector, a
 * phone and the desk. The dark stage's own styles are in app/globals.css
 * (.auction-arena and friends).
 */

/** Black or white, whichever reads on this colour. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#0b0f1a" : "#ffffff";
}

/** Up to three letters for a name: its short code, else its words' first letters. */
export function initials(name: string, short?: string | null): string {
  if (short) return short;
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

/** The stage: dark, with its own colours, wherever it is put. */
export function Arena({ children, className = "", beams = false, style }: { children: ReactNode; className?: string; beams?: boolean; style?: CSSProperties }) {
  return (
    <div className={`auction-arena ${/\b(fixed|absolute|sticky)\b/.test(className) ? "" : "relative"} ${className}`} style={style}>
      {beams && <div className="auction-beams" aria-hidden />}
      {children}
    </div>
  );
}

/** An amount in the auction's unit. */
export function Amount({ value, unit, className = "" }: { value: number | null | undefined; unit: Unit; className?: string }) {
  return <span className={`auction-num ${className}`}>{money(value, unit)}</span>;
}

/**
 * An amount as a headline: the number large, its unit small beside it ("₹" before, "pts" after), on one line.
 * Long numbers are set a little smaller so they never wrap or run off the stage.
 */
export function BigAmount({ value, unit, className = "", gold = true }: { value: number | null | undefined; unit: Unit; className?: string; gold?: boolean }) {
  const text = money(value, unit);
  const m = /^(₹)?(.*?)( pts)?$/.exec(text) ?? [text, "", text, ""];
  const main = m[2] ?? text;
  const shrink = main.length > 9 ? 0.62 : main.length > 6 ? 0.8 : 1;
  return (
    <span className={`auction-num inline-flex items-baseline whitespace-nowrap font-black leading-[0.95] ${gold ? "auction-gold" : ""} ${className}`} aria-label={text}>
      {m[1] && <span style={{ fontSize: `${0.55 * shrink}em`, marginRight: "0.06em" }}>₹</span>}
      <span style={shrink === 1 ? undefined : { fontSize: `${shrink}em` }}>{main}</span>
      {m[3] && <span style={{ fontSize: "0.32em", marginLeft: "0.25em", fontWeight: 800, letterSpacing: "0.02em" }}>pts</span>}
    </span>
  );
}

/** A team's logo, or its colour with its letters. */
export function TeamMark({ code, team, size = 40, className = "" }: { code: string; team: Pick<Team, "id" | "name" | "short" | "color" | "logo">; size?: number; className?: string }) {
  const [broken, setBroken] = useState(0);
  const box: CSSProperties = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) };
  if (team.logo > 0 && broken !== team.logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl(code, "t", team.id, team.logo)} alt="" width={size} height={size} onError={() => setBroken(team.logo)} className={`rounded-full object-cover bg-white/10 shrink-0 ${className}`} style={box} />;
  }
  return (
    <span aria-hidden className={`inline-flex items-center justify-center rounded-full font-extrabold tracking-tight shrink-0 ${className}`} style={{ ...box, background: team.color, color: inkOn(team.color) }}>
      {initials(team.name, team.short)}
    </span>
  );
}

/** A player's photo, or their letters on a quiet gradient. */
export function PlayerPhoto({ code, player, size = 56, className = "", rounded = "rounded-2xl" }: { code: string; player: Pick<Player, "id" | "name" | "photo">; size?: number | "fill"; className?: string; rounded?: string }) {
  const [broken, setBroken] = useState(0);
  const box: CSSProperties = size === "fill" ? { width: "100%", height: "100%" } : { width: size, height: size };
  if (player.photo > 0 && broken !== player.photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl(code, "p", player.id, player.photo)} alt="" onError={() => setBroken(player.photo)} className={`${rounded} object-cover bg-white/10 shrink-0 ${className}`} style={box} />;
  }
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center ${rounded} font-extrabold shrink-0 ${className}`}
      style={{ ...box, background: "linear-gradient(145deg, #334155, #0f172a)", color: "#e2e8f0", ...(size === "fill" ? { containerType: "size" as const } : { fontSize: Math.max(11, Math.round(size * 0.36)) }) }}
    >
      {/* Filling a box of any size: the letters are sized by the box itself (cqw), never by the window. */}
      {size === "fill" ? <span style={{ fontSize: "36cqw", lineHeight: 1 }}>{initials(player.name)}</span> : initials(player.name)}
    </span>
  );
}

const ROLE_TINT: Record<Role, string> = { bat: "#38bdf8", bowl: "#f472b6", all: "#a3e635", wk: "#fbbf24" };

export function RoleBadge({ role, long = false, className = "" }: { role: Role | null; long?: boolean; className?: string }) {
  if (!role) return null;
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${className}`} style={{ background: `${ROLE_TINT[role]}22`, color: ROLE_TINT[role], border: `1px solid ${ROLE_TINT[role]}55` }}>
      {long ? ROLE_LABEL[role] : ROLE_SHORT[role]}
    </span>
  );
}

/** "12 matches · 340 runs · 9 wickets", only what was given. */
export function statsLine(p: Pick<Player, "stats">): string {
  const s = p.stats;
  const parts: string[] = [];
  if (s.matches !== undefined) parts.push(`${s.matches} ${s.matches === 1 ? "match" : "matches"}`);
  if (s.runs !== undefined) parts.push(`${s.runs} runs`);
  if (s.wickets !== undefined) parts.push(`${s.wickets} ${s.wickets === 1 ? "wicket" : "wickets"}`);
  return parts.join(" · ");
}

/**
 * The lot's clock: a ring that empties, with the seconds in it. Red and
 * beating in the last five seconds; "Paused" while paused.
 */
export function ClockRing({ left, total, paused, size = 96, className = "" }: { left: number | null; total: number; paused: boolean; size?: number | string; className?: string }) {
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const urgent = !paused && secs <= 5;
  const color = paused ? "#94a3b8" : urgent ? "#f43f5e" : secs <= 10 ? "#fb923c" : "#f5c451";
  // Drawn whole in one SVG, so it scales with whatever width it is given (a number of pixels, or any CSS length).
  return (
    <div className={`relative aspect-square shrink-0 ${urgent && secs > 0 ? "auction-urgent" : ""} ${className}`} style={{ width: size }} role="timer" aria-label={paused ? `Paused with ${secs} seconds left` : `${secs} seconds left`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="7" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 50 50)" style={{ transition: "stroke-dashoffset 120ms linear, stroke 200ms" }} />
        <text x="50" y="58" textAnchor="middle" fontSize="38" fontWeight="800" fill={color} style={{ fontVariantNumeric: "tabular-nums" }}>
          {secs}
        </text>
        <text x="50" y="74" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#94a3b8" letterSpacing="1.5">
          {paused ? "PAUSED" : secs <= 0 ? "TIME UP" : "SEC"}
        </text>
      </svg>
    </div>
  );
}

/** Live, or catching up: a dot and a word. */
export function LiveDot({ joined, stale, live = true, className = "" }: { joined: boolean; stale: boolean; /** The auction is going on: before it starts and after it ends the word is "Connected", not "Live". */ live?: boolean; className?: string }) {
  const word = live ? "Live" : "Connected";
  const [label, color] = stale ? ["Reconnecting", "#fb923c"] : joined ? [word, "#22c55e"] : [word, "#f5c451"];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest ${className}`} style={{ color }} title={stale ? "Trying to reach TapTurf" : joined ? "Updates arrive as they happen" : "Updating every few seconds"}>
      <span className="relative flex h-2 w-2">
        {!stale && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: color }} />}
        <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color }} />
      </span>
      {label}
    </span>
  );
}

/** What the auction is doing, in a word, for a header. */
export function statusWord(a: Pick<Auction, "status" | "paused" | "lot">): string {
  if (a.status === "setup") return "Starting soon";
  if (a.status === "done") return "Auction complete";
  if (a.status === "removed") return "Taken down";
  if (a.paused) return "Paused";
  return a.lot ? "Bidding open" : "Next player soon";
}

export const teamOf = (a: Pick<Auction, "teams">, id: number | null | undefined): Team | null => (id ? (a.teams.find((t) => t.id === id) ?? null) : null);
export const playerOf = (a: Pick<Auction, "players">, id: number | null | undefined): Player | null => (id ? (a.players.find((p) => p.id === id) ?? null) : null);

/** The first moment of India's day at `ms`: all a day's words ("Today", "Tomorrow") go by. */
const indiaDayStart = (ms: number): number => atMs(indiaDay(ms));

/**
 * India's today, as the first moment of its day (ms), for words like
 * "Today" and "Tomorrow". The first paint counts from `start`, the
 * server's clock when it rendered the page, so its HTML and the
 * browser's first render say the same; after that from `clock` (the
 * auction's own measure of the server's time where a page has one, else
 * this device's), looked at again every minute and when the tab comes
 * back, so a page left open over midnight in India changes its words.
 * With no `start` (a page the server knows no time for) it is null until
 * the page is awake.
 */
export function useToday(start: number | null, clock: () => number = Date.now): number | null {
  const [today, setToday] = useState<number | null>(() => (start === null ? null : indiaDayStart(start)));
  useEffect(() => {
    const look = () => setToday(indiaDayStart(clock()));
    const first = setTimeout(look, 0);
    const every = setInterval(look, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") look();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(every);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [clock]);
  return today;
}

/**
 * "Auction day: Sun 13 Dec, 6:30 pm", in India's time, where an auction is
 * introduced: only when its organiser gave a day and it is still to start
 * (lib/auction/when.ts atLine); nothing otherwise, so a page without one
 * looks as it did. `keepPast`: the organiser's desk, which still shows a
 * day that has gone by.
 */
export function AuctionDay({ auction, start, clock, keepPast = false, className = "" }: { auction: Pick<Auction, "status" | "settings">; start: number; clock?: () => number; keepPast?: boolean; className?: string }) {
  const today = useToday(start, clock);
  const line = today === null ? null : atLine(auction.settings.at, auction.status, today, keepPast);
  if (!line) return null;
  return (
    <p className={`flex items-center gap-1.5 ${className}`}>
      <CalendarDays className="h-[1em] w-[1em] shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{line}</span>
    </p>
  );
}
