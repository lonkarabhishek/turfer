import { revalidateSecretOk } from "@/lib/cache/secret";
import { dispatchExpo } from "@/lib/push/expoServer";

// POST /api/push/expo/dispatch { id }, from the database (the
// notifications_expo_push trigger in 20270111_expo_push.sql) with the
// x-revalidate-secret header. Sends that notification to the account's
// phones through Expo (lib/push/expoServer.ts).

export function POST(req: Request) {
  return dispatchExpo(req, revalidateSecretOk);
}
