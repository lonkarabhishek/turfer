import { oversOf } from "../cricket/rates";
import type { AwardRow } from "./awards";
import { fixtureTitle } from "./format";
import { formatLabel, type Resolution, type Resolved } from "./standings";
import type { TournamentSummary } from "./summary";
import type { Tournament } from "./types";

/**
 * A tournament's highlights reel (the site owner, 24 Dec 2026: "Can we make highlight reels for tournaments as
 * well?", then "Even more nicer", "Sexier"), made on the phone as the auction's video is (lib/auction/video.ts,
 * components/auction/results/): never uploaded or kept by TapTurf. The scenes say only what the tournament's page
 * says, from what the page already has: the table and the results (resolve()), the champion, the award rows
 * (awardRows) and the Summary's numbers and records (from the scorecards scored live). In order: the title card
 * (whole from the first frame, with the champions or the leaders on it), the numbers, quick cuts of the latest
 * results, the points table, the run and wicket leaders and the sixes, the records, the final as a face-off, the
 * champions' reveal, the awards, and the end card. A moment the data can't back is left out, never guessed.
 * Pure, relative imports only (npm run test:tournament).
 */

/** An Instagram Reel's own size; the auction video's sizes and encoder are shared (components/auction/results/videoEncode.ts). */
export const REEL = {
  width: 1080,
  height: 1920,
  fps: 30,
  bitrate: 4_500_000,
} as const;
export const REEL_SMALL = {
  width: 720,
  height: 1280,
  fps: 30,
  bitrate: 2_500_000,
} as const;
export const REEL_MAX_MS = 75_000;

/** A team as the reel draws it: its name, short letters and a colour of its own (tournament teams have none saved). */
export type ReelTeam = {
  id: number;
  name: string;
  short: string | null;
  color: string;
};
/** One innings as the scorecards show it: "142/6 (20)". */
export type ReelScore = string;
export type ReelMatch = {
  title: string;
  home: ReelTeam;
  away: ReelTeam;
  homeScore: ReelScore | null;
  awayScore: ReelScore | null;
  text: string;
  winner: number | null;
};
export type ReelPlayer = {
  name: string;
  team: string;
  big: string;
  label: string;
  line: string | null;
};

export type ReelScene =
  | {
      kind: "intro";
      ms: number;
      done: boolean;
      format: string;
      teams: number;
      played: number;
      total: number;
      champion: ReelTeam | null;
      leader: ReelTeam | null;
      shared: boolean;
    }
  | {
      kind: "numbers";
      ms: number;
      played: number;
      runs: number;
      wickets: number;
      sixes: number;
      fours: number;
    }
  | { kind: "result"; ms: number; match: ReelMatch; index: number; of: number }
  | {
      kind: "table";
      ms: number;
      rows: {
        team: ReelTeam;
        played: number;
        won: number;
        points: number;
        nrr: number | null;
      }[];
      over: boolean;
      qualify: number;
    }
  | { kind: "player"; ms: number; head: string; player: ReelPlayer }
  | { kind: "records"; ms: number; records: { label: string; text: string }[] }
  | { kind: "final"; ms: number; match: ReelMatch }
  | { kind: "champion"; ms: number; team: ReelTeam; runnerUp: ReelTeam | null }
  | {
      kind: "awards";
      ms: number;
      rows: {
        title: string;
        name: string;
        team: string | null;
        text: string | null;
      }[];
    }
  | { kind: "outro"; ms: number; done: boolean; code: string };

export const REEL_MS = {
  intro: 3000,
  numbers: 3600,
  result: 1700,
  table: 4400,
  player: 3400,
  records: 4000,
  final: 4400,
  champion: 5200,
  awards: 4400,
  outro: 3400,
} as const;
/** The latest results cut together; fewer give way first when the reel would run long. */
export const RESULTS_SHOWN = 6;
export const TABLE_SHOWN = 6;

/** The reel's palette: a team's colour by its place in the tournament's list, the same every time. */
export const REEL_COLORS = [
  "#e11d48",
  "#2563eb",
  "#16a34a",
  "#f59e0b",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#ea580c",
  "#0d9488",
  "#4f46e5",
  "#ca8a04",
  "#9333ea",
  "#059669",
  "#dc2626",
  "#0284c7",
  "#65a30d",
] as const;

export type ReelInput = {
  t: Pick<Tournament, "code" | "name" | "settings" | "teams" | "fixtures">;
  res: Resolution;
  summary: TournamentSummary | null;
  awards: readonly AwardRow[];
};

