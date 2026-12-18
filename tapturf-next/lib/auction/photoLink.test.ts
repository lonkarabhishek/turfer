import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { inflateRawSync } from "node:zlib";
import { guardedLookup, shrinkPhoto } from "./photoFetch.server";
import { PHOTO_LINK_HEADING, PHOTO_LINK_WORDS, photoLinkOf, photoRedirect, photosSummary, pictureKind, publicAddress, publicHost, squareCut } from "./photoLink";
import { parseCsv, readHeadings, SAMPLE_ROWS, SAMPLE_WIDTHS, SHEET_COLUMNS, sheetPlayers, toCsv } from "./sheet";
import { IMAGE_MAX_BYTES } from "./types";
import { readXlsx, writeXlsx, type Inflate } from "./xlsx";

/** The site owner's own example of a link (18 Dec 2026): a sign-up form's uploaded photo. */
const FORM_LINK = "https://surveyheartmedia.s3.ap-south-1.amazonaws.com/files/fcd403f056e180681337e11efd3b2c/6b16cb5fdb2e62c029c3f9fd/sh_1796974734309.jpeg";
const inflate: Inflate = async (d) => new Uint8Array(inflateRawSync(d));
const src = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

test("the column is headed exactly as asked, and the sample sheets carry it", async () => {
  assert.equal(PHOTO_LINK_HEADING, "Photo Link (Optional)");
  assert.equal(SAMPLE_ROWS[0][SAMPLE_ROWS[0].length - 1], PHOTO_LINK_HEADING, "the last heading of the sample");
  assert.ok(SAMPLE_ROWS.every((r) => r.length === SAMPLE_ROWS[0].length), "every sample row has a cell under every heading");
  assert.equal(SAMPLE_WIDTHS.length, SAMPLE_ROWS[0].length, "a width for every column of the Excel sample");
  assert.ok(SHEET_COLUMNS.endsWith("Photo Link"), "the import screen lists it");
  assert.ok(toCsv(SAMPLE_ROWS).startsWith("Name,Role,Base price,Set,Matches,Runs,Wickets,Note,Photo Link (Optional)\r\n"), "the CSV sample's first line");
  const back = await readXlsx(writeXlsx([{ name: "Players", rows: SAMPLE_ROWS, widths: SAMPLE_WIDTHS }]), inflate);
  assert.equal(back[0][8], PHOTO_LINK_HEADING, "the Excel sample's heading reads back");
  const read = sheetPlayers(back);
  assert.equal(read.players.length, 2);
  assert.deepEqual(read.photos, [null, null], "the sample has no made-up links");
  assert.deepEqual(read.badPhotos, []);
  assert.deepEqual(readHeadings(SAMPLE_ROWS[0].map(String)), { name: 0, role: 1, base: 2, set: 3, matches: 4, runs: 5, wickets: 6, note: 7, photo: 8 });
});

test("headings a photo column goes by, and \"(Optional)\" on any heading", () => {
  for (const h of ["Photo Link (Optional)", "photo link", "Photo", "Photo URL", "Player Photo", "Picture", "Image link", "Profile Pic", "Upload your photo", "Photo upload", "PHOTO LINK (optional)"]) {
    assert.deepEqual(readHeadings(["Name", h]), { name: 0, photo: 1 }, h);
  }
  assert.deepEqual(readHeadings(["Name (optional)", "Base price (Optional)", "Role (if any)"]), { name: 0, base: 1, role: 2 });
  assert.equal(readHeadings(["Name", "Photographer"])?.photo, undefined, "another word that only starts the same");
});

