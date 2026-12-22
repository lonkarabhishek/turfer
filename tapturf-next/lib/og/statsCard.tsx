import { ImageResponse } from "next/og";
import type { Career } from "../stats/career";
import type { PublicPassport } from "../profile/passport";
import { loadPublicPassport, readPublicProfile } from "../profile/publicProfile";
import { loadPublicCricket } from "../stats/importServer";
import { ogText } from "./gameCard";

/**
 * GET /api/og/stats/<username>: a player's stats as a picture to share (the site owner, 22 Dec 2026: "a user should be
 * able to share his stats easily", "we should be able to share stats for other players too", "stats sharing isnt on web
 * yet? Make it available for web too pls"). 1080 x 1350 PNG, the phone app's stats card drawn on the server: the name,
 * @username, matches, runs and wickets, best batting and bowling, boundaries, catches, Turfers and medals, a number that
 * is 0 left out. Only what the public profile page already shows, and only for a public profile (readPublicProfile, the
 * page's own read); anyone else gets a 404. Nothing stored; no photo, font or picture fetched. noindex, a minute on the CDN.
 */
export const STATS_CARD_SIZE = { width: 1080, height: 1350 } as const;
const FOREST = "#17241C";
const CREAM = "#F6F1E7";
const MUTED = "#9DB8A4";
const LILAC = "#B9A6E0";

export type StatsFacts = { name: string; username: string; career: Career | null; passport: PublicPassport | null };

const n0 = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The card's words, pure (lib/og/statsCard.test.ts). */
export function statsLines(f: StatsFacts): { kicker: string; big: { n: number; label: string }[]; rows: [string, string][] } {
  const c = f.career;
  const p = f.passport?.numbers ?? null;
  const medals = f.passport?.medals.length ?? 0;
  const turfers = n0(p?.turfers ?? 0);
  if (c && c.matches > 0) {
    const rows: [string, string][] = [];
    if (c.bat.best) rows.push(["Best batting", `${c.bat.best}${c.bat.sr && c.bat.sr !== "-" ? `  ·  SR ${c.bat.sr}` : ""}`]);
    if (c.bowl.best) rows.push(["Best bowling", `${c.bowl.best}${c.bowl.econ && c.bowl.econ !== "-" ? `  ·  Econ ${c.bowl.econ}` : ""}`]);
    if (n0(c.bat.fours) || n0(c.bat.sixes)) rows.push(["Boundaries", [n0(c.bat.fours) ? `${c.bat.fours} fours` : "", n0(c.bat.sixes) ? `${c.bat.sixes} sixes` : ""].filter(Boolean).join("  ·  ")]);
    if (n0(c.field.catches)) rows.push(["Fielding", plural(c.field.catches, "catch", "catches")]);
    if (turfers || medals) rows.push(["On TapTurf", [turfers ? plural(turfers, "Turfer") : "", medals ? plural(medals, "medal") : ""].filter(Boolean).join("  ·  ")]);
    return {
      kicker: "PLAYER STATS",
      big: [
        { n: c.matches, label: c.matches === 1 ? "Match" : "Matches" },
        { n: c.bat.runs, label: c.bat.runs === 1 ? "Run" : "Runs" },
        { n: c.bowl.wickets, label: c.bowl.wickets === 1 ? "Wicket" : "Wickets" },
      ],
      rows,
    };
  }
  return {
    kicker: "ON TAPTURF",
    big: [
      { n: n0(p?.games ?? 0), label: p?.games === 1 ? "Game" : "Games" },
      { n: turfers, label: turfers === 1 ? "Turfer" : "Turfers" },
      { n: medals, label: medals === 1 ? "Medal" : "Medals" },
    ].filter((x) => x.n > 0),
    rows: [],
  };
}

function StatsCard({ f }: { f: StatsFacts }) {
  const l = statsLines(f);
  const name = ogText(f.name);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: FOREST, padding: 80, color: CREAM, fontFamily: "Noto Sans" }}>
      <div style={{ display: "flex", fontSize: 30, fontWeight: 800, letterSpacing: 6, color: MUTED }}>{l.kicker}</div>
      <div style={{ display: "flex", fontSize: 92, fontWeight: 900, lineHeight: 1.05, marginTop: 18 }}>{name.lost || !name.text ? `@${f.username}` : name.text}</div>
      {!name.lost && name.text ? <div style={{ display: "flex", fontSize: 38, fontWeight: 700, color: "rgba(246,241,231,0.75)", marginTop: 10 }}>{`@${f.username}`}</div> : null}
      {l.big.length ? (
        <div style={{ display: "flex", marginTop: 56, background: "rgba(0,0,0,0.25)", borderRadius: 40, padding: "36px 0" }}>
          {l.big.map((b) => (
            <div key={b.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
              <div style={{ display: "flex", fontSize: 96, fontWeight: 900, color: LILAC, lineHeight: 1 }}>{String(b.n)}</div>
              <div style={{ display: "flex", fontSize: 32, fontWeight: 700, color: MUTED, marginTop: 10 }}>{b.label}</div>
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", marginTop: 40 }}>
        {l.rows.map(([k, v]) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", borderTop: "2px solid rgba(246,241,231,0.18)", padding: "22px 0" }}>
            <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: MUTED }}>{k}</div>
            <div style={{ display: "flex", fontSize: 34, fontWeight: 800 }}>{ogText(v).text}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "rgba(246,241,231,0.7)" }}>{`tapturf.in/u/${f.username}`}</div>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 900, color: CREAM }}>TapTurf</div>
      </div>
    </div>
  );
}

const HEADERS = { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300", "X-Robots-Tag": "noindex" };

export async function statsCardAnswer(raw: string): Promise<Response> {
  let found;
  try {
    found = await readPublicProfile(raw);
  } catch {
    return new Response("unavailable", { status: 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  if (!found) return new Response("not found", { status: 404, headers: { "Cache-Control": "public, max-age=60, s-maxage=60", "X-Robots-Tag": "noindex" } });
  if ("movedTo" in found) return Response.redirect(new URL(`/api/og/stats/${encodeURIComponent(found.movedTo)}`, "https://www.tapturf.in"), 307);
  const u = found.profile.u;
  const [cricket, passport] = await Promise.all([loadPublicCricket(u).catch(() => ({ career: null })), loadPublicPassport(u).catch(() => null)]);
  return statsCardPng({ name: found.profile.name, username: u, career: cricket.career, passport }, HEADERS);
}

export function statsCardPng(f: StatsFacts, headers: Record<string, string> = HEADERS): ImageResponse {
  return new ImageResponse(<StatsCard f={f} />, { ...STATS_CARD_SIZE, headers });
}
