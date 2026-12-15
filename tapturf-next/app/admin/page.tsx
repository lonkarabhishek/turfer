import type { Metadata } from "next";
import Link from "next/link";
import { adminAccess } from "@/lib/admin/auth";
import { AdminGate } from "@/components/admin/AdminGate";
import { AdminSection } from "@/components/admin/AdminSection";
import {
  ActivitySection,
  BookingsSection,
  BreakdownsSection,
  ContactsSection,
  DailyGamesSection,
  GamesListSection,
  HeadlineSection,
  LoginsSection,
  ReviewsSection,
  SignupWindowsSection,
  SignupsSection,
  ToolsSection,
  TopHostsSection,
  TournamentsSection,
  activitySummary,
  bookingsSummary,
  breakdownsSummary,
  claimsSummary,
  contactsSummary,
  dailyGamesSummary,
  gamesListSummary,
  headlineSummary,
  linkRefusalsSummary,
  loginsSummary,
  reviewsSummary,
  signupWindowsSummary,
  signupsSummary,
  toolsSummary,
  topHostsSummary,
  tournamentsSummary,
} from "@/components/admin/HomeSections";
import { AtAGlance } from "@/components/admin/Glance";
import { Fold } from "@/components/admin/Fold";
import { CoverPhotoTool } from "@/components/admin/CoverPhotoTool";
import { ListingCheckTool, ReviewSummaryTool } from "@/components/admin/AiTools";
import { LinkRefusals } from "@/components/admin/LinkRefusals";
import { OwnerClaims } from "@/components/admin/OwnerClaims";
import { OwnerPhotos } from "@/components/admin/OwnerPhotos";
import { ReviewFlags } from "@/components/admin/ReviewFlags";
import { EmailsCard } from "@/components/admin/EmailsCard";
import { OwnerOutreach } from "@/components/admin/OwnerOutreach";
import { OutcomeTotals } from "@/components/admin/OutcomeTotals";
import { AccountClosures } from "@/components/admin/AccountClosures";
import { ListingRequests } from "@/components/admin/ListingRequests";
import { UserReports } from "@/components/admin/UserReports";
import { REPORTS_COPY, REPORTS_FOLD_ID, REPORTS_FOLD_LINE, REPORTS_FOLD_TITLE } from "@/lib/admin/userReports";
import { LISTING_ADMIN_COPY, LISTING_FOLD_ID, LISTING_FOLD_LINE, LISTING_FOLD_TITLE } from "@/lib/admin/listingRequests";
import { CORPORATE_ADMIN_COPY, CORPORATE_FOLD_ID, CORPORATE_FOLD_LINE, CORPORATE_FOLD_TITLE } from "@/lib/admin/corporateRequests";
import { CorporateRequests } from "@/components/admin/CorporateRequests";
import { GrowthNumbers } from "@/components/admin/GrowthNumbers";
import { AppWaitlist } from "@/components/admin/AppWaitlist";
import { ReadyPlayers } from "@/components/admin/ReadyPlayers";
import { READY_ADMIN_COPY, READY_FOLD_ID, READY_FOLD_LINE, READY_FOLD_TITLE } from "@/lib/admin/readyPlayers";
import { APP_ADMIN_COPY, APP_FOLD_ID, APP_FOLD_LINE, APP_FOLD_TITLE } from "@/lib/appWaitlist/admin";
import { AuctionNumbers } from "@/components/admin/AuctionNumbers";
import { AUCTIONS_ID, AUCTIONS_INTRO, AUCTIONS_LINE, AUCTIONS_TITLE } from "@/lib/admin/auctions";
import { GROWTH_ID, GROWTH_INTRO, GROWTH_LINE, GROWTH_TITLE } from "@/lib/admin/growth";
import { MapSection, mapSummary } from "@/components/admin/MapUsage";
import { TrafficSection, trafficSummary } from "@/components/admin/Traffic";

// Never cache. Always fresh numbers for the owner.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Admin · TapTurf",
  robots: { index: false, follow: false, nocache: true },
};

