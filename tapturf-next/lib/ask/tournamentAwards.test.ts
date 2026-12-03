// Run with: npm run test:ask
import { test } from "node:test";
import assert from "node:assert/strict";
import { tournamentFacts } from "./tournament";
import { CUP, LEAGUE, TYPED, type TournamentFixture } from "./tournament.fixtures";
import { awardInputOf, leadersOf } from "./tournamentAwards";
import { fielderOf } from "../tournament/awards";

const factsOf = (fx: TournamentFixture) => tournamentFacts({ status: "ok", view: fx.view, cards: fx.cards });

test("a tournament scored live: its leaders come from the same scorecards Ask reads", () => {
  for (const fixture of [LEAGUE, CUP]) {
    const f = factsOf(fixture);
    const i = awardInputOf(f);
    assert.equal(i.matches, f.stats!.matches);
    assert.deepEqual(i.batters.map((b) => b.name), f.stats!.batters.map((b) => b.name));
    assert.ok(i.outs.length > 0 && i.outs.every((o) => o.how && f.teams.includes(o.team)), "every dismissal has its words and a fielding team of the tournament");
    const l = leadersOf(f);
    // Most runs and most wickets are the players Ask itself names for those.
    assert.equal(l.batter!.name, f.stats!.batters[0].name);
    assert.equal(l.batter!.team, f.stats!.batters[0].team);
    assert.equal(l.bowler!.name, f.stats!.bowlers[0].name);
    assert.ok(l.player && l.player.text, "somebody leads overall");
    // A fielder, when one leads, is a name some dismissal gives, and plays for the side that was fielding then.
    if (l.fielder) {
      const named = i.outs.filter((o) => fielderOf(o.how)?.name === l.fielder!.name);
      assert.ok(named.length > 0 && named.some((o) => o.team === l.fielder!.team));
    }
    // Every finished scorecard's own player of the match, by its fixture.
    const done = f.matches.filter((m) => m.card?.kind === "cricket" && m.card.state === "done" && m.card.potm);
    assert.deepEqual(Object.keys(l.match).sort(), done.map((m) => String(m.id)).sort());
    for (const m of done) assert.equal(l.match[String(m.id)], m.card?.kind === "cricket" ? m.card.potm?.text : "");
  }
});

test("a tournament of typed results has no scorecards, so nobody leads", () => {
  const l = leadersOf(factsOf(TYPED));
  assert.deepEqual([l.matches, l.player, l.batter, l.bowler, l.fielder, l.match], [0, null, null, null, null, {}]);
  assert.deepEqual(leadersOf(tournamentFacts({ status: "missing" })).matches, 0);
});
