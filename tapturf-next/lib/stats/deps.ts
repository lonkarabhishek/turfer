import { profileDeps } from "../profile/deps";
import { importReadReady, readShots } from "./importRead";
import type { ImportDeps } from "./importRoutes";
import { clearImport, noteImportRead, readImportOf, saveImport } from "./importServer";
import type { StatsDeps } from "./routes";
import { hideStatRow, readStatRowsOf } from "./server";

// The real deps of the stats routes: the caller verified exactly as the
// passport routes verify theirs (lib/profile/deps.ts, with its limits),
// then lib/stats/server.ts and lib/stats/importServer.ts.
export const statsDeps: StatsDeps = {
  who: (req, kind) => profileDeps.who(req, kind),
  rows: readStatRowsOf,
  imported: readImportOf,
  hide: hideStatRow,
};

// A player's self-declared CricHeroes numbers: the same caller, the database calls and the screenshot reader.
export const importDeps: ImportDeps = {
  who: (req, kind) => profileDeps.who(req, kind),
  save: saveImport,
  clear: clearImport,
  note: noteImportRead,
  ready: importReadReady,
  shots: readShots,
};
