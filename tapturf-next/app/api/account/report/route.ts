import { postReport } from "@/lib/account/blocks";

// Report another player to the TapTurf team, and block them too if asked (lib/account/blocks.ts).

export function POST(req: Request) {
  return postReport(req);
}
