import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PRIVACY_NOTICE, PRIVACY_UPDATED, privacyNoticeText } from "./policy";

const privacyPage = fs.readFileSync(path.join(process.cwd(), "app/privacy/page.tsx"), "utf8");

test("policy: the friends a host says are in already, and tagging", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf("<strong>Things you do on TapTurf.</strong>");
  const things = page.slice(at, page.indexOf("</p>", at));
  assert.match(things, /When you host a game you can say who is in already: a friend&rsquo;s name you type shows on that game&rsquo;s page to anyone, so type only a first name or nickname, and it is not linked to any account\./);
  // 18 Nov 2026 (20261118_game_tags_shown.sql): a tagged player shows at once and can remove themselves; afterwards the Passport asks.
  assert.match(things, /A TapTurf player you tag gets one notification, and their name and photo show on that game&rsquo;s page at once, as added by you; they can remove themselves any time before the game starts, and you can untag them\./);
  assert.match(things, /Turn off &ldquo;Let others find and tag me&rdquo; on the Me tab and no host can tag you, and your name stops showing on games you were tagged in\./);
  assert.match(things, /After a game you were tagged in and didn&rsquo;t answer, your Passport asks whether you played: yes adds the game to your Passport and to the people you played with, no takes you off its lineup\./);
  assert.match(things, /A game&rsquo;s page also lists its activity, such as when it was posted or changed and when each player joined\./);
  assert.doesNotMatch(things, /until they say yes only you see who you tagged/, "the sentence from before is gone");
  // No new site-wide notice for it (the site owner's call); the policy's date moves.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("cricket stats: the policy says what is kept, what is public and how to take a match out", () => {
  const at = privacyPage.indexOf(`id="cricket-stats"`);
  assert.ok(at >= 0, "the policy has #cricket-stats");
  const para = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(para, /with its live link on and tags you with your TapTurf username, your numbers from that match are kept with your account once the match is finished/);
  assert.match(para, /You are told in the app when a match is added/);
  assert.match(para, /Totals only, never which match, which side or which day\./);
  assert.match(para, /&ldquo;Not me&rdquo; on any of them takes it out of your stats/);
  assert.match(para, /Only a tag counts: a name that is only typed is nobody&rsquo;s stats/);
  assert.match(para, /Turn off &ldquo;Let others find and tag me&rdquo; and nobody can tag you, so nothing new is added/);
  assert.match(para, /each with a link to its scorecard for about four weeks \(while we still keep it\)/);
  // No new site-wide notice for it (the site owner's call); the policy's date moves.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("numbers from CricHeroes: the policy says they are self-declared, kept apart, and what becomes of a screenshot", () => {
  const at = privacyPage.indexOf(`id="cricheroes"`);
  assert.ok(at >= 0, "the policy has #cricheroes");
  const para = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(para, /You type them, or you upload up to three screenshots of your own CricHeroes stats screen and we read the numbers into the form for you to check\./);
  assert.match(para, /sent to our server and read once by Anthropic&rsquo;s AI\. We do not keep them;/);
  assert.match(privacyPage.replace(/\s+/g, " "), /and reads the screenshots you upload to bring your CricHeroes numbers over\./, "Anthropic's entry names this use");
  assert.match(para, /TapTurf never opens CricHeroes itself\./);
  assert.match(para, /marked self-declared, apart from the stats scored on TapTurf and never added to them, with your CricHeroes link beside them so anyone can check/);
  assert.match(para, /They count toward no medal\./);
  assert.match(para, /Change them or take them off on the Me tab at any time; taking them off blanks what we kept\./);
  const live = privacyPage.slice(privacyPage.indexOf(`id="live-links"`)).replace(/\s+/g, " ");
  assert.match(live, /each tagged player can open that match&rsquo;s scorecard from their own Me tab, even if you made its link private\./);
});

test("policy notice: a new id, so people who dismissed the last one see it", () => {
  assert.notEqual(PRIVACY_NOTICE.id, PRIVACY_NOTICE.earlier.id);
  assert.match(PRIVACY_NOTICE.id, /^\d{4}-\d{2}-\d{2}-/, "named for the date of its change");
  assert.ok(PRIVACY_NOTICE.id.slice(0, 10) <= PRIVACY_UPDATED, "a change the policy's date already covers");
});

test("policy notice: the ad on the Cricket Toss page, and where the policy says it", () => {
  assert.equal(
    PRIVACY_NOTICE.text,
    "If you accept cookies, TapTurf can now show an ad from Google AdSense on the Cricket Toss page. AdSense uses cookies to show and measure ads and may personalise them. If you reject, none of it loads.",
  );
  assert.equal(PRIVACY_NOTICE.anchor, "ads");
  const at = privacyPage.indexOf(`id="ads"`);
  assert.ok(at >= 0, "the policy has #ads");
  const para = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(para, /TapTurf may show one ad, on the Cricket Toss page, under the toss\. It shows only after you accept cookies: then that page loads Google AdSense, Google&rsquo;s advertising service\./);
  // The auction page's ad was taken off on 8 Dec 2026 (the site owner: "Remove ad from auction page too"): neither the page nor the notice says there is one.
  assert.doesNotMatch(para, /auction/);
  assert.doesNotMatch(PRIVACY_NOTICE.text, /auction/);
  assert.match(para, /cookies on your device \(named __gads, __gpi and __eoi\)/, "the cookies by name");
  assert.match(para, /Google may use them to show you personalised ads/);
  assert.match(para, /adssettings\.google\.com/, "where to turn personalised ads off");
  assert.match(para, /Nothing of Google AdSense loads before you accept, nothing of it loads on any other page of TapTurf, and nothing of it loads on a page you open or reload after you reject\./);
  assert.match(para, /If you reject after accepting, it is told to ask for no more ads, its cookies are deleted and the ad is hidden\./);
  assert.match(para, /three numbers a day, with nothing about who/, "the page's own counts");
  const page = privacyPage.replace(/\s+/g, " ");
  assert.match(page, /We do not sell personal information\./);
  assert.doesNotMatch(page, /we do not show third-party advertising/, "the sentence from before ads is gone");
  assert.match(page, /We give it nothing from your account: not your name, your number or your email\./);
});

