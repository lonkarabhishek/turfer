import type { ManageAction } from "../ask/tournamentManage";
import { AWARD_KEYS } from "./awards";
import { withFixtureOvers } from "./overs";
import type { Op, Tournament } from "./types";

/**
 * A change Ask was asked for (lib/ask/tournamentManage.ts ManageAction) as
 * the one change the organiser's page sends for it, the same ones the
 * pencil, Settings and the team rows send (the site owner, 4 Dec 2026:
 * "just make the changes ... Should handle almost all requests of
 * modifications"). Null when the tournament as this phone has it does not
 * take it: a team or a match it does not have, a match already played.
 * The routes and the database check the change again, as for any other.
 * Pure, relative imports only (npm run test:ask, tournamentManage.test.ts).
 */
export function actionOp(a: ManageAction, t: Pick<Tournament, "name" | "settings" | "teams" | "fixtures">): Op | null {
  const team = (name: string) => t.teams.find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? null;
  const settings = (next: Tournament["settings"] | null): Op | null => (next ? { op: "settings", name: t.name, settings: next } : null);
  switch (a.do) {
    case "overs":
      if (a.fixture === null) return settings({ ...t.settings, overs: a.overs });
      return t.fixtures.some((f) => f.id === a.fixture) ? settings(withFixtureOvers(t.settings, a.fixture, a.overs)) : null;
    case "name":
      return { op: "settings", name: a.name, settings: t.settings };
    case "team": {
      const x = team(a.team);
      return x ? { op: "team", id: x.id, name: a.name ?? x.name, short: a.short ?? x.short } : null;
    }
    case "when": {
      const f = t.fixtures.find((x) => x.id === a.fixture);
      return f && !f.result && !f.liveResult ? { op: "fixture_edit", id: f.id, round: f.round, home: f.home, away: f.away, day: a.day ?? f.day, time: a.time ?? f.time } : null;
    }
    case "add": {
      const home = team(a.home);
      const away = team(a.away);
      const round = t.fixtures.filter((f) => f.stage === "league").reduce((m, f) => Math.max(m, f.round), 1);
      return home && away && home.id !== away.id ? { op: "fixture_add", stage: "league", slot: null, round, home: home.id, away: away.id, day: a.day, time: a.time } : null;
    }
    case "points":
      return settings({ ...t.settings, points: a.points });
    case "dates": {
      const starts = a.starts ?? t.settings.starts;
      const ends = a.ends ?? (a.starts ? null : t.settings.ends);
      return settings({ ...t.settings, starts, ends: ends && (!starts || ends >= starts) ? ends : null });
    }
    case "listed":
      return settings({ ...t.settings, listed: a.listed });
    case "awards": {
      const has = AWARD_KEYS.filter((k) => a.has.includes(k));
      const { awards, ...rest } = t.settings;
      return settings(has.length ? { ...rest, awards: { ...(awards ?? {}), has } } : rest);
    }
  }
}
