import { profileDeps } from "../profile/deps";
import type { StatsDeps } from "./routes";
import { hideStatRow, readStatRowsOf } from "./server";

// The real deps of the stats routes: the caller verified exactly as the
// passport routes verify theirs (lib/profile/deps.ts, with its limits),
// then lib/stats/server.ts.
export const statsDeps: StatsDeps = {
  who: (req, kind) => profileDeps.who(req, kind),
  rows: readStatRowsOf,
  hide: hideStatRow,
};
