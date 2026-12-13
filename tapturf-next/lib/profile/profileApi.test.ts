import { test } from "node:test";
import assert from "node:assert/strict";
import { PROFILE_API_CACHE, profileApiAnswer, type ProfileApiDeps } from "./profileApi";
import type { PublicPassport } from "./passport";

// GET /api/profile/<username> with every read faked. Fake people and numbers.

const PROFILE = { u: "asha_rao", name: "Asha Rao", photo: null, since: "2026-03-04T10:00:00Z", verified: true };
const PASSPORT: PublicPassport = {
  numbers: { games: 12, hosted: 2, turfs: 3, cities: 1, sports: 2, reviews: 1, bestStreak: 4, streak: 2, turfers: 21 },
  medals: [],
  reviewed: [],
};

function deps(o: { found?: "yes" | "none" | "moved" | "throw"; extrasFail?: boolean } = {}) {
  const asked: string[] = [];
  const d: ProfileApiDeps = {
    read: async (u) => {
      asked.push(`read:${u}`);
      if (o.found === "throw") throw new Error("down");
      if (o.found === "none") return null;
      if (o.found === "moved") return { movedTo: "asha_r" };
      // The database's row may carry more than the page shows: none of it may leave.
      return { profile: { ...PROFILE, phone: "9999999999", email: "a@b.c", id: "acc-1" } as typeof PROFILE };
    },
    passport: async (u) => {
      asked.push(`passport:${u}`);
      if (o.extrasFail) throw new Error("down");
      return PASSPORT;
    },
    cricket: async () => (o.extrasFail ? Promise.reject(new Error("down")) : { career: null, imported: null }),
    founding: async () => (o.extrasFail ? Promise.reject(new Error("down")) : true),
  };
  return { d, asked };
}

test("a public profile: what the page shows, nothing more, kept a minute, noindex", async () => {
  const { d, asked } = deps();
  const a = await profileApiAnswer("asha_rao", d);
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, { profile: PROFILE, passport: PASSPORT, career: null, imported: null, founding: true });
  assert.equal(a.headers["Cache-Control"], PROFILE_API_CACHE);
  assert.equal(a.headers["X-Robots-Tag"], "noindex");
  assert.deepEqual(asked, ["read:asha_rao", "passport:asha_rao"]);
  const text = JSON.stringify(a.body);
  for (const leak of ["9999999999", "a@b.c", "acc-1"]) assert.ok(!text.includes(leak), leak);
});

test("the stats are read by the profile's own username", async () => {
  const { d, asked } = deps();
  await profileApiAnswer("Asha_Rao", d);
  assert.deepEqual(asked, ["read:Asha_Rao", "passport:asha_rao"]);
});

test("no public profile, or a username that can't be one: 404, read nothing for a bad one", async () => {
  const none = deps({ found: "none" });
  assert.equal((await profileApiAnswer("asha_rao", none.d)).status, 404);
  for (const bad of ["ab", "1asha", "asha-rao", "a".repeat(21), "%E0%A4", "asha%20rao"]) {
    const x = deps();
    const a = await profileApiAnswer(bad, x.d);
    assert.equal(a.status, 404, bad);
    assert.deepEqual(x.asked, [], bad);
  }
});

test("an old username says where it points now", async () => {
  const a = await profileApiAnswer("asha_rao", deps({ found: "moved" }).d);
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, { movedTo: "asha_r" });
});

test("a failed profile read is a 503 nobody keeps", async () => {
  const a = await profileApiAnswer("asha_rao", deps({ found: "throw" }).d);
  assert.equal(a.status, 503);
  assert.equal(a.headers["Cache-Control"], "no-store");
});

test("failed stats reads leave them out and the profile stands", async () => {
  const a = await profileApiAnswer("asha_rao", deps({ extrasFail: true }).d);
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, { profile: PROFILE, passport: null, career: null, imported: null, founding: false });
});
