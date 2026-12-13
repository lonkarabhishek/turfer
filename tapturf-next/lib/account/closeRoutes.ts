import { NextResponse } from "next/server";
import { removeFirebaseUser, type RemoveFirebaseUser } from "../firebase/removeUser";
import type { DeletionError, DeletionResponse } from "./close";
import { closeCheck, closeKeep, closeNote, closeRequest } from "./closeServer";
import { bearerToken, type Identity } from "./identity";
import { accountError, caller, later, STATUS } from "./route";
import { createAccountLimiter, PRIVATE_HEADERS, readSmallJson, resolveAccount } from "./server";

/**
 * /api/account/deletion: deleting your own account, for the website and
 * the app alike (lib/account/close.ts has the rule and the API). The
 * caller is the verified sign-in, as on every account route; the account
 * is the one that sign-in opens, never one the request names.
 *
 *   GET     what deleting would do, or that it already waits
 *   POST    ask: the profile goes off and hosted games not yet played are
 *           called off now; the account is erased 7 days on unless kept
 *   DELETE  keep the account after all
 *
 * After a POST's reply, the sign-in's own record is ended where that can
 * be done with its own token: a phone sign-in's record at Firebase is
 * removed (or, when Firebase refuses, noted for the team), and a Google
 * sign-in's sessions are ended everywhere.
 */

const allowRead = createAccountLimiter(30);
const allowWrite = createAccountLimiter(6);

export type CloseDeps = {
  removeFirebase?: RemoveFirebaseUser;
  /** Ends every session of a Google sign-in, with its own token. */
  endSessions?: (accessToken: string) => Promise<void>;
};

const reply = (body: DeletionResponse, status = 200) => NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
const refuse = (error: DeletionError) => reply({ error }, error === "team" ? 409 : error === "off" ? 503 : STATUS[error]);

type Who = { userId: string; id: Identity; token: string } | { reply: NextResponse };

async function who(req: Request, allow: (req: Request) => boolean): Promise<Who> {
  const c = await caller(req, allow);
  if ("reply" in c) return c;
  const r = await resolveAccount(c.id);
  if ("unavailable" in r) return { reply: accountError("unavailable") };
  if ("r" in r) return { reply: accountError(r.r === "new" || r.r === "name" ? "new" : "unavailable") };
  return { userId: r.ok.id, id: c.id, token: bearerToken(req) ?? "" };
}

/** GET: what deleting this account would do, or the date it is already set for. Changes nothing. */
export async function getDeletion(req: Request): Promise<NextResponse> {
  const w = await who(req, allowRead);
  if ("reply" in w) return w.reply;
  const r = await closeCheck(w.userId);
  if ("off" in r) return refuse("off");
  if ("unavailable" in r) return refuse("unavailable");
  if ("r" in r) return refuse("bad");
  if (!r.ok.can) return reply({ state: "none", can: false, why: "team" });
  if (r.ok.closing) return reply({ state: "waiting", due: r.ok.closing.due });
  return reply({ state: "none", can: true, effects: r.ok.effects });
}

async function endGoogleSessions(accessToken: string): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return;
  try {
    await fetch(`${url.replace(/\/+$/, "")}/auth/v1/logout?scope=global`, {
      method: "POST",
      headers: { apikey: anon, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
  } catch (e) {
    console.warn("account: ending the Google sessions failed", (e as Error)?.name ?? "error");
  }
}

/** POST { via?: "app" | "web" }: ask for the account to be deleted. Safe to send twice: the date stays. */
export async function postDeletion(req: Request, deps: CloseDeps = {}): Promise<NextResponse> {
  const w = await who(req, allowWrite);
  if ("reply" in w) return w.reply;
  const body = await readSmallJson(req);
  if (!body) return refuse("bad");
  const r = await closeRequest(w.userId, body.via === "app" ? "app" : "web");
  if ("off" in r) return refuse("off");
  if ("unavailable" in r) return refuse("unavailable");
  if ("r" in r) return refuse(r.r);
  const { userId, id, token } = w;
  later(async () => {
    if (id.kind === "phone") {
      const gone = await (deps.removeFirebase ?? removeFirebaseUser)(token);
      await closeNote(userId, gone ? null : id.sub);
    } else {
      await (deps.endSessions ?? endGoogleSessions)(token);
    }
  });
  return reply({ state: "waiting", due: r.ok.due, calledOff: r.ok.calledOff });
}

/** DELETE: keep the account. Nothing to keep answers the same, with kept false. */
export async function deleteDeletion(req: Request): Promise<NextResponse> {
  const w = await who(req, allowWrite);
  if ("reply" in w) return w.reply;
  const r = await closeKeep(w.userId);
  if ("off" in r) return refuse("off");
  if ("unavailable" in r) return refuse("unavailable");
  if ("r" in r) return refuse("bad");
  return reply({ state: "none", kept: r.ok.was });
}
