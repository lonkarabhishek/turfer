"use client";

import { useCallback, useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Gamepad2, Bell, User, LogOut, Inbox, Loader2, Camera, MapPin, Store, ChevronRight, AtSign, Award, Trophy } from "lucide-react";
import { useAuth, type SignedInWith } from "@/components/auth/AuthProvider";
import { UserAvatar } from "@/components/account/UserAvatar";
import { NameWithTick } from "@/components/account/VerifiedTick";
import { PhotoSheet } from "@/components/account/PhotoSheet";
import { AssignedUsernameCard } from "@/components/account/AssignedUsernameCard";
import { askUsernameEdit, useAssignedUsername } from "@/components/account/useAssignedUsername";
import { ASSIGNED_WORDS } from "@/lib/account/assigned";
import { useCityChoice } from "@/components/city/useCityChoice";
import { labelFor, openCityPicker } from "@/lib/city";
import { MyGames, type GamesView } from "./MyGames";
import { MyRequests } from "./MyRequests";
import { MyBookingRequests } from "./MyBookingRequests";
import { NotificationsList } from "./NotificationsList";
import { ProfileSection } from "./ProfileSection";
import { NotificationsPrompt } from "./NotificationsPrompt";
import { PushSwitch } from "@/components/push/PushSwitch";
import { useMeData } from "./useMeData";
import { MyImport } from "@/components/profile/MyImport";
import { MyStats, MyStatsHow } from "@/components/profile/MyStats";
import { StatsGlance } from "@/components/profile/StatsGlance";
import { MedalArt } from "@/components/profile/MedalArt";
import { PassportTab } from "@/components/profile/PassportTab";
import { StreakLine } from "@/components/profile/StreakNudge";
import { StreakButton, useDismiss } from "@/components/profile/StreakChip";
import { usePlayed } from "@/components/profile/usePlayed";
import { crownLabel, crownMedals } from "@/lib/profile/crown";
import { streakShown } from "@/lib/profile/streak";
import { ME_TABS, WIDE_ONLY, badgeText, countWord, meTab, meTabHref, type MeTabKey } from "@/lib/dashboard/tabs";
import { MyMatches } from "./MyMatches";
import { useMatches } from "./useMatches";
import { useMeHome } from "@/components/me/useMeHome";
import type { AppUser } from "@/types/user";

// The tabs, their order and their ?tab= keys are lib/dashboard/tabs.ts; the Passport is a pill on a wide screen
// only (on a phone the card's "Your passport" opens it, so the five tiles keep one row).
const ICONS: Record<MeTabKey, typeof Gamepad2> = { games: Gamepad2, requests: Inbox, matches: Trophy, notifications: Bell, profile: User, passport: Award };
const TABS = ME_TABS.map((t) => ({ ...t, icon: ICONS[t.key] }));

type TabKey = MeTabKey;

/**
 * The Me tab (/dashboard), made plain on 10 Dec 2026 (the site owner: "Me
 * section should super simple and sleek ... Make it ultra simple to see
 * stats"). One card says who you are and how you are doing: your picture
 * beside your name, username (with your weekly streak) and city; your best
 * medals in one row; then your numbers at a glance
 * (components/profile/StatsGlance.tsx, the card the signed-in home shows
 * too): what you did on TapTurf, opening the Passport, and your cricket,
 * opening the full stats. Under it your games, the requests you sent,
 * your matches from the free tools, alerts, profile settings and the
 * passport, each with its count. ?tab= picks the section, as before. Two
 * columns on a wide screen: the card stays put while the section scrolls.
 * Hosted, Joined and how many are coming up are said once, on the Games
 * section's own pills and badge, not on the card as well.
 */
export function DashboardClient() {
  const { user, loading, login, logout, signedInWith } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // The tab is in the address, so a reload, a Back from Google and every return to the profile land on it.
  const asked = searchParams?.get("tab") ?? null;
  const initialTab: TabKey = meTab(asked) ?? "games";
  const [tab, setTab] = useState<TabKey>(initialTab);
  // A link to another tab while the dashboard is open (the phone ask, the header's Alerts) changes
  // only the address: Next keeps this page mounted, so the tab follows the address here.
  const [tabAsked, setTabAsked] = useState(asked);
  if (asked !== tabAsked) {
    setTabAsked(asked);
    const k = meTab(asked);
    if (k) setTab(k);
  }
  // hash: a part of that section to land on ("#medals"); the section scrolls to it once it is drawn.
  const pick = (key: TabKey, hash = "") => {
    setTab(key);
    router.replace(`${meTabHref(key)}${hash}`, { scroll: false });
  };
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!loading && !user && !redirectedRef.current) {
      redirectedRef.current = true;
      login();
      router.push("/games");
    }
  }, [loading, user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading || !user) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <Loader2 className="w-6 h-6 text-accent-500 animate-spin mx-auto mb-3" />
        <p className="text-sm text-primary-500">Loading your dashboard…</p>
      </div>
    );
  }

  return <Me user={user} signedInWith={signedInWith} tab={tab} pick={pick} onLogout={logout} />;
}

