import { scorerRoute } from "@/lib/live/deleteItems.server";

// GET /api/live/<code>/scorer -> { scorer: { u, name, photo } | null }: "Scored by" (lib/live/scorer.ts).

type Ctx = { params: Promise<{ code: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  return scorerRoute(code);
}
