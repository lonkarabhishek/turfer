import { getBlocks, setBlock } from "@/lib/account/blocks";

// The signed-in person's blocks (lib/account/blocks.ts has the handlers and the API).

export function GET(req: Request) {
  return getBlocks(req);
}

export function POST(req: Request) {
  return setBlock(req, true);
}

export function DELETE(req: Request) {
  return setBlock(req, false);
}
