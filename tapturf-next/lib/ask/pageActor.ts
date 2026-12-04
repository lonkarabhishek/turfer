import type { ManageAction } from "./tournamentManage";

/**
 * A change Ask was asked for, made by the page it was asked on (the site
 * owner, 4 Dec 2026: "No instead just make the changes"). Ask's server
 * cannot change a tournament: only the organiser's phone holds its key.
 * So the answer carries what to do (lib/ask/tournamentManage.ts
 * manageAction), the chat hands it here, and the tournament's page, when
 * this phone runs that tournament, makes the change with its own key and
 * says what it did; on anyone else's phone nobody is registered and the
 * chat keeps the answer that says where to tap. One page at a time.
 */
export type TournamentAction = ManageAction & { code: string };
/** The sentence to show in place of the answer, or null when this page did nothing. */
export type TournamentActor = (action: TournamentAction) => Promise<string | null>;

let actor: TournamentActor | null = null;

export function setTournamentActor(a: TournamentActor | null): void {
  actor = a;
}

export async function runTournamentAction(action: TournamentAction): Promise<string | null> {
  if (!actor) return null;
  try {
    return await actor(action);
  } catch {
    return null;
  }
}
