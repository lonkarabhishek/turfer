import { previewMerge } from "@/lib/account/merge";

// The two accounts side by side before a merge (lib/account/merge.ts). Changes nothing.

export function POST(req: Request) {
  return previewMerge(req);
}
