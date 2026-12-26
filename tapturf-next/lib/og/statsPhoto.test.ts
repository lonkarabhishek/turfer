import { test } from "node:test";
import assert from "node:assert/strict";
import { STATS_PHOTO_MAX_BYTES, statsPhotoData, statsPhotoUrl } from "./statsPhoto";

const UP = "https://hwfsbpzercuoshodmnuf.supabase.co/storage/v1/object/public/profile-photos/u/profile.jpg";
const G = "https://lh3.googleusercontent.com/a/ACg8oc_x-Y=s96-c";

test("only an upload in our bucket or a Google photo is read; Google at the card's size", () => {
  assert.equal(statsPhotoUrl(UP), UP);
  assert.equal(statsPhotoUrl(G), "https://lh3.googleusercontent.com/a/ACg8oc_x-Y=s448-c");
  for (const bad of [null, undefined, "", "/avatars/fox.svg", "https://www.tapturf.in/avatars/fox.svg", "http://lh3.googleusercontent.com/a/x=s96-c", "https://lh3.googleusercontent.com.evil.in/a=s96-c", "https://evil.in/x.jpg", "https://evil.in/storage/v1/object/public/avatars/x.jpg", `${UP}?${"x".repeat(900)}`])
    assert.equal(statsPhotoUrl(bad), null, String(bad));
});

const answer = (body: Uint8Array | string, type: string, status = 200, length?: number) => async () =>
  new Response(typeof body === "string" ? body : Buffer.from(body), { status, headers: { "content-type": type, ...(length === undefined ? {} : { "content-length": String(length) }) } });

test("a JPEG or PNG becomes a data URL; anything else, a failure or a big file is no photo", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  assert.equal(await statsPhotoData(UP, answer(jpeg, "image/jpeg") as typeof fetch), `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`);
  assert.match((await statsPhotoData(G, answer(jpeg, "image/png; charset=binary") as typeof fetch)) ?? "", /^data:image\/png;base64,/);
  assert.equal(await statsPhotoData(UP, answer(jpeg, "image/webp") as typeof fetch), null);
  assert.equal(await statsPhotoData(UP, answer("<html>", "text/html") as typeof fetch), null);
  assert.equal(await statsPhotoData(UP, answer(jpeg, "image/jpeg", 404) as typeof fetch), null);
  assert.equal(await statsPhotoData(UP, answer(jpeg, "image/jpeg", 200, STATS_PHOTO_MAX_BYTES + 1) as typeof fetch), null);
  assert.equal(await statsPhotoData(UP, answer(new Uint8Array(STATS_PHOTO_MAX_BYTES + 1), "image/jpeg") as typeof fetch), null);
  assert.equal(await statsPhotoData(UP, answer(new Uint8Array(0), "image/jpeg") as typeof fetch), null);
  assert.equal(await statsPhotoData(UP, (async () => { throw new Error("timeout"); }) as typeof fetch), null);
  let asked = 0;
  assert.equal(await statsPhotoData("https://evil.in/x.jpg", (async () => { asked++; return new Response(Buffer.from(jpeg)); }) as typeof fetch), null);
  assert.equal(asked, 0, "an address that is not ours or Google's is never fetched");
});
