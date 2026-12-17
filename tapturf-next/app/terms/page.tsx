import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/contact";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";
import { CITY_LIST_AND } from "@/lib/city";
import { AUCTIONS_A_MONTH, moreExample } from "@/lib/auction/quota";

// Booking requests (held for the site owner's OK): moves to the day the new section goes live.
// 2026-12-11: the Player auctions section (2 a month, more by email, what it may cost and why).
// 2026-12-13: deleting your account yourself (the Delete your account page and the app), erased 7 days on.
const UPDATED = "2026-12-17";
const PAGE_URL = "https://www.tapturf.in/terms";

export const metadata: Metadata = {
  // absolute: the layout template would add a second " | TapTurf".
  title: { absolute: "Terms of Service | TapTurf" },
  description:
    "The rules for using TapTurf: finding turfs and courts, contacting venues, hosting and joining games, reviews and suggestions.",
  alternates: { canonical: PAGE_URL },
  robots: ROBOTS_INDEX,
  twitter: TWITTER_CARD,
  openGraph: {
    ...OG_BASE,
    images: [DEFAULT_OG_IMAGE],
    title: "Terms of Service | TapTurf",
    description:
      "The rules for using TapTurf: finding turfs and courts, contacting venues, hosting and joining games, reviews and suggestions.",
    url: PAGE_URL,
  },
};

const Email = () => <a href={CONTACT_MAILTO}>{CONTACT_EMAIL}</a>;

