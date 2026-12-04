// GET -> { now }: this server's clock (ms). An auction's pages count a lot's
// clock down against the server's time, not the phone's own (which can be
// minutes off): each asks once when it opens and works out the difference.
// Never kept by anything.

export function GET() {
  return Response.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
