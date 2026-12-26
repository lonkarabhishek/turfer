import type { Slide } from "./highlights";
import type { Player, Team } from "./types";

/**
 * The auction's highlights as a video (the site owner, 22 Dec 2026: "can you make a highlights sharing option for
 * auctions as a mp4 video?", then: top buys, squads and bidding wars; "Could be shorter depending upon the teams";
 * anyone can make it; during the auction too; "It should make on phone apps itself so no storing of it on our
 * databases"; and 23 Dec, "Website first"). The scenes come from the highlights' own slides (lib/auction/highlights.ts,
 * the phone app's story), so the video says nothing the auction does not: the title, the numbers, the top three buys
 * counted down, the biggest bidding war, the steal and the biggest spender, every team's squad, and the end card with
 * the auction's address. It is drawn and encoded in the phone's own browser (components/auction/results/), never
 * uploaded or kept by TapTurf. Pure, relative imports only (npm run test:auction).
 */

/** The picture: an Instagram Reel's own size (also WhatsApp status and Stories), at 30 frames a second and 4.5 Mbps, so a minute is about 30 MB (Instagram and WhatsApp compress it again when it is posted). */
export const VIDEO = {
  width: 1080,
  height: 1920,
  fps: 30,
  bitrate: 4_500_000,
} as const;
/** Where a phone can't encode a Reel's size (or records in real time), the same video at 720p. */
export const VIDEO_SMALL = {
  width: 720,
  height: 1280,
  fps: 30,
  bitrate: 2_500_000,
} as const;
/** Never longer than this: with many teams, the squads go faster and the extras give way first. */
export const VIDEO_MAX_MS = 75_000;

export type Scene =
  | { kind: "intro"; ms: number; done: boolean }
  | {
      kind: "numbers";
      ms: number;
      sold: number;
      pre: number;
      spent: number;
      teams: number;
      bids: number | null;
      minutes: number | null;
    }
  | {
      kind: "top";
      ms: number;
      rank: number;
      player: Player;
      team: Team;
      price: number;
      times: number | null;
    }
  | {
      kind: "war";
      ms: number;
      player: Player;
      bids: number;
      teams: Team[];
      won: { team: Team; price: number } | null;
    }
  | { kind: "steal"; ms: number; player: Player; team: Team; price: number }
  | { kind: "spender"; ms: number; team: Team; spent: number; players: number }
  | {
      kind: "squads";
      ms: number;
      teams: { team: Team; squad: Player[]; spent: number; count: number }[];
    }
  | { kind: "outro"; ms: number; done: boolean };

/** How long each scene stays, in ms. */
export const SCENE_MS = {
  intro: 3000,
  numbers: 3600,
  top: 3600,
  war: 3800,
  steal: 3200,
  spender: 3200,
  squads: 3200,
  outro: 3400,
} as const;
/** A squads scene is never faster than this. */
export const SQUADS_MIN_MS = 2600;
/** A squads scene with two or three teams has more to read, so it stays longer. */
export const SQUADS_MS: Record<1 | 2 | 3, number> = {
  1: 3200,
  2: 4400,
  3: 5400,
};

/** Teams on one squads scene: one each up to 8 teams, two up to 16, then three. */
export const teamsPerScene = (teams: number) =>
  teams <= 8 ? 1 : teams <= 16 ? 2 : 3;
/** Players listed for each team on a squads scene. */
export const PLAYERS_SHOWN: Record<1 | 2 | 3, number> = { 1: 6, 2: 4, 3: 3 };

/**
 * The scenes, in order, from the highlights' slides. Nothing to make until a player is bought: [] (the sheet says so).
 * Over VIDEO_MAX_MS the steal and the biggest spender give way, then the squads scenes go faster (down to
 * SQUADS_MIN_MS); never a moment left out that the slides have otherwise.
 */
export function videoScenes(slides: readonly Slide[]): Scene[] {
  const has = slides.some((s) => s.kind === "top" || s.kind === "team");
  if (!has) return [];
  const teams = slides.filter(
    (s): s is Extract<Slide, { kind: "team" }> => s.kind === "team",
  );
  const per = teamsPerScene(teams.length);
  const out: Scene[] = [];
  for (const s of slides) {
    if (s.kind === "intro")
      out.push({ kind: "intro", ms: SCENE_MS.intro, done: s.done });
    else if (s.kind === "numbers")
      out.push({
        kind: "numbers",
        ms: SCENE_MS.numbers,
        sold: s.sold,
        pre: s.pre,
        spent: s.spent,
        teams: s.teams,
        bids: s.bids,
        minutes: s.minutes,
      });
    else if (s.kind === "top")
      out.push({
        kind: "top",
        ms: SCENE_MS.top,
        rank: s.rank,
        player: s.player,
        team: s.team,
        price: s.price,
        times: s.times,
      });
    else if (s.kind === "war")
      out.push({
        kind: "war",
        ms: SCENE_MS.war,
        player: s.player,
        bids: s.bids,
        teams: s.teams,
        won: s.won ?? s.final ?? null,
      });
    else if (s.kind === "steal")
      out.push({
        kind: "steal",
        ms: SCENE_MS.steal,
        player: s.player,
        team: s.team,
        price: s.price,
      });
    else if (s.kind === "spender")
      out.push({
        kind: "spender",
        ms: SCENE_MS.spender,
        team: s.team,
        spent: s.spent,
        players: s.players,
      });
    else if (s.kind === "outro") {
      // Every squad, before the end card.
      for (let i = 0; i < teams.length; i += per) {
        const group = teams.slice(i, i + per).map((t) => ({
          team: t.team,
          squad: t.squad.slice(0, PLAYERS_SHOWN[per as 1 | 2 | 3]),
          spent: t.spent,
          count: t.count,
        }));
        out.push({
          kind: "squads",
          ms: SQUADS_MS[per as 1 | 2 | 3],
          teams: group,
        });
      }
      out.push({ kind: "outro", ms: SCENE_MS.outro, done: s.done });
    }
  }
  let scenes = out;
  const total = (list: Scene[]) => list.reduce((sum, s) => sum + s.ms, 0);
  for (const drop of ["steal", "spender"] as const)
    if (total(scenes) > VIDEO_MAX_MS)
      scenes = scenes.filter((s) => s.kind !== drop);
  const over = total(scenes) - VIDEO_MAX_MS;
  if (over > 0) {
    const squads = scenes.filter((s) => s.kind === "squads").length;
    const each = Math.max(
      SQUADS_MIN_MS,
      Math.floor(SQUADS_MS[per as 1 | 2 | 3] - over / Math.max(1, squads)),
    );
    scenes = scenes.map((s) => (s.kind === "squads" ? { ...s, ms: each } : s));
  }
  return scenes;
}

/** The whole video's length, in ms. */
export const videoMs = (scenes: readonly Scene[]) =>
  scenes.reduce((sum, s) => sum + s.ms, 0);

/** Which scene a moment falls in, and how far into it. */
export function sceneAt(
  scenes: readonly Scene[],
  ms: number,
): { scene: Scene; at: number; index: number } | null {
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

/** "45 seconds", "1 min 10 s": how long the video is, as the sheet says it. */
export function lengthWords(ms: number): string {
  const s = Math.round(ms / 1000);
  return s < 60
    ? `${s} seconds`
    : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}

/** The file's name: the auction's name in plain letters, then "highlights.mp4". */
export function videoFileName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "auction"}-highlights.mp4`;
}
