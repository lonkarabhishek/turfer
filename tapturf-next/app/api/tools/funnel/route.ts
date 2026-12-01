import { postFunnel } from "@/lib/tools/funnelRoute";

// One step after a Cricket Toss (a share, another tool, a match started ...), counted as a number per step per India
// day and nothing else (lib/tools/funnelRoute.ts has the rules; lib/tools/tossFunnel.ts says when the page sends one).
// Never cached.

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return postFunnel(req);
}
