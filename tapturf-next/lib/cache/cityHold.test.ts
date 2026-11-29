// Run with: npm run test:cache
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createCityHold, RECENT_MS, SAME_BUILD_MS } from "./cityHold";

type City = { id: string; n: number };

/** A hold over a stand-in for the view: `answers` are handed out in turn; `reads` counts the asks. */
function setup(answers: (City[] | Error)[]) {
  const s = { reads: 0, t: 1_000_000 };
  const hold = createCityHold<City[]>({
    read: async () => {
      const a = answers[Math.min(s.reads, answers.length - 1)];
      s.reads++;
      if (a instanceof Error) throw a;
      return a;
    },
    worthKeeping: (c) => c.length > 0,
    now: () => s.t,
  });
  return { hold, s };
}

const A = [{ id: "pune", n: 2 }];
const B = [{ id: "pune", n: 3 }];
const C = [{ id: "pune", n: 4 }];
const BUILD = 1_795_000_000_000;

test("the same list build: one read, then this process's copy, for every render until the lists are built again", async () => {
  const { hold, s } = setup([A, B]);
  assert.equal(await hold.at(BUILD), A);
  for (let i = 0; i < 50; i++) {
    s.t += 60_000; // a games page every minute
    if (s.t - 1_000_000 >= SAME_BUILD_MS) break;
    assert.equal(await hold.at(BUILD), A);
  }
  assert.equal(s.reads, 1, "about one read a minute became one read");
});

test("a new list build (every list purge follows one): the view is read again, so a purged page never shows the count from before", async () => {
  const { hold, s } = setup([A, B, C]);
  assert.equal(await hold.at(BUILD), A);
  assert.equal(await hold.at(BUILD + 60_000), B);
  assert.equal(s.reads, 2);
  assert.equal(await hold.at(BUILD + 60_000), B);
  assert.equal(s.reads, 2);
  // The version did not move (two writes that cancelled out) but the lists were built: still a read.
  assert.equal(await hold.at(BUILD + 120_000), C);
  assert.equal(s.reads, 3);
  assert.deepEqual(hold.peek(), { value: C, at: s.t, build: BUILD + 120_000 });
});

test("the same build for an hour at most", async () => {
  const { hold, s } = setup([A, B]);
  await hold.at(BUILD);
  s.t += SAME_BUILD_MS - 1;
  assert.equal(await hold.at(BUILD), A);
  s.t += 1;
  assert.equal(await hold.at(BUILD), B, "an hour on, the view is read whatever the build says");
  assert.equal(s.reads, 2);
});

test("a render that knows no list build (no snapshot, a failed read) always reads", async () => {
  const { hold, s } = setup([A, B, C]);
  assert.equal(await hold.at(null), A);
  assert.equal(await hold.at(null), B);
  assert.equal(await hold.at(Number.NaN), C);
  assert.equal(await hold.at(0), C);
  assert.equal(s.reads, 4);
  // And such a copy has no build of its own: a render with one reads.
  assert.equal(hold.peek()?.build, null);
  await hold.at(BUILD);
  assert.equal(s.reads, 5);
});

test("a failed read throws, keeps nothing and takes nothing away; the next ask reads again", async () => {
  const boom = new Error("Live cities read failed");
  const { hold, s } = setup([A, boom, boom, B]);
  assert.equal(await hold.at(BUILD), A);
  await assert.rejects(hold.at(BUILD + 1), boom);
  assert.deepEqual(hold.peek(), { value: A, at: 1_000_000, build: BUILD }, "the copy from before is still there");
  assert.equal(await hold.at(BUILD), A, "and still answers its own build");
  await assert.rejects(hold.recent(0), boom);
  assert.equal(await hold.at(BUILD + 1), B, "no failure is remembered");
  assert.equal(s.reads, 4);
});

test("an empty answer is handed over but never kept: it is never shown again as 'no cities'", async () => {
  const { hold, s } = setup([[], [], A]);
  assert.deepEqual(await hold.at(BUILD), []);
  assert.equal(hold.peek(), null);
  assert.deepEqual(await hold.recent(RECENT_MS), []);
  assert.equal(await hold.at(BUILD), A);
  assert.equal(s.reads, 3);
  // Nor does an empty answer take a good copy's place.
  const two = setup([A, []]);
  await two.hold.at(BUILD);
  assert.deepEqual(await two.hold.at(BUILD + 1), []);
  assert.equal(two.hold.peek()?.value, A);
});

test("a reader with no build (the hourly entry, the footer): a copy fresh enough, else one read that every reader then shares", async () => {
  const { hold, s } = setup([A, B, C]);
  assert.equal(await hold.recent(RECENT_MS), A);
  s.t += RECENT_MS - 1;
  assert.equal(await hold.recent(RECENT_MS), A);
  assert.equal(s.reads, 1);
  s.t += 1;
  assert.equal(await hold.recent(RECENT_MS), B, "5 minutes on, the hourly entry reads again");
  // The footer takes a copy up to its own hour old.
  s.t += 3_000_000;
  assert.equal(await hold.recent(3_600_000), B);
  assert.equal(s.reads, 2);
  // A render's copy serves them too.
  s.t += 3_600_000;
  assert.equal(await hold.at(BUILD), C);
  assert.equal(await hold.recent(RECENT_MS), C);
  assert.equal(await hold.recent(3_600_000), C);
  assert.equal(s.reads, 3);
});