/** "142/6 (20)", or null without an innings. */
export function scoreWords(
  i: { runs: number; wickets: number; balls: number } | null | undefined,
): ReelScore | null {
  if (!i || !Number.isFinite(i.runs)) return null;
  return `${i.runs}/${i.wickets}${i.balls > 0 ? ` (${oversOf(i.balls)})` : ""}`;
}

export function reelScenes(input: ReelInput): ReelScene[] {
  const { t, res, summary } = input;
  if (res.played === 0) return [];
  const teams = new Map<number, ReelTeam>(
    t.teams.map((x, i) => [
      x.id,
      {
        id: x.id,
        name: x.name,
        short: x.short,
        color: REEL_COLORS[i % REEL_COLORS.length],
      },
    ]),
  );
  const team = (id: number | null) =>
    id == null ? null : (teams.get(id) ?? null);
  const done = res.champion !== null;
  const champion =
    res.champion && "id" in res.champion ? team(res.champion.id) : null;
  const tableRows = res.table.slice(0, TABLE_SHOWN).flatMap((r) => {
    const tm = team(r.id);
    return tm
      ? [
          {
            team: tm,
            played: r.played,
            won: r.won,
            points: r.points,
            nrr: r.nrr,
          },
        ]
      : [];
  });
  const matchOf = (r: Resolved): ReelMatch | null => {
    const home = team(r.home);
    const away = team(r.away);
    if (!home || !away || !r.text) return null;
    return {
      title: fixtureTitle(r.fixture, t.fixtures, t.settings.playoffs),
      home,
      away,
      homeScore: scoreWords(r.match?.a),
      awayScore: scoreWords(r.match?.b),
      text: r.text,
      winner: r.winner,
    };
  };
  const out: ReelScene[] = [];

  out.push({
    kind: "intro",
    ms: REEL_MS.intro,
    done,
    format: formatLabel(t.settings),
    teams: t.teams.length,
    played: res.played,
    total: res.total,
    champion,
    leader: champion ? null : (tableRows[0]?.team ?? null),
    shared: !!res.champion && "shared" in res.champion,
  });

  const totals = summary?.totals;
  if (summary && totals && summary.scored > 0 && totals.runs > 0)
    out.push({
      kind: "numbers",
      ms: REEL_MS.numbers,
      played: res.played,
      runs: totals.runs,
      wickets: totals.wickets,
      sixes: totals.sixes,
      fours: totals.fours,
    });

  // The latest results, oldest of them first, the final kept for its own scene.
  const final =
    res.fixtures.find(
      (r) => r.fixture.stage === "final" && r.state === "done",
    ) ?? null;
  const results = res.fixtures
    .filter((r) => r.state === "done" && r !== final)
    .map(matchOf)
    .filter((m): m is ReelMatch => !!m);
  const latest = results.slice(-RESULTS_SHOWN);
  latest.forEach((m, i) =>
    out.push({
      kind: "result",
      ms: REEL_MS.result,
      match: m,
      index: i + 1,
      of: latest.length,
    }),
  );

  if (tableRows.length >= 3)
    out.push({
      kind: "table",
      ms: REEL_MS.table,
      rows: tableRows,
      over: res.leagueDone,
      qualify: res.qualify,
    });

  // The leaders from the scorecards scored live (the Summary's own tables).
  const bat = summary?.batting[0];
  if (bat && bat.runs > 0)
    out.push({
      kind: "player",
      ms: REEL_MS.player,
      head: done ? "MOST RUNS" : "LEADING RUN SCORER",
      player: {
        name: bat.name,
        team: bat.team,
        big: String(bat.runs),
        label: bat.runs === 1 ? "run" : "runs",
        line: [
          `${bat.inns} ${bat.inns === 1 ? "innings" : "innings"}`,
          bat.hs ? `best ${bat.hs}` : null,
          bat.sr && bat.sr !== "-" ? `SR ${bat.sr}` : null,
        ]
          .filter(Boolean)
          .join("  ·  "),
      },
    });
  const bowl = summary?.bowling[0];
  if (bowl && bowl.wickets > 0)
    out.push({
      kind: "player",
      ms: REEL_MS.player,
      head: done ? "MOST WICKETS" : "LEADING WICKET TAKER",
      player: {
        name: bowl.name,
        team: bowl.team,
        big: String(bowl.wickets),
        label: bowl.wickets === 1 ? "wicket" : "wickets",
        line:
          [
            bowl.best ? `best ${bowl.best}` : null,
            bowl.econ && bowl.econ !== "-" ? `econ ${bowl.econ}` : null,
          ]
            .filter(Boolean)
            .join("  ·  ") || null,
      },
    });
  const sixes = [...(summary?.batting ?? [])].sort(
    (x, y) => y.sixes - x.sixes,
  )[0];
  if (sixes && sixes.sixes >= 3)
    out.push({
      kind: "player",
      ms: REEL_MS.player,
      head: "MOST SIXES",
      player: {
        name: sixes.name,
        team: sixes.team,
        big: String(sixes.sixes),
        label: "sixes",
        line: null,
      },
    });

  const records = (summary?.records ?? []).slice(0, 3);
  if (records.length)
    out.push({ kind: "records", ms: REEL_MS.records, records });

  const finalMatch = final ? matchOf(final) : null;
  if (finalMatch)
    out.push({ kind: "final", ms: REEL_MS.final, match: finalMatch });
  if (champion) {
    const runnerUp = finalMatch
      ? finalMatch.home.id === champion.id
        ? finalMatch.away
        : finalMatch.away.id === champion.id
          ? finalMatch.home
          : null
      : null;
    out.push({
      kind: "champion",
      ms: REEL_MS.champion,
      team: champion,
      runnerUp,
    });
  }

  const awards = input.awards
    .filter((r) => r.name)
    .slice(0, 4)
    .map((r) => ({
      title: r.title,
      name: r.name!,
      team: r.team,
      text: r.text,
    }));
  if (awards.length)
    out.push({ kind: "awards", ms: REEL_MS.awards, rows: awards });

  out.push({ kind: "outro", ms: REEL_MS.outro, done, code: t.code });

  // Over the most a reel may run: fewer results first (down to three), then the records, then the sixes.
  const total = (list: ReelScene[]) => list.reduce((s, x) => s + x.ms, 0);
  let scenes = out;
  while (
    total(scenes) > REEL_MAX_MS &&
    scenes.filter((s) => s.kind === "result").length > 3
  ) {
    const first = scenes.findIndex((s) => s.kind === "result");
    scenes = scenes.filter((_, i) => i !== first);
  }
  if (total(scenes) > REEL_MAX_MS)
    scenes = scenes.filter((s) => s.kind !== "records");
  if (total(scenes) > REEL_MAX_MS)
    scenes = scenes.filter(
      (s) => !(s.kind === "player" && s.head === "MOST SIXES"),
    );
  // The results cut count each other again after any gave way.
  const left = scenes.filter(
    (s): s is Extract<ReelScene, { kind: "result" }> => s.kind === "result",
  );
  return scenes.map((s) =>
    s.kind === "result"
      ? { ...s, index: left.indexOf(s) + 1, of: left.length }
      : s,
  );
}