test("policy notice: emails (the notice before), and where the policy says it", () => {
  assert.ok(
    PRIVACY_NOTICE.earlier.text.startsWith(
    "If your account has an email Google confirmed, TapTurf now emails you about your games: a welcome, join requests and answers, game changes and reminders. Resend sends them for us. Turn each kind off on the Me tab or with the link in any email. We don't track opens or taps, and we never email a player about a booking request they sent.",
    ),
  );
  assert.equal(PRIVACY_NOTICE.earlier.id, "2026-11-12-emails", "the emails notice's id, so those who dismissed it see only what is new");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
  const at = privacyPage.indexOf(`id="emails"`);
  assert.ok(at >= 0, "the policy has #emails");
  const para = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(para, /If your account has an email Google confirmed, we email you about your account and your games/);
  assert.match(para, /a welcome when you make your account; when someone asks to join a game you host, and when a request is still waiting for your answer; when a host accepts your request; when a game you are in or asked to join is cancelled, or its venue, day or time changes; and a reminder the day before a game and about 3 hours before it starts/, "the six kinds");
  assert.match(para, /Each email goes only to you, from TapTurf through Resend/);
  assert.match(para, /Turn off each kind \(Join requests and answers, Game changes, Reminders\) on the Me tab, or with the link in any email/, "how to turn them off");
  assert.match(para, /never its words/);
  assert.match(para, /If an email to your address bounces or you mark one as spam, we stop emailing that address/);
  assert.match(para, /We don&rsquo;t track whether you open an email or tap its links, and we never send ads/);
  assert.match(para, /We never email a player about a request they sent, or anyone about the answer to a turf claim\./);
  // 27 Nov 2026 (20261129_slot_reminders.sql): reminders to update free slots, to people who run a claimed turf.
  assert.match(para, /If you run a claimed turf on myTapturf, we also email you a reminder to update its free slots once they have not been updated for 48 hours: at 9 AM India time, every 2 days at most, and no more after 5 in a row until you next update them\./, "who, when, how often, and that it stops");
  assert.match(para, /It names your turf, how long ago its slots were updated and, if there were any, how many times players asked for a slot there in the last 7 days\./, "what it says");
  assert.match(para, /Turn it off on the Me tab \(Reminders to update your free slots\), on myTapturf&rsquo;s Slots tab, or with the link in that email\./, "how to turn it off");
  // It reaches only people who run a turf and collects nothing new: no new site-wide notice, and the last one's words stay true.
  assert.match(PRIVACY_NOTICE.earlier.text, /we never email a player about a booking request they sent\. /);
  // 7 Dec 2026 (20261226_booking_emails.sql): a turf that takes requests has its owner and managers emailed, with nothing of the player.
  assert.match(para, /If your turf takes requests for its free hours on TapTurf, we also email its owner and managers when a player sends one, and when a player cancels one the turf had confirmed\./, "who and when");
  assert.match(para, /That email names the turf and the hours, never the player, their number or their note\./, "what it says, and what it never does");
  assert.match(para, /Turn it off on the Me tab \(Booking requests at your turf\) or with the link in that email\./, "how to turn it off");
  const page = privacyPage.replace(/\s+/g, " ");
  assert.match(page, /<li>Resend, which sends our emails\.<\/li>/, "Resend, in the list of who handles data");
  assert.match(page, /To email you about your account and your games, if your account has an email Google confirmed: the six kinds under &ldquo;Emails we send you&rdquo; above, and for people who run a claimed turf the reminder to update its free slots and the emails about booking requests at their turf\./, "a purpose");
  const owners = page.slice(page.indexOf('id="owners"'), page.indexOf("</p>", page.indexOf('id="owners"')));
  assert.match(owners, /While you run a claimed turf we email you reminders to update its free slots \(see &ldquo;Emails we send you&rdquo; below, which also says how to turn them off\)\./, "the claims paragraph points to it");
  assert.match(owners, /If your turf takes booking requests, we email you about those too \(the same section says when, and how to turn them off\)\./);
  assert.match(page, /The record of each email we sent you \(its kind and when, never its words\) and your email switches stay with your account/, "how long");
  const email = page.slice(page.indexOf('id="email"'), page.indexOf("</p>", page.indexOf('id="email"')));
  assert.match(email, /Once Google has confirmed your email, we email you about your games there/, "the #email paragraph");
  assert.match(email, /a typed email is never emailed/);
  assert.match(page, /we email you about your games at that address/, "the Google sign-in paragraph");
});

test("policy notice: booking requests (the notice before), and where the policy says it", () => {
  assert.ok(
    PRIVACY_NOTICE.earlier.text.includes(
      "On turfs that take booking requests on TapTurf, you can now ask for a free hour. When you send one, that turf's owner and managers see your name, your number and your note, so they can confirm it and reach you; nobody else does. You pay at the turf; nothing is paid on TapTurf.",
    ),
  );
  const at = privacyPage.indexOf(`id="booking-requests"`);
  assert.ok(at >= 0, `the policy has #${PRIVACY_NOTICE.anchor}`);
  const para = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(para, /If you send a booking request\./);
  assert.match(para, /your name and the phone number on your account \(you need one confirmed with a one-time code\)/, "what is kept");
  assert.match(para, /waiting, confirmed, declined, cancelled or expired, who changed it, and the turf&rsquo;s reason/, "what became of it");
  assert.match(para, /We never email or text you about it\./, "kept: the player is never emailed about a booking request");
  assert.match(para, /For those same two, the turf&rsquo;s owner and managers also get an email that names the turf and the hours and nothing about you: not your name, your number or your note\./, "the turf's people are emailed, with nothing of the player");
  assert.match(para, /The turf gets an in-app notification when you send a request or cancel a confirmed booking, and you get one when the turf confirms, declines or cancels it/, "who is told when");
  assert.match(para, /Nothing is paid on TapTurf: you pay at the turf\./);
  assert.match(para, /If you run a turf, we keep whether you turned requests on and each answer you give\./);
  const page = privacyPage.replace(/\s+/g, " ");
  assert.match(page, /we pass your name, your number and your note to the people who run that turf on myTapturf \(its owner and managers\), and to no one else/, "who sees it, under Venues");
  assert.match(page, /They see them while the request waits for an answer and, once confirmed, until its hours end; the notifications they get about it don&rsquo;t name you\./);
  assert.match(page, /You pay the venue directly for any booking\./, "what we do not collect");
  assert.match(page, /players see your turf&rsquo;s answer and the reason you give, never your name or number/);
  assert.doesNotMatch(page, /We don&rsquo;t pass your details to turf owners/, "the old Venues line is gone");
  assert.match(page, /A booking request stays with your account and is deleted with it, or sooner if you ask\./, "how long");
  assert.doesNotMatch(page, /(doesn|don)&rsquo;t take bookings/);
});