test("a sheet's photo links: read beside the players, never a reason to leave a player out", () => {
  const rows = parseCsv(
    [
      "Name,Role,Photo Link (Optional)",
      `Asha Rao,Batter,${FORM_LINK}`,
      "Ravi Kumar,Bowler,",
      "Meena Joshi,,not a link",
      "Imran Shaikh,,http://photos.club-site.com/imran.png",
      "Zoya Khan,,https://192.168.1.4/zoya.jpg",
      ",,https://photos.club-site.com/nobody.jpg",
    ].join("\n"),
  );
  const r = sheetPlayers(rows);
  assert.deepEqual(
    r.players.map((p) => p.name),
    ["Asha Rao", "Ravi Kumar", "Meena Joshi", "Imran Shaikh", "Zoya Khan"],
  );
  assert.deepEqual(r.photos, [FORM_LINK, null, null, "https://photos.club-site.com/imran.png", null], "one link per player, in the players' order");
  assert.deepEqual(r.badPhotos, [
    { row: 4, name: "Meena Joshi" },
    { row: 6, name: "Zoya Khan" },
  ]);
  assert.deepEqual(r.skipped, [{ row: 7, why: "No name." }], "a row with only a link is still no player");
  assert.ok(
    r.players.every((p) => !("photo" in p) && Object.keys(p).sort().join() === "base,name,role,set,stats,username"),
    "a player sent to the server is the shape it always was",
  );
  const plain = sheetPlayers([["Asha", "bat", "1000", "A", "https://photos.club-site.com/a.jpg"]]);
  assert.deepEqual(plain.photos, [null], "without headings there is no photo column");
});

test("which links are taken", () => {
  assert.equal(photoLinkOf(FORM_LINK), FORM_LINK);
  assert.equal(photoLinkOf(""), null);
  assert.equal(photoLinkOf("   "), null);
  assert.equal(photoLinkOf(null), null);
  assert.equal(photoLinkOf(" https://cdn.site.com/a.jpg "), "https://cdn.site.com/a.jpg", "spaces around it go");
  assert.equal(photoLinkOf("<https://cdn.site.com/a.jpg>"), "https://cdn.site.com/a.jpg");
  assert.equal(photoLinkOf("http://cdn.site.com/a.jpg"), "https://cdn.site.com/a.jpg", "http is asked as https");
  assert.equal(photoLinkOf("www.site.com/a.jpg"), "https://www.site.com/a.jpg");
  assert.equal(photoLinkOf("https://cdn.site.com:443/a.jpg#top"), "https://cdn.site.com/a.jpg");
  assert.equal(photoLinkOf("https://cdn.site.com/a.jpg?X-Amz-Signature=ab%2Fcd&x=1"), "https://cdn.site.com/a.jpg?X-Amz-Signature=ab%2Fcd&x=1", "a signed link keeps its query as it is");
  for (const bad of [
    "yes",
    "photo.jpg",
    "C:\\photos\\a.jpg",
    "ftp://site.com/a.jpg",
    "file:///etc/passwd",
    "data:image/png;base64,AAAA",
    "javascript:alert(1)",
    "https://localhost/a.jpg",
    "https://intranet/a.jpg",
    "https://printer.local/a.jpg",
    "https://db.internal/a.jpg",
    "https://127.0.0.1/a.jpg",
    "https://10.0.0.8/a.jpg",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/a.jpg",
    "https://[fd00::1]/a.jpg",
    "https://2130706433/a.jpg",
    "https://0x7f.0.0.1/a.jpg",
    "https://user:pass@cdn.site.com/a.jpg",
    "https://cdn.site.com:8443/a.jpg",
    "https://cdn.site.com/a b.jpg",
    `https://cdn.site.com/${"a".repeat(700)}.jpg`,
  ]) {
    assert.equal(photoLinkOf(bad), "bad", bad);
  }
});

test("a Google Drive share link is asked for the file itself", () => {
  const file = "https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
  assert.equal(photoLinkOf("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view?usp=sharing"), file);
  assert.equal(photoLinkOf("https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz012345"), file);
  assert.equal(photoLinkOf("https://drive.google.com/uc?id=1AbCdEfGhIjKlMnOpQrStUvWxYz012345&export=view"), file);
  assert.equal(photoLinkOf("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345"), "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345", "a folder is left as it is (and will not open as a picture)");
});

