import { importDeps } from "@/lib/stats/deps";
import { postImportRead } from "@/lib/stats/importRoutes";

// Reads the numbers off screenshots of the player's own CricHeroes stats
// screen, as a first draft of the form (lib/stats/importRead.ts). Nothing
// is saved here and no picture is kept. The reading can take a while.
export const maxDuration = 60;

export function POST(req: Request) {
  return postImportRead(req, importDeps);
}