test("policy notice: the map's use (the notice before), and where the policy says it", () => {
  assert.match(PRIVACY_NOTICE.earlier.text, /When you use the map signed in, we now note which account used it, on which days and when \(the first and last time each day\)/);
  assert.match(PRIVACY_NOTICE.earlier.text, /Only TapTurf's team sees that/, "who sees it");
  assert.match(PRIVACY_NOTICE.earlier.text, /never where you looked on it or your location/, "what is never kept");
  assert.ok(privacyPage.includes(`id="map"`), "the policy has #map");
  const at = privacyPage.indexOf(`id="map"`);
  const map = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(map, /per day/, "counts per day");
  assert.match(map, /never where on the map you looked, your location/, "no location from the map");
  assert.match(map, /If you are signed in, we also keep which account used the map, on which days and when \(the first and last time each day\)/, "which account, and when");
  assert.match(map, /whichever cookie choice you make/);
  const page = privacyPage.replace(/\s+/g, " ");
  assert.match(page, /when it last opened the map \(so a reload is not counted as another view\)/, "the browser's note, under Stored on your device");
  assert.match(page, /Records of your map use stay with your account and are deleted with it/, "how long");
});

test("policy notice: the notices it replaced say what changed and link to where the policy says it", () => {
  assert.match(PRIVACY_NOTICE.earlier.text, /up to three photos from your game/);
  assert.match(PRIVACY_NOTICE.earlier.text, /public with your report/, "who sees them");
  assert.match(PRIVACY_NOTICE.earlier.text, /leave out the details your camera adds, such as where a photo was taken/);
  assert.match(PRIVACY_NOTICE.earlier.text, /Anthropic's AI checks each one/, "who checks them");
  assert.match(PRIVACY_NOTICE.earlier.text, /edit your report, or remove the report/, "and how to take one off");
  assert.match(PRIVACY_NOTICE.earlier.text, /Played here \(verified\)”, never which game/);
  assert.match(PRIVACY_NOTICE.earlier.text, /report someone else's review, we keep who reported it and why; only TapTurf's team sees that/);
  // The paragraphs it links to say the same.
  const para = (id: string) => {
    const at = privacyPage.indexOf(`id="${id}"`);
    assert.ok(at >= 0, `the policy has #${id}`);
    return privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  };
  const photos = para("review-photos");
  assert.match(photos, /leaves out the details your camera adds, such as where it was taken/);
  assert.match(photos, /checked automatically/);
  assert.match(photos, /public once your report is posted/);
  assert.match(photos, /edit your report and take it out/);
  assert.match(para("report-review"), /Only TapTurf&rsquo;s team sees these/);
  assert.match(para("reports"), /Played here \(verified\)&rdquo;/);
  assert.match(privacyPage.replace(/\s+/g, " "), /checks the photos you add to a report/, "Anthropic, in the list of who handles data");
  // The notices it replaced still reach whoever missed them, and their paragraphs still say it.
  assert.match(PRIVACY_NOTICE.earlier.text, /public profile now shows your TapTurf numbers/);
  assert.match(PRIVACY_NOTICE.earlier.text, /never where or when you played/, "only counts");
  assert.match(PRIVACY_NOTICE.earlier.text, /only you see it/, "the played-with list is private");
  assert.match(PRIVACY_NOTICE.earlier.text, /off until you do/, "and the WhatsApp switch is off until turned on");
  const played = para("played-with");
  assert.match(played, /Only you see your list/);
  assert.match(played, /It is off until you do/);
  assert.match(played, /Turn it off at any time/);
  assert.match(privacyPage.replace(/\s+/g, " "), /Only counts: never which turfs you played at, when, or with whom/, "the profile's numbers, in the policy");
  assert.match(PRIVACY_NOTICE.earlier.text, /profile photo or pick a sports avatar/);
  assert.match(PRIVACY_NOTICE.earlier.text, /Managed by @your-username/);
  assert.match(PRIVACY_NOTICE.earlier.text, /quick game report/);
});

test("policy: notifications on your phone say what is kept, who carries them and how to stop them", () => {
  const at = privacyPage.indexOf('id="push"');
  assert.ok(at >= 0, "the policy has #push (the Me tab's switch links to it)");
  const push = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(push, /push address/);
  assert.match(push, /two keys/);
  assert.match(push, /the kind of device/);
  assert.match(push, /nothing else about it/);
  assert.match(push, /encrypted so the service cannot read it/);
  assert.match(push, /Turn the switch off, or log out on that phone, and we stop sending there/);
  const page = privacyPage.replace(/\s+/g, " ");
  assert.match(page, /Apple, Google, Mozilla and Microsoft, whose push services carry notifications/, "the push services, in the list of who handles data");
  assert.match(page, /a small TapTurf script \(a service worker\)/, "the worker, under what the device keeps");
  assert.match(page, /push address and keys stay with your account, marked off/, "and how long they are kept");
});

test("policy: notifications from the phone app say what is kept, who carries them and that they are not encrypted end to end", () => {
  const at = privacyPage.indexOf('id="app-push"');
  assert.ok(at >= 0, "the policy has #app-push");
  const push = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(push, /a push token for that phone, made by Expo/);
  assert.match(push, /whether the phone is an iPhone or an Android phone \(nothing else about it\)/);
  assert.match(push, /up to 10 phones/);
  assert.match(push, /Expo&rsquo;s push service, which hands it to Apple or Google/);
  assert.match(push, /not encrypted end to end/, "never the web push's promise: Expo and Apple or Google can read these");
  assert.doesNotMatch(push, /cannot read/);
  assert.match(push, /Turn notifications off in the app, or log out there, and we stop sending to that phone/);
  const page = privacyPage.replace(/\s+/g, " ");
  assert.match(page, /Expo \(650 Industries, Inc\.\), whose push service carries the TapTurf app&rsquo;s notifications/, "Expo, in the list of who handles data");
  assert.match(page, /The TapTurf app&rsquo;s push token for a phone is kept the same way\. They go with your account/, "and how long it is kept");
});

test("policy: asking whether you got a slot after a Call or WhatsApp tap, and what is kept", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf("<strong>Things you do on TapTurf.</strong>");
  const things = page.slice(at, page.indexOf("</p>", at));
  assert.match(things, /when you tap Call or WhatsApp on a turf page\. After you tap Call or WhatsApp, we may ask you once, when you are back on TapTurf, whether you got a slot; your answer \(and the time, if you pick one\) is stored without your name, number or account: only the turf, what you answered and whether you were signed in\./);
  assert.match(page, /so we can ask whether you got a slot without asking too often, the turf you last tapped Call or WhatsApp on \(until you close the tab; it is sent to us only with your answer, if you give one\) and when we last asked or you answered/, "the browser's notes, under Stored on your device");
  // No new site-wide notice for it: the answer names nobody. The date already covers the day it was written.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.ok(PRIVACY_UPDATED >= "2026-11-12");
});

test("policy: Ask for a slot, what is kept and what never reaches us", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf("<strong>Things you do on TapTurf.</strong>");
  const things = page.slice(at, page.indexOf("</p>", at));
  assert.match(things, /When you use Ask for a slot on a turf page, we keep the day, time, sport and group size you asked that turf about, without your name, number or account; the message itself goes from your WhatsApp to the turf, and we never see the chat\./);
  assert.match(page, /If you asked a turf for a slot, the day and time you asked about are kept with that, and what you picked waits in the tab while you sign in \(until you send it or close the tab\)\./, "the browser's notes, under Stored on your device");
  // What the sentence says is what the table holds (20261118_slot_asks.sql): nothing that says who asked.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261118_slot_asks.sql"), "utf8");
  const table = sql.slice(sql.indexOf("create table if not exists private.slot_asks ("), sql.indexOf(");", sql.indexOf("create table if not exists private.slot_asks (")));
  assert.deepEqual([...table.matchAll(/^  (\w+) /gm)].map((m) => m[1]), ["id", "turf_id", "slot_date", "slot_hour", "slot_minute", "minutes", "sport", "players", "signed_in", "created_at"]);
  // No new site-wide notice for it (an ask names nobody); the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: the medal on your photo, who sees it and how to turn it off", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('<p id="usernames"');
  const para = page.slice(at, page.indexOf("</p>", at));
  assert.match(para, /If you have a public profile and have earned a medal, your best medal also shows as a small badge on your photo to other players, on the pages of games you host or are in and in the Played with list of people you played with, and it links to your profile; turn off &ldquo;Let others find and tag me&rdquo; and the badge stops showing the next time those pages are opened\./);
  // What the sentence says is what the table holds (20261121_player_badges.sql): an account, its best medal, how many, and when that changed.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261121_player_badges.sql"), "utf8");
  const from = sql.indexOf("create table if not exists private.player_badges (");
  const table = sql.slice(from, sql.indexOf("\n);", from));
  assert.deepEqual([...table.matchAll(/^  (?!constraint|--)(\w+) /gm)].map((m) => m[1]), ["user_id", "medal", "medals", "updated_at"]);
  // Only for people whose profile is public, asked on every read.
  assert.match(sql, /join public\.usernames n on n\.user_id = b\.user_id and n\.taggable/);
  // No new site-wide notice for it (the medals were on the public profile already); the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: a host can delete a game they posted, and what is kept", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf("<strong>Things you do on TapTurf.</strong>");
  const things = page.slice(at, page.indexOf("</p>", at));
  assert.match(things, /You can delete a game you posted: it comes off TapTurf at once, and its record is kept privately \(so the players who were in it can be told, and a mistake can be undone\) until you ask us to erase it\./);
  // What the sentence says is what the database does (20261122_game_remove.sql): the row stays, hidden from every read, and nothing new is kept about anybody.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261122_game_remove.sql"), "utf8");
  assert.match(sql, /alter policy "Anyone can read games" on public\.games using \(removed_at is null\);/, "hidden from the browser's and the server's reads");
  assert.deepEqual([...sql.matchAll(/^alter table public\.games add column if not exists (\w+) /gm)].map((m) => m[1]), ["removed_at", "removed_status"], "kept: when it was taken off and the state it was in");
  assert.doesNotMatch(sql, /create table/i, "no new table: nothing else is stored");
  // No new site-wide notice for it (nothing new is collected or shared); the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: tools used signed in count toward medals, and the profile shows how many you played with, never who", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const para = (id: string) => {
    const at = page.indexOf(`<p id="${id}"`);
    return page.slice(at, page.indexOf("</p>", at));
  };
  // Under "When you use our free tools", right after the sentence that says a signed-in use is kept with the account.
  assert.match(para("tools"), /If you are signed in, the record is kept with your TapTurf account\. Tools you use while signed in count toward medals, and the medals you earn show on your public profile like the others \(only the medal, never which tool you used or when\)\. If you are not signed in, and you accepted cookies,/);
  // What the sentence says is what the read gives the app (20261122_tool_medals.sql): days and counts of one account's own uses, nothing else.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261122_tool_medals.sql"), "utf8");
  assert.match(sql, /where t\.user_id = p_user_id/);
  assert.match(sql, /A guest's row has no account and is never here\./);
  assert.doesNotMatch(sql.replace(/^\s*--.*$/gm, ""), /create table|insert into|\bupdate\b/i, "nothing new is kept");
  // Turfers: a number on the public profile, said where the profile is described, where the list is, and under what others see.
  assert.match(para("usernames"), /how many different players you have played a TapTurf game with \(a number we call Turfers; never who they are, and never a list\)/);
  assert.match(para("usernames"), /Only counts: never which turfs you played at, when, or with whom\./);
  assert.match(para("played-with"), /Only you see your list; it is never public \(your public profile shows only how many people are on it, as a number\)\./);
  assert.match(page, /your profile also shows your game and review counts, how many players you have played with \(a number, never who\), your current weekly streak \(a number of weeks\), medals, reviewed turfs and, if a match scored live on TapTurf tagged you, your cricket stats as totals and, if you added them, the numbers you declared from CricHeroes with your CricHeroes link/);
  // No new site-wide notice (the medals and the counts were on the public profile already; this adds one more count); the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: a tournament you start signed in names you if your profile is public, and how to turn that off", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('<p id="live-tournaments"');
  const para = page.slice(at, page.indexOf("</p>", at));
  assert.match(para, /A tournament you start while signed in shows your name, photo and a link to your profile on its page if your profile is public; turn off &ldquo;Let others find and tag me&rdquo; on the Me tab and they stop showing there within a couple of minutes\./);
  assert.match(para, /Your number and email never go with it, and if your profile is not public only TapTurf&rsquo;s team sees which account runs it\./);
  assert.doesNotMatch(para, /your own name, number or email does not go with it/, "the sentence from before is gone: a public organiser's name does show now");
  assert.match(page, /Anyone with a tournament&rsquo;s link can see it, team names and results included, and who started it when that person&rsquo;s profile is public\./, "and under what others can see");
  assert.match(page, /A live score that is one of a tournament&rsquo;s matches names the tournament and links to it, as the tournament links to that score, so anyone with either link can reach the other\./, "a scorecard's banner, said where tournaments' links are");
  // What the sentence says is what the read gives the page (20261123_tournament_host.sql): a public profile's own fields, only while the switch is on, asked on every call.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261123_tournament_host.sql"), "utf8");
  const from = sql.indexOf("as $$", sql.indexOf("create or replace function public.tournament_host")) + 5;
  const body = sql.slice(from, sql.indexOf("$$;", from));
  assert.deepEqual([...body.matchAll(/^\s+'(\w+)', /gm)].map((m) => m[1]), ["u", "name", "photo", "verified", "m", "n"], "username, name, photo, the tick and the medal: nothing else");
  assert.match(body, /join public\.usernames n on n\.user_id = t\.user_id and n\.taggable/, "only while the profile is public");
  assert.doesNotMatch(body, /\bphone\b|\bemail\b/, "never a number or an email");
  assert.doesNotMatch(sql.replace(/^\s*--.*$/gm, ""), /create table|insert into|\bupdate\b/i, "nothing new is kept");
  // "Within a couple of minutes": the server never shows a copy older than a minute and a half, and an open page asks again every half minute.
  const host = fs.readFileSync(path.join(process.cwd(), "lib/tournament/host.ts"), "utf8");
  assert.match(host, /export const HOST_COPY_MAX_MS = 90_000;/);
  // No new site-wide notice was added with it; the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy notice: the notice it replaced still reaches anyone who never dismissed it", () => {
  assert.equal(privacyNoticeText(PRIVACY_NOTICE.earlier.id), PRIVACY_NOTICE.text, "dismissed the last one: only what is new");
  for (const seen of [null, "2026-10-25-cities", "something else"]) {
    const t = privacyNoticeText(seen);
    assert.ok(t.startsWith(PRIVACY_NOTICE.text), "what is new comes first");
    assert.ok(t.endsWith(PRIVACY_NOTICE.earlier.text), `then the earlier notice (${seen})`);
  }
});

