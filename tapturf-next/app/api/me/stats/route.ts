import { statsDeps } from "@/lib/stats/deps";
import { getStats, postStats } from "@/lib/stats/routes";

// The signed-in player's own cricket stats (lib/stats/career.ts): the
// matches they were tagged in, and taking one out or counting it again.
// lib/stats/routes.ts has the API.

export function GET(req: Request) {
  return getStats(req, statsDeps);
}

export function POST(req: Request) {
  return postStats(req, statsDeps);
}