export const reelMs = (scenes: readonly ReelScene[]) =>
  scenes.reduce((s, x) => s + x.ms, 0);

/** Which scene a moment falls in, and how far into it. */
export function reelSceneAt(
  scenes: readonly ReelScene[],
  ms: number,
): { scene: ReelScene; at: number; index: number } | null {
  let start = 0;
  for (let i = 0; i < scenes.length; i++) {
    if (ms < start + scenes[i].ms)
      return { scene: scenes[i], at: ms - start, index: i };
    start += scenes[i].ms;
  }
  return scenes.length
    ? {
        scene: scenes[scenes.length - 1],
        at: scenes[scenes.length - 1].ms,
        index: scenes.length - 1,
      }
    : null;
}

/** The file's name: the tournament's name in plain letters, then "highlights.mp4". */
export function reelFileName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "tournament"}-highlights.mp4`;
}

/** What the sheet says the reel holds: "the table, the top run scorer, the final and the champions". */
export function reelBlurb(scenes: readonly ReelScene[]): string {
  const has = (k: ReelScene["kind"]) => scenes.some((s) => s.kind === k);
  const parts = [
    has("result") ? "the results" : null,
    has("table") ? "the points table" : null,
    has("player") ? "the top performers" : null,
    has("final") ? "the final" : null,
    has("champion") ? "the champions" : null,
    has("awards") ? "the awards" : null,
  ].filter((x): x is string => !!x);
  if (!parts.length) return "the tournament so far";
  return parts.length === 1
    ? parts[0]
    : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
