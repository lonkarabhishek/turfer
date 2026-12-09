"use client";

import { useEffect, useRef, useState } from "react";
import { bindingLinked, dueBinding, loadBindings, loadHandoff, readScoreAsk, saveBindings, saveHandoff, secretFor, takeHandoff, withBinding, type ScoreHandoff } from "@/lib/tournament/store";
import { changeTournament } from "./api";

/**
 * The Live Cricket Scorer's side of "Score live" on a tournament fixture.
 * The tournament page leaves a hand-off (lib/tournament/store.ts) and opens
 * the scorer with ?tournament=<code>&fixture=<id>: the scorer takes it to
 * fill in the new match (teams, overs, title, venue, live link on), notes
 * the match it made (bindScoreLink), and once that match's live link has a
 * code, links the fixture to it with the secret this browser holds. Every
 * match noted is kept (the list of bindings), so starting the next match
 * never forgets the one before: each is linked whenever its live link
 * comes on, whichever match is on screen. The notes survive a trip to the
 * login page and a reload.
 */

/** The hand-off for this visit's ?tournament=&fixture=, or null; the query string without them (rest). */
export function takeTournamentAsk(search: string, now: number): { ask: ScoreHandoff | null; rest: string; asked: boolean } {
  const { code, fixture, rest } = readScoreAsk(search);
  return { ask: takeHandoff(loadHandoff(), code, fixture, now), rest, asked: code !== null };
}

/** The new match is this fixture's: kept in the list (and with the hand-off, so it is not handed out twice), so the link can follow. */
export function bindScoreLink(h: ScoreHandoff, matchId: string): void {
  saveBindings(withBinding(loadBindings(), { matchId, code: h.code, fixture: h.fixture, title: h.title, home: h.home, away: h.away, at: Date.now() }));
  saveHandoff({ ...h, matchId });
}

/** The clock, read only inside the effect below (after a render, never during one). */
const clock = () => Date.now();

/** What the scorer's card says about it: the tournament and match, and whether the fixture is linked yet. */
export type ScoreLink = { code: string; title: string; linked: boolean };

/**
 * Links each noted match's fixture once that match's live link has a code
 * (codeOf reads the link as stored now), one at a time, and says how it
 * stands for the match on screen. After a refusal it tries again on a
 * later render, at most every 20 s.
 */
export function useScoreLink(matchId: string | null, codeOf: (id: string) => string | null): ScoreLink | null {
  // Bumped when a link goes through, so the card reads the list again.
  const [, setDone] = useState(0);
  const busy = useRef(false);
  const lastTry = useRef(0);
  const list = matchId && typeof window !== "undefined" ? loadBindings() : [];
  const mine = matchId ? (list.find((b) => b.matchId === matchId) ?? null) : null;
  const code = mine ? codeOf(mine.matchId) : null;

  useEffect(() => {
    if (!list.length || busy.current || clock() - lastTry.current < 20_000) return;
    const due = dueBinding(list, codeOf, secretFor);
    if (!due) return;
    busy.current = true;
    lastTry.current = clock();
    const { binding: b, live, secret } = due;
    void changeTournament(b.code, secret, { op: "live_link", id: b.fixture, liveCode: live, home: b.home, away: b.away }).then((r) => {
      busy.current = false;
      if ("ok" in r.body) {
        // Read again: another match may have been noted while this was on its way.
        saveBindings(loadBindings().map((x) => (x.matchId === b.matchId ? { ...x, linked: live } : x)));
        // Straight on to the next one waiting, if any.
        lastTry.current = 0;
        setDone((n) => n + 1);
      }
    });
  });

  return mine ? { code: mine.code, title: mine.title, linked: bindingLinked(mine, code) } : null;
}