function Me({
  user,
  signedInWith,
  tab,
  pick,
  onLogout,
}: {
  user: AppUser;
  signedInWith: SignedInWith | null;
  tab: TabKey;
  pick: (k: TabKey, hash?: string) => void;
  onLogout: () => Promise<void>;
}) {
  const data = useMeData(user.id, signedInWith);
  // Their matches from the free tools: read here, not in the tab, so the tab's badge knows what is live.
  const matches = useMatches(user.id, tab === "matches");
  // Their auctions (as organiser, or as a player on the list) from GET /api/me/home, the read the signed-in home shares.
  const meHome = useMeHome();
  const auctions = useMemo(() => meHome?.home?.auctions ?? [], [meHome]);
  // The played summary (GET /api/me/played, shared with the passport's own read): medals, streak, Turfers.
  const played = usePlayed();
  const crown = useMemo(() => crownMedals(played?.medals ?? []), [played]);
  const streakWeeks = streakShown(played?.streak.current);
  const [streakOpen, setStreakOpen] = useState(false);
  const streakBox = useRef<HTMLDivElement>(null);
  const closeStreak = useCallback(() => setStreakOpen(false), []);
  useDismiss(streakBox, streakOpen, closeStreak);
  // All of their games first (hosted and joined together, each once); their own pick wins.
  const [view, setView] = useState<GamesView>("all");
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoNote, setPhotoNote] = useState("");
  const city = useCityChoice();
  // The username TapTurf gave them, until they keep it or pick another: shown to them only, never a link.
  const given = useAssignedUsername();
  // part: a section of the passport to land on ("medals", "played-with", "streak"). Open already: scroll there now;
  // else the passport scrolls to the address's hash once it is drawn (PassportTab).
  const openPassport = (part?: string) => {
    pick("passport", part ? `#${part}` : "");
    requestAnimationFrame(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const at = part ? document.getElementById(part) : null;
      if (at) return at.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
      // On a phone the section starts under the card: bring it up.
      const el = document.getElementById("me-panel");
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    });
  };

  // The Matches tab at the stats: MyStats scrolls to itself once it is drawn there (the address carries #stats).
  const openStats = () => {
    pick("matches", "#stats");
    requestAnimationFrame(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById("stats")?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    });
  };

  useEffect(() => {
    if (!photoNote) return;
    const t = setTimeout(() => setPhotoNote(""), 3500);
    return () => clearTimeout(t);
  }, [photoNote]);

  const logout = async () => {
    await onLogout();
    window.location.href = "/";
  };

  // Turf requests change on the turf's side (confirmed, declined): read them again each time the Requests tab
  // is shown (a tab tap, or an alert's link to ?tab=requests while this page stays mounted) and when the
  // phone comes back to it, so no row offers a cancel of a state that has passed. The first read is useMeData's.
  const { reloadBookings } = data;
  const lastTab = useRef(tab);
  useEffect(() => {
    const was = lastTab.current;
    lastTab.current = tab;
    if (tab !== "requests") return;
    if (was !== "requests") void reloadBookings();
    const onVisible = () => {
      if (document.visibilityState === "visible") void reloadBookings();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [tab, reloadBookings]);

  // Players waiting for an answer, per hosted game (the Games tab's rows say so).
  const waiting = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of data.incoming) m.set(r.game_id, (m.get(r.game_id) ?? 0) + 1);
    return m;
  }, [data.incoming]);

  // The Requests tab waits for the players waiting on them too, so its list and count never jump.
  const requestsLoading = data.loading || data.extraLoading || data.bookingsLoading;
  const counts: Record<TabKey, number | null> = {
    games: data.loading ? null : data.upcoming,
    requests: requestsLoading ? null : data.pending,
    // Only what is live right now (a link taking updates, a match being scored on this phone), never a total.
    matches: matches.live + auctions.filter((x) => x.status === "live").length,
    notifications: data.unread,
    profile: null,
    passport: null,
  };

  const logoutButton = (className: string) => (
    <button
      type="button"
      onClick={() => void logout()}
      className={`items-center justify-center gap-2 w-full min-h-[48px] rounded-full border border-primary-200 bg-white text-[14px] font-semibold text-primary-700 hover:border-hot-500/50 hover:text-hot-600 transition-colors focus-neon ${className}`}
    >
      <LogOut className="w-4 h-4" aria-hidden />
      Log out
    </button>
  );

  // For people who run a turf; it arrives after the rest (a read of its own).
  const turfsLink = (className: string) =>
    !!data.turfs && (
      <Link
        href="/my"
        className={`items-center gap-3 rounded-2xl border border-primary-200 bg-white px-4 py-3.5 hover:border-accent-500 transition-colors focus-neon ${className}`}
      >
        <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl bg-accent-50 border border-accent-500/30">
          <Store className="w-5 h-5 text-accent-600" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-primary-900">Your turfs</span>
          <span className="block text-[13px] text-primary-500">
            {data.turfs} {data.turfs === 1 ? "turf" : "turfs"} on myTapturf
          </span>
        </span>
        <ChevronRight className="w-5 h-5 text-primary-400" aria-hidden />
      </Link>
    );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-8">
      <div className="lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-8 lg:items-start">
        {/* ─── You ─────────────────────────────────────────────── */}
        <aside className="lg:sticky lg:top-24 space-y-3">
          <section aria-labelledby="me-name" data-me-card className="overflow-hidden rounded-3xl border border-primary-200 bg-white shadow-soft">
            <div className="p-4 sm:p-5">
              {/* Who: the photo beside the name, the username with the streak, and the city. */}
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setPhotoOpen(true)}
                  aria-label={user.profile_image_url ? "Change your profile photo" : "Add a profile photo"}
                  className="relative shrink-0 rounded-full focus-neon"
                >
                  <UserAvatar src={user.profile_image_url} name={user.name} size={72} eager className="ring-1 ring-primary-200" />
                  <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full bg-primary-900 text-white ring-2 ring-white" aria-hidden>
                    <Camera className="h-3.5 w-3.5" />
                  </span>
                </button>
                <div ref={streakBox} className="min-w-0 flex-1">
                  <h1 id="me-name" className="font-display text-[22px] leading-tight text-primary-900 break-words">
                    <NameWithTick name={user.name || "You"} ticked={user.verified === true} />
                  </h1>
                  {/* Each link a 44 px tap. The username and the streak beside it stay on one line: a long username is cut, the streak never leaves. */}
                  <div className="-mb-2 flex flex-wrap items-center gap-x-3 text-[14px] text-primary-500">
                    <span className="inline-flex max-w-full min-w-0 items-center gap-x-1">
                      {user.username ? (
                        user.taggable !== false ? (
                          <Link href={`/u/${user.username}`} className="inline-flex min-w-0 items-center min-h-[44px] font-medium text-primary-600 hover:text-primary-900 underline-offset-2 hover:underline">
                            <span className="truncate">@{user.username}</span>
                          </Link>
                        ) : (
                          <span className="min-w-0 truncate font-medium text-primary-600">@{user.username}</span>
                        )
                      ) : given.assigned && given.live ? (
                        // Public already (the device has not fetched the profile that says so yet): shown as the username it is.
                        <Link href={`/u/${given.assigned}`} className="inline-flex min-w-0 items-center min-h-[44px] font-medium text-primary-600 hover:text-primary-900 underline-offset-2 hover:underline">
                          <span className="truncate">@{given.assigned}</span>
                        </Link>
                      ) : given.assigned ? (
                        <span className="inline-flex min-w-0 items-center min-h-[44px] font-medium text-primary-600" title={ASSIGNED_WORDS.meLabel(given.assigned)}>
                          <span className="truncate">@{given.assigned}</span>
                          <span className="sr-only">: {ASSIGNED_WORDS.meLabel(given.assigned)}</span>
                        </span>
                      ) : given.known ? (
                        <Link href="/dashboard?tab=profile#username" className="inline-flex items-center gap-1 min-h-[44px] font-semibold text-accent-700">
                          <AtSign className="w-3.5 h-3.5" aria-hidden />
                          Pick a username
                        </Link>
                      ) : (
                        // Until the server says whether a username is waiting for them: the line keeps its height, with nothing to tap.
                        <span className="inline-block min-h-[44px]" aria-hidden />
                      )}
                      {/* The weekly streak alive now, from 2 weeks (lib/profile/streak.ts): a tap shows its words below. */}
                      {streakWeeks > 0 && (
                        <>
                          <span aria-hidden className="text-primary-300">·</span>
                          <StreakButton weeks={streakWeeks} open={streakOpen} onToggle={() => setStreakOpen((o) => !o)} controls="me-streak" />
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => openCityPicker("list")}
                      className="inline-flex items-center gap-1 min-h-[44px] font-medium text-primary-600 hover:text-primary-900"
                      aria-label={city?.kind === "city" ? `City: ${labelFor(city.city)}. Change` : "Pick your city"}
                    >
                      <MapPin className="w-3.5 h-3.5 text-accent-600" aria-hidden />
                      {city?.kind === "city" ? labelFor(city.city) : "Pick your city"}
                    </button>
                  </div>
                </div>
              </div>

              {/* The streak's own words; it opens the passport's streak. */}
              <div id="me-streak" hidden={!streakOpen}>
                {streakOpen && played && (
                  <button
                    type="button"
                    onClick={() => {
                      setStreakOpen(false);
                      openPassport("streak");
                    }}
                    className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 hover:border-amber-400 transition-colors focus-neon"
                  >
                    <StreakLine streak={played.streak} games={played.games} compact />
                    <ChevronRight className="w-5 h-5 shrink-0 text-amber-700" aria-hidden />
                  </button>
                )}
              </div>

              {/* Their best medals, six at most, best first (lib/profile/crown.ts), in one row: one button to all of them. */}
              {crown.length > 0 && (
                <button
                  type="button"
                  data-me-medals={crown.length}
                  onClick={() => openPassport("medals")}
                  aria-label={crownLabel(crown)}
                  title={crownLabel(crown)}
                  className="mt-3 flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-2xl bg-primary-50 px-3 py-1.5 text-left transition-colors hover:bg-primary-100 focus-neon"
                >
                  {/* Six discs fit a 320 px screen; how many there are in all is the number in the row below. */}
                  <span className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden" aria-hidden>
                    {crown.map((m) => (
                      <span key={m.id} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white shadow-[0_0_0_1px_rgba(15,23,42,0.06)]">
                        <MedalArt art={m.art} size={26} />
                      </span>
                    ))}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-primary-400" aria-hidden />
                </button>
              )}

              {photoNote && (
                <p className="mt-2 text-[13px] font-semibold text-accent-700" role="status">
                  {photoNote}
                </p>
              )}
              {/* "Your username is @asha_rao": Keep it or Change, where "Pick a username" used to be the only way in.
                  Once on the page: with the Profile section open the card is at its top instead. */}
              {tab !== "profile" && (
                <AssignedUsernameCard
                  className="mt-3"
                  onChange={() => {
                    // The Profile section, with the cursor in its username box (no #username: that address lands on the card).
                    askUsernameEdit();
                    pick("profile");
                  }}
                />
              )}
            </div>

            {/* Their numbers at a glance: what they did on TapTurf (it opens the Passport) and their cricket (it opens
                the full stats on Matches). The row whose section is open below is marked. */}
            <StatsGlance bare play={{ onOpen: () => openPassport() }} cricket={{ onOpen: openStats }} current={tab === "passport" ? "play" : null} />
          </section>

          {turfsLink("hidden lg:flex")}
          {logoutButton("hidden lg:flex")}
        </aside>

        {/* ─── Your sections ───────────────────────────────────── */}
        <div className="mt-5 lg:mt-0 min-w-0">
          {/* Alerts has the switch itself at its top. */}
          {tab !== "notifications" && <NotificationsPrompt />}

          {/* Six sections: a row of five tiles on a phone (each count in view; the card's first row opens the
              passport), pills on a wide screen, wrapping to a second line where six don't fit. */}
          <div
            className="grid grid-cols-5 gap-0.5 min-[360px]:gap-1 p-1 mb-5 rounded-2xl bg-primary-100/70 sm:flex sm:flex-wrap sm:gap-1.5 lg:gap-2 sm:p-0 sm:bg-transparent"
            role="tablist"
            aria-label="Your sections"
          >
            {TABS.map(({ key, label, icon: Icon }) => {
              const active = tab === key;
              const badge = badgeText(counts[key]);
              // On the green tile: solid white, so the number reads (accent-700 on white is 7:1).
              const tone = active
                ? "bg-white text-accent-700"
                : key === "notifications" || key === "matches" || (key === "requests" && data.incoming.length > 0)
                  ? "bg-hot-500 text-white"
                  : "bg-primary-200 text-primary-800";
              return (
                <button
                  key={key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => pick(key)}
                  data-me-tab={key}
                  className={`relative ${WIDE_ONLY.includes(key) ? "hidden sm:flex" : "flex"} min-w-0 flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-h-[58px] sm:min-h-[44px] px-0 sm:px-3.5 rounded-xl sm:rounded-full text-[11px] tracking-tight min-[360px]:text-[12px] min-[360px]:tracking-normal sm:text-[13px] font-bold whitespace-nowrap sm:border-2 transition-all focus-neon ${
                    active
                      ? "bg-accent-500 text-white sm:border-accent-500 shadow-neon"
                      : "text-primary-700 hover:bg-white/70 sm:bg-white sm:border-primary-200 sm:hover:border-accent-500"
                  }`}
                >
                  {/* The icon is the phone tile's; six pills with icons don't fit the wide column, so a pill is its word. */}
                  <span className="relative sm:hidden">
                    <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} aria-hidden />
                    {badge && (
                      <span className={`sm:hidden absolute -top-2 left-3 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] leading-[18px] text-center tabular-nums ${tone}`} aria-hidden>
                        {badge}
                      </span>
                    )}
                  </span>
                  {label}
                  {badge && (
                    <>
                      <span className={`hidden sm:inline-block min-w-[20px] h-5 px-1.5 rounded-full text-[11px] leading-5 text-center tabular-nums ${tone}`} aria-hidden>
                        {badge}
                      </span>
                      <span className="sr-only">
                        , {badge} {countWord(key)}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <div id="me-panel" role="tabpanel" aria-label={TABS.find((t) => t.key === tab)?.label} className="scroll-mt-20">
            {tab === "games" && (
              <MyGames
                createdGames={data.created}
                joinedGames={data.joined}
                loading={data.loading}
                view={view}
                onView={setView}
                waiting={waiting}
                onGamesChanged={data.reloadGames}
              />
            )}
            {tab === "requests" && (
              <MyRequests
                requests={data.requests}
                requestGames={data.requestGames}
                incoming={data.incoming}
                hosted={data.created}
                loading={requestsLoading}
                reloadRequests={data.reloadRequests}
                hideEmpty={data.bookings.length > 0}
                turfRequests={<MyBookingRequests bookings={data.bookings} reload={data.reloadBookings} />}
              />
            )}
            {tab === "matches" && (
              <>
                {/* Their cricket stats from matches scored live where they were tagged (lib/stats): only with a match. */}
                <MyStats className="mb-8" />
                {/* Their self-declared CricHeroes numbers, apart and labelled (lib/stats/imported.ts): only with a set. */}
                <MyImport place="top" className="mb-8" />
                <MyMatches data={matches} auctions={auctions} />
                {/* With none yet: how a match gets counted, quietly, last; then the way to bring CricHeroes numbers over. */}
                <MyStatsHow className="mt-8" />
                <MyImport place="foot" className="mt-4" />
              </>
            )}
            {tab === "notifications" && (
              <>
                <PushSwitch className="mb-5" />
                <NotificationsList userId={user.id} onUnread={data.setUnread} />
              </>
            )}
            {tab === "profile" && <ProfileSection user={user} onEditPhoto={() => setPhotoOpen(true)} />}
            {tab === "passport" && <PassportTab onOpenStats={openStats} />}
          </div>

          {/* On a phone they come last: nothing above the sections moves when Your turfs arrives, and
              the bottom space lets Log out scroll clear of the Ask button. */}
          <div className="mt-10 pb-[4.5rem] md:pb-0 space-y-3 lg:hidden">
            {turfsLink("flex")}
            {logoutButton("flex")}
          </div>
        </div>
      </div>

      {photoOpen && <PhotoSheet user={user} onClose={() => setPhotoOpen(false)} onSaved={setPhotoNote} />}
    </div>
  );
}
