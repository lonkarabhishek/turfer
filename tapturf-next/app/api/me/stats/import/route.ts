import { importDeps } from "@/lib/stats/deps";
import { deleteImport, putImport } from "@/lib/stats/importRoutes";

// A player's self-declared CricHeroes career numbers (lib/stats/imported.ts):
// saving their own set, and taking it off. They are read with GET
// /api/me/stats. lib/stats/importRoutes.ts has the API.

export function PUT(req: Request) {
  return putImport(req, importDeps);
}

export function DELETE(req: Request) {
  return deleteImport(req, importDeps);
}
