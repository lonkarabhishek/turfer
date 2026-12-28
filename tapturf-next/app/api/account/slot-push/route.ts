import { getSlotPush, patchSlotPush } from "@/lib/account/slotPush";

// The signed-in caller's own switch for the morning app reminder to mark free hours (lib/account/slotPush.ts).

export function GET(req: Request) {
  return getSlotPush(req);
}

export function PATCH(req: Request) {
  return patchSlotPush(req);
}