/**
 * The owner's dashboard, laid out for a phone first: the numbers at a
 * glance, then the people who signed up and what each did, then every
 * other section folded to one summary row (components/admin/Fold.tsx),
 * those waiting for the owner first and open. The page itself only checks
 * it's the owner; every section reads its own numbers and streams in when
 * they arrive (components/admin/HomeSections.tsx). A read that fails or is
 * slow shows "-" and a retry in its own section, and the rest of the page
 * loads as usual: on 27 Oct one timed-out read threw the whole page away.
 */
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ person?: string | string[]; people?: string | string[] }> }) {
  // Owner-only guard. Non-admins end on a "Page not found" screen;
  // AdminGate first lets a phone-OTP owner hand over their Firebase token.
  // Also the render's one session refresh (lib/admin/auth.ts).
  const access = await adminAccess();
  if (!access.allowed) return <AdminGate ended={access.ended} next="/admin" />;
  const sp = await searchParams;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 md:py-12">
      {/* Header: the buttons share the first line with "Owner only", so the numbers start higher on a phone. */}
      <div className="mb-4 md:mb-8">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-accent-600">Owner only</p>
          <div className="flex items-center gap-2">
            <Link href="/admin" className="inline-flex h-10 items-center rounded-full bg-primary-900 text-white text-[13px] font-bold px-3.5 sm:px-4 hover:bg-primary-800">
              Refresh
            </Link>
            <Link href="/" className="inline-flex h-10 items-center rounded-full border border-primary-200 text-primary-800 text-[13px] font-bold px-3.5 sm:px-4 hover:bg-primary-50">
              Back to site
            </Link>
          </div>
        </div>
        <h1 className="mt-1 md:mt-2 font-display tracking-tight text-primary-900 text-3xl md:text-5xl leading-none">TapTurf Admin</h1>
        <p className="text-primary-500 text-[12px] md:text-sm mt-1.5 md:mt-2">
          Real numbers, refreshed on every load. Traffic is TapTurf&rsquo;s own count of every visit;{" "}
          <a href="https://analytics.google.com" target="_blank" rel="noopener noreferrer" className="text-accent-600 underline hover:text-accent-700">
            Google Analytics
          </a>{" "}
          sees only people who accept cookies.
        </p>
      </div>

      {/* Sign-ups today, this week and this month; turfs claimed; what waits for the owner; traffic and the map. */}
      <AtAGlance />

      {/* Visits and page views, what people open and where they come from: TapTurf's own counts, from 4 Nov 2026 (20261104_traffic.sql). */}
      <AdminSection id="traffic" title="Traffic" height={140} summary={trafficSummary}>
        <TrafficSection />
      </AdminSection>

      {/* People, contacts and bookings (20261130_growth_numbers.sql): unique turf contacts, repeat users, the bookings TapTurf can see and an estimate of their value; people are accounts, never visits (read in the browser, once opened). */}
      <Fold id={GROWTH_ID} title={GROWTH_TITLE} line={GROWTH_LINE}>
        <p className="text-[13px] text-primary-500 mb-3">{GROWTH_INTRO}</p>
        <GrowthNumbers />
      </Fold>

      {/* Auctions (20261221_admin_auctions.sql): how many were started and where they stand, their players, bids and page views, and each auction one by one (read in the browser, once opened). */}
      <Fold id={AUCTIONS_ID} title={AUCTIONS_TITLE} line={AUCTIONS_LINE}>
        <p className="text-[13px] text-primary-500 mb-3">{AUCTIONS_INTRO}</p>
        <AuctionNumbers />
      </Fold>

      {/* The people who signed up and what each did, open: the chart above the list folds away (SignupsTrend). */}
      <AdminSection id="signups" title="Users and what they did" height={420} summary={signupsSummary} open>
        <SignupsSection person={sp.person} people={sp.people} />
      </AdminSection>

      {/* Waiting for the owner first; each opens by itself when something waits. */}
      {/* myTapturf claims (read in the browser, after the page); /admin/claimed links here (#owner-claims) for the actions. */}
      <AdminSection id="owner-claims" title="myTapturf owners" summary={claimsSummary}>
        <p className="text-[13px] text-primary-500 mb-3">Owners whose number is on the listing get in at once; approve the rest here.</p>
        <OwnerClaims />
      </AdminSection>

      {/* Reported players (20270112_user_blocks.sql): reports from the app, so they are acted on within 24 hours (the terms say so). One small read in the browser, so the fold says how many are new. */}
      <Fold id={REPORTS_FOLD_ID} title={REPORTS_FOLD_TITLE} line={REPORTS_FOLD_LINE}>
        <p className="text-[13px] text-primary-500 mb-3">{REPORTS_COPY.intro}</p>
        <UserReports />
      </Fold>

      {/* Turfs sent in (20261208_listing_requests.sql): what people sent from Ask TapTurf's owner answer, to check and add by hand (one small read in the browser, so the fold says how many wait). */}
      <Fold id={LISTING_FOLD_ID} title={LISTING_FOLD_TITLE} line={LISTING_FOLD_LINE}>
        <p className="text-[13px] text-primary-500 mb-3">{LISTING_ADMIN_COPY.intro}</p>
        <ListingRequests />
      </Fold>

      {/* Corporate requests (20270101_corporate_requests.sql): offices asking for a turf from /corporate-turf-booking, to find one by hand and reply by email (one small read in the browser, so the fold says how many wait). */}
      <Fold id={CORPORATE_FOLD_ID} title={CORPORATE_FOLD_TITLE} line={CORPORATE_FOLD_LINE}>
        <p className="text-[13px] text-primary-500 mb-3">{CORPORATE_ADMIN_COPY.intro}</p>
        <CorporateRequests />
      </Fold>

      {/* App waitlist (20270108_app_waitlist.sql): who joined at /app, where they came from, the launch emails (sent only from here, on a press) and the announcement's switch (one small read in the browser, so the fold says how many are on the list). */}
      <Fold id={APP_FOLD_ID} title={APP_FOLD_TITLE} line={APP_FOLD_LINE}>
        <p className="text-[13px] text-primary-500 mb-3">{APP_ADMIN_COPY.intro}</p>
        <AppWaitlist />
      </Fold>

      {/* Ready to play (20270109_admin_ready_players.sql): who tapped "I'm ready to play" on the Games page, the ready ones first (one small read in the browser, so the fold says how many are ready now). Read only. */}
      <Fold id={READY_FOLD_ID} title={READY_FOLD_TITLE} line={READY_FOLD_LINE}>
        <p className="text-[13px] text-primary-500 mb-3">{READY_ADMIN_COPY.intro}</p>
        <ReadyPlayers />
      </Fold>

      {/* Owner outreach (20261113_owner_outreach.sql): a city's turfs by Call and WhatsApp taps, to phone or WhatsApp each owner with their free report (read in the browser, once opened). */}
      <Fold id="owner-outreach" title="Owner outreach" line="Turfs by Call and WhatsApp taps: call the owner, send their free report">
        <p className="text-[13px] text-primary-500 mb-3">
          Call or WhatsApp a turf&rsquo;s owner with the free report of what TapTurf did for their page, and note it here so nobody is contacted twice.
        </p>
        <OwnerOutreach />
      </Fold>

      {/* "Did you get a slot?" (20261127_contact_outcome_totals.sql): what players answered after a Call or WhatsApp tap, all turfs, with every answer one by one (read in the browser, once opened). */}
      <Fold id="slot-answers" title="Did you get a slot?" line="What players answered after a Call or WhatsApp tap: all turfs, 7 days, 30 days, all time">
        <p className="text-[13px] text-primary-500 mb-3">
          After a Call or WhatsApp tap, a player who comes back to TapTurf is asked once whether they got a slot. These are the answers for every turf. Nothing here says who answered.
        </p>
        <OutcomeTotals />
      </Fold>

      {/* People who asked for their own account to be deleted (20270111_account_close.sql): waiting, erased, and what is left to finish by hand. */}
      <Fold id="account-closures" title="Accounts being deleted" line="People who deleted their own account: waiting 7 days, erased, and anything left to do by hand">
        <p className="text-[13px] text-primary-500 mb-3">
          Someone who deletes their account on the website or in the app waits 7 days, then the database erases it by itself. Nothing here needs doing unless a row says so.
        </p>
        <AccountClosures />
      </Fold>

      {/* myTapturf owner photos (read in the browser: the panel fills in the line and how many are kept off). */}
      <Fold id="owner-photos" title="Owner photos" line="Photos owners add on myTapturf, checked automatically">
        <p className="text-[13px] text-primary-500 mb-3">
          Photos owners add go live at once and are checked automatically; anything that isn&rsquo;t the venue is kept off the page until you put it back.
        </p>
        <OwnerPhotos />
      </Fold>

      {/* Players' reports of reviews (read in the browser: the list fills in the line and how many wait, and opens it). */}
      <Fold id="review-reports" title="Reported reviews" line="Reviews players reported from the turf page">
        <p className="text-[13px] text-primary-500 mb-3">
          A reported review stays up until you decide. Hide takes it off the page, its photos too; Keep leaves it. Its author is never told who reported it.
        </p>
        <ReviewFlags />
      </Fold>

      {/* Emails (20261110_email.sql): who gets them (off, the site owner only, everyone), the counts, and a test of each (read in the browser). */}
      <Fold id="emails" title="Emails" line="Who gets TapTurf's emails, how many went, a test of each">
        <EmailsCard />
      </Fold>

      {/* Signup windows, the tick, Ask and the suggestions queue (requests + notifications are in the reviews snapshot to keep the layout de-duped). */}
      <AdminSection id="signup-windows" title="Sign-ups, ticks, Ask and suggestions" height={280} summary={signupWindowsSummary}>
        <SignupWindowsSection />
      </AdminSection>

      {/* Reviews + notifications snapshot, with the owners' removal requests waiting. */}
      <AdminSection id="reviews" title="Reviews & notifications" height={160} summary={reviewsSummary}>
        <ReviewsSection />
      </AdminSection>

      {/* What couldn't be added to an account, for the owner to follow up by hand (no row at all when there is none). */}
      <AdminSection id="link-refusals" title="What couldn't be added" height={0} summary={linkRefusalsSummary}>
        <LinkRefusals />
      </AdminSection>

      {/* Turf contact taps: how many players reached out to turfs. */}
      <AdminSection id="contacts" title="Turf contacts" height={320} summary={contactsSummary}>
        <ContactsSection />
      </AdminSection>

      {/* Top-line tiles */}
      <AdminSection id="headline" title="People, games and turfs" height={140} summary={headlineSummary}>
        <HeadlineSection />
      </AdminSection>

      {/* Sign-ins */}
      <AdminSection id="sign-ins" title="Sign-ins" height={140} summary={loginsSummary}>
        <LoginsSection />
      </AdminSection>

      {/* The free tools: live scoreboard links, and uses counted since 26 Oct 2026 (lib/tools/usage.ts). */}
      <AdminSection id="tools" title="Tools" height={140} summary={toolsSummary}>
        <ToolsSection />
      </AdminSection>

      {/* Live tournaments (/tournament/<code>): how many, matches being scored live now, views; the list is /admin/tournaments. */}
      <AdminSection id="tournaments" title="Tournaments" height={140} summary={tournamentsSummary}>
        <TournamentsSection />
      </AdminSection>

      {/* How many people use the map (/map), signed-in ones by name; counted from 2 Nov 2026 (20261102_map_views.sql). */}
      <AdminSection id="map" title="Map" height={140} summary={mapSummary}>
        <MapSection />
      </AdminSection>

      {/* AI tools (each reads its progress in the browser, once the page is idle). */}
      <Fold id="ai-tools" title="AI tools" line="Cover photos by Claude, what players say, listing checker">
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CoverPhotoTool />
          <ReviewSummaryTool />
          <ListingCheckTool />
        </section>
      </Fold>

      {/* Charts */}
      <AdminSection id="games-created" title="Games created" height={220} summary={dailyGamesSummary}>
        <DailyGamesSection />
      </AdminSection>

      {/* Activity tiles */}
      <AdminSection id="activity" title="Activity" height={140} summary={activitySummary}>
        <ActivitySection />
      </AdminSection>

      {/* Bookings + monetisation: zeroes today, they come alive as bookings and reviews start flowing. */}
      <AdminSection id="bookings" title="Bookings & revenue" height={160} summary={bookingsSummary}>
        <BookingsSection />
      </AdminSection>

      {/* Games: upcoming / live first, then the latest past games. */}
      <AdminSection id="games" title="Games" height={320} summary={gamesListSummary}>
        <GamesListSection />
      </AdminSection>

      <AdminSection id="breakdowns" title="Breakdowns" height={240} summary={breakdownsSummary}>
        <BreakdownsSection />
      </AdminSection>

      {/* Top hosts (the people who signed up are in the Sign-ups section) */}
      <AdminSection id="top-hosts" title="Top hosts" height={200} summary={topHostsSummary}>
        <TopHostsSection />
      </AdminSection>

      <footer className="text-xs text-primary-400 text-center mt-10 pb-8 space-y-1">
        <p>Owner-only view. Not indexed. Not linked from anywhere.</p>
      </footer>
    </div>
  );
}
