import { getWaitlist, joinWaitlist, leaveWaitlist } from "@/lib/games/waitlist";

// A full game's waitlist (lib/games/waitlist.ts has the handlers and the API).

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  return getWaitlist(req, (await params).id);
}

export async function POST(req: Request, { params }: Ctx) {
  return joinWaitlist(req, (await params).id);
}

export async function DELETE(req: Request, { params }: Ctx) {
  return leaveWaitlist(req, (await params).id);
}
