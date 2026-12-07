// Run with: npm run test:logo
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readImage } from "../auction/payload";
import { IMAGE_MAX_BYTES } from "../auction/types";
import { LOGO_COPY, LOGO_KINDS, LOGO_SIDE, LOGO_STATUS, asLogoError, logoErrorText, logoUrl, readLogoV, type LogoError } from "./logo";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("a logo's version and its address", () => {
  assert.deepEqual([...LOGO_KINDS], ["auction", "tournament"]);
  assert.equal(logoUrl("tournament", "cup000000001", 3), "/api/tournament/cup000000001/logo?v=3");
  assert.equal(logoUrl("auction", "auc000000001", 12), "/api/auction/auc000000001/logo?v=12");
  for (const [x, v] of [[1, 1], [7, 7], [0, 0], [-3, 0], [1.5, 0], ["2", 0], [null, 0], [undefined, 0], [NaN, 0], [2_000_000, 0]] as const) assert.equal(readLogoV(x), v, String(x));
  assert.equal(LOGO_SIDE, 256);
});

test("every answer has its words and its status, and none hurries or shouts", () => {
  const all: LogoError[] = ["bad", "forbidden", "gone", "limit", "slow", "off", "unavailable"];
  assert.deepEqual(Object.keys(LOGO_STATUS).sort(), [...all].sort());
  assert.deepEqual(all.map((e) => LOGO_STATUS[e]), [400, 403, 410, 429, 429, 503, 503]);
  for (const e of all) assert.equal(asLogoError(e), e);
  for (const odd of ["ok", "nope", 7, null, undefined]) assert.equal(asLogoError(odd), "unavailable", String(odd));
  const said = [...all.map(logoErrorText), logoErrorText("picture"), LOGO_COPY.row, LOGO_COPY.rowSub(true), LOGO_COPY.rowSub(false), LOGO_COPY.title, LOGO_COPY.subtitle("auction"), LOGO_COPY.subtitle("tournament"), LOGO_COPY.add, LOGO_COPY.change, LOGO_COPY.remove, LOGO_COPY.hint, LOGO_COPY.shown("auction"), LOGO_COPY.shown("tournament"), LOGO_COPY.added, LOGO_COPY.changed, LOGO_COPY.removed, LOGO_COPY.sending, LOGO_COPY.alt("Sunday Cup")];
  assert.equal(new Set(all.map(logoErrorText)).size, all.length, "each refusal says its own thing");
  for (const line of said) {
    assert.ok(line.trim().length > 0);
    assert.doesNotMatch(line, /!|\bbook|hurry|instant/i, line);
  }
  assert.equal(logoErrorText("off"), "Logos aren't available yet.");
  assert.equal(LOGO_COPY.alt("Sunday Cup"), "Sunday Cup logo");
  assert.match(LOGO_COPY.shown("tournament"), /^Anyone who opens the tournament sees it\./);
  assert.match(LOGO_COPY.shown("auction"), /^Anyone who opens the auction sees it\./);
});

test("the picture is checked on the way in as an auction's team logo is: three types, real bytes, 60000 at most", () => {
  const b64 = (head: number[], n: number) => Buffer.concat([Buffer.from(head), Buffer.alloc(n - head.length, 7)]).toString("base64");
  const jpeg = b64([0xff, 0xd8, 0xff, 0xe0], 300);
  assert.deepEqual(readImage("image/jpeg", jpeg), { mime: "image/jpeg", data: jpeg });
  assert.ok(readImage("image/png", b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 300)));
  assert.ok(readImage("image/webp", b64([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], 300)));
  assert.equal(readImage("image/svg+xml", Buffer.from("<svg/>".padEnd(60)).toString("base64")), null, "never an SVG");
  assert.equal(readImage("image/gif", jpeg), null);
  assert.equal(readImage("image/png", jpeg), null, "the bytes must be the type they say");
  assert.equal(readImage("image/jpeg", b64([0xff, 0xd8, 0xff, 0xe0], IMAGE_MAX_BYTES + 400)), null, "over the limit");
  assert.equal(IMAGE_MAX_BYTES, 60_000);
});