test("host names and addresses the server may reach", () => {
  for (const h of ["surveyheartmedia.s3.ap-south-1.amazonaws.com", "drive.google.com", "lh3.googleusercontent.com", "a-b.co.in", "xn--80ak6aa92e.com"]) assert.equal(publicHost(h), true, h);
  for (const h of ["", "localhost", "intranet", "a.local", "a.internal", "a.localhost", "x.test", "x.example", "1.2.3.4", "0x7f.1", "017700000001", "[::1]", "a..b.com", "-a.com", "a_b.com", "site.com:80"]) assert.equal(publicHost(h), false, h);

  for (const a of ["8.8.8.8", "52.219.64.1", "13.126.0.10", "172.15.0.1", "172.32.0.1", "100.63.0.1", "100.128.0.1", "198.17.0.1", "198.20.0.1"]) assert.equal(publicAddress(a, 4), true, a);
  for (const a of ["0.0.0.0", "10.1.2.3", "127.0.0.1", "127.9.9.9", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.0.1", "192.0.0.8", "192.0.2.5", "100.64.0.1", "100.127.255.255", "198.18.0.1", "198.51.100.7", "203.0.113.9", "224.0.0.1", "255.255.255.255", "999.1.1.1", "1.2.3"]) {
    assert.equal(publicAddress(a, 4), false, a);
  }
  for (const a of ["2600:1f18:1234::1", "2a00:1450:4001:81b::200e", "2404:6800:4009:80a::200e"]) assert.equal(publicAddress(a, 6), true, a);
  for (const a of ["::", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::10.0.0.1", "2001:db8::1", "2001::1", "2001:0:4136::1", "2002:7f00:1::1", "4000::1", "not an address"]) {
    assert.equal(publicAddress(a, 6), false, a);
  }
  assert.equal(publicAddress("::ffff:8.8.8.8", 6), true, "a public IPv4 address written as IPv6 is still public");
});

test("a redirect is followed only to another address the server may reach", () => {
  assert.equal(photoRedirect("https://drive.google.com/uc?id=x", "https://doc-0c.googleusercontent.com/file?e=download#x"), "https://doc-0c.googleusercontent.com/file?e=download");
  assert.equal(photoRedirect("https://cdn.site.com/a/b.jpg", "/c/d.jpg"), "https://cdn.site.com/c/d.jpg", "a relative one stays on the same site");
  for (const to of [undefined, "", "http://cdn.site.com/a.jpg", "https://127.0.0.1/a.jpg", "https://localhost/a.jpg", "https://169.254.169.254/", "https://cdn.site.com:8080/a.jpg", "https://u:p@cdn.site.com/a.jpg", "ftp://cdn.site.com/a.jpg", "//10.0.0.1/a.jpg"]) {
    assert.equal(photoRedirect("https://cdn.site.com/a.jpg", to), null, String(to));
  }
});

test("a picture is known by its own first bytes", () => {
  assert.equal(pictureKind([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]), "jpeg");
  assert.equal(pictureKind([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), "png");
  assert.equal(pictureKind([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]), "webp");
  assert.equal(pictureKind(Buffer.from("<!DOCTYPE html><html>")), null, "a web page");
  assert.equal(pictureKind(Buffer.from("GIF89a..........")), null);
  assert.equal(pictureKind(Buffer.from("%PDF-1.7 ......")), null);
  assert.equal(pictureKind([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]), null, "a sound file shares WebP's first four bytes");
  assert.equal(pictureKind([]), null);
});

test("the square cut: the middle across, a little above the middle down", () => {
  assert.deepEqual(squareCut(400, 400), { left: 0, top: 0, size: 400 });
  assert.deepEqual(squareCut(600, 400), { left: 100, top: 0, size: 400 });
  assert.deepEqual(squareCut(3000, 4000), { left: 0, top: 350, size: 3000 });
  assert.deepEqual(squareCut(1, 9), { left: 0, top: 2, size: 1 });
});

test("what the desk says after the photos", () => {
  assert.deepEqual(photosSummary(3, []), { text: "3 photos added.", ok: true });
  assert.deepEqual(photosSummary(1, []), { text: "1 photo added.", ok: true });
  const one = photosSummary(2, [{ name: "Asha Rao", why: "fetch" }]);
  assert.equal(one.ok, false);
  assert.equal(one.text, "2 photos added. 1 photo was not added: Asha Rao (the photo link did not open). Open a player to add a photo by hand.");
  const many = photosSummary(
    0,
    Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, why: "picture" as const })),
    2,
  );
  assert.ok(many.text.startsWith("7 photos were not added: P0 (the link is not a JPEG, PNG or WebP picture), "));
  assert.ok(many.text.includes(" and 2 more. "));
  assert.ok(many.text.endsWith("2 photos were left when you stopped."));
  assert.equal(photosSummary(0, [{ name: "A", why: "save" }]).text, "1 photo was not added: A (the photo could not be saved). Open a player to add a photo by hand.");
  assert.equal(photosSummary(0, []).text, "No photos were added.");
  for (const words of [...Object.values(PHOTO_LINK_WORDS), one.text, many.text]) {
    assert.ok(!/book|!|—|–/i.test(words), `plain words: ${words}`);
  }
});