test("policy: the Me tab lists the live matches and tournaments you started, to you alone; the profile shows your current streak", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const para = (id: string) => {
    const at = page.indexOf(`<p id="${id}"`);
    return page.slice(at, page.indexOf("</p>", at));
  };
  // Said where the page says the account that started a live link is kept with it.
  assert.match(para("live-links"), /Our own record of the match starting notes your account and the link \(see &ldquo;When you use our free tools&rdquo;\), and only TapTurf&rsquo;s team sees it\. Your Me tab lists the live matches and tournaments you started, to you alone\./);
  assert.match(para("tools"), /A live link needs a login, and the account that turns one on is recorded with that link\./, "the sentence it follows from is still there");
  // What the sentence says is what the read gives (20261124_live_mine.sql): one account's own links, a few named values of each, nothing kept.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261124_live_mine.sql"), "utf8");
  const from = sql.indexOf("as $$", sql.indexOf("create or replace function public.live_links_mine")) + 5;
  const body = sql.slice(from, sql.indexOf("$$;", from));
  assert.match(body, /where s\.user_id = p_user_id/, "only the links that account started");
  assert.match(body, /if not private\.account_key_ok\(p_key\) then/, "only for the server, which asks for the caller it verified");
  assert.deepEqual([...body.matchAll(/ as (\w+),?$/gm)].map((m) => m[1]), ["sport", "team_a", "team_b", "title", "tournament", "tournament_name"], "of a match: its sport, the two sides, its title and its tournament; never the whole match");
  assert.doesNotMatch(body, /secret|ip_hash|\bphone\b|\bemail\b|public\.users/, "no secret, network hash, number or email");
  assert.doesNotMatch(sql.replace(/^\s*--.*$/gm, ""), /create table|insert into|\bupdate\b/i, "nothing new is kept");
  // The route answers only the caller the server verified, and is never stored by a cache.
  const route = fs.readFileSync(path.join(process.cwd(), "app/api/live/mine/route.ts"), "utf8");
  assert.match(route, /const who = await liveSigner\(req\);/);
  assert.match(route, /myLiveLinks\(who\.ok\.userId\)/, "the account is the verified caller's, never one the browser names");
  assert.match(route, /headers: PRIVATE_HEADERS/);
  // The current weekly streak: a number beside the username, said where the public profile is described and under what others see.
  assert.match(para("usernames"), /your longest run of weeks in a row with a game, your current weekly streak beside your username when it is 2 weeks or more \(a number of weeks: it tells others you played a game this week or last, and nothing more about when\), the medals you earned/);
  const streak = fs.readFileSync(path.join(process.cwd(), "lib/profile/streak.ts"), "utf8");
  assert.match(streak, /export const STREAK_SHOWN_FROM = 2;/, "2 weeks or more, as the page says");
  const passport = fs.readFileSync(path.join(process.cwd(), "lib/profile/passport.ts"), "utf8");
  assert.match(passport, /bestStreak: p\.streak\.best, streak: p\.streak\.current, turfers: count/, "the public passport carries it as a number, beside the best streak");
  // No new site-wide notice was added with it; the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: a tournament with a TapTurf turf as its venue is listed on that turf's page, never who organises it", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('<p id="live-tournaments"');
  const para = page.slice(at, page.indexOf("</p>", at));
  assert.match(para, /A tournament kept with your account \(you were signed in when you made it, or signed in on its page since\) with a TapTurf turf picked as its venue is listed on that turf&rsquo;s page while it is on, with its name, format, progress and links to its page and to any of its matches being scored live, never who organises it; one run without signing in is not listed there\. Change or remove the venue under Manage and it leaves that page within about ten minutes\./);
  assert.match(para, /Being listed on a turf&rsquo;s page also applies to tournaments that were on before 27 November 2026: if yours is one, we sent you a notice in the app\./);
  // The old promise that tournaments and live links are listed nowhere is gone: where others' view is described, it says where each is
  // listed (the Live page, a turf's page) unless its host chose Private, and that only a private one is listed nowhere.
  assert.doesNotMatch(page, /tournaments are not listed anywhere on TapTurf and are hidden/);
  assert.doesNotMatch(page, /Links are not listed anywhere on TapTurf and are hidden/);
  assert.doesNotMatch(page, /not listed anywhere on TapTurf/);
  assert.match(page, /Unless its organiser chose Private, a tournament kept with an account is listed on TapTurf&rsquo;s Live page, and on its turf&rsquo;s page when a TapTurf turf is its venue, while it is on; a private one is listed nowhere on TapTurf\. A tournament&rsquo;s own page is hidden from search engines; the Live page itself is not\./);
  // A tournament's awards: which ones it gives and the winners' names typed are sent and shown; leaders come from the scorecards.
  assert.match(page, /If the tournament gives awards[\s\S]{0,160}which ones it\s+gives and any winner&rsquo;s name you type are sent too and shown on its page/);
  assert.match(page, /who leads each award, worked\s+out from those matches&rsquo; scorecards/);
  // 7 Dec 2026: a tournament's logo and an auction's own (20261228_event_logos.sql).
  assert.match(page, /If you add a logo, the picture is\s+made small on your phone first, so the file itself and the details a camera adds are never sent;\s+it is kept on our server and shown beside the tournament&rsquo;s name to anyone who opens it\./);
  assert.match(page, /A logo you take off, or the logo of a tournament you take down, is cleared from our server at\s+once; a copy a browser already loaded can stay there for up to 10 minutes\./);
  assert.match(page, /the auction&rsquo;s name and rules, its logo if you add one, each\s+team&rsquo;s name, colour, logo, purse/);
  assert.match(page, /A photo or logo you take\s+off, and the photo of a player you remove or turn away, is cleared from our server at once/, "an auction's logo is cleared as its other pictures are");
  // 7 Dec 2026: the awards' own names, awards of the organiser's own, and the summary once the tournament is done.
  assert.match(page, /So are the names you give the awards or their section, and any award\s+you add of your own\./);
  // 10 Dec 2026: the same tables show from the first match played, as a leaderboard.
  assert.match(page, /from the first match played a leaderboard from the\s+same scorecards, which is the tournament&rsquo;s summary once every match is played: each named\s+player&rsquo;s runs, average, wickets, catches and MVP points\./);
  assert.match(page, /Unless you chose Private, the match is listed on TapTurf&rsquo;s Live page \(see &ldquo;Live score links&rdquo;\), and a match of a tournament listed on its venue&rsquo;s page \(see &ldquo;Live tournaments&rdquo;\) is linked from that page while it is being scored; a private one is listed nowhere on TapTurf\. A score&rsquo;s own page is hidden from search engines; the Live page itself is not, so the two sides and the score of a public match can be found through it\. Anyone who has a link can forward it/);
  assert.match(page, /A session started from a game is also shown on that game&rsquo;s page to anyone who can see the game, and, when the game is at a turf listed on TapTurf, on that turf&rsquo;s page while it is on, as any live tournament with that venue is\./);
  // What the sentence says is what the read gives the page (20261128_turf_events.sql): nothing about the organiser.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261128_turf_events.sql"), "utf8");
  const from = sql.indexOf("as $$", sql.indexOf("create or replace function public.turf_events_now")) + 5;
  const body = sql.slice(from, sql.indexOf("$$;", from));
  assert.match(body, /private\.live_key_ok\(p_key\)/, "the function's body was found");
  assert.doesNotMatch(body, /usernames|public\.users|secret|ip_hash|\bphone\b|\bemail\b/, "no name, secret, network hash, number or email");
  // The account is only a condition (a tournament made without signing in is listed on no turf's page), never part of the answer.
  assert.deepEqual(body.match(/.*user_id.*/g)?.map((l) => l.trim()), ["and t.user_id is not null"], "only a tournament kept with an account, and the account goes no further");
  assert.deepEqual([...body.matchAll(/^\s+'(\w+)', (?:k\.|\(select count|to_char)/gm)].map((m) => m[1]), ["code", "name", "format", "legs", "matches", "playoffs", "started", "starts", "played", "total", "live"], "of a tournament: its code, name, format, dates, counts and live matches (and its next match)");
  assert.match(body, /where t\.status = 'on'/, "only a tournament that is on");
  // The organiser is told where they choose it, and the section is never in the server HTML or a search snippet.
  const picker = fs.readFileSync(path.join(process.cwd(), "components/tournament/VenuePicker.tsx"), "utf8");
  assert.match(picker, /export const VENUE_SHOWS_NOTE = "This tournament will show on the turf's page while it is on\.";/);
  assert.match(picker, /export const VENUE_SHOWS_SIGN_IN_NOTE = "Sign in and this tournament will show on the turf's page while it is on\.";/);
  assert.match(picker, /\{user \? VENUE_SHOWS_NOTE : VENUE_SHOWS_SIGN_IN_NOTE\}/, "someone not signed in is told to sign in for it");
  const card = fs.readFileSync(path.join(process.cwd(), "components/turf/TurfEventsCard.tsx"), "utf8");
  assert.match(card, /<div ref=\{anchor\} data-nosnippet="">\s*\{shown && \(/, "the server renders an empty div; the section is drawn in the browser only for a turf the list names");
  assert.match(card, /const \[shown, setShown\] = useState<EventsCard \| null>\(card\);/);
  assert.match(fs.readFileSync(path.join(process.cwd(), "components/turf/useTurfEvents.ts"), "utf8"), /const serverSnapshot = \(\) => null;/, "which is nothing in the server's render and its hydration");
  // No new site-wide notice was added with it; the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: a tournament's page lists its changes with their times, never who made them", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('<p id="live-tournaments"');
  const para = page.slice(at, page.indexOf("</p>", at));
  assert.match(para, /Changes to a tournament are listed on its page with their times, such as a team renamed, a match added, moved or taken out, a match scored live, a result or a setting changed: what changed and when, never who made the change, unless the page already names the organiser as the one who started it\./);
  // What the sentence says is what the file keeps (20261128_tournament_activity.sql): one column on the tournament's own row, and nothing in it that reads an account, a secret, a network hash or a person.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261128_tournament_activity.sql"), "utf8");
  const code = sql.replace(/^\s*--.*$/gm, "");
  assert.deepEqual([...code.matchAll(/^alter table (\S+) add column if not exists (\w+) /gm)].map((m) => `${m[1]}.${m[2]}`), ["private.tournaments.activity"], "kept: the log, on the tournament's row");
  assert.doesNotMatch(code, /create table/i, "no new table: nothing else is stored");
  const bodies = [...code.matchAll(/create or replace function [\s\S]*?\bas \$\$([\s\S]*?)\$\$;/g)].map((m) => m[1]);
  assert.equal(bodies.length, 5, "its five functions");
  for (const body of bodies) assert.doesNotMatch(body, /user_id|secret|ip_hash|\bemail\b|\bphone\b|public\.users|usernames/i, "nothing about who: no function reads an account, a secret, a network hash, a number or an email");
  // The organiser is named in a line only where the page was served one (lib/tournament/host.ts decides that, as for the masthead).
  const lines = fs.readFileSync(path.join(process.cwd(), "lib/tournament/activity.ts"), "utf8");
  assert.match(lines, /i\.host\?\.name \? `\$\{i\.host\.name\} \$\{verb\} the tournament` : `Tournament \$\{verb\}`/);
  // No new site-wide notice for it (every line is something the page already showed); the policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: every account is given a username, public from the start, theirs to change or hide (5 Dec 2026)", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('<p id="usernames"');
  const para = page.slice(at, page.indexOf("</p>", at));
  assert.match(para, /<strong>Your username and public profile\.<\/strong> TapTurf gives every account a username, made from the name on the account and nothing else: never from your phone number or your email\./);
  // The site owner, 5 Dec 2026: "if we have given the username, by default it should be taggable ... If they want to untag it then they can turn it Off".
  assert.match(para, /It is public from the start, with &ldquo;Let others find and tag me&rdquo; on: other players can find and tag you by it, and it opens your public profile page\./);
  assert.match(para, /The app tells you so, on your home page and the Me tab, and there you can keep it, change it to one of your own \(that first change does not count toward the limit on changes\) or turn the switch off, at any time; with the switch off nobody can find you, tag you or open a profile page by it\./);
  // The people who were told theirs would stay private: true until they act, or until they are told otherwise.
  assert.match(para, /If we gave you a username earlier and told you it would stay private, it stays private until you keep it or change it, or until we tell you in the app \(never by email or SMS\) that it is now public\./);
  assert.match(para, /While your profile is public, your username, name and photo show on your public profile page, tapturf\.in\/u\/your-username/);
  assert.doesNotMatch(para, /It stays private until you say so\./, "the sentence from before is gone");
  assert.doesNotMatch(para, /You can pick a TapTurf username\./, "the sentence from before is gone");
  // Under what others see, and what this device keeps for "Not now".
  assert.match(page, /<strong>Your profile\.<\/strong> With a username \(the one we gave you, or your own; not one we said would stay private, until you keep it or we tell you it is public\), your username, name, photo and join month are public on your profile page and in player search/);
  assert.match(page, /whether you tapped &ldquo;Not now&rdquo; on the username we gave you \(so we wait 7 days before showing it again\), which username this device already knows you kept or picked \(so it does not ask our server again\)/);
  // What the page says is what the migration and the app do.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261128_usernames_assigned.sql"), "utf8");
  const code = sql.replace(/^\s*--.*$/gm, "");
  assert.doesNotMatch(code, /phone/i, "made from the name: the phone number is never read");
  assert.doesNotMatch(code, /(insert\s+into|update)\s+public\.usernames/i, "the first file never wrote a given username where the public pages read");
  assert.match(code, /create table if not exists private\.username_assigned/, "it waited in a private table");
  // The rule from 5 Dec: a name given from then on is a public username at once; the ones given before are made
  // public only by a file of their own, which tells each person in the app.
  const strip = (f: string) => fs.readFileSync(path.join(process.cwd(), "supabase/migrations", f), "utf8").replace(/^\s*--.*$/gm, "");
  const rule = strip("20261219_usernames_public.sql");
  assert.match(rule, /insert into public\.usernames \(user_id, username, taggable\) values \(p_user_id, v_name, true\);/, "public, with the switch on");
  assert.match(rule, /v_row\.public_at is null and private\.username_is_free\(v_row\.username, p_user_id\) then\s+return jsonb_build_object\('r', 'ok', 'assigned', v_row\.username, 'public', false\);/, "a name given under the earlier rule still waits privately");
  assert.doesNotMatch(rule, /public\.notifications/, "the card tells a new account; no notification is written");
  const existing = strip("20261220_usernames_public_existing.sql");
  assert.match(existing, /'Your TapTurf profile is now public'/, "each person is told, in the app");
  assert.match(existing, /insert into private\.push_sends/, "and it is claimed first, so it never goes to a phone");
  const words = fs.readFileSync(path.join(process.cwd(), "lib/account/assigned.ts"), "utf8");
  assert.match(words, /export const SNOOZE_MS = 7 \* 24 \* 60 \* 60 \* 1000;/, "7 days, as the page says");
  assert.match(words, /It's public: other players can find and tag you with it, and you have a public profile\. Keep it, change it, or turn that off any time in Profile\./, "the card says the same");
  // No new site-wide notice: nothing new is collected or shown. The policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: a turf's details sent from Ask TapTurf, what is kept and who sees it (1 Dec 2026)", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('<p id="listing-requests"');
  assert.ok(at >= 0, "the policy has #listing-requests, where the form's Privacy link points");
  const para = page.slice(at, page.indexOf("</p>", at));
  assert.match(para, /<strong>If you send us a turf to list\.<\/strong> When you ask Ask TapTurf how to list a turf, you can send its details from the chat: the turf&rsquo;s name, city and area, its Google Maps link, its sports, a phone number for players and whether it is on WhatsApp, its hours and prices, whether you are the owner, the manager or someone else, and any note you add\./);
  assert.match(para, /No sign-in is asked, and we keep nothing else with it: no account, no IP address and no device identifier\. Only TapTurf&rsquo;s team sees what you sent\./);
  assert.match(para, /that phone number then show for players, and we may call or WhatsApp the number about the listing\. To have what you sent removed, email info@tapturf\.in\./);
  // What the paragraph lists is what the table holds (20261208_listing_requests.sql), and nothing about who sent it.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261208_listing_requests.sql"), "utf8");
  const from = sql.indexOf("create table if not exists private.listing_requests (");
  const table = sql.slice(from, sql.indexOf("\n);", from));
  assert.deepEqual([...table.matchAll(/^  (\w+) /gm)].map((m) => m[1]), ["id", "name", "city", "area", "maps", "sports", "phone", "whatsapp", "hours", "prices", "relation", "note", "status", "handled_at", "created_at"]);
  assert.doesNotMatch(table, /user_id|ip_hash|anon_id|device|email/);
  // The route reads no sign-in and stores no network address, and the form says who sees it and links here.
  const route = fs.readFileSync(path.join(process.cwd(), "lib/listing/route.ts"), "utf8");
  assert.doesNotMatch(route, /verifyCaller|liveSigner|p_user|p_ip|p_net/);
  const form = fs.readFileSync(path.join(process.cwd(), "components/ask/ListingForm.tsx"), "utf8");
  assert.match(form, /href="\/privacy#listing-requests"/);
  assert.doesNotMatch(form, /localStorage|sessionStorage/, "what is typed is kept in memory only");
  // No new site-wide notice: it is asked for by the person sending it, in the form's own words. The policy's date moves to the day it ships.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: the one public number, the toss total, is said (3 Dec 2026)", () => {
  const page = fs.readFileSync(path.join(process.cwd(), "app/privacy/page.tsx"), "utf8");
  assert.match(page, /One number made from them is public: the Cricket Toss page shows how many tosses have been finished on TapTurf in all, a single total that says nothing about who tossed[.]/);
  // It is a sum of the daily totals and nothing else: the function reads no record of who.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261214_toss_total.sql"), "utf8");
  assert.match(sql, /from private[.]tool_uses t/);
  assert.doesNotMatch(sql, /tool_use_log|user_id|device|ip_/);
  // The one thing the counter keeps on the device: the highest number it showed, for the tab only.
  const device = page.slice(page.indexOf('title: "Stored on your device"'));
  assert.match(device, /the highest toss total the Cricket Toss page has shown you [(]until you close the tab, so the number never goes back after your own toss[)],/);
  assert.match(fs.readFileSync(path.join(process.cwd(), "lib/tools/tossTotal.ts"), "utf8"), /export const SEEN_KEY = "tt_toss_total_seen";/);
  const ui = fs.readFileSync(path.join(process.cwd(), "components/tools/toss/TossTotal.tsx"), "utf8");
  assert.doesNotMatch(ui, /localStorage/);
});

test("policy: the Umpire Counter keeps its taps on the device, and its offline copy is said (2 Dec 2026)", () => {
  const page = fs.readFileSync(path.join(process.cwd(), "app/privacy/page.tsx"), "utf8");
  const device = page.slice(page.indexOf('title: "Stored on your device"'));
  assert.match(device, /what you tapped in the Umpire Counter [(]each ball, wide, no-ball, wicket and undo with the time you tapped it, and the rules you set, until you start a new match[)],/);
  assert.match(device, /If you open the Umpire Counter, your browser also\s+keeps a copy of that one page and the files it needs/);
  assert.match(device, /that copy holds nothing you tapped,\s+and it is used for that page only/);
  const lib = fs.readFileSync(path.join(process.cwd(), "lib/umpire/counter.ts"), "utf8");
  assert.match(lib, /export const UMPIRE_KEY = "tapturf_umpire_v1";/);
  assert.match(lib, /export const PREFS_KEY = "tapturf_umpire_prefs_v1";/);
  // Nothing tapped is sent: the screen talks to no server of its own, and its uses are not among the counted tools.
  const ui = fs.readFileSync(path.join(process.cwd(), "components/tools/UmpireCounter.tsx"), "utf8");
  assert.doesNotMatch(ui, /fetch[(]|sendBeacon|supabase/);
  assert.doesNotMatch(fs.readFileSync(path.join(process.cwd(), "lib/tools/usage.ts"), "utf8"), /umpire/);
  // The worker caches the page and build files only, and answers nothing else.
  const worker = fs.readFileSync(path.join(process.cwd(), "public/umpire-sw.js"), "utf8");
  assert.match(worker, /const isAsset = [(]url[)] => sameOrigin[(]url[)] && [(]url[.]pathname[.]startsWith[(]"[/]_next[/]static[/]"[)]/);
  assert.match(worker, /if [(]req[.]mode === "navigate" && url[.]pathname === PAGE[)]/);
});

test("policy: favourites, recently viewed turfs and a split of expenses stay on the device (1 Dec 2026)", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('id: "device"');
  const device = page.slice(at, page.indexOf("</p>", at));
  assert.match(device, /the match expenses you are splitting in the Match Expense Splitter \(until you start over\), the turfs you marked as favourites and the last 12 turf pages you opened \(each with its name, area and photo link, so the site can show them to you again; you can take a favourite out or clear the recently viewed list on the &ldquo;Favourites and recently viewed&rdquo; page\),/);
  // What the sentence says is what the code keeps: twelve, in this browser, and none of it is sent.
  const store = fs.readFileSync(path.join(process.cwd(), "lib/myTurfs/store.ts"), "utf8");
  assert.match(store, /export const RECENT_MAX = 12;/);
  assert.match(store, /export const FAV_KEY = "tapturf_fav_turfs_v1";/);
  assert.match(fs.readFileSync(path.join(process.cwd(), "lib/tools/expenses.ts"), "utf8"), /export const DRAFT_KEY = "tapturf_expenses_v1";/);
  for (const f of ["components/myTurfs/useMyTurfs.ts", "components/tools/ExpenseSplitter.tsx"]) assert.doesNotMatch(fs.readFileSync(path.join(process.cwd(), f), "utf8"), /fetch\(|\/api\//, f);
  assert.match(fs.readFileSync(path.join(process.cwd(), "components/layout/HeaderMenu.tsx"), "utf8"), /href: "\/turfs\/saved", label: "Favourites and recently viewed"/);
  // The paragraph still ends by saying what of it is sent, and these are not on that list.
  const sent = device.slice(device.indexOf("None of this is sent to us except"));
  assert.doesNotMatch(sent, /favourites|recently viewed|expenses/);
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: what the coin toss keeps on the phone, and the count of what follows a toss (1 Dec 2026)", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  const at = page.indexOf('id: "device"');
  const device = page.slice(at, page.indexOf("</p>", at));
  assert.match(device, /the team names you typed for a coin toss and the coin you picked, a note of your latest toss that lasts until you close the tab \(so what you do next can be counted, as &ldquo;When you use our free tools&rdquo; says\),/);
  const toolsAt = page.indexOf("<strong>When you use our free tools.</strong>");
  const tools = page.slice(toolsAt, page.indexOf("</p>", toolsAt));
  assert.match(tools, /After a finished coin toss we also count what happens next in that browser tab within the hour: the result shared, another tool opened, a match started, an account made, a game hosted\. Each is added to a daily total and nothing else is kept: no account, no tag, no IP address, so the totals say how many tosses led somewhere and never who tossed\./);
  // What the page says is what the code and the table do.
  const rules = fs.readFileSync(path.join(process.cwd(), "lib/tools/tossMatch.ts"), "utf8");
  // The list of earlier tosses is gone (the site owner, 2 Dec 2026): nothing writes it, and the page clears what a phone still has.
  assert.doesNotMatch(rules, /HISTORY_MAX|parseHistory|withToss/);
  const tossUi = fs.readFileSync(path.join(process.cwd(), "components/tools/CricketToss.tsx"), "utf8");
  assert.match(tossUi, /keep\(HISTORY_KEY, null\);/);
  assert.equal(tossUi.match(/HISTORY_KEY/g)?.length, 2, "imported and cleared, never written");
  const funnel = fs.readFileSync(path.join(process.cwd(), "lib/tools/tossFunnel.ts"), "utf8");
  assert.match(funnel, /window\.sessionStorage/, "the note is the tab's, gone when it closes");
  assert.doesNotMatch(funnel, /localStorage/);
  assert.match(funnel, /export const AFTER_TOSS_MS = 60 \* 60_000;/);
  assert.match(funnel, /body: JSON\.stringify\(\{ step \}\)/, "a step's name and nothing else is sent");
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261209_toss_funnel.sql"), "utf8");
  const from = sql.indexOf("create table if not exists private.toss_funnel_days (");
  assert.deepEqual([...sql.slice(from, sql.indexOf("\n);", from)).matchAll(/^  (?!primary)(\w+) /gm)].map((m) => m[1]), ["day", "step", "n"]);
  const route = fs.readFileSync(path.join(process.cwd(), "lib/tools/funnelRoute.ts"), "utf8");
  assert.doesNotMatch(route, /verifyCaller|liveSigner|p_user|p_ip|p_net|p_device/);
  // The toss page itself no longer says nothing is saved.
  const toss = fs.readFileSync(path.join(process.cwd(), "app/tools/cricket-toss/page.tsx"), "utf8");
  assert.doesNotMatch(toss, /Nothing is saved/);
  assert.match(toss, /kept on this phone only/);
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("the privacy page says how many auctions an account can start, and what is kept when more is arranged", () => {
  const from = privacyPage.indexOf('<p id="player-auctions"');
  const para = privacyPage.slice(from, privacyPage.indexOf("</p>", from)).replace(/\s+/g, " ");
  assert.match(para, /One account can start 2 auctions in a calendar month \(India time\); one you took down still counts\./);
  // Why there is a limit, and that more may cost a reasonable amount (the site owner, 11 Dec 2026); the example itself is in the terms.
  assert.match(para, /The limit is there to prevent misuse and spam\./);
  assert.match(para, /If you need more, you email us and we arrange it, and we may ask a reasonable amount for the extra auctions \(our <Link href="\/terms#auctions">terms<\/Link> give an example\): we then keep, with your account, the number of auctions a month we agreed, the day it runs to and a short note of what was agreed\. No payment is taken on the TapTurf site for it\./);
  assert.doesNotMatch(privacyPage, /2 auctions in any 7 days/);
  // The page says what the database keeps: the table's own columns, and the rule's own number.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261231_auction_monthly.sql"), "utf8");
  const at = sql.indexOf("create table if not exists private.auction_allowances (");
  assert.deepEqual([...sql.slice(at, sql.indexOf("\n);", at)).matchAll(/^  (\w+) /gm)].map((m) => m[1]).filter((c) => c !== "constraint" && c !== "primary"), ["user_id", "monthly", "until", "note", "set_at"]);
  const words = fs.readFileSync(path.join(process.cwd(), "lib/auction/quota.ts"), "utf8");
  assert.match(words, /export const AUCTIONS_A_MONTH = 2;/);
});

test("the privacy page says what a corporate turf request keeps, who is emailed, and how the assistant's link works", () => {
  const from = privacyPage.indexOf('<p id="corporate-requests"');
  assert.ok(from > 0);
  const para = privacyPage.slice(from, privacyPage.indexOf("</p>", from)).replace(/\s+/g, " ");
  assert.match(para, /your office or company&rsquo;s name, your name, your email address and mobile number and whether it is on WhatsApp/);
  assert.match(para, /No sign-in is asked, and we keep nothing else with it: no account, no IP address and no device identifier\./);
  assert.match(para, /We email the request to TapTurf&rsquo;s team and email you a confirmation with a copy of it; both are sent through Resend\./);
  assert.match(para, /may give a turf your office&rsquo;s name, your name and your contact details so that it can arrange it with you/);
  assert.match(para, /carries your answers in the part of the address after the #, which your browser does not send to us or to anyone/);
  assert.match(para, /Nothing reaches us until you press Send\./);
  assert.match(para, /to have what you sent removed, email info@tapturf\.in\./);
  // The table keeps what the page says and nothing about who sent it.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270101_corporate_requests.sql"), "utf8");
  const at = sql.indexOf("create table if not exists private.corporate_requests (");
  const cols = [...sql.slice(at, sql.indexOf("\n);", at)).matchAll(/^  (\w+) /gm)].map((m) => m[1]);
  assert.deepEqual(cols, ["id", "ref", "company", "name", "email", "phone", "whatsapp", "city", "area", "sport", "kind", "day", "flexible", "start_time", "hours", "players", "grounds", "budget", "needs", "note", "status", "handled_at", "team_mailed_at", "them_mailed_at", "created_at"]);
  // The route reads no sign-in, and the answers in a link are read from the fragment and taken off the address.
  const route = fs.readFileSync(path.join(process.cwd(), "lib/corporate/route.ts"), "utf8");
  assert.doesNotMatch(route, /verifyCaller|liveSigner|bearerToken|p_user|p_ip|p_net|p_device/);
  const form = fs.readFileSync(path.join(process.cwd(), "components/corporate/CorporateForm.tsx"), "utf8");
  assert.match(form, /window\.history\.replaceState\(window\.history\.state, "", window\.location\.pathname\)/);
  assert.doesNotMatch(form, /localStorage|sessionStorage|document\.cookie/);
});

test("the privacy page says auctions can be listed, from when, and what the list shows", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  assert.doesNotMatch(page, /hidden from search engines and listed nowhere on TapTurf/, "the promise from before is gone");
  assert.match(page, /An auction&rsquo;s own pages are hidden from search engines\./);
  assert.match(page, /From 10 December 2026 an auction is public unless its organiser chooses Private on its Share tab: it is listed on TapTurf&rsquo;s Auctions page \(tapturf\.in\/auctions\) for anyone to find/);
  assert.match(page, /with its name, its logo, its day, where it stands, when it was set up and last changed and how many teams and players it has, never with a player&rsquo;s name\./);
  // Who organises it (the site owner, 10 Dec 2026): only a public auction, only a public profile, and how to hide it.
  assert.match(page, /A public auction also names its organiser, on that page and on the auction&rsquo;s own page, with the name, photo and medals their public TapTurf profile shows, only while that profile is public; the organiser hides this by turning off &ldquo;Let others find and tag me&rdquo; or by making the auction private\./);
  assert.match(page, /A private one opens by its link only, is on no list and names no organiser\./);
  // 10 Dec 2026, the site owner of the auctions from before the page: "List, and tell them".
  assert.doesNotMatch(page, /is listed only if its organiser makes it public|for 14 days after it finishes/, "the narrower rule from the page's first day is gone");
  assert.match(page, /An auction set up before that day, when this page said auctions were listed nowhere, is listed too unless its organiser chooses Private; we told each of those organisers in the app, with how to make it private\./);
  assert.match(page, /The Auctions page lists a public auction from the day it is set up, whether it has started, is being run or has finished, until it is made private or taken down\./);
  // The list keeps to that: the card's own fields, and nothing from before the page unless chosen.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270103_auctions_page.sql"), "utf8");
  // The list as it is now (20270104): the card's own fields, every status, nothing taken down or kept with no account.
  const all = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270104_auctions_all.sql"), "utf8");
  const at = all.indexOf("jsonb_build_object(\n             'code'");
  assert.ok(at > 0);
  assert.deepEqual([...all.slice(at, all.indexOf(") as card", at)).matchAll(/^\s+'(\w+)',/gm)].map((m) => m[1]), ["code", "name", "status", "paused", "teams", "players", "sold", "at", "created", "updated", "logo", "host"]);
  assert.match(all, /where a\.status in \('setup', 'live', 'done'\)\n\s+and a\.user_id is not null\n\s+and private\.auction_is_listed\(a\.code\)/);
  // The organiser is read for a public auction only, and only through a profile that is public at that moment.
  const host = sql.slice(sql.indexOf("create or replace function private.auction_host_of"), sql.indexOf("create or replace function public.auction_host("));
  assert.match(host, /join public\.usernames n on n\.user_id = a\.user_id and n\.taggable/);
  assert.match(host, /and private\.auction_is_listed\(a\.code\)/);
  assert.deepEqual([...host.matchAll(/^\s+'(\w+)',/gm)].map((m) => m[1]), ["u", "name", "photo", "verified", "m", "n"]);
  // Listed unless its organiser chose Private; and the organisers of the older ones, nobody else, are told once.
  assert.match(all, /select coalesce\(\(select l\.listed from private\.auction_listed l where l\.code = a\.code\), true\)/);
  const notice = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270104_auctions_all_notice.sql"), "utf8");
  assert.match(notice, /and a\.created_at < \(select s\.at from private\.auction_listed_since s\)\n\s+and not exists \(select 1 from private\.auction_listed l where l\.code = a\.code\)/);
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("the privacy page says a tournament's match tags the players its auction links to a profile, and that its organiser can have finished matches counted", () => {
  const page = privacyPage.replace(/\s+/g, " ");
  assert.match(page, /In a tournament&rsquo;s match you are tagged the same way, without the scorer doing it, when that tournament&rsquo;s player auction links your name to your public TapTurf profile; and the tournament&rsquo;s organiser can have its finished matches counted for the players its auction links so\./);
  // Still only a public profile, still the player's own to take out: the one function every match's lines go through.
  const server = fs.readFileSync(path.join(process.cwd(), "lib/stats/tournament.server.ts"), "utf8");
  assert.match(server, /\.rpc\("player_stats_put"/);
  assert.match(page, /&ldquo;Not me&rdquo; on any of them takes it out of your stats/);
});

test("deleting your account: the policy says how, the 7 days, what goes, what stays and what is left to us", () => {
  // The site owner, 13 Dec 2026: "Can you also enable Account Deletion on the website? Which we can use in our app as well?"
  const at = privacyPage.indexOf(`id="delete-account"`);
  assert.ok(at >= 0, "the policy has #delete-account");
  const text = privacyPage.slice(at, privacyPage.indexOf("These rights follow", at)).replace(/\s+/g, " ");
  assert.match(text, /You can delete your account yourself on the\{" "\} <Link href="\/delete-account">Delete your account<\/Link> page/);
  assert.match(text, /or in the TapTurf app/);
  assert.match(text, /you are logged out, your profile and username are hidden so nobody can find or tag you, and the games you host that have not started are called off, with their players told/);
  assert.match(text, /For 7 days nothing more happens: log in again in that time and you can keep your account/);
  assert.match(text, /After 7 days we erase the account/);
  assert.match(text, /its host shows as &ldquo;Former player&rdquo;, with no number, picture, note or updates/);
  assert.match(text, /A tournament or an auction you started stays up with no organiser named/);
  assert.match(text, /the turf shows as unclaimed again and the photos you added are taken off its page/);
  assert.match(text, /We keep a note that an account was deleted and when, with no name, number or email on it/);
  assert.match(text, /removed when you ask if your log-in is recent, and by us within 30 days otherwise/);
  assert.match(text, /TapTurf&rsquo;s own team accounts are not deleted this way/);
  // The promise from before (by email, "usually within 7 days") is now the fallback for someone who cannot log in.
  assert.doesNotMatch(privacyPage, /delete your account and personal information, usually within 7 days/);
  assert.match(privacyPage, /delete your account for you, within 7 days of confirming it is yours, if you cannot do it yourself/);
  assert.match(privacyPage, /it is erased 7 days after you ask \(see &ldquo;Your choices and rights&rdquo;\)/);
  assert.match(privacyPage, /If you ask for your account to be deleted, your browser notes the date it is set for/);
  // The page, the words and the database agree on the 7 days; the terms point at it.
  const words = fs.readFileSync(path.join(process.cwd(), "lib/account/close.ts"), "utf8");
  assert.match(words, /export const CLOSE_DAYS = 7;/);
  assert.match(words, /export const CLOSING_KEY|CLOSE_PATH = "\/delete-account"/);
  assert.match(fs.readFileSync(path.join(process.cwd(), "lib/account/closing.ts"), "utf8"), /export const CLOSING_KEY = "tapturf_closing_v1";/);
  const terms = fs.readFileSync(path.join(process.cwd(), "app/terms/page.tsx"), "utf8").replace(/\s+/g, " ");
  assert.match(terms, /delete your account yourself on the\{" "\} <Link href="\/delete-account">Delete your account<\/Link> page or in the app\. It is erased 7 days after you ask/);
  // The page is no search page and names no other page's head.
  const page = fs.readFileSync(path.join(process.cwd(), "app/delete-account/page.tsx"), "utf8");
  assert.match(page, /robots: \{ index: false, follow: true \}/);
  // No new site-wide notice for it (nothing new is collected; it is a choice people now have); the policy's date moves.
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads");
  assert.equal(PRIVACY_UPDATED, "2026-12-16");
});

test("policy: linking your two accounts, what moves, what stays and how often (15 Dec 2026)", () => {
  const at = privacyPage.indexOf(`id="account-merge"`);
  assert.ok(at >= 0, "the policy has #account-merge");
  const para = privacyPage.slice(at, privacyPage.indexOf("</p>", at)).replace(/\s+/g, " ");
  assert.match(para, /after signing in to both again/);
  assert.match(para, /Everything from both moves to the older account, and you pick whose name, photo and username to keep\./);
  assert.match(para, /The other account is kept and marked as merged, with no way to sign in to it/);
  assert.match(para, /once in 30 days/);
  assert.doesNotMatch(para, /\bbook/i);
  assert.equal(PRIVACY_NOTICE.id, "2026-12-02-ads", "no new site-wide notice");
});
