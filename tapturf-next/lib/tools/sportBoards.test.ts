import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SPORT_BOARDS, scorerForSport, sportBoardBySlug, sportBoardPath } from "./sportBoards";
import { TOOLS, toolBySlug } from "./registry";
import { SPORT_LIST } from "../board/sports";
import { SPORT_PAGES } from "../sports";
import { bannedCopy } from "../seo/defaults";

// A page for each sport the Live Scoreboard scores: every sport has one, each is its own, and each says only what is true.

test("every sport of the scoreboard has a page of its own, and no page is a tool's", () => {
  const sports = SPORT_LIST.map((s) => s.sport).filter((s) => s !== "other");
  assert.deepEqual(SPORT_BOARDS.map((b) => b.sport).sort(), [...sports].sort(), "one page a sport, none for 'Other sport'");
  const slugs = SPORT_BOARDS.map((b) => b.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const b of SPORT_BOARDS) {
    assert.match(b.slug, /^[a-z]+(?:-[a-z]+)*-scoreboard$/);
    assert.equal(toolBySlug(b.slug), undefined, "never the address of a tool in the registry");
    assert.ok(!fs.existsSync(path.join(process.cwd(), "app/tools", b.slug)), "and no folder of its own to shadow the page");
    assert.equal(sportBoardBySlug(b.slug), b);
    assert.equal(sportBoardPath(b), `/tools/${b.slug}`);
    for (const r of b.related) assert.ok(TOOLS.some((t) => t.slug === r), r);
  }
  assert.equal(sportBoardBySlug("cricket-toss"), undefined);
});

test("titles fit, descriptions fit, every page is different, and the words are honest", () => {
  const seen = new Set<string>();
  for (const b of SPORT_BOARDS) {
    assert.ok(b.title.length <= 60, `${b.title}: ${b.title.length}`);
    assert.ok(b.title.startsWith(b.name) && b.title.endsWith("| TapTurf"));
    assert.ok(b.description.length >= 110 && b.description.length <= 165, `${b.slug} description: ${b.description.length}`);
    assert.ok(b.how.length >= 2 && b.faq.length >= 3);
    for (const w of [b.title, b.description, b.intro, b.tagline, ...b.how.flatMap((h) => [h.title, h.body]), ...b.faq.flatMap((f) => [f.q, f.a])]) {
      assert.equal(bannedCopy(w), null, w);
      assert.doesNotMatch(w, /[—–]/, w);
      // A scoreboard you keep yourself: never a promise of professional live scores.
      assert.doesNotMatch(w, /live scores? (?:of|from|for) |premier league|ipl|today'?s match/i, w);
    }
    for (const k of [b.title, b.description, b.intro]) {
      assert.ok(!seen.has(k), `said twice: ${k}`);
      seen.add(k);
    }
  }
  // The rules each page names are the ones the Live Scoreboard's own page names.
  const generic = fs.readFileSync(path.join(process.cwd(), "app/tools/live-scoreboard/page.tsx"), "utf8");
  for (const fact of ["30th point winning at 29-all", "serve every 2 points and every point from 10-all", "deciding set to 15", "0-0-2 start", "2026 star point", "bonus after 4 team fouls", "5 minute overtime"]) assert.ok(generic.includes(fact), fact);
  const said = JSON.stringify(SPORT_BOARDS);
  for (const fact of ["at 29-all the 30th point wins", "every 2 points, and every point from 10-all", "deciding set to 15", "0-0-2 start", "2026 star point", "4 team fouls in a quarter", "5 minute overtime"]) assert.ok(said.includes(fact), fact);
});

test("players reach them: the sitemap, the hub, each other, and each sport's own page", () => {
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  assert.match(read("app/sitemap.ts"), /\.\.\.SPORT_BOARDS\.map\(\(b\) => \(\{\s*url: `\$\{BASE\}\/tools\/\$\{b\.slug\}`/);
  assert.match(read("app/tools/page.tsx"), /<SportBoardLinks \/>/);
  assert.match(read("app/tools/live-scoreboard/page.tsx"), /<SportBoardLinks heading="A page for each sport" \/>/);
  const page = read("app/tools/[board]/page.tsx");
  assert.match(page, /export const dynamicParams = false;/, "only these slugs exist");
  assert.match(page, /alternates: \{ canonical: url \}/);
  assert.match(page, /<LiveScoreboard cta=\{base\.cta\} liveLinks=\{LIVE_LINKS\} sport=\{b\.sport\} \/>/);
  // Each sport page (/sport/<slug>) with a scorer points at its own; cricket's at the cricket scorer.
  assert.deepEqual(scorerForSport("football"), { href: "/tools/football-scoreboard", label: "Football Scoreboard" });
  assert.deepEqual(scorerForSport("futsal"), { href: "/tools/football-scoreboard", label: "Football Scoreboard" });
  assert.deepEqual(scorerForSport("box-cricket"), { href: "/tools/cricket-live-scorer", label: "Live Cricket Scorer" });
  assert.deepEqual(scorerForSport("table-tennis"), { href: "/tools/table-tennis-scoreboard", label: "Table Tennis Scoreboard" });
  assert.equal(scorerForSport("swimming"), null, "nothing to score");
  const withScorer = SPORT_PAGES.filter((s) => scorerForSport(s.slug)).map((s) => s.slug);
  assert.ok(withScorer.length >= 10, String(withScorer));
  assert.match(read("app/sport/[sport]/page.tsx"), /const scorer = scorerForSport\(info\.slug\);/);
});