const SECTIONS: LegalSection[] = [
  {
    id: "agreement",
    title: "The agreement",
    body: (
      <>
        <p>
          These terms are between you and TapTurf (&ldquo;TapTurf&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;),
          operated from Nashik, Maharashtra, India. They cover the website and app at tapturf.in and everything
          you do there. By using TapTurf you accept them. If you don&rsquo;t agree, please don&rsquo;t use the
          service.
        </p>
        <p>
          Our <Link href="/privacy">Privacy Policy</Link> explains how we handle personal information and is
          part of these terms.
        </p>
      </>
    ),
  },
  {
    id: "service",
    title: "What TapTurf is",
    body: (
      <>
        <p>
          TapTurf is a directory and a community board. We list sports turfs and courts in {CITY_LIST_AND}{" "}
          with their photos, prices, hours, facilities and reviews, and we let players host and join pickup
          games.
        </p>
        <p>
          We don&rsquo;t own or run any turf. For bookings, contact the turf directly: when you tap Call or
          WhatsApp you contact the venue, and your booking, payment, cancellation and refund are between you and
          them. Some turfs also take booking requests on TapTurf (<a href="#requests">below</a>). We don&rsquo;t
          charge players a booking fee and we don&rsquo;t take payments.
        </p>
        <p>
          <strong>Listings can be out of date.</strong> Venue information comes from the venues, from public
          sources and from players. We check what we can, but prices, hours and facilities change. Confirm with
          the venue before you travel. Where a price is marked as reported by players, it is unverified. Free
          slots on a turf page are hours its owner marked free, shown with when they last updated them; the
          venue confirms.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Your account",
    body: (
      <ul>
        <li>You need an account to host or join games, send booking requests, write reviews, suggest corrections, and turn on or keep following a live score link. Browsing is open to everyone.</li>
        <li>Sign in with your own mobile number or Google account, and keep the name on your profile real enough that other players can recognise you.</li>
        <li>
          You can pick a username: 3 to 20 letters, digits or underscores, starting with a letter, and not one
          that pretends to be TapTurf or someone else. You can change it up to 3 times in 30 days, and turn off
          &ldquo;Let others find and tag me&rdquo; at any time. We may remove a username that breaks these terms.
        </li>
        <li>You must be 18 or older, or have a parent or guardian&rsquo;s permission. Under-18s may not host games and should keep &ldquo;Let others find and tag me&rdquo; off.</li>
        <li>You are responsible for what happens under your account. Tell us at <Email /> if you think someone else is using it.</li>
        <li>
          You can stop using TapTurf at any time and delete your account yourself on the{" "}
          <Link href="/delete-account">Delete your account</Link> page or in the app. It is erased 7 days after
          you ask; our <Link href="/privacy#delete-account">privacy policy</Link> says what goes and what stays.
        </li>
      </ul>
    ),
  },
  {
    id: "games",
    title: "Hosting and joining games",
    body: (
      <>
        <p>
          Games on TapTurf are organised by players, for players. We provide the notice board; we don&rsquo;t
          organise, supervise or vouch for any game or any person in it.
        </p>
        <p>
          <strong>If you host.</strong> Post accurate details (venue, date, time, player count, cost per
          player). Book the venue yourself and tell players promptly if anything changes. Your name, photo and
          phone number are shown to signed-in players so they can reach you. Collect any shared cost fairly
          and directly; TapTurf is not involved in that money.
        </p>
        <p>
          <strong>If you join.</strong> Turn up if your request is accepted, or withdraw in time so someone else
          can take the spot. Pay the host your share as agreed.
        </p>
        <p>
          <strong>Safety.</strong> You take part in sport at your own risk. Check the venue and the
          playing surface, bring what you need, and look after your belongings. TapTurf isn&rsquo;t
          responsible for injuries, losses or disputes arising from a game, a booking or a meeting arranged
          through the site.
        </p>
      </>
    ),
  },
  {
    id: "requests",
    title: "Booking requests",
    body: (
      <>
        <p>
          <strong>What a request is.</strong> On a turf that takes requests you can ask for 1 to 3 of the hours its
          owner marked free, in the next 7 days. TapTurf passes your request to the turf; it is not a booking until
          the turf confirms it, and the turf may decline it. A request with no answer by its start time expires.
        </p>
        <p>
          <strong>What the turf sees.</strong> Your name, the phone number on your account and your note go to
          that turf&rsquo;s owner and managers on myTapturf. You need a phone number confirmed with a one-time code
          to send one.
        </p>
        <p>
          <strong>Paying.</strong> You pay the turf at the turf, at its price. Nothing is paid on TapTurf, and
          TapTurf charges no fee.
        </p>
        <p>
          <strong>Cancelling.</strong> You can cancel a waiting request, or a confirmed booking, on your Me tab
          before it starts; if it was confirmed, the turf is told and those hours go back to Free. The turf can
          cancel a booking it confirmed, and you are told. Any other
          cancellation terms, refunds or charges are between you and the turf.
        </p>
        <p>
          <strong>Limits.</strong> Up to 3 requests waiting at a time, one waiting per turf per day, and up to 10
          sent a day. Send only requests you mean to keep, and cancel in time if your plans change.
        </p>
        <p>
          <strong>If something goes wrong.</strong> The booking, the ground and any dispute about them are between
          you and the turf. TapTurf passes the request on and shows the answer; it can&rsquo;t promise that a turf
          will confirm a request, keep a booking or be open.
        </p>
        <p>
          <strong>If you run a turf.</strong> Requests are off until you turn on &lsquo;Take booking requests on
          TapTurf&rsquo; on myTapturf. Answer each with Confirm or Decline; confirming marks those hours Booked and
          declines other requests for them. Use a player&rsquo;s name and number only for that booking.
        </p>
      </>
    ),
  },
  {
    id: "auctions",
    title: "Player auctions",
    body: (
      <>
        <p>
          <strong>What it is.</strong> A tool for running a player auction for your own tournament. The purses
          are play money for the auction. Nothing is paid on TapTurf through an auction, and what your teams and
          players agree between themselves is theirs.
        </p>
        <p>
          <strong>How many you can start.</strong> Every account can start {AUCTIONS_A_MONTH} auctions in a
          calendar month (India time), free. One you took down still counts. The limit is there to prevent
          misuse and spam.
        </p>
        <p>
          <strong>If you need more.</strong> Email <Email /> and tell us how many you need and what they are
          for. We may ask a reasonable amount for extra auctions, for example {moreExample()}. The amount, and
          how it is paid, is agreed with you by email first; no payment is taken on the TapTurf site. We can
          say no to a request, and we can take down auctions that are used to spam or mislead people.
        </p>
      </>
    ),
  },
  {
    id: "content",
    title: "Reviews, suggestions and other content",
    body: (
      <>
        <p>
          You own what you post. By posting a review, correction, note, photo or live score you give us
          permission to show it on TapTurf, to edit it for length or clarity, and to keep showing it after you
          leave, with your name attached. A live score (from the Live Cricket Scorer or the Live Scoreboard) is
          different: it stops updating after 2 hours without a new score, and it is shown only to people who
          have its link. Its scorecard is kept, so the stats of the players in it make sense, until you turn
          the link off. The scorer of a match and the organiser of a tournament or an auction can delete it
          after typing Delete to confirm: it is deleted at once and cannot be undone, the stats of the players
          in a deleted match go with it, and a deleted tournament takes its matches with it. Email us if you
          want something removed.
        </p>
        <p>Keep it honest and fair:</p>
        <ul>
          <li>Review only places you have actually visited and games you actually played.</li>
          <li>No abuse, threats, hate speech, harassment or sexual content.</li>
          <li>No spam, advertising, fake reviews, or reviews of your own venue or a competitor&rsquo;s.</li>
          <li>Don&rsquo;t post other people&rsquo;s phone numbers or personal details.</li>
          <li>Don&rsquo;t post anything you don&rsquo;t have the right to share.</li>
        </ul>
        <p>
          <strong>Zero tolerance.</strong> TapTurf has no tolerance for objectionable content or abusive users,
          on the website and in the app: in reviews, games and their notes, join requests, profiles, photos,
          live scores, tournaments, auctions and anything else you post. You can report a player or their
          content from their profile, a join request or a game page, and block them so neither of you can
          reach the other. We look at every report within 24 hours and remove content that breaks these rules,
          and we suspend or close the accounts of the people who posted it. TapTurf also checks what you type for
          others to read (games, updates, notes, names, scorecards, tournaments, auctions, reviews) for abusive words,
          and does not post it until they are taken out.
        </p>
        <p>
          Some venue pages show reviews that were posted publicly on Google Maps, clearly marked as such. They
          belong to their authors and to Google, and are shown with attribution and a link to the source.
        </p>
      </>
    ),
  },
  {
    id: "owners",
    title: "For venue owners",
    body: (
      <>
        <p>
          If you own or manage a listed venue, you can ask us to correct your listing, add photos or prices, or
          remove it, by emailing <Email /> from an address or number we can verify. Listing on TapTurf is free.
          We may show player-reported prices and reviews alongside your own details, with a label saying where
          they came from.
        </p>
        <p id="owner-photos" className="scroll-mt-24">
          <strong>Photos you add to your turf.</strong> When you add photos to a turf you run on myTapturf or in
          the TapTurf app, you confirm that you took them or have the right to share them, and that anyone
          recognisable in them has agreed to be shown. You keep ownership of your photos. You give TapTurf a free,
          non-exclusive, worldwide licence to store them, resize them and show them on your turf&rsquo;s page and
          in TapTurf&rsquo;s lists, maps and search, on the website and in the app, and in links people share to
          your turf, for as long as they are on your page. You can remove a photo on myTapturf at any time, and
          it comes off TapTurf. If your claim ends, we may stop showing the photos you added.
        </p>
      </>
    ),
  },
  {
    id: "acceptable",
    title: "Acceptable use",
    body: (
      <ul>
        <li>Don&rsquo;t scrape, copy or republish our listings in bulk. Linking to a page is always fine.</li>
        <li>Don&rsquo;t try to get around sign-in, rate limits or other protections, or probe the service for weaknesses without telling us first.</li>
        <li>Don&rsquo;t use TapTurf to send unsolicited messages to venues or players.</li>
        <li>Only tag people on a live score who actually played in that match.</li>
        <li>Don&rsquo;t impersonate a venue, a host, another player or TapTurf.</li>
      </ul>
    ),
  },
  {
    id: "ip",
    title: "Our content",
    body: (
      <p>
        The TapTurf name, logo, design and the text we write are ours. Venue photos belong to the venues or
        their photographers. You may share links and short quotes with credit; anything more needs our written
        permission.
      </p>
    ),
  },
  {
    id: "liability",
    title: "What we do not promise",
    body: (
      <>
        <p>
          TapTurf is provided as it is and as available, free of charge. We work to keep it accurate and
          online but we can&rsquo;t guarantee that it always will be, or that any listing, price, review or
          game is accurate or will go ahead.
        </p>
        <p>
          To the extent the law allows, TapTurf and the people who run it aren&rsquo;t liable for any loss,
          injury or damage arising from a venue, a booking, a game, another user, or from using or being unable
          to use the site. Nothing here limits liability that cannot be limited under Indian law.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes and ending",
    body: (
      <p>
        We may change the service or these terms. For important changes we will show a notice on the site, and
        the date at the top always shows the current version. If you keep using TapTurf after a change, you
        accept the new terms. We can suspend or end access for anyone who breaks these terms.
      </p>
    ),
  },
  {
    id: "law",
    title: "Law and disputes",
    body: (
      <p>
        These terms are governed by the laws of India. Any dispute goes to the courts of Nashik, Maharashtra.
        Before that, please write to us: most problems can be sorted out with an email to <Email />.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="Short version: we list turfs and games, you deal directly with venues and other players, be honest in what you post, and play at your own risk."
      updated={UPDATED}
      sections={SECTIONS}
      sibling={{ href: "/privacy", label: "Privacy Policy" }}
    />
  );
}
