import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/contact";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";
import { PRIVACY_UPDATED } from "@/lib/policy";
import { CookieSettingsButton } from "@/components/consent/CookieSettingsButton";

const UPDATED = PRIVACY_UPDATED;
const PAGE_URL = "https://www.tapturf.in/privacy";

export const metadata: Metadata = {
  // absolute: the layout template would add a second " | TapTurf".
  title: { absolute: "Privacy Policy | TapTurf" },
  description:
    "What TapTurf collects when you browse turfs, sign in, host or join games, and how that information is used, shared and deleted.",
  alternates: { canonical: PAGE_URL },
  robots: ROBOTS_INDEX,
  twitter: TWITTER_CARD,
  openGraph: {
    ...OG_BASE,
    images: [DEFAULT_OG_IMAGE],
    title: "Privacy Policy | TapTurf",
    description:
      "What TapTurf collects when you browse turfs, sign in, host or join games, and how that information is used, shared and deleted.",
    url: PAGE_URL,
  },
};

const Email = () => <a href={CONTACT_MAILTO}>{CONTACT_EMAIL}</a>;

const SECTIONS: LegalSection[] = [
  {
    id: "who",
    title: "Who we are",
    body: (
      <>
        <p>
          TapTurf (&ldquo;TapTurf&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) runs the website and app at
          tapturf.in from Nashik, Maharashtra, India. We help players find sports turfs and courts across India,
          and host or join pickup games.
        </p>
        <p>
          This policy explains what we collect, why, who sees it and how to get it removed. It applies to
          everything on tapturf.in, including the installable app version. For anything not covered here,
          write to <Email />.
        </p>
      </>
    ),
  },
  {
    id: "collect",
    title: "What we collect",
    body: (
      <>
        <p>
          <strong>Browsing without an account.</strong> You can look at every turf, court and game without
          signing in. We then collect only TapTurf&rsquo;s own anonymous counts (see section 5) and the
          preferences stored on your device (section 6). Only if you accept cookies do we also use Google
          Analytics, load Google AdSense to show an ad on the Cricket Toss page (section 5), and keep each use of our free tools under a
          random tag your browser keeps (see &ldquo;When you use our free tools&rdquo; below).
        </p>
        <p>
          <strong>When you sign in with your phone number.</strong> We store your mobile number and the
          name you choose. The one-time code is sent and checked by Google Firebase; we never see the code
          itself. To diagnose &ldquo;OTP not arriving&rdquo; problems we keep a log of send attempts with the
          outcome, the error reason and the last two digits of the number only.
        </p>
        <p id="email" className="scroll-mt-24">
          <strong>Your email and phone, if you add them.</strong> If you log in with your phone, you can add
          your Google account from your profile after confirming your number with a one-time code. We then
          keep the email, name and photo Google shares, and Google or your phone number both open the same
          account; you can remove it any time. If you log in with Google, you can add your phone number after
          confirming it with a one-time code; you can then log in with that number too, and remove it any
          time. Emails typed into earlier versions of TapTurf are never used to sign you in; you can remove
          them in your profile. Once Google has confirmed your email, we email you about your games there (see
          &ldquo;Emails we send you&rdquo; below); a typed email is never emailed.
        </p>
        <p>
          <strong>When you sign in with Google.</strong> Google shares your name, email address and profile
          photo with us. We use that photo as your picture only if you choose it (see the next paragraph), and
          we email you about your games at that address (see &ldquo;Emails we send you&rdquo; below). We
          don&rsquo;t receive your Google password or anything else from your Google account.
        </p>
        <p>
          <strong>When you sign in with Apple</strong> (in the TapTurf iPhone app). Apple shares your name (only the first
          time you sign in) and an email address, which can be a private relay address Apple makes for you; it shares no
          photo. Your account works as a Google one does. We don&rsquo;t email an Apple address, and we don&rsquo;t receive
          your Apple password or anything else from your Apple account.
        </p>
        <p id="photo" className="scroll-mt-24">
          <strong>Your profile picture, if you add one.</strong> Since 30 October 2026 a new account starts with
          your initials. On the Me tab you can upload a photo, pick one of our drawn sports avatars, or, if you
          log in with Google, choose your Google photo. Accounts made with Google before then started with their
          Google photo, which you can change or remove the same way. A photo you upload is cropped and made
          smaller on your phone, which also leaves out the details your camera adds, such as where it was taken.
          Before it shows, our server has it checked automatically for anything that must not appear next to a
          name, such as sexual or violent images or a photo of a document; a photo that fails the check is not
          kept. We keep the check&rsquo;s answer with your account to look into misuse. Your picture is public:
          it shows on your profile page, in player search, on your reports and on games you host or ask to join.
          To remove it, open the Me tab, tap your picture and choose Remove; it goes from your profile and your
          games at once, and a photo you uploaded on the Me tab is deleted from our storage. A photo you uploaded
          before 30 October 2026 stays in our storage until you ask us to delete it: email <Email />.
        </p>
        <p>
          <strong>Things you do on TapTurf.</strong> Games you host or ask to join, notes you add to a join
          request, reviews you write, corrections you suggest for a turf (and whether you told us you own or
          play at it), and when you tap Call or WhatsApp on a turf page. After you tap Call or WhatsApp, we may
          ask you once, when you are back on TapTurf, whether you got a slot; your answer (and the time, if you
          pick one) is stored without your name, number or account: only the turf, what you answered and whether
          you were signed in. When you use Ask for a slot on a turf page, we keep the day, time, sport and
          group size you asked that turf about, without your name, number or account; the message itself goes
          from your WhatsApp to the turf, and we never see the chat. A Call or WhatsApp tap you make while signed in is kept with your
          account, and your own home page lists the turfs you tapped on, for you alone. When you host a game you can say who is in already: a friend&rsquo;s name you
          type shows on that game&rsquo;s page to anyone, so type only a first name or nickname, and it is not
          linked to any account. A TapTurf player you tag gets one notification, and their name and photo
          show on that game&rsquo;s page at once, as added by you; they can remove themselves any time before
          the game starts, and you can untag them. Turn off &ldquo;Let others find and tag me&rdquo; on the Me
          tab and no host can tag you, and your name stops showing on games you were tagged in. After a game
          you were tagged in and didn&rsquo;t answer, your Passport asks whether you played: yes adds the game
          to your Passport and to the people you played with, no takes you off its lineup. A game&rsquo;s page
          also lists its activity, such as when it was posted or changed and when each player joined. You can
          delete a game you posted: it comes off TapTurf at once, and its record is kept privately (so the
          players who were in it can be told, and a mistake can be undone) until you ask us to erase it. We also
          record the time and method of
          each sign-in to spot abuse and to see how many people use the site.
        </p>
        <p id="blocks" className="scroll-mt-24">
          <strong>Blocking and reporting a player.</strong> When you block someone, we keep that you blocked them and
          when; neither of you can then send the other a join request or add the other to a game, and they are not
          told. When you report someone, we keep who you reported, the reason you picked, any note you wrote, where
          you reported them from and when, and the TapTurf team is told in the app; the person you reported is not
          told who reported them. You can unblock someone any time in the app. Both are kept until you ask us to
          erase your account.
        </p>
        <p id="account-merge" className="scroll-mt-24">
          <strong>Linking your two accounts.</strong> If you have one TapTurf account opened by your phone number and
          another opened by Google or Apple, you can link them into one from Settings in the app, after signing in
          to both again. Everything from both moves to the older account, and you pick whose name, photo and
          username to keep. The other account is kept and marked as merged, with no way to sign in to it, so the link
          can be checked and a mistake looked into; where both accounts had the same thing (both in one game, say),
          the kept account&rsquo;s stays and the other is left on the merged account. Its old username sends people
          to the account you kept. We keep when the two were
          linked and how many of each thing moved. One account can be linked this way once in 30 days.
        </p>
        <p id="waitlist" className="scroll-mt-24">
          <strong>Waiting for a spot.</strong> When you join a full game&apos;s waitlist, we keep that you are waiting
          and since when, so the line goes in order, and whether we told you a spot opened. The host and other players
          see only how many are waiting, never who. You can leave the line any time; it ends when you ask to join or
          the game is over.
        </p>
        <p id="weather" className="scroll-mt-24">
          <strong>Weather on the app&apos;s Home.</strong> If you have already let the TapTurf app use your location, it may
          show today&apos;s weather at the top of Home. For that, the app sends your phone&apos;s last known position, rounded to
          about a kilometre, to tapturf.in, which asks MET Norway (the Norwegian Meteorological Institute) for its free
          forecast for that square and shares the answer with everyone there for 30 minutes. Nothing about you goes with
          it, TapTurf keeps none of it, and MET Norway sees only TapTurf asking.
          Without location turned on, nothing is sent. Weather data from MET Norway.
        </p>
        <p id="reports" className="scroll-mt-24">
          <strong>When you rate a turf.</strong> We store your stars, the parts you tapped, the sport and time
          of day you picked, whether you&rsquo;d play again, the rate you paid, your tip, and any private note
          to the owner. Your name, stars, taps, tip and rate are public. A tip can&rsquo;t hold a phone
          number, an email, a link or an @handle. A private note is seen only by the
          turf&rsquo;s verified owner and TapTurf, without your name unless you choose to show it; a note
          without your name reaches the owner only together with notes from at least two other players. If
          you played a TapTurf game at the turf (you hosted it, or were in it before it started) and it was
          over, your report says &ldquo;Played here (verified)&rdquo;; we work that out from your games each
          time the page is made, and never show which game or who else played. Reports
          go live at once. You can post one new report a day, or one for each turf where you played a
          TapTurf game that day. A turf&rsquo;s verified owner can ask TapTurf to remove a report that breaks
          the rules; it stays up while we decide, and if we remove it only you still see it, marked hidden.
          We never tell you that an owner asked, or who. We may use your TapTurf games and your Call or
          WhatsApp taps to ask how your game went; taps are never shown to anyone else. You can edit or
          remove your report from the turf page at any time.
        </p>
        <p id="review-photos" className="scroll-mt-24">
          <strong>Photos on your report, if you add any.</strong> You can add up to three photos from your
          game. Each is made smaller on your phone, which also leaves out the details your camera adds, such
          as where it was taken, and our server takes them out again. Before it is kept, our server has it
          checked automatically for anything that must not show under a review, such as sexual or violent
          images, a photo of a document or a number, an ad or a screenshot; a photo that fails the check is
          not kept. We keep the check&rsquo;s answer to look into misuse. Your photos are public once your
          report is posted: they show with it on the turf page. To remove one, edit your report and take
          it out; removing your report takes its photos with it, and so does TapTurf hiding it. A removed
          photo is deleted from our storage, as is one you added but never posted, after two days. You can
          add ten photos a day.
        </p>
        <p id="report-review" className="scroll-mt-24">
          <strong>If you report a review.</strong> When you tap Report on someone else&rsquo;s review, we
          keep the account you reported it from, the review, the reason you picked, any line you add and
          when. Only TapTurf&rsquo;s team sees these, to decide whether the review breaks the rules; the
          review stays up while we do, and its author is never told that anyone reported it, or who. You
          can report a review once (again only after it changes), and ten a day. If someone reports yours
          and we hide it, only you still see it, marked hidden.
        </p>
        <p id="owners" className="scroll-mt-24">
          <strong>If you claim a turf on myTapturf.</strong> We keep the TapTurf account you claimed it from,
          your role and any note you add. If you check a phone number against the listing, we keep that number
          with your claim so our team can confirm it with you; if you confirm the listed number with a code, we
          keep which number it was. If you ask us to remove a player&rsquo;s report on your turf, we keep the
          request with the account and sign-in it came from, the reason you picked and any line you add.
          Only TapTurf&rsquo;s team sees these. Once we confirm your claim, the
          turf&rsquo;s page says &ldquo;Managed by @your-username&rdquo; if you have a username and
          &ldquo;Let others find and tag me&rdquo; is on, with the verified tick if you have it. Your name,
          number and email never show there. Turning the switch off takes it off within a minute or so. While
          you run a claimed turf we email you reminders to update its free slots (see &ldquo;Emails we send
          you&rdquo; below, which also says how to turn them off). If your turf takes booking requests, we
          email you about those too (the same section says when, and how to turn them off). If you add photos
          of your turf, we keep them with the account that added them and when, and show them as our{" "}
          <Link href="/terms#owner-photos">Terms</Link> say (For venue owners).
        </p>
        <p id="ready-to-play" className="scroll-mt-24">
          <strong>Ready to Play, and invitations to games.</strong> On the Games page you can say you are
          ready to play: a city, up to three sports, up to three localities of that city, the days (today to
          six days on) and the time of day. We keep that with your account. It ends by itself after the last
          day you picked, and you can change it or turn it off at any time. Everyone sees how many players
          are ready in a city and for which sports: a number, never who. Among players, who is ready is shown only to the
          host of a game that is open, has not started, has a spot free and is in your city and sport. They
          see your first name and the first letter of your last name, and the localities, days and times of
          day you picked, and can invite you. They never see your photo, your number, your email or your
          username there. TapTurf&rsquo;s team can also see who is ready, with your name, your username and what you picked, to see how Ready to Play is used and help games fill; that list shows no number and no email. An invitation is an alert in the app, never an email or SMS. You
          answer &ldquo;I&rsquo;m in&rdquo; or &ldquo;Can&rsquo;t make it&rdquo;, and the host is told your
          answer. A host can invite you to a game once, can have one invitation to you waiting at a time
          and can send you two in 7 days; after you say you can&rsquo;t make it, that host cannot invite you
          again for 14 days; and no more than 3 invitations reach you in 24 hours. A host can invite people
          who played in their earlier games in the last 180 days in the same way (they were in that
          host&rsquo;s lineup, so the host sees their photo too). If the host of a repeat game adds you to
          its regulars, you are told once, asked in the app before its next game and reminded once, and you
          can leave the regulars at any time, after which that host cannot add you to any of their repeat
          games again. We keep who invited whom to which game, the answer and when, and who a
          repeat&rsquo;s regulars are, with the accounts they are about.
        </p>
        <p id="listing-requests" className="scroll-mt-24">
          <strong>If you send us a turf to list.</strong> When you ask Ask TapTurf how to list a turf, you can
          send its details from the chat: the turf&rsquo;s name, city and area, its Google Maps link, its sports,
          a phone number for players and whether it is on WhatsApp, its hours and prices, whether you are the
          owner, the manager or someone else, and any note you add. No sign-in is asked, and we keep nothing
          else with it: no account, no IP address and no device identifier. Only TapTurf&rsquo;s team sees what
          you sent. We use it to check the turf and add its page to TapTurf, where the name, place, sports,
          hours, prices and that phone number then show for players, and we may call or WhatsApp the number
          about the listing. To have what you sent removed, email info@tapturf.in.
        </p>
        <p id="turf-listings" className="scroll-mt-24">
          <strong>Turf listings from public sources.</strong> Many turf pages on TapTurf are put together from
          what the turf itself makes public, such as its Google Maps listing: its name, address and place on the
          map, its sports, its hours and prices where listed, its public rating, and the phone number it lists
          publicly. Until the turf&rsquo;s owner claims its page, we can&rsquo;t check these details, they may be
          out of date, and the page says so. If you own or run a turf, or a number on a listing is yours, tap
          &ldquo;Report this turf&rdquo; on its page or write to <Email /> to have a detail corrected or the
          listing taken off. We read every request, and we take a listing off when its owner asks.
        </p>
        <p id="corporate-requests" className="scroll-mt-24">
          <strong>If you ask us for a turf for a corporate match.</strong> On the corporate matches page you
          can send us a request: your office or company&rsquo;s name, your name, your email address and mobile
          number and whether it is on WhatsApp, and what you need (the city and area, the sport, the day and
          time, how long, how many players and grounds, your budget, what the turf must have, and any note you
          add). No sign-in is asked, and we keep nothing else with it: no account, no IP address and no
          device identifier. We email the request to TapTurf&rsquo;s team and email you a confirmation with
          a copy of it; both are sent through Resend. Only TapTurf&rsquo;s team sees what you sent. We use
          it to look for a turf that fits, and for that we tell the turfs we ask what you need, and may give
          a turf your office&rsquo;s name, your name and your contact details so that it can arrange it
          with you. We reply to you by email, and may call or WhatsApp the number about the request.
          If you used the prompt on that page with an AI assistant, what you told the assistant stays with
          that assistant&rsquo;s provider; a link it writes carries your answers in the part of the address
          after the #, which your browser does not send to us or to anyone, and the page removes it from the
          address once the form is filled in. Nothing reaches us until you press Send. If someone gave your
          address by mistake, or to have what you sent removed, email info@tapturf.in.
        </p>
        <p id="app-waitlist" className="scroll-mt-24">
          <strong>If you join the TapTurf app waitlist.</strong> On the app&rsquo;s page you can ask to be told
          when the TapTurf app is out. The iPhone app is on the App Store, so the list is now for Android.
          Signed in, one tap puts your account on it; we read your name and email from your account when we
          need them and copy nothing. If your account has no confirmed email (you signed in with your phone number), we
          ask for an email address when you join and keep the one you type with your place on the list. We do
          not check that address with a code or a link, so the launch email goes to it exactly as typed. Without
          an account we keep the name and email address you type; no account is made. If you joined while
          the list still asked which phone you use, we keep the one you picked then (iPhone, Android or
          both). With either we keep when you joined, a referral code of your own (the
          link you can share carries it, and you can see how many people joined with it, never who), whose
          link you came by if any, and how you reached the page: which link on TapTurf you tapped, the kind of
          place you came from (such as WhatsApp or a search engine) and any campaign tags on the link. We keep
          no IP address and no device identifier with it. Only TapTurf&rsquo;s team sees the list. We use it
          for one thing: to tell you when the app is out on your platform, by an email sent through Resend
          (which never tracks opens or clicks for us) and, if you have an account, a notice in the app. Every
          such email has a link that stops them. If you join with your account before the app launches, a
          Founding Player badge shows on your public profile, if you have one. We also count, per day and
          with nothing about who, how often the app&rsquo;s page was opened and its buttons tapped. To leave
          the list or have your details removed, email info@tapturf.in.
        </p>
        <p id="usernames" className="scroll-mt-24">
          <strong>Your username and public profile.</strong> TapTurf gives every account a username, made
          from the name on the account and nothing else: never from your phone number or your email. It
          is public from the start, with &ldquo;Let others find and tag me&rdquo; on: other players can
          find and tag you by it, and it opens your public profile page. The app tells you so, on your
          home page and the Me tab, and there you can keep it, change it to one of your own (that first
          change does not count toward the limit on changes) or turn the switch off, at any time; with
          the switch off nobody can find you, tag you or open a profile page by it. If we gave you a
          username earlier and told you it would stay private, it stays private until you keep it or
          change it, or until we tell you in the app (never by email or SMS) that it is now public. While
          your profile is public, your username,
          name and photo show on your public profile page, tapturf.in/u/your-username, with the month you
          joined, and, worked out from your TapTurf games and reviews: how many games you played and hosted,
          at how many turfs, in how many cities and sports, how many different players you have played a
          TapTurf game with (a number we call Turfers; never who they are, and never a list), your longest
          run of weeks in a row with a game, your current weekly streak beside your username when it is 2
          weeks or more (a number of weeks: it tells others you played a game this week or last, and nothing
          more about when), the medals you earned and the turfs you reviewed (with your
          stars). Only counts: never which turfs you played at, when, or with whom. If you have a public profile and have earned a medal, your best
          medal also shows as a small badge on your photo to other players, on the pages of games you host or
          are in and in the Played with list of people you played with, and it links to your profile; turn
          off &ldquo;Let others find and tag me&rdquo; and the badge stops showing the next time those pages
          are opened. Unless you turn off &ldquo;Let others find and tag me&rdquo;, signed-in people who score live
          matches can find you by username or name and tag you as a player, and the tag links to your profile.
          If you run a turf on myTapturf, its page also says &ldquo;Managed by @your-username&rdquo; (see
          above). Turning it off hides your profile page and that line, and takes you out of search, within
          about a minute. New views of a live score stop showing your tag within about a minute too; a live
          score page someone already has open drops it at its next score update or when it is reloaded.
        </p>
        <p id="cricket-stats" className="scroll-mt-24">
          <strong>Cricket stats.</strong> When someone scores a cricket match on the Live Cricket Scorer with
          its live link on and tags you with your TapTurf username, your numbers from that match are kept with
          your account once the match is finished: runs, balls, fours and sixes, whether you were out, the
          overs you bowled with the runs and wickets, catches, stumpings and run outs, whether your side won,
          and whether the scorecard named you player of the match, with the two sides&rsquo; names as the
          scorer typed them and the day. In a tournament&rsquo;s match you are tagged the same way, without the
          scorer doing it, when that tournament&rsquo;s player auction links your name to your public TapTurf
          profile; and the tournament&rsquo;s organiser can have its finished matches counted for the players
          its auction links so. Our server works these out from the scorecard the scorer sent, so
          they are as right as the scoring was. You are told in the app when a match is added (a few times a
          day at most). Your public profile shows the totals: matches, runs, average, strike rate, highest
          score, wickets, economy, catches and the like. Totals only, never which match, which side or which
          day. Your Me tab lists the matches themselves, to you alone, each with a link to its scorecard
          (kept until its scorer turns the link off), and &ldquo;Not me&rdquo; on any of them
          takes it out of your stats (you can count it again). Only a tag counts: a name that is only typed is
          nobody&rsquo;s stats, and a match kept on the scorer&rsquo;s phone with no live link is never
          counted. Turn off &ldquo;Let others find and tag me&rdquo; and nobody can tag you, so nothing new is
          added, and your public profile is hidden with the totals on it. To have your stats cleared, email{" "}
          <Email />.
        </p>
        <p id="cricheroes" className="scroll-mt-24">
          <strong>If you bring your numbers from CricHeroes.</strong> On the Me tab you can add your career
          cricket numbers from CricHeroes: matches, runs, highest score, average, strike rate, wickets, catches
          and the like. You type them, or you upload up to three screenshots of your own CricHeroes stats screen
          and we read the numbers into the form for you to check. Screenshots are made smaller on your phone,
          sent to our server and read once by Anthropic&rsquo;s AI. We do not keep them; we count how many
          you had read each day and nothing else about them. TapTurf never opens CricHeroes itself. What
          you save is kept with your account: the numbers, the day you saved them, whether a screenshot was
          used, and your CricHeroes profile link if you paste one. They show on your public profile and your Me
          tab under &ldquo;From CricHeroes&rdquo;, marked self-declared, apart from the stats scored on TapTurf
          and never added to them, with your CricHeroes link beside them so anyone can check. The link opens
          cricheroes.com in a new tab; we pass nothing about you or the visitor to it. They count toward no
          medal. Change them or take them off on the Me tab at any time; taking them off blanks what we kept.
        </p>
        <p id="played-with" className="scroll-mt-24">
          <strong>Played with, and your WhatsApp number.</strong> Your Me tab lists the people who were in the
          same TapTurf games as you, once a game has happened (not one that is cancelled or still to come), with
          their name, photo, how many games you played together and when you last did, and a link to their
          public profile if they have one. Only you see your list; it is never public (your public profile
          shows only how many people are on it, as a number). Your phone number is
          not shown there unless you turn on &ldquo;Let players I&rsquo;ve played with see my WhatsApp&rdquo;
          on the Me tab. It is off until you do, and works only for a number you confirmed with a one-time
          code. While it is on, people who played a TapTurf game with you (both of you in it before it started)
          see that number, with a WhatsApp button, in their own Played with list, and nobody else does: not on
          your profile, in search or anywhere else. Turn it off at any time and it is gone from their lists
          straight away. Your Me tab and turf pages also show you, and only you, where and when you played
          (&ldquo;You played here on&rdquo; a date), worked out from your own games.
        </p>
        <p id="live-links" className="scroll-mt-24">
          <strong>Live score links.</strong> The free Live Cricket Scorer and Live Scoreboard keep your match
          in your browser. If you turn on a live link, the match is sent to our server as you score so others
          can follow it: the team and player names, the title and venue if you added them, every ball, point,
          goal or card with its time, the match clock, and the result. We also keep a one-way
          hash of your network address (never the address itself) so one network cannot make links in bulk.
          You log in to turn on a live link or to keep following one. Your number and email never go with the
          live score. From 16 December 2026, if your profile is public (&ldquo;Let others find and tag me&rdquo;),
          the scorecard says &ldquo;Scored by&rdquo; with your name and photo, linked to your profile, as your
          public profile already shows them; turn off &ldquo;Show my name on scorecards I score&rdquo; in your
          profile, or make your profile private, and it is gone from every scorecard of yours at the next
          read (within about a minute). Our own record of the match
          starting notes your account and the link (see &ldquo;When you use our free tools&rdquo;), and only
          TapTurf&rsquo;s team sees it. Your Me tab lists the live matches and tournaments you started, to
          you alone. If you tag players with their TapTurf usernames,
          those usernames go with the match, and once a cricket match is finished each tagged player&rsquo;s
          numbers from it go to their own cricket stats (see &ldquo;Cricket stats&rdquo; above), and each
          tagged player can open that match&rsquo;s scorecard from their own Me tab, even if
          you made its link private. While you follow a live score, your browser joins a count of
          people watching it. Nothing about you is sent. Opening a live score also adds one to its view count (and,
          once a day per browser, to its count of viewers), which identifies nobody and is kept after the match is cleared.
          From 1 December 2026 a live link is public unless you choose Private: it is listed on
          TapTurf&rsquo;s Live page (tapturf.in/live) for anyone to find, with the two sides, the sport, the
          score and the tournament it is part of, never with your name. Choose Private when you turn the link
          on, or any time after where you share it, and only people you send the link to can open it; it
          leaves the Live page within a couple of minutes. A match that is part of a tournament follows the
          tournament&rsquo;s choice. This also applies to a link turned on before then, when this page said
          links were listed nowhere on TapTurf: if yours is one that is listed, we sent you a notice in the
          app. The Live page lists a match while it is being scored and, once it has finished, for 7 days.
          TapTurf may take a match off the Live page; it still opens by its link. You can delete a live
          scorecard you scored: on the phone that scored it, or from any phone signed in to the
          account you started it with, after typing Delete to confirm. It is deleted at once, with no
          waiting period and no way to undo it: the scorecard is cleared from our server, every
          player&rsquo;s stats from that match are deleted too (so the match leaves their profiles and
          stats), its view counts and listing are deleted, and a tournament it was part of loses that
          match&rsquo;s scorecard and result. We keep only a marker that the link was turned off, with no
          match in it, so the scoring phone cannot put it back. The scoring tool keeps its own copy in the
          browser or phone that scored it until you delete that too.
        </p>
        <p id="match-history" className="scroll-mt-24">
          <strong>Match history and player stats.</strong> Signing in is optional: the tools work the same
          without it, and then nothing of a match is kept with an account. If you are signed in when you
          finish a match in the Live Cricket Scorer or the Live Scoreboard, its scorecard is also kept with
          your account: the two sides, the result, each innings&rsquo; score, and each batter&rsquo;s and
          bowler&rsquo;s figures under the names you typed (for a scoreboard, the score, the sets and who
          scored). Your browser sends the finished match to our server, which keeps only that scorecard,
          never the ball by ball record. It shows on your Me tab, to you alone, as your match history, with
          player stats added up from it; it is not listed anywhere and nobody else sees it. If this device
          has finished matches from before, your Me tab offers to save them too, and nothing is sent until
          you tap it. To take a match out, open it in your match history and choose Remove from history: its
          scorecard is erased from our server at once, and we keep only a note that you removed it, so it is
          not saved again. An account keeps up to 300 matches.
        </p>
        <p id="live-tournaments" className="scroll-mt-24">
          <strong>Live tournaments.</strong> If you start a live tournament, or turn one from the Tournament
          Manager into a live one, what you type is sent to our server so others can follow it: the
          tournament&rsquo;s and teams&rsquo; names and short codes, the venue you picked from TapTurf&rsquo;s
          turfs, the dates, the points and overs, the fixtures and their results, and for a match you score
          live, its live link&rsquo;s code and its result when it ends. If you add a logo, the picture is
          made small on your phone first, so the file itself and the details a camera adds are never sent;
          it is kept on our server and shown beside the tournament&rsquo;s name to anyone who opens it.
          The organiser (the phone that made it, or the account it was made with) can delete a tournament
          after typing Delete to confirm. It is deleted at once, with no waiting period and no way to undo
          it: its teams, fixtures, results, table, awards, helpers, views and logo, and each of its matches
          scored live, with every player&rsquo;s stats from those matches. An auction linked to it stays.
          A logo you take off, or the logo of a tournament you take down, is cleared from our server at
          once; a copy a browser already loaded can stay there for up to 10 minutes. If you type a team owner&rsquo;s name,
          it is sent too and shown with the team, with whether you marked that owner as also playing; type
          a name only. You can also tag the owner&rsquo;s TapTurf profile: its username is kept with the tournament and
          shown with the team, linked to their profile, only while that profile is public (turning off &ldquo;Let others
          find and tag me&rdquo; takes it off the page at once). If you type a team&rsquo;s players, their names
          are sent too, shown under Squads on the tournament&rsquo;s page for anyone with the link, and filled in
          when a match of that team is scored live; type names only. They are names you typed, not accounts:
          emptying a team&rsquo;s list takes its names off the page. If the tournament gives awards (player
          of the match, MVP, player of the series or tournament, best batter, bowler and fielder), which ones it
          gives and any winner&rsquo;s name you type are sent too and shown on its page; type a
          player&rsquo;s name only. So are the names you give the awards or their section, and any award
          you add of your own. For matches scored live its page also shows who leads each award, worked
          out from those matches&rsquo; scorecards, and from the first match played a leaderboard from the
          same scorecards, which is the tournament&rsquo;s summary once every match is played: each named
          player&rsquo;s runs, average, wickets, catches and MVP points. If you describe your tournament in your own words on
          the setup screen instead of filling in the form, that message and the form as it stands (the
          tournament&rsquo;s and teams&rsquo; names, the format, overs, dates, awards and points; not the
          venue, and not who you are) go to our server and are read by Anthropic&rsquo;s AI, which fills in
          the form for you to check; nothing is created until you tap Create. We keep the start of that
          message, as we do a question typed into Ask TapTurf, with your account if you are signed in or a
          random tag from your browser if you are not, so we can see what people ask for and that it is read
          right. A tournament kept with your account
          (you were signed in when you made it, or signed in on its page since) with a TapTurf turf picked as
          its venue is listed on that turf&rsquo;s page while it is on, with its name, format, progress and
          links to its page and to any of its matches being scored live, never who organises it; one run
          without signing in is not listed there. Change or remove the venue under Manage and it leaves that
          page within about ten minutes. From 1 December 2026 a tournament you start is public unless you
          choose Private: it is also listed on TapTurf&rsquo;s Live page (tapturf.in/live) for anyone to
          find, with its name, venue, format, progress, when it was set up and last changed, and its matches
          being scored live, never who organises it. Choose Private when you create it, or under Manage, Settings, and it is on neither that page nor
          its turf&rsquo;s page: only people you send the link to can open it. This also applies to a
          tournament started before then: if yours is one that is listed, we sent you a notice in the app.
          TapTurf may take a tournament off the Live page and its turf&rsquo;s page; it still opens by its
          link. Being listed on a turf&rsquo;s page also applies to tournaments that were on before 27 November
          2026: if yours is one, we sent you a notice in the app. We also keep a one-way hash of your
          network address (never the address itself) so one network cannot make tournaments in bulk. From 29
          November 2026 you need to be signed in to start one (or to share a turf session&rsquo;s live
          link), and it is kept with your account so you can manage it from another phone; one started
          before then without signing in still works from the phone that set it up. A tournament you start while signed in shows your name, photo and a
          link to your profile on its page if your profile is public; turn off &ldquo;Let others find and
          tag me&rdquo; on the Me tab and they stop showing there within a couple of minutes. This also
          applies to tournaments started before 23 November 2026, when this page said your name did not go
          with them: if yours is one, we sent you a notice in the app. Your number
          and email never go with it, and if your profile is not public only TapTurf&rsquo;s team sees which
          account runs it. Changes to a tournament are listed on its page with their times, such as a team
          renamed, a match added, moved or taken out, a match scored live, a result or a setting changed: what
          changed and when, never who made the change, unless the page already names the organiser as the
          one who started it. You can let other TapTurf players help run it: you pick each by their public
          username, as a manager (who can change its matches, teams and settings) or a scorer (who can score
          its matches and enter results). We keep which accounts you picked, and as what, with the tournament;
          each is told once in the app, with your name and the tournament&rsquo;s, and it then shows on their
          own Me tab. Only you see the list of who helps, and taking someone off ends at once what their
          phones can change. If you are added to someone&rsquo;s tournament and would rather not be, ask its
          organiser or email <Email />. Nothing about the people following a tournament is
          kept: opening its page adds one to its view count (and, once a day per browser, to its count of
          viewers), which identifies nobody.
        </p>
        <p id="player-auctions" className="scroll-mt-24">
          <strong>Player auctions.</strong> If you run a player auction for your tournament, what you type
          is sent to our server so the room can follow it: the auction&rsquo;s name and rules, its logo if you add one, each
          team&rsquo;s name, colour, logo, purse and owner&rsquo;s name, whether you marked that owner as
          also playing in the team, each player&rsquo;s name, role, the
          numbers and note you add, their base price and photo, and every bid, sale and undo with its time.
          If the players sheet you import has a web link to a player&rsquo;s photo, our server opens that link once
          (the site holding the picture sees a request from our server, not from your device), makes a small copy
          without the details a camera adds, such as where it was taken, and keeps that copy as the player&rsquo;s
          photo. The link and the original picture are not kept.
          The purses are play money for the auction; nothing is paid on TapTurf. Starting one needs a
          sign-in, and it is kept with your account so you can run it from another of your devices; your
          account is never shown on its pages. The organiser (the phone that runs it, or the account it was
          started with) can delete an auction after typing Delete to confirm. It is deleted at once, with no
          waiting period and no way to undo it: its teams, players and their photos, every bid, sale and
          undo, its follows and alerts, and its logo. A tournament made from it stays. One account can start 2 auctions in a calendar month (India time); one you took down still counts. The limit is there to prevent misuse and spam. If you need more, you email us and we arrange it, and we may ask a reasonable amount for the extra auctions (our <Link href="/terms#auctions">terms</Link> give an example): we then keep, with your account, the number of auctions a month we agreed, the day it runs to and a short note of what was agreed. No payment is taken on the TapTurf site for it. Each team&rsquo;s owner gets a bidding link of their own:
          whoever has that link can bid for that team, so send it only to its owner, and make a new one on
          the Teams tab if it goes astray. If you open the player registration link, a signed-in player
          can put their own name in (a name, a role, optional numbers, a short note and an optional photo;
          the photo is made small on their phone first, so nothing else a camera stores in a picture is
          sent). A registration is shown to nobody but you until you approve it; turned away, it is never
          shown. If you are the player: registering needs a sign-in, and your registration is kept with
          your account so that one account can put in at most 5 names for an auction. The organiser sees
          only what you typed, never your account, your number or your email, and neither does anyone
          else, with one exception that is yours to choose: if your TapTurf profile is public, the form
          offers &ldquo;Show my TapTurf profile and medals on my player card&rdquo;. Leave it ticked and
          your username, your best medal and how many medals you have show on your card in that auction,
          linked to your profile, for as long as &ldquo;Let others find and tag me&rdquo; is on; untick it,
          or turn that switch off later, and they do not. An organiser can also link a player on their
          list to a public TapTurf profile, which shows the same way. An organiser can give the auction a day and time,
          which shows on its pages. The organiser can also tag a team&rsquo;s owner with a public TapTurf profile:
          the team then shows that username, linked to the profile, with its best medal, on the auction&rsquo;s
          pages, only while the profile is public (turning off &ldquo;Let others find and tag me&rdquo; takes it
          away). A tag also lets that person bid for the team from their own TapTurf account while signed in, as
          the team&rsquo;s link does, so tag only the team&rsquo;s real owner; taking the tag off or making a new link
          for the team takes it away at once. A tagged owner is also told, as an in-app notification (which reaches the
          TapTurf app and browsers where notifications are on), when their team is outbid (at most once a minute) and
          when it buys a player. If you tap Notify me on an auction while signed in, we keep that your account follows
          that auction for 12 hours, and tell you the same way of its sales (at most one every 2 minutes), when it
          pauses or is back on, and when it finishes; tap it again to stop. An auction you run, one
          where you are tagged as a team&rsquo;s owner, and one where a player on the list carries your username,
          shows on your own home page and Me tab, to you alone, with your team or what became of you in it. To limit misuse we also keep a one-way hash of the network a new auction or a
          registration came from for up to 48 hours. A photo is a picture of a person: add
          one only of someone who would be happy to see it on the big screen. A photo or logo you take
          off, and the photo of a player you remove or turn away, is cleared from our server at once; a
          copy a browser already loaded can stay there for up to 10 minutes.
        </p>
        <p>
          A turf session&rsquo;s live link puts the team names and match results on a page of its own, public
          or private by the same choice as a tournament (you pick where you share the link); player names stay
          on your phone. A session started from a game is also shown on that
          game&rsquo;s page to anyone who can see the game, and, when the game is at a turf listed on TapTurf, on
          that turf&rsquo;s page while it is on, as any live tournament with that venue is.
        </p>
        <p id="push" className="scroll-mt-24">
          <strong>Notifications on your phone.</strong> If you turn on &ldquo;Notifications on this phone&rdquo;
          on the Me tab and allow them when your phone asks, your browser gives us a push address for that phone
          or browser (a web address at Apple&rsquo;s, Google&rsquo;s, Mozilla&rsquo;s or Microsoft&rsquo;s push
          service) and two keys that let only TapTurf send to it and keep each message private on the way. We
          keep them with your account, with the kind of device (iPhone, Android phone, computer and so on, from
          how your browser describes itself; nothing else about it) and when a notification last reached it. You
          can turn them on on more than one phone. Each notification (someone asking to join your game, your
          request accepted or declined, a game moved or cancelled) goes through that push service to your phone,
          encrypted so the service cannot read it. Turn the switch off, or log out on that phone, and we stop
          sending there; if someone else signs in to TapTurf on that phone, it stops for you too.
        </p>
        <p id="app-push" className="scroll-mt-24">
          <strong>Notifications from the TapTurf app.</strong> If you allow notifications in the TapTurf phone
          app, the app gives us a push token for that phone, made by Expo, the service the app&rsquo;s
          notifications go through. We keep it with your account, with whether the phone is an iPhone or an
          Android phone (nothing else about it), when a notification last reached it and whether sending to it
          has failed. You can have them on up to 10 phones. Each notification goes from us to Expo&rsquo;s push
          service, which hands it to Apple or Google to show on your phone. Unlike the website&rsquo;s
          notifications, these are not encrypted end to end: Expo and Apple or Google handle the
          notification&rsquo;s title, its words and the page it opens. Turn notifications off in the app, or log
          out there, and we stop sending to that phone; if someone else signs in to the app on that phone, it
          stops for you too.
        </p>
        <p id="emails" className="scroll-mt-24">
          <strong>Emails we send you.</strong> If your account has an email Google confirmed, we email you about
          your account and your games: a welcome when you make your account; when someone asks to join a game
          you host, and when a request is still waiting for your answer; when a host accepts your request; when a
          game you are in or asked to join is cancelled, or its venue, day or time changes; and a reminder the
          day before a game and about 3 hours before it starts. Each email goes only to you, from TapTurf through
          Resend, and says what it is about: the game, its day, time and venue, the host&rsquo;s first name, and
          for a host the names of the players who asked to join. Turn off each kind (Join requests and answers,
          Game changes, Reminders) on the Me tab, or with the link in any email. If you run a claimed turf on
          myTapturf, we also email you a reminder to update its free slots once they have not been updated for
          48 hours: at 9 AM India time, every 2 days at most, and no more after 5 in a row until you next
          update them. It names your turf, how long ago its slots were updated and, if there were any, how many
          times players asked for a slot there in the last 7 days. Turn it off on the Me tab (Reminders to
          update your free slots), on myTapturf&rsquo;s Slots tab, or with the link in that email. If your turf
          takes requests for its free hours on TapTurf, we also email its owner and managers when a player sends
          one, and when a player cancels one the turf had confirmed. That email names the turf and the hours,
          never the player, their number or their note. Turn it off on the Me tab (Booking requests at your
          turf) or with the link in that email. We keep a record of each email
          (its kind and when it was sent, never its words) with your account. If an email
          to your address bounces or you mark one as spam, we stop emailing that address. We don&rsquo;t track
          whether you open an email or tap its links, and we never send ads. We never email a player about a
          request they sent, or anyone about the answer to a turf claim.
        </p>
        <p id="tools" className="scroll-mt-24">
          <strong>When you use our free tools.</strong> Each time you start or finish something in a free tool
          (a toss, a match on the Live Cricket Scorer or Live Scoreboard, a scorecard, a tournament, a team
          split or a net run rate), we record which tool, when, whether it was started or finished, a few short
          details the tool already knows (the sport, the format, how many overs, players, teams or matches; never
          names or anything you type), the code of the match&rsquo;s live link if it has one, and the place your
          internet connection points to, else the city you chose on TapTurf. The place is worked out from your
          IP address on that visit and is only approximate; the address itself is never stored. If you are
          signed in, the record is kept with your TapTurf account. Tools you use while signed in count
          toward medals, and the medals you earn show on your public profile like the others (only the medal,
          never which tool you used or when). If you are not signed in, and you accepted cookies, it
          is kept with a random tag your browser makes for this, which says nothing about you or your device;
          if you did not accept, it is kept with no tag at all and your browser keeps nothing. The tag is never
          sent while you are signed in, your browser makes a new one each time you sign in or out, so it is not
          tied to your account, and choosing Reject deletes it. A live link needs a login, and the account
          that turns one on is recorded with that link. Only TapTurf&rsquo;s team sees these records,
          to learn who uses the tools and how. One number made from them is public: the Cricket Toss page shows how many tosses have been finished on TapTurf in all, a single total that says nothing about who tossed. After a finished coin toss we also count what happens next in that browser tab within the hour: the
          result shared, another tool opened, a match started, an account made, a game hosted. Each is added to a
          daily total and nothing else is kept: no account, no tag, no IP address, so the totals say how many
          tosses led somewhere and never who tossed. On the Cricket Toss page we also count, per day, how many
          times the page was opened, a toss was finished and an ad was asked for: three numbers a day, kept
          the same way, with nothing about who.
        </p>
        <p id="map" className="scroll-mt-24">
          <strong>When you use the map.</strong> We count how the map of turfs and games (/map) is used, per day:
          how many times it is opened, by how many browsers that day, how many turf and game cards are opened from
          it, and how often &ldquo;This turf on the map&rdquo; is opened on a turf page. Your browser sends only
          that one of these happened (and, for opening the map, whether it was the first time that day); never
          where on the map you looked, your location (&ldquo;Near me&rdquo; stays on your device) or anything
          about your device, and we don&rsquo;t store your IP address for it. If you are signed in, we also keep
          which account used the map, on which days and when (the first and last time each day), with how many
          times it opened the map, its cards and turf pages&rsquo; maps then. This runs whichever cookie choice you make, and your browser keeps only a
          note of when it last opened the map (see &ldquo;Stored on your device&rdquo;). Only TapTurf&rsquo;s team
          sees these records, to learn how many people use the map.
        </p>
        <p id="traffic" className="scroll-mt-24">
          <strong>When you visit TapTurf.</strong> We count visits and the pages opened on TapTurf, per day, to see how
          much the site is used. Each time a page opens, your browser sends which page was opened (its address on
          TapTurf, without anything after a &ldquo;?&rdquo; or &ldquo;#&rdquo;), whether it is the first page of your
          visit, and where that visit came from: the name of the website or app that sent you, when your browser says
          (Google, WhatsApp or another site&rsquo;s or app&rsquo;s name, never the address of the page you came from).
          We note the day. If you are not signed in, that is all it sends: nothing that identifies you or your device.
          If you are signed in, your browser also sends your sign-in with each page view, the same sign-in it sends
          whenever you use your account (it carries your phone number or email). Our server checks it only to count
          the view as a signed-in one and to leave the site owner&rsquo;s own browsing out, and keeps only whether you
          were signed in, never who. Your browser keeps nothing on your device for this, and we don&rsquo;t store your
          IP address for it. This runs whichever cookie choice you make. Only TapTurf&rsquo;s team sees these counts.
        </p>
        <p id="booking-requests" className="scroll-mt-24">
          <strong>If you send a booking request.</strong> On a turf that takes requests on TapTurf you can ask for 1
          to 3 of its free hours. We keep the turf, the day and hours, your note if you write one, your name and the
          phone number on your account (you need one confirmed with a one-time code), when you sent it and what
          became of it (waiting, confirmed, declined, cancelled or expired, who changed it, and the turf&rsquo;s
          reason if it gave one). The turf gets an in-app notification when you send a request or cancel a
          confirmed booking, and you get one when the turf confirms, declines or cancels it (on the phone too, for
          whoever turned that on). For those same two, the turf&rsquo;s owner and managers also get an email
          that names the turf and the hours and nothing about you: not your name, your number or your note.
          We never email or text you about it.
          Nothing is paid on TapTurf: you pay at the turf. If you run a turf, we keep whether you turned requests on
          and each answer you give.
        </p>
        <p>
          <strong>Your location, only when you ask.</strong> On the Turf Near Me page, tapping &ldquo;Use my
          location&rdquo; sends your approximate coordinates to our server once so we can sort turfs by
          distance. The coordinates are used for that one calculation and are not stored. Everywhere else,
          distance is worked out on your device and never leaves it.
        </p>
        <p>
          <strong>What we do not collect.</strong> We don&rsquo;t take payments, so we never see card, UPI or
          bank details. You pay the venue directly for any booking.
        </p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use it",
    body: (
      <ul>
        <li>To run your account and show your games, requests and notifications.</li>
        <li>To send those notifications to your phone, if you turn that on.</li>
        <li>
          To email you about your account and your games, if your account has an email Google confirmed: the
          six kinds under &ldquo;Emails we send you&rdquo; above, and for people who run a claimed turf the
          reminder to update its free slots and the emails about booking requests at their turf. Turn each kind off on the Me tab or with the link in the email.
        </li>
        <li>To show hosts who wants to join their game, and to show players how to reach the host.</li>
        <li>To publish reviews and venue corrections you submit.</li>
        <li>To show a live score to the people you send its link to, and how many are watching.</li>
        <li>To show a live tournament, its table, fixtures and results, to the people you send its link to.</li>
        <li>To show your public profile and let friends tag you on live scores, unless you turn that off.</li>
        <li>To keep the service safe: rate-limiting sign-ins and OTP sends, and investigating misuse.</li>
        <li>To understand which turfs, cities and features people use, in aggregate, so we can improve them.</li>
        <li>To see who uses our free tools and what for, so we know which to improve and which sports and formats to add.</li>
        <li>
          To learn how new members find us and what they came for, so we know which cities and sports to add
          and which links bring players (see &ldquo;When you sign up&rdquo; below).
        </li>
        <li>To reply when you contact us.</li>
      </ul>
    ),
  },
  {
    id: "share",
    title: "Who can see it",
    body: (
      <>
        <p>
          <strong>Other players.</strong> When you host a game, your name and profile photo appear on that
          game&rsquo;s page, and so does the WhatsApp number you give for that game, if any, so players can
          coordinate with you. Leave the number out if you would rather not share it. When you ask to join a game, the host sees
          your name, photo and any note you wrote. Reviews show your name. People you played a game with see
          your name and photo in their Played with list, and your WhatsApp number only if you turn that on
          (see &ldquo;Played with, and your WhatsApp number&rdquo; above).
        </p>
        <p>
          <strong>Live scores.</strong> Anyone with a live link can see that score, names included, and
          who scored it when the scorer was signed in, their profile is public and they left &ldquo;Show my
          name on scorecards I score&rdquo; on. Unless you chose Private, the match is listed on TapTurf&rsquo;s Live page (see &ldquo;Live score
          links&rdquo;), and a match of a tournament listed on its venue&rsquo;s page (see &ldquo;Live
          tournaments&rdquo;) is linked from that page while it is being scored; a private one is listed
          nowhere on TapTurf. A score&rsquo;s own page is hidden from search engines; the Live page itself
          is not, so the two sides and the score of a public match can be found through it. Anyone who has a link
          can forward it, so ask your players before you add or tag them. Turn the link off in the scorer at
          any time, or email <Email /> and we will take it down.
        </p>
        <p>
          <strong>Live tournaments.</strong> Anyone with a tournament&rsquo;s link can see it, team names and
          results included, and who started it when that person&rsquo;s profile is public. A live score that is
          one of a tournament&rsquo;s matches names the tournament and links to it, as the tournament links to
          that score, so anyone with either link can reach the other. Unless its organiser chose Private, a
          tournament kept with an account is listed on TapTurf&rsquo;s Live page, and on its turf&rsquo;s page
          when a TapTurf turf is its venue, while it is on; a private one is listed nowhere on TapTurf. A
          tournament&rsquo;s own page is hidden from search engines; the Live page itself is not. Take it
          down from its page at any time, or email <Email /> and we will.
        </p>
        <p>
          <strong>Player auctions.</strong> Anyone with an auction&rsquo;s link can watch it, with no account:
          the teams, their owners&rsquo; names and whether an owner also plays, purses and squads, every approved player with their role,
          numbers, note and photo, the bids as they happen and the results, squads and history afterwards.
          A player linked to a public TapTurf profile also shows that profile&rsquo;s username and medals
          on their card, only while the profile is public.
          An auction held for a TapTurf tournament kept with the same account shows its squads on that
          tournament&rsquo;s page too, and scoring one of its matches live starts with those players&rsquo;
          names. An auction&rsquo;s own pages are hidden from search engines. From 10 December 2026 an auction is
          public unless its organiser chooses Private on its Share tab: it is listed on TapTurf&rsquo;s
          Auctions page (tapturf.in/auctions) for anyone to find, with its name, its logo, its day, where it
          stands, when it was set up and last changed and how many teams and players it has, never with a
          player&rsquo;s name. A public
          auction also names its organiser, on that page and on the auction&rsquo;s own page, with the name,
          photo and medals their public TapTurf profile shows, only while that profile is public; the
          organiser hides this by turning off &ldquo;Let others find and tag me&rdquo; or by making the
          auction private. A private one opens by its link only, is on no list and names no organiser. An auction set up before
          that day, when this page said auctions were listed nowhere, is listed too unless its organiser
          chooses Private; we told each of those organisers in the app, with how to make it private. The
          Auctions page lists a public auction from the day it is set up, whether it has started, is being
          run or has finished, until it is made private or taken down.
          Take it down from its Settings at any time, or email <Email /> and we will; to have a player
          taken off a list, ask its organiser or email us.
        </p>
        <p>
          <strong>Your profile.</strong> With a username (the one we gave you, or your own; not one we said would stay private, until you keep it or we tell you it is public), your username, name, photo and join month are
          public on your profile page and in player search, and your profile also shows your game and review
          counts, how many players you have played with (a number, never who), your current weekly streak (a
          number of weeks), medals, reviewed turfs and, if a match scored live on TapTurf tagged you, your
          cricket stats as totals and, if you added them, the numbers you declared from CricHeroes with your
          CricHeroes link (see &ldquo;Cricket stats&rdquo;, &ldquo;If you bring your numbers from CricHeroes&rdquo; and &ldquo;Your username and public profile&rdquo; above), unless
          you turn off &ldquo;Let others find and tag me&rdquo;. Your phone number and email are never shown
          there. From 17 December 2026 it also shows the tournament awards and titles you won (MVP, best batter
          and the like, and Champions with your team) in finished tournaments you played in, where a scorecard or
          the tournament&rsquo;s auction carries your username: the same awards the tournament&rsquo;s own page
          shows by name. Once this part is switched on it also shows, under &ldquo;Runs on TapTurf&rdquo;, the
          tournaments you organise and the auctions you run that are public on TapTurf&rsquo;s Live and Auctions
          pages (never one you made private or one taken down), and a match you are scoring live right now,
          unless you turned off &ldquo;Scored by&rdquo; (see &ldquo;Live score links&rdquo;). That last one tells
          other players you are at a match at that moment. Turning off &ldquo;Let others find and tag me&rdquo;
          hides all of it at once.
        </p>
        <p id="tick" className="scroll-mt-24">
          <strong>The verified tick.</strong> When you have confirmed both your phone number (with a one-time
          code) and your email (with Google), a tick shows next to your name on TapTurf: on your profile, in
          player search, on games and on your reports. We never show either one, or which one is missing.
        </p>
        <p>
          <strong>Venues.</strong> When you tap Call or WhatsApp you contact the venue yourself, and from then on
          their own privacy terms apply. When you send a booking request, we pass your name, your number and your
          note to the people who run that turf on myTapturf (its owner and managers), and to no one else, so they
          can confirm it and reach you. They see them while the request waits for an answer and, once confirmed,
          until its hours end; the notifications they get about it don&rsquo;t name you. If you run a turf, players see your turf&rsquo;s answer and the reason you give,
          never your name or number.
        </p>
        <p>
          <strong>Service providers.</strong> We use a small number of companies to run TapTurf. They process
          data on our instructions and cannot use it for their own purposes:
        </p>
        <ul>
          <li>Supabase, which hosts our database, handles Google sign-in sessions and counts who is watching a live score.</li>
          <li>Google Firebase, which sends and verifies phone one-time codes.</li>
          <li>
            Anthropic, whose AI checks a profile photo you upload before it shows, checks the photos you add
            to a report and the photos turf owners add, answers questions in Ask TapTurf, and reads what you
            type when you describe a game or a tournament to set it up, and reads the screenshots you upload to
            bring your CricHeroes numbers over.
          </li>
          <li>Vercel, which hosts the website.</li>
          <li>
            Apple, Google, Mozilla and Microsoft, whose push services carry notifications to your phone, encrypted
            so they cannot read them, only if you turn them on (&ldquo;Notifications on your phone&rdquo; above).
          </li>
          <li>
            Expo (650 Industries, Inc.), whose push service carries the TapTurf app&rsquo;s notifications to Apple
            or Google and on to your phone, only if you allow them in the app (&ldquo;Notifications from the
            TapTurf app&rdquo; above).
          </li>
          <li>Google Analytics, for usage statistics, only if you accept cookies (section 5).</li>
          <li>Google Maps, for the maps on turf and game pages, only if you accept cookies or tap &ldquo;Show map&rdquo; (section 5).</li>
          <li>Resend, which sends our emails.</li>
          <li>Hostinger, which hosts our email.</li>
        </ul>
        <p>
          <strong>Legal reasons.</strong> We will share information if the law requires it, or to protect the
          rights and safety of players, venues or TapTurf.
        </p>
        <p>
          <strong>Advertising.</strong> Only if you accept cookies, TapTurf may load Google AdSense on the
          Cricket Toss page, to show one ad there. Google is not one of the service providers above: it decides which ads to show and uses
          what its ad code collects for its own advertising, under its own policies (see &ldquo;Ads&rdquo; in
          section 5). We give it nothing from your account: not your name, your number or your email.
        </p>
        <p>We do not sell personal information.</p>
      </>
    ),
  },
  {
    id: "analytics",
    title: "Cookies, analytics and embedded content",
    body: (
      <>
        <p id="cookies" className="scroll-mt-24">
          <strong>The cookie banner.</strong> On your first visit a banner asks whether we may use the cookies
          and tools below, which TapTurf does not need to work. Accept and Reject are side by side and equally
          easy, and none of these load or are stored before you choose. Your choice is kept on your device in a
          cookie called tt_consent for about six months, and then we ask again. We also ask again if Accept
          comes to cover more than it did when you chose it, as in December 2026, when an ad was added. A
          Reject is kept. If your browser sends Global
          Privacy Control, we treat that as Reject unless you choose Accept yourself. You can change your choice
          at any time with Cookie settings: in the menu on phones, at the bottom of every page on a computer,
          or <CookieSettingsButton className="font-semibold underline underline-offset-2 hover:text-accent-600">right here</CookieSettingsButton>.
          Choosing Reject, then or later, stops Google Analytics at once and deletes its cookies and the notes
          described below from your device. It also stops Google AdSense asking for new ads, deletes its
          cookies and hides the ad on the page you are looking at.
        </p>
        <p>
          <strong>Only if you accept.</strong>
        </p>
        <ul>
          <li>
            Google Analytics, to count visits and see which pages people use: page views, the turfs you open,
            the city and sport filters you use, and taps on Call or WhatsApp. It sets cookies (named _ga) and
            records an approximate location derived from your IP address (Google Analytics does not store the
            address itself), your device type and the pages you view. In Google Analytics we have turned off
            Google signals and ad personalisation, so what it collects is not used to follow you across other
            websites or for advertising.
          </li>
          <li>Ads from Google AdSense (see &ldquo;Ads&rdquo; below).</li>
          <li>The short visit note your device keeps, described under &ldquo;When you sign up&rdquo; below.</li>
          <li>The random tag for your free tool uses, described under &ldquo;When you use our free tools&rdquo;.</li>
          <li>Maps from Google on turf and game pages (see below).</li>
        </ul>
        <p>
          <strong>What runs either way.</strong> TapTurf&rsquo;s own anonymous counts: how many times each turf
          page is viewed, the pages opened and where visits came from (see &ldquo;When you visit TapTurf&rdquo;),
          taps on Call or WhatsApp, and each start or finish in a free tool. They keep nothing on
          your device and, while you are signed out, carry no tag and do not say who you are; they give turf owners
          their numbers on myTapturf and show us which tools are used. If you are signed in, a Call or WhatsApp tap
          and a free tool use are also kept with your account, as described in section 2, and each page you open
          sends your sign-in, which our server checks only to count the view as a signed-in one, keeping nothing of
          who you are (see &ldquo;When you visit TapTurf&rdquo;). The site works exactly the same whichever you
          choose.
        </p>
        <p id="ads" className="scroll-mt-24">
          <strong>Ads.</strong> TapTurf may show one ad, on the Cricket Toss page, under the toss. It shows only
          after you accept cookies: then that page loads Google AdSense, Google&rsquo;s advertising service.
          Its code sets cookies on your device (named __gads, __gpi and __eoi) and, with your IP address and
          the page you are on, Google and its partners use them to show ads, to limit how often you see one
          and to measure them. Google may use them to show you personalised ads, based on your visits to
          TapTurf and to other websites. You can turn personalised ads off in{" "}
          <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
            Google&rsquo;s ads settings
          </a>
          , and Google explains{" "}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">
            how it uses information from sites that use its services
          </a>
          . Nothing of Google AdSense loads before you accept, nothing of it loads on any other page of
          TapTurf, and nothing of it loads on a page you open or reload after you reject. If you reject after
          accepting, it is told to ask for no more ads, its cookies are deleted and the ad is hidden. We
          count, per day, how many times the Cricket Toss page was opened, a toss was finished and an ad was
          asked for there, to see whether the ad changes how the page is used: three numbers a day, with nothing about who
          (see &ldquo;When you use our free tools&rdquo;).
        </p>
        <p id="signup">
          <strong>When you sign up.</strong> If you accepted cookies, while you browse your device keeps a short note of how you first
          arrived (the website or campaign link that sent you, not the full address), how many times and on how
          many days you have visited, which cities, sports and turfs you looked at, when you first opened a
          turf or tapped Call or WhatsApp, and your device type, operating system and browser family. Nothing
          is sent while you are signed out. When you create an account, one summary of this is saved with your
          account so we can see where members come from and what they want. We never store your IP address,
          your full browser details or anything you type into a form here. We use it only to improve TapTurf,
          we do not sell it, and you can ask us to delete it at any time. If you did not accept, your device
          keeps no note and nothing about your visits is saved when you sign up.
        </p>
        <p id="city">
          <strong>Your city.</strong> When you use TapTurf signed in, we note one city with your account so we
          can see which cities our members are in: the city you chose on TapTurf, or found with &ldquo;Use my
          location&rdquo;, or, if you haven&rsquo;t chosen one, the city your internet connection points to,
          which is only approximate. Whether or not you chose a city, we also note the name of the place your
          internet connection points to, with its country if it is outside India. These are worked out from
          your IP address on that visit or, when that gives nothing away (for example while you are abroad),
          from the city your browser remembered from an earlier visit to TapTurf; the address itself is never
          stored. Where you have no city noted, our team may see a best guess from the turfs and games you
          used on TapTurf. Only TapTurf&rsquo;s team sees any of this, it is never shown on your profile, and
          you can ask us to delete it at any time.
        </p>
        <p>
          Turf and game pages can show a map from Google Maps, and turf photos load from Google&rsquo;s and other
          public servers. Loading these shares your IP address with those servers (with Google under{" "}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
            Google&rsquo;s privacy policy
          </a>
          ). Photos are part of the page. A map loads only if you accepted cookies, or when you tap
          &ldquo;Show map&rdquo; on it, which loads just that one; &ldquo;Open in Google Maps&rdquo; takes you to
          Google instead. On turf pages a map waits for &ldquo;Show map&rdquo; either way. The map of turfs and
          games at /map loads its street map from OpenFreeMap as soon as you open it, which shares your IP
          address and the area you are looking at with OpenFreeMap; it sets no cookies.
        </p>
        <p>
          Some venue pages show reviews that were publicly posted on Google Maps, with the reviewer&rsquo;s
          public first name and a link back to the source. If you are quoted and would like the quote removed,
          email us.
        </p>
      </>
    ),
  },
  {
    id: "device",
    title: "Stored on your device",
    body: (
      <p>
        Your browser keeps a few things locally so the site remembers you: your sign-in, the city you picked,
        your cookie choice (section 5), banners you closed, whether you dismissed the &ldquo;install app&rdquo;
        prompt, whether we already asked you to pick a username, whether you tapped &ldquo;Not now&rdquo; on the username we gave you (so we wait 7 days before showing it again), which username this device already knows you kept or picked (so it does not ask our server again), that it has shown you the latest &ldquo;What&rsquo;s new&rdquo; note (so the note shows once), the TapTurf profiles you tagged recently, the
        WhatsApp number you last gave players for a game, the matches and tournaments you score with our
        free tools, the team names you typed for a coin toss and the coin you picked, a note of your latest toss that lasts until you close the tab (so what you do next can be counted, as &ldquo;When you use our free tools&rdquo; says), what you tapped in the Umpire Counter (each ball, wide, no-ball, wicket and undo with the time you tapped it, and the rules you set, until you start a new match), the highest toss total the Cricket Toss page has shown you (until you close the tab, so the number never goes back after your own toss), the match expenses you are splitting in the Match Expense Splitter (until you start over), the turfs you marked as favourites and the last 12 turf pages you opened (each with its name, area and photo link, so the site can show them to you again; you can take a favourite out or clear the recently viewed list on the &ldquo;Favourites and recently viewed&rdquo; page), which finished matches it has already saved to your account (see &ldquo;Match history and player stats&rdquo;), which live scores and tournaments it opened in the last two days and when it last opened the map (so a reload is not counted as another view), and, so we can ask whether you got a slot without asking too often, the turf you last tapped Call or WhatsApp on (until you close the tab; it is sent to us only with your answer, if you give one) and when we last asked or you answered. If you asked a turf for a slot, the day and time you asked about are kept with that, and what you picked waits in the tab while you sign in (until you send it or close the tab). The same goes for a tournament you were setting up, and for whether you picked Public or Private for a live link, when turning it on sends you to sign in first. Only if you accept cookies does it also keep Google Analytics&rsquo; and Google AdSense&rsquo;s cookies, what Google AdSense&rsquo;s code keeps in your browser&rsquo;s storage, the short
        visit note described under &ldquo;When you sign up&rdquo; and the random tag described under
        &ldquo;When you use our free tools&rdquo;; choosing Reject deletes them. For a live link, a live tournament or a player auction it also keeps the key that lets only this browser update
        it; our server stores just a one-way hash of the key. The phone of someone added to a tournament as a manager or a scorer keeps a key of its own the same way, with which of the two they are. A team owner&rsquo;s phone keeps that team&rsquo;s bidding link for the auction, so the page still works after a reload, and whether the auction&rsquo;s sounds are on; an auction you were setting up waits in the tab while you sign in. While you are signed in, your browser also runs
        a small TapTurf script (a service worker) whose only job is to show our notifications and open the page
        you tap; it keeps nothing and does not change how pages load. If you open the Umpire Counter, your browser also
        keeps a copy of that one page and the files it needs, with a small script of the same kind that shows the copy
        when there is no network, so the counter opens at a ground with no signal; that copy holds nothing you tapped,
        and it is used for that page only. If you play a game in TapTurf Arcade, your browser keeps your best
        score, how many windows you have smashed, the ball and bat you picked and whether you turned its sound
        off, so they are there next time; none of it is sent to us. If you turn on notifications, the
        browser keeps its push address for us and notes which account turned them on. If you ask for your account to be deleted, your browser notes the date it is set for, so it can offer to keep the account each time you open TapTurf, until you keep it or log out. If you join the TapTurf app waitlist, your browser notes that you joined, the phone you picked and your own referral code, so the page can show your link again and the site stops inviting you; if you close the bar that announces the app, it notes when, so the bar stays away, and it notes when we have that bar switched off. None of this is sent to us except the sign-in
        token, which identifies you to our server, the city you picked and whether you picked it or let your
        location find it (for the city note described under &ldquo;Your city&rdquo;), that one summary when
        you create an account, the random tag with each use of a free tool, a match while its live link is on, a finished match if you are signed in (our server keeps only its scorecard), and the push address when you turn notifications on. Clearing site data in your browser removes all of it. A live link that was
        on then stops updating, as any live link does after 2 hours without a new score; its scorecard is kept
        until you turn the link off, or until you email us to remove it.
      </p>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <ul>
        <li>
          Your account and the things you posted stay until you delete them or ask us to. If you delete your
          account, it is erased 7 days after you ask (see &ldquo;Your choices and rights&rdquo;).
        </li>
        <li>
          Your profile picture stays until you change or remove it. A photo uploaded on the Me tab that you
          replace or remove is deleted from our storage; the automatic check&rsquo;s answer for it stays with your
          account, and goes with it. One uploaded before 30 October 2026 is deleted when you ask us.
        </li>
        <li>
          A photo on your report stays until you take it out, remove the report, or TapTurf hides it; then it
          is deleted from our storage. One you added but never posted is deleted after two days. The
          automatic check&rsquo;s answer stays with the record of the photo.
        </li>
        <li>
          A report of a review you sent, and what TapTurf decided, is kept so we can see how reviews are
          reported and spot misuse; it is never shown to the review&rsquo;s author.
        </li>
        <li>
          When you change your username, the old one stays reserved for you: links to it still reach your
          profile and nobody else can take it.
        </li>
        <li>Games expire after their date and are hidden; the record is kept so hosts can see their history.</li>
        <li>Sign-in and OTP logs are kept for up to 12 months, then removed.</li>
        <li>Call and WhatsApp tap counts are kept as totals; the link to your account is dropped after 90 days.</li>
        <li>The sign-up summary and your city stay with your account and are deleted with it, or sooner if you ask.</li>
        <li>
          A match in your match history stays with your account until you remove it or ask us to erase it.
        </li>
        <li>
          Records of your free tool use stay with your account and are deleted with it, or sooner if you ask. Those kept
          with a browser&rsquo;s random tag are not tied to any account.
        </li>
        <li>
          Records of your map use stay with your account and are deleted with it, or sooner if you ask. The daily
          counts of the map&rsquo;s use name nobody and are kept as totals.
        </li>
        <li>A booking request stays with your account and is deleted with it, or sooner if you ask.</li>
        <li>
          The record of each email we sent you (its kind and when, never its words) and your email switches stay
          with your account and are deleted with it, or sooner if you ask. An address that bounced or was
          marked as spam is kept only as a one-way hash, so we never email it again.
        </li>
        <li>The daily counts of visits and pages opened name nobody and are kept as totals.</li>
        <li>
          A live link stops updating after 2 hours without a new score; people with the link then see the last
          score. A live score&rsquo;s scorecard is kept, so the stats of the players tagged in it make sense, until
          you turn its link off or email us to remove it, or until your account is deleted, when the scorecards you
          started are taken offline. If your name is typed on someone else&rsquo;s scorecard, use &ldquo;Remove my
          name&rdquo; on that scorecard in the app, or email us with its link, and we take your name off it. The
          one-way hash of the network address is kept for 2 days to stop misuse.
        </li>
        <li>
          A live tournament stays until you take it down from its page; then its page says only that it was
          taken down, and the record (its names, fixtures and results) is kept unless you ask us to remove it.
          The one-way hash of the network address is kept for 2 days to stop misuse.
        </li>
        <li>
          A phone&rsquo;s push address and keys stay with your account, marked off once you turn notifications
          off there, log out there, or its push service says it has ended; we never send to it again unless you
          turn them on there again. The TapTurf app&rsquo;s push token for a phone is kept the same way. They go
          with your account, or sooner if you ask.
        </li>
        <li>Emails you send us are kept as long as needed to deal with your request.</li>
      </ul>
    ),
  },
  {
    id: "rights",
    title: "Your choices and rights",
    body: (
      <>
        <p>
          You can edit your name, your username, your profile picture and whether others can find and tag you
          from the Me tab, and leave or cancel games. For anything else,
          including removing a review or suggestion you posted, email <Email /> from the address or phone
          linked to your account and we will:
        </p>
        <ul>
          <li>send you a copy of the personal information we hold about you;</li>
          <li>correct anything that is wrong;</li>
          <li>delete your account for you, within 7 days of confirming it is yours, if you cannot do it yourself
            as described below.</li>
        </ul>
        <p id="delete-account" className="scroll-mt-24">
          <strong>Deleting your account.</strong> You can delete your account yourself on the{" "}
          <Link href="/delete-account">Delete your account</Link> page, which the Me tab links to under Profile,
          or in the TapTurf app. The page first tells you what it will do. When you ask, you are logged out,
          your profile and username are hidden so nobody can find or tag you, and the games you host that have
          not started are called off, with their players told. For 7 days nothing more happens: log in again in
          that time and you can keep your account (games already called off stay off). After 7 days we erase the
          account: your profile, username and photos, your join requests, alerts and notification settings, your
          medals, stats and match history, your reviews, your sign-in records with us, and the records of what
          you used on TapTurf. Your name comes off the games you joined.
        </p>
        <p>
          Some things stay, with nothing of you on them. A game you hosted that other people joined, asked to
          join, or were tagged or invited to stays for them: its host shows as &ldquo;Former player&rdquo;, with
          no number, picture, note or updates. A tournament or an auction you started stays up with no
          organiser named, under the name you gave it, so take it down first if you want it gone. Taps on Call
          or WhatsApp and the counts described in this policy stay as counts, with no account. A change you
          made or suggested to a turf&rsquo;s listing stays as part of the listing. If you ran a turf on
          myTapturf, your access to it ends, the turf shows as unclaimed again and the photos you added are
          taken off its page. Notices already sent to other people stay with them. We keep a note that an
          account was deleted and when, with no name, number or email on it. The record Google&rsquo;s
          Firebase keeps for a phone sign-in is removed when you ask if your log-in is recent, and by us within
          30 days otherwise; a profile photo uploaded before 30 October 2026 is removed by us within 30 days;
          copies in routine backups go as those backups expire. TapTurf&rsquo;s own team accounts are not
          deleted this way.
        </p>
        <p>
          These rights follow India&rsquo;s Digital Personal Data Protection Act, 2023 and the Information
          Technology Act, 2000. If you are unhappy with how we handled a request, you may complain to the Data
          Protection Board of India once it is operational.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        TapTurf is meant for people aged 18 and over. If you are under 18, use it only with a parent or
        guardian&rsquo;s permission, do not host games, and keep &ldquo;Let others find and tag me&rdquo; off. If we learn that we hold an account for a child
        without that permission, we will delete it.
      </p>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        All traffic to tapturf.in is encrypted. Your name, photo and username are public; your phone number
        and email are not. Personal data in our database is readable only by our own
        server code and the account it belongs to, and the logs that could identify you are closed to the
        public API. No system is perfectly secure, so if you notice a problem please tell us at <Email /> and
        we will act on it quickly.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        When we change this policy we update the date at the top. For a change that affects what we collect or
        share, we will also show a notice on the site. The current version always lives at{" "}
        <Link href="/privacy">tapturf.in/privacy</Link>.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact and grievance officer",
    body: (
      <p>
        For privacy questions, data requests or complaints, write to <Email />. This address reaches the
        person responsible for data protection at TapTurf, which is our grievance officer under Indian law.
        We acknowledge every message and aim to resolve it within 15 days.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="Short version: we collect what we need to run your account and the games you join, we don't sell it, and you can delete your account yourself at any time."
      updated={UPDATED}
      sections={SECTIONS}
      sibling={{ href: "/terms", label: "Terms of Service" }}
    />
  );
}