type LookupCb = (err: Error | null, address?: unknown, family?: number) => void;
/** The guard, with the name service answered by the test. */
function guarded(answer: { address: string; family: number }[] | Error, all: boolean): Promise<{ err: Error | null; address?: unknown }> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const dns = require("node:dns") as { lookup: unknown };
  const real = dns.lookup;
  dns.lookup = (_host: string, _opts: unknown, cb: (e: Error | null, list?: unknown) => void) => (answer instanceof Error ? cb(answer) : cb(null, answer));
  return new Promise((resolve) => {
    (guardedLookup as unknown as (h: string, o: object, cb: LookupCb) => void)("photos.club-site.com", all ? { all: true } : {}, (err, address) => {
      dns.lookup = real;
      resolve({ err, address });
    });
  });
}

test("every address a name resolves to is checked as the server connects", async () => {
  const open = await guarded([{ address: "52.219.64.1", family: 4 }], false);
  assert.equal(open.err, null);
  assert.equal(open.address, "52.219.64.1");
  const list = await guarded(
    [
      { address: "52.219.64.1", family: 4 },
      { address: "2600:1f18:1234::1", family: 6 },
    ],
    true,
  );
  assert.equal(list.err, null);
  assert.equal((list.address as unknown[]).length, 2, "asked for all, answered all");
  for (const hidden of ["127.0.0.1", "10.0.0.5", "169.254.169.254", "192.168.1.10"]) {
    const r = await guarded([{ address: hidden, family: 4 }], false);
    assert.ok(r.err, `a name that points at ${hidden} is refused`);
  }
  const mixed = await guarded(
    [
      { address: "52.219.64.1", family: 4 },
      { address: "::1", family: 6 },
    ],
    true,
  );
  assert.ok(mixed.err, "one private address among public ones refuses the name");
  assert.ok((await guarded([], false)).err, "no address at all");
  assert.ok((await guarded(new Error("ENOTFOUND"), false)).err, "a name nobody knows");
});

test("a fetched picture becomes the small square every auction photo is", async () => {
  const sharp = (await import("sharp")).default;
  // A tall photo (1200 by 1600), red on its top half and blue below, as a phone held upright takes it: the camera
  // writes it lying on its side and notes "turn it a quarter right" (orientation 6).
  const upright = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: "#0000d0" } })
    .composite([{ input: await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#d00000" } }).png().toBuffer(), left: 0, top: 0 }])
    .png()
    .toBuffer();
  const sideways = await sharp(upright).rotate(-90).jpeg({ quality: 90 }).withMetadata({ orientation: 6 }).toBuffer();
  const stored = await sharp(sideways).metadata();
  assert.deepEqual([stored.width, stored.height, stored.orientation], [1600, 1200, 6], "the file as the camera wrote it");
  const small = await shrinkPhoto(sideways);
  assert.ok(small, "a camera's JPEG is read");
  assert.equal(small.mime, "image/jpeg");
  const out = Buffer.from(small.data, "base64");
  assert.ok(out.length <= IMAGE_MAX_BYTES, "small enough to keep");
  const meta = await sharp(out).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ["jpeg", 256, 256]);
  assert.ok(!meta.exif && !meta.orientation, "nothing the camera wrote is in the small copy");
  const px = await sharp(out).raw().toBuffer();
  const at = (x: number, y: number) => [px[(y * 256 + x) * 3], px[(y * 256 + x) * 3 + 2]];
  const [topRed, topBlue] = at(40, 20);
  const [lowRed, lowBlue] = at(40, 236);
  assert.ok(topRed > 150 && topBlue < 80, `turned upright, the red is on top (${topRed}, ${topBlue})`);
  assert.ok(lowBlue > 150 && lowRed < 80, `and the blue below (${lowRed}, ${lowBlue})`);

  const tiny = await shrinkPhoto(await sharp({ create: { width: 120, height: 90, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer());
  assert.ok(tiny, "a small see-through PNG is read");
  const tinyOut = Buffer.from(tiny.data, "base64");
  const tinyMeta = await sharp(tinyOut).metadata();
  assert.deepEqual([tinyMeta.width, tinyMeta.height], [90, 90], "never made larger than it is");
  const white = await sharp(tinyOut).raw().toBuffer();
  assert.ok(white[0] > 240 && white[1] > 240 && white[2] > 240, "see-through is white, not black");

  const webp = await shrinkPhoto(await sharp({ create: { width: 800, height: 800, channels: 3, background: "#208040" } }).webp().toBuffer());
  assert.ok(webp, "WebP is read");

  // A busy picture that will not fit at the first quality still comes out under the limit.
  const noise = Buffer.alloc(2000 * 2000 * 3);
  for (let i = 0, s = 7; i < noise.length; i++) noise[i] = (s = (s * 1103515245 + 12345) >>> 0) >>> 24;
  const busy = await shrinkPhoto(await sharp(noise, { raw: { width: 2000, height: 2000, channels: 3 } }).jpeg({ quality: 95 }).toBuffer());
  assert.ok(busy && Buffer.from(busy.data, "base64").length <= IMAGE_MAX_BYTES, "pure noise still fits");

  assert.equal(await shrinkPhoto(Buffer.from("<!DOCTYPE html><html><body>Sign in</body></html>")), null, "a page is no picture");
  assert.equal(await shrinkPhoto(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)])), null, "a broken file is no picture");
});