test("the route: served safely, changed only with the organiser's secret, the same code for both", () => {
  const route = read("lib/logo/route.ts");
  // Served as the stored type, never sniffed, with a policy that runs nothing, never indexed.
  assert.match(route, /"X-Content-Type-Options": "nosniff"/);
  assert.match(route, /"Content-Security-Policy": "default-src 'none'; sandbox"/);
  assert.match(route, /"X-Robots-Tag": "noindex"/);
  // Only at its current version, and no version is no picture.
  assert.match(route, /if \(v === null \|\| !\/\^\[1-9\]\[0-9\]\{0,8\}\$\/\.test\(v\)\) return none\(/);
  assert.match(route, /if \(!img \|\| img\.v !== Number\(v\)\) return none\(/);
  // A change needs a secret that is one, and the picture is read by the auction's own check.
  assert.match(route, /typeof body\.secret !== "string" \|\| !SECRET_RE\.test\(body\.secret\)/);
  assert.match(route, /const img = readImage\(who\.body\.mime, who\.body\.data\);/);
  // The body is capped, and both kinds are counted per network.
  assert.match(route, /const BODY_MAX_BYTES = 90_000;/);
  assert.match(route, /if \(!changes\(liveIpHash\(req, key\)\)\) return \{ error: "slow" \};/);
  assert.match(route, /if \(!images\(liveIpHash\(req, key\)\)\) return none\("no-store", 429\);/);
  for (const [kind, file] of [["auction", "app/api/auction/[code]/logo/route.ts"], ["tournament", "app/api/tournament/[code]/logo/route.ts"]] as const) {
    const f = read(file);
    assert.match(f, new RegExp(`const routes = logoRoutes\\("${kind}"\\);`));
    for (const m of ["GET", "POST", "DELETE"]) assert.match(f, new RegExp(`export const ${m} = routes\\.${m};`));
  }
  // The server reads through the two functions of 20261228, with the live write key, and purges the page's own copy after a change.
  const server = read("lib/logo/server.ts");
  for (const fn of ["event_logo_v", "event_logo", "event_logo_set", "event_logo_clear"]) assert.ok(server.includes(`"${fn}"`), fn);
  assert.match(server, /tags: \[`\$\{kind\}:\$\{code\}`\]/, "kept under the auction's or the tournament's own tag");
  assert.match(server, /revalidateTag\(`\$\{kind\}:\$\{code\}`, \{ expire: 0 \}\)/);
  assert.match(server, /if \(missingFn\(error\.code\)\) return \{ error: "off" \};/, "before the migration: said plainly");
});

test("the picker makes the picture small in the browser and shows it whole; the logo takes its room from the first frame", () => {
  const picker = read("components/logo/LogoPicker.tsx");
  assert.match(picker, /await smallImage\(f, LOGO_SIDE, "contain"\)/, "never cropped: a logo is rarely square");
  assert.match(picker, /accept="image\/\*"/);
  assert.doesNotMatch(picker, /FormData|multipart/, "the file itself is never sent");
  const small = read("components/auction/imageFile.ts");
  assert.match(small, /fit: "cover" \| "contain" = "cover"/, "a team's logo and a player's photo are cropped as before");
  const logo = read("components/logo/EventLogo.tsx");
  assert.match(logo, /if \(version < 1 \|\| broken === version\) return null;/, "no logo, or one that won't load: nothing, and the name stands alone");
  assert.match(logo, /width=\{size\}\s+height=\{size\}/);
  assert.match(logo, /object-contain/);
  assert.match(logo, /alt=\{LOGO_COPY\.alt\(name\)\}/);
});

test("where a logo shows, and where the organiser sets it", () => {
  // The tournament: beside its name, set under Manage; its version rides in the page's own read.
  const page = read("components/tournament/TournamentFollow.tsx");
  assert.match(page, /<EventLogo kind="tournament"/);
  assert.match(page, /<LogoPicker\s+kind="tournament"/);
  assert.match(read("lib/tournament/server.ts"), /logoVersion\("tournament", code, fresh\)/);
  assert.match(read("lib/tournament/types.ts"), /logo\?: number;/);
  // The auction: on its watch page, big screen, owner's room, results and desk; set in the desk's Settings.
  for (const f of ["components/auction/Watch.tsx", "components/auction/Screen.tsx", "components/auction/OwnerRoom.tsx", "components/auction/Results.tsx", "components/auction/desk/Desk.tsx"]) assert.match(read(f), /<EventLogo kind="auction"/, f);
  assert.match(read("components/auction/desk/SettingsTab.tsx"), /<LogoPicker\s+kind="auction"/);
  assert.match(read("lib/auction/server.ts"), /logoVersion\("auction", a\.code/);
  assert.match(read("lib/auction/types.ts"), /logo\?: number;/);
  // Never in a head: no title, description, og tag or JSON-LD reads it.
  for (const f of ["app/tournament/[code]/page.tsx", "app/auction/[code]/page.tsx"]) assert.doesNotMatch(read(f), /logoUrl|EventLogo|event_logo/, f);
});
