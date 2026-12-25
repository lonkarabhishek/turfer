/** What the replay engine is given: the match, the two sides and one ball with the strip either side of it. */
import type { Preset } from "./light";
import type { StripState } from "./strip";
import type { Quality } from "./world";

export type ReplayBall = {
  label: string;
  runs: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  before: StripState;
  after: StripState;
};

export type ReplayInput = {
  title: string;
  match: string;
  venue: string;
  at: number | null;
  batting: { name: string; players: string[]; color: string; trim: string };
  bowling: { name: string; players: string[]; color: string; trim: string };
  ball: ReplayBall;
  width: number;
  height: number;
  preset?: Preset;
  quality?: Quality;
};
