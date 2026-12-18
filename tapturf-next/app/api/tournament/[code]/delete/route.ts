import { deleteItem } from "@/lib/live/deleteItems.server";

// POST /api/tournament/<code>/delete: the scorer or organiser asks what deleting takes, then deletes, at once
// (lib/live/deleteItems.ts has the API, supabase/migrations/20270125_delete_and_scorer.sql the rules).

type Ctx = { params: Promise<{ code: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { code } = await params;
  return deleteItem(req, "tournament", code);
}
