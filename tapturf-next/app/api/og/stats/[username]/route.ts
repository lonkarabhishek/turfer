import { statsCardAnswer } from "@/lib/og/statsCard";

// GET /api/og/stats/<username>: a public profile's stats as a 1080x1350 PNG to share (lib/og/statsCard.tsx). noindex.
export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return statsCardAnswer(username);
}