test("the route checks whose auction it is before it fetches anything", () => {
  const route = src("app/api/auction/[code]/photo-link/route.ts");
  const order = ["limits.photoLink(", "AUCTION_SECRET_RE.test(", "photoLinkOf(", "organiserPlayers(", "mine.ok.has(id)", "fetchPhoto(url)", "shrinkPhoto(", 'op: "photo"'].map((s) => route.indexOf(s));
  assert.ok(order.every((n) => n > 0), "every step is there");
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "in this order");
  assert.ok(/fetchPhoto\(url\)/.test(route) && !/fetchPhoto\(url,/.test(route), "the route never passes its own way to connect");
  const lib = src("lib/auction/photoFetch.server.ts");
  assert.ok(lib.includes("const SAFE_CONNECT: https.RequestOptions = { lookup: guardedLookup, agent: false };"), "the usual way to connect checks every address");
  assert.ok(lib.includes("connect: https.RequestOptions = SAFE_CONNECT"), "and it is the default");
});

test("the privacy page says what happens to a photo link", () => {
  const page = src("app/privacy/page.tsx").replace(/\s+/g, " ");
  const at = page.indexOf('id="player-auctions"');
  const para = page.slice(at, page.indexOf("</p>", at));
  assert.match(para, /If the players sheet you import has a web link to a player&rsquo;s photo, our server opens that link once/);
  assert.match(para, /sees a request from our server, not from your device/);
  assert.match(para, /without the details a camera adds, such as where it was taken/);
  assert.match(para, /The link and the original picture are not kept\./);
  // Kept true by the code: the route stores only what shrinkPhoto made, and logs no link.
  const route = src("app/api/auction/[code]/photo-link/route.ts");
  assert.ok(!/console\.(log|warn|error)/.test(route), "the route writes no link to the logs");
  assert.ok(route.includes("mime: small.mime, data: small.data"), "only the small copy is kept");
});

test("the import screen says the column and fetches a few at a time", () => {
  const sheet = src("components/auction/desk/players/ImportSheet.tsx");
  assert.ok(sheet.includes("{PHOTO_LINK_HEADING}:"), "the heading is shown word for word");
  assert.ok(sheet.includes("{SHEET_COLUMNS}"), "the list of columns comes from the reader");
  assert.ok(sheet.includes("widths: SAMPLE_WIDTHS"), "the Excel sample's widths too");
  assert.ok(sheet.includes("PHOTO_FETCH_TOGETHER"), "photos are fetched a few at a time");
  assert.ok(sheet.indexOf('op: "players_add"') < sheet.indexOf("photoFromLink("), "players first, then their photos");
});