test("a read made for no build keeps the copy's build, so the renders after it do not read again", async () => {
  const { hold, s } = setup([A, B, C]);
  await hold.at(BUILD);
  s.t += RECENT_MS;
  assert.equal(await hold.recent(RECENT_MS), B);
  assert.deepEqual(hold.peek(), { value: B, at: s.t, build: BUILD }, "newer than the copy it replaced, so never older than that build");
  assert.equal(await hold.at(BUILD), B);
  assert.equal(s.reads, 2);
  assert.equal(await hold.at(BUILD + 5), C, "a later build still reads");
});

test("reads in flight are shared: renders that miss together make one read", async () => {
  let reads = 0;
  let release: (v: City[]) => void = () => {};
  const hold = createCityHold<City[]>({
    read: () => {
      reads++;
      return new Promise<City[]>((r) => (release = r));
    },
    worthKeeping: (c) => c.length > 0,
  });
  const asks = [hold.at(BUILD), hold.at(BUILD), hold.at(BUILD), hold.recent(RECENT_MS), hold.recent(3_600_000)];
  assert.equal(reads, 1);
  release(A);
  for (const got of await Promise.all(asks)) assert.equal(got, A);
  assert.equal(await hold.at(BUILD), A);
  assert.equal(reads, 1);
});

test("a slow render from an older build never takes a newer build's copy away, and a slow read for no build never replaces a newer copy", async () => {
  const waiting: ((v: City[]) => void)[] = [];
  let t = 5_000;
  const hold = createCityHold<City[]>({ read: () => new Promise<City[]>((r) => waiting.push(r)), worthKeeping: (c) => c.length > 0, now: () => t });
  const old = hold.at(BUILD); // read before the write
  const fresh = hold.at(BUILD + 10); // read after the build that followed it
  t += 10;
  waiting[1](B);
  assert.equal(await fresh, B);
  t += 10;
  waiting[0](A);
  assert.equal(await old, A, "the slow render gets what it read");
  assert.deepEqual(hold.peek(), { value: B, at: 5_010, build: BUILD + 10 }, "the copy is still the newer build's");

  // A read for no build that began before the copy was read: handed over, not kept.
  const hold2 = createCityHold<City[]>({ read: () => new Promise<City[]>((r) => waiting.push(r)), worthKeeping: (c) => c.length > 0, now: () => t });
  const slow = hold2.recent(RECENT_MS);
  t += 1;
  const render = hold2.at(BUILD);
  assert.equal(waiting.length, 4, "the render makes its own read: one begun before it read the build could be older than the build");
  t += 1;
  waiting[3](B);
  assert.equal(await render, B);
  t += 1;
  waiting[2](A);
  assert.equal(await slow, A, "the slow reader gets what it read");
  assert.deepEqual(hold2.peek(), { value: B, at: 5_022, build: BUILD }, "and the copy is still the render's");
});

// The wiring, read from the source (as revalidate.test.ts reads the timers).
const src = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

test("lib/queries/cities.ts: every read of the view goes through the copy, and the entries keep their names and timers", () => {
  const s = src("lib/queries/cities.ts");
  assert.equal((s.match(/\breadLiveCities\b/g) ?? []).length, 2, "readLiveCities: its definition and the hold, nobody else");
  assert.match(s, /createCityHold<LiveCity\[\]>\(\{ read: readLiveCities, worthKeeping: \(cities\) => cities\.length > 0 \}\)/);
  // A scoped list page: the copy read since the list build this render read.
  assert.match(s, /const freshLiveCities = cache\(async \(\) => liveHold\.at\(await renderListBuild\(\)\)\);/);
  assert.match(s, /await scopedRead\(freshLiveCities, getLiveCitiesCached\);/);
  // The hour-long entry and the footer's week-long one: the same names and timers, so no page's revalidate or tags move.
  assert.match(s, /const getLiveCitiesCached = unstable_cache\(readLiveCitiesRecent, \["live-cities"\], \{ revalidate: 3600 \}\);/);
  assert.match(s, /const readLiveCitiesRecent = \(\) => liveHold\.recent\(RECENT_MS\);/);
  assert.match(s, /const getFooterCitiesCached = unstable_cache\(readFooterCities, \["live-cities-footer"\], \{ revalidate: 604800 \}\);/);
  assert.match(s, /const readFooterCities = \(\) => liveHold\.recent\(FOOTER_MEMO_MS\);/);
  // The last good copy after a failed read, and the rule that such a list never decides what is indexed.
  assert.match(s, /const own = kept\.hourly \?\? kept\.footer;/);
  assert.match(s, /keptAnswers\.add\(answer\);/);
  assert.match(s, /return c\.n >= MIN_TURFS_TO_INDEX;/);
  assert.equal(RECENT_MS, 300_000);
  assert.equal(SAME_BUILD_MS, 3_600_000);
});

test("lib/queries/turfs.ts: the build time comes from the render's own version read, and a failed read is no build", () => {
  const s = src("lib/queries/turfs.ts");
  const at = s.indexOf("export async function renderListBuild(): Promise<number | null> {");
  assert.ok(at > 0);
  const body = s.slice(at, s.indexOf("\n}\n", at));
  assert.match(body, /const meta = await listMetaFresh\(\);/);
  assert.match(body, /meta\.v > 0 && typeof meta\.built === "number" && meta\.built > 0 \? meta\.built : null/);
  assert.match(body, /\} catch \{\s+return null;/);
  assert.match(s, /const listMetaFresh = cache\(readListMeta\);/);
});
