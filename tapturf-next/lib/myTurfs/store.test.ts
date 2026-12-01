import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { FAV_KEY, FAV_MAX, MY_TURFS_COPY, RECENT_KEY, RECENT_MAX, SAVED_PATH, hasTurf, parseList, recentsToShow, refreshed, toSaved, withTurf, withoutTurf, type SavedTurf } from "./store";
import { savedTurfOf, tileOf } from "./tile";
import { bannedCopy } from "../seo/defaults";

// Favourite turfs and recently viewed turfs: the lists a browser keeps. Made-up turfs.

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const turf = (n: number, o: Partial<SavedTurf> = {}): SavedTurf => ({ id: id(n), slug: `turf-${n}-pune`, name: `Turf ${n}`, place: "Baner, Pune", photo: "https://lh3.googleusercontent.com/p/abc=w480-h360", at: 1000 + n, ...o });

test("an entry is read whole or not at all, and never carries anything but a tile", () => {
  assert.deepEqual(toSaved(turf(1)), turf(1));
  assert.deepEqual(toSaved({ ...turf(1), phone: "9820000001", user: "u", extra: { a: 1 } }), turf(1), "only a tile's own fields are kept");
  for (const bad of [null, "x", [], {}, { ...turf(1), id: "1" }, { ...turf(1), name: "" }, { ...turf(1), name: 5 }]) assert.equal(toSaved(bad), null);
  assert.equal(toSaved({ ...turf(1), slug: "Bad Slug" })?.slug, null);
  assert.equal(toSaved({ ...turf(1), at: "soon" })?.at, 0);
  assert.equal(toSaved({ ...turf(1), name: "  Kings\n Turf  " })?.name, "Kings Turf");
  // A photo is https or a path on this site; never a script, a data URL or another scheme.
  assert.equal(toSaved({ ...turf(1), photo: "/photos/abc.jpg" })?.photo, "/photos/abc.jpg");
  for (const bad of ["javascript:alert(1)", "data:image/png;base64,AAAA", "http://example.com/a.jpg", "//evil.example/a.jpg", "https://a.example/x y", 'https://a.example/"onerror=', 5, "x".repeat(800)]) assert.equal(toSaved({ ...turf(1), photo: bad })?.photo, null, String(bad).slice(0, 30));
});

test("a kept list: each turf once, capped, and junk is an empty list", () => {
  const raw = JSON.stringify([turf(1), turf(2), turf(1), { junk: true }, turf(3)]);
  assert.deepEqual(parseList(raw, 10).map((t) => t.id), [id(1), id(2), id(3)]);
  assert.equal(parseList(raw, 2).length, 2);
  for (const bad of [null, undefined, "", "{", "{}", '"x"', "x".repeat(70_000)]) assert.deepEqual(parseList(bad, 10), []);
});

test("recently viewed: the latest leads, each turf once, the oldest falls off after twelve", () => {
  let list: SavedTurf[] = [];
  for (let n = 1; n <= 15; n++) list = withTurf(list, turf(n), RECENT_MAX);
  assert.equal(list.length, RECENT_MAX);
  assert.equal(list[0].id, id(15));
  assert.equal(list.at(-1)?.id, id(4));
  // Opening one again moves it to the front with its new copy.
  list = withTurf(list, turf(7, { name: "Turf Seven" }), RECENT_MAX);
  assert.equal(list[0].name, "Turf Seven");
  assert.equal(list.filter((t) => t.id === id(7)).length, 1);
  assert.equal(list.length, RECENT_MAX);
  // Something that is no turf changes nothing.
  assert.deepEqual(withTurf(list, { ...turf(1), id: "x" }, RECENT_MAX), list);
});

test("favourites: on, off, a copy refreshed where it stands, and the recents never repeat a favourite", () => {
  let favs = withTurf(withTurf([], turf(1), FAV_MAX), turf(2), FAV_MAX);
  assert.ok(hasTurf(favs, id(1)) && hasTurf(favs, id(2)) && !hasTurf(favs, id(3)));
  assert.deepEqual(favs.map((t) => t.id), [id(2), id(1)], "the newest favourite first");
  const again = refreshed(favs, turf(1, { name: "Turf One (new name)", at: 999999 }));
  assert.deepEqual(again.map((t) => t.id), [id(2), id(1)], "its place is kept");
  assert.equal(again[1].name, "Turf One (new name)");
  assert.equal(again[1].at, turf(1).at, "and when it was saved");
  assert.deepEqual(refreshed(favs, turf(9)), favs, "a turf that is no favourite is not added by a visit");
  favs = withoutTurf(favs, id(2));
  assert.deepEqual(favs.map((t) => t.id), [id(1)]);
  const recents = [turf(3), turf(1), turf(4)];
  assert.deepEqual(recentsToShow(recents, favs).map((t) => t.id), [id(3), id(4)]);
  assert.deepEqual(recentsToShow(recents, favs, id(3)).map((t) => t.id), [id(4)]);
});

test("a turf as it is kept, and as the home's tile draws it", () => {
  const t = savedTurfOf({ id: id(1), slug: "kings-turf-pune", name: "Kings Turf", address: "Baner Road, Pune", city: "pune", area: "Baner", cover_image: "https://lh3.googleusercontent.com/p/abc", images: [] });
  assert.equal(t.id, id(1));
  assert.equal(t.place, "Baner, Pune");
  assert.match(t.photo ?? "", /^https:\/\/lh3\.googleusercontent\.com\/p\/abc/);
  assert.deepEqual(toSaved(t), t, "what the page hands over is exactly what is kept");
  assert.deepEqual(tileOf(t), { id: id(1), slug: "kings-turf-pune", name: "Kings Turf", place: "Baner, Pune", rating: 0, reviews: 0, photo: t.photo, sport: null, price: null });
  const bare = savedTurfOf({ id: id(2), slug: null, name: "No Photo Turf", address: "Somewhere", city: null as unknown as string, cover_image: null, images: [] });
  assert.equal(bare.photo, null);
  assert.equal(bare.place, "Somewhere");
});

test("where it shows, what it says, and that nothing leaves the phone", () => {
  assert.equal(FAV_KEY, "tapturf_fav_turfs_v1");
  assert.equal(RECENT_KEY, "tapturf_recent_turfs_v1");
  assert.equal(SAVED_PATH, "/turfs/saved");
  assert.ok(fs.existsSync(path.join(process.cwd(), "app/turfs/saved/page.tsx")));
  for (const w of Object.values(MY_TURFS_COPY)) assert.equal(bannedCopy(typeof w === "function" ? w("Kings Turf") : w), null);
  // The page is one person's phone: out of search. And no part of it calls a server.
  assert.match(fs.readFileSync(path.join(process.cwd(), "app/turfs/saved/page.tsx"), "utf8"), /robots: \{ index: false, follow: true \}/);
  for (const f of ["components/myTurfs/useMyTurfs.ts", "components/myTurfs/SaveTurfButton.tsx", "components/myTurfs/MyTurfsRows.tsx", "components/myTurfs/SavedTurfs.tsx"]) assert.doesNotMatch(fs.readFileSync(path.join(process.cwd(), f), "utf8"), /fetch\(|supabase|\/api\//, f);
  // The turf page keeps the order its owner asked for: nothing between the address and the photos.
  const page = fs.readFileSync(path.join(process.cwd(), "app/turf/[id]/page.tsx"), "utf8");
  assert.ok(page.indexOf("<SaveTurfButton") > 0 && page.indexOf("<SaveTurfButton") < page.indexOf("{claimed && <OwnerBadge"), "the heart is beside the name");
});
