import type { Manage, Op } from "@/lib/auction/types";
import type { Acted } from "../api";
import type { LiveAuction } from "../useAuction";

/**
 * What the organiser's desk hands each of its tabs: the live auction, what
 * only the organiser reads, and one way to make a change. `run` sends the
 * op, takes the answer into the live view and the manage read, and says
 * the refusal (if any) in the desk's own message line; a tab only needs
 * its result to decide what to do next (close a sheet, clear a field).
 */
export type DeskCtx = {
  live: LiveAuction;
  /** null until the first read with the secret answers. */
  manage: Manage | null;
  secret: string;
  /** A change is on its way: buttons that make changes wait. */
  busy: boolean;
  run: (op: Op, opts?: { quiet?: boolean }) => Promise<Acted>;
  /** A line for the organiser: what just happened, or what went wrong. */
  say: (text: string, kind?: "ok" | "error") => void;
  /** Read what only the organiser reads again (registrations arrive without a rev). */
  reload: () => void;
};
