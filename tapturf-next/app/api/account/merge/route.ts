import { postMerge } from "@/lib/account/merge";

// Linking two accounts of one person (lib/account/merge.ts has the handler and the rules).

/** The merge: both sign-ins fresh, the picks for name, photo and username. All or nothing. */
export function POST(req: Request) {
  return postMerge(req);
}
