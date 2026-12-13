import { deleteExpoRegister, postExpoRegister } from "@/lib/push/expoServer";

// POST { token, platform }: the phone app's Expo push token, for the signed-in
// caller. DELETE { token }: that phone stops getting notifications.
// lib/push/expoServer.ts, 20270111_expo_push.sql.

export function POST(req: Request) {
  return postExpoRegister(req);
}

export function DELETE(req: Request) {
  return deleteExpoRegister(req);
}
