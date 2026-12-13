import { deleteDeletion, getDeletion, postDeletion } from "@/lib/account/closeRoutes";

// Deleting your own account, for the website and the app (lib/account/closeRoutes.ts has the handlers,
// lib/account/close.ts the rule and the API).

/** What deleting would do, or the date it is set for. */
export function GET(req: Request) {
  return getDeletion(req);
}

/** Ask: erased 7 days on unless kept. */
export function POST(req: Request) {
  return postDeletion(req);
}

/** Keep the account after all. */
export function DELETE(req: Request) {
  return deleteDeletion(req);
}
