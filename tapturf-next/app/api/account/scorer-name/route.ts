import { scorerNameRoute } from "@/lib/live/deleteItems.server";

// The signed-in person's "Scored by" switch (lib/live/scorer.ts): GET -> { show }, POST { show } -> { show }.

export function GET(req: Request) {
  return scorerNameRoute(req, false);
}

export function POST(req: Request) {
  return scorerNameRoute(req, true);
}
