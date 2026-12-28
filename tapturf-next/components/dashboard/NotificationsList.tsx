"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { AlarmClock, AtSign, BarChart3, Bell, Building2, CalendarCheck, CalendarClock, CalendarPlus, CalendarX, Check, ChevronRight, Gavel, Hourglass, Info, MapPin, MailOpen, Megaphone, Smartphone, Stamp, Store, Trophy, UserCheck, UserMinus, UserPlus, Users, XCircle } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { quietToken } from "@/lib/account/client";
import { getUserNotifications, markAsRead, markAllAsRead } from "@/lib/queries/notifications";
import { answerTag } from "@/lib/queries/games";
import { tagButtons } from "@/lib/games/confirmed";
import { answerInvite } from "@/lib/ready/client";
import { INVITE_COPY, answerText } from "@/lib/ready/invites";
import { APP_LAUNCH, AUCTION_NOW_LISTED, SLOT_PUSH, CLAIM_APPROVED, CLAIM_REJECTED, CORPORATE_REQUEST_NEW, INVITE_TO_PLAYER, LISTING_REQUEST_NEW, TAG_PLAYED_ASK, STATS_ADDED, TOURNAMENT_HELPER_ADDED, TOURNAMENT_HOST_SHOWN, TOURNAMENT_ON_TURF_PAGE, USERNAME_ASSIGNED, USERNAME_PUBLIC, notificationLink } from "@/lib/my/claimNotice";
import { ALERTS_MAX, ALERTS_PAGE, alertsLimit, alertsMerge, alertsNext, alertsPage, unreadLess } from "@/lib/dashboard/alerts";
import type { Notification } from "@/types/notification";

const ICON_MAP: Record<string, typeof Bell> = {
  game_request: UserPlus,
  game_request_accepted: Check,
  game_request_declined: XCircle,
  game_venue_changed: MapPin,
  game_cancelled: XCircle,
  // 20261110_email.sql: a new day or start time, a game's reminder, a join request still waiting for the host.
  game_time_changed: CalendarClock,
  game_reminder: AlarmClock,
  game_request_waiting: Hourglass,
  // 20261117_game_confirmed.sql: a host tagged this player as confirmed; to the host, the player's answer.
  game_tagged: UserCheck,
  game_tag_yes: UserCheck,
  game_tag_no: UserMinus,
  // 20261211_game_invites.sql: a host's invitation to a game with a spot free, and to the host, the answer.
  game_invite: MailOpen,
  game_invite_yes: UserCheck,
  game_invite_no: UserMinus,
  // 20261212_game_squads.sql: a repeat's regulars are asked about its next game, and reminded once; the host is told when spots are open and players are ready.
  game_squad_invite: MailOpen,
  game_squad_reminder: AlarmClock,
  game_squad_added: Users,
  game_squad_left: UserMinus,
  game_fill_nudge: UserPlus,
  // 20261118: after a game a tagged player never answered about, a pointer to the Passport's "Did you play?"; an update from a game's host.
  [TAG_PLAYED_ASK]: Stamp,
  game_update_posted: Megaphone,
  // 20261123_tournament_host.sql: an organiser's name now shows on the tournaments they started.
  [TOURNAMENT_HOST_SHOWN]: Trophy,
  // 20261128_turf_events_notice.sql: an organiser's tournament now shows on the page of the turf picked as its venue.
  [TOURNAMENT_ON_TURF_PAGE]: Trophy,
  [TOURNAMENT_HELPER_ADDED]: Trophy,
  // 20270104_auctions_all_notice.sql: an organiser's auction from before the Auctions page now shows on it.
  [AUCTION_NOW_LISTED]: Gavel,
  [LISTING_REQUEST_NEW]: Store,
  // 20270108_app_waitlist.sql: the app is out for this person's phone (they joined its waitlist); it links to the app's page.
  [APP_LAUNCH]: Smartphone,
  // 20270201_slot_push.sql: the morning reminder to mark the day's free hours; it opens the turf's Slots tab.
  [SLOT_PUSH]: CalendarClock,
  // 20270101_corporate_requests.sql: an office asked for a turf for a corporate match; it links to the admin's list.
  [CORPORATE_REQUEST_NEW]: Building2,
  // 20261128_usernames_assigned.sql: TapTurf gave this account a username; it links to the card that keeps or changes it.
  [USERNAME_ASSIGNED]: AtSign,
  [USERNAME_PUBLIC]: AtSign,
  [STATS_ADDED]: BarChart3,
  // A turf claim TapTurf decided (20261106_owner_claims_clarity.sql admin_answer_owner_claim).
  [CLAIM_APPROVED]: Store,
  [CLAIM_REJECTED]: Info,
  // Booking requests (20261106_booking_requests.sql): to the turf, a new one and a player's cancel; to the player, the turf's answer.
  booking_request: CalendarPlus,
  booking_confirmed: CalendarCheck,
  booking_declined: CalendarX,
  booking_cancelled: CalendarX,
  booking_cancelled_by_player: CalendarX,
};

/**
 * The Alerts tab: the latest ten, and "Show more" for the next ten until
 * there are no more (lib/dashboard/alerts.ts: each tap asks for a longer
 * list, 100 at most). onUnread: how many are unread in all, after each
 * load and change (the Me tab's Alerts count): the server's own total,
 * never a count of the rows on screen.
 */
export function NotificationsList({ userId, onUnread }: { userId: string; onUnread?: (n: number) => void }) {
  const { getToken, signedInWith } = useAuth();
  // The list is read quietly (never a sign-out); marking read uses getToken.
  const readToken = quietToken(signedInWith);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  // How many are on screen at most, the unread total as the server last said it (less what was read here since), and a longer read on its way.
  const [want, setWant] = useState(ALERTS_PAGE);
  const [unread, setUnread] = useState<number | null>(null);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  // The first of the rows a "Show more" just added: focus goes there, without scrolling, so a keyboard carries on down the list.
  const firstNew = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // A tag being answered from the list, and what came back, by notification id.
  const [tagBusy, setTagBusy] = useState<string | null>(null);
  const [tagSaid, setTagSaid] = useState<Record<string, string>>({});

  // Again for another account.
  useEffect(() => {
    let alive = true;
    void getUserNotifications(readToken, alertsLimit(ALERTS_PAGE)).then(({ data, unread: total }) => {
      if (!alive) return;
      setNotifications(data);
      setWant(ALERTS_PAGE);
      setUnread(total ?? data.filter((n) => !n.is_read).length);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [userId, readToken]);

  useEffect(() => {
    if (!loading && unread !== null) onUnread?.(unread);
  }, [unread, loading, onUnread]);

  // The next ten: the same read, asked for a longer list. The rows on screen stay where they are; the new ones follow them.
  const showMore = async () => {
    if (moreBusy) return;
    const next = alertsNext(want);
    setMoreBusy(true);
    setMoreFailed(false);
    const { data, unread: total, error } = await getUserNotifications(readToken, alertsLimit(next));
    setMoreBusy(false);
    if (error) return setMoreFailed(true);
    firstNew.current = data[want]?.id ?? null;
    setNotifications((had) => alertsMerge(had, data));
    setWant(next);
    if (total !== null) setUnread(total);
  };
  useEffect(() => {
    const id = firstNew.current;
    if (!id) return;
    firstNew.current = null;
    listRef.current?.querySelector<HTMLElement>(`[data-alert="${id}"]`)?.focus({ preventScroll: true });
  }, [notifications]);

  const handleMarkRead = async (id: string) => {
    await markAsRead(getToken, id);
    const was = notifications.find((n) => n.id === id);
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
    if (was && !was.is_read) setUnread((u) => (u === null ? u : unreadLess(u)));
  };

  // A tag's answer (lib/games/confirmed.ts): "I'm in" or "Remove me" when the page lists them already (the
  // notification says shown), else "Yes, I'm in" or "Not me". The answer goes, and the notification is read.
  const handleTag = async (notif: Notification, yes: boolean) => {
    const gameId = typeof notif.metadata?.gameId === "string" ? notif.metadata.gameId : null;
    if (!gameId) return;
    setTagBusy(notif.id);
    const r = await answerTag(getToken, gameId, yes);
    setTagBusy(null);
    setTagSaid((s) => ({ ...s, [notif.id]: r.text }));
    if (r.done) await handleMarkRead(notif.id);
  };

  // An invitation's answer (lib/ready/invites.ts): "I'm in" or "Can't make it". The answer goes, and the notification is read.
  const handleInvite = async (notif: Notification, yes: boolean) => {
    const gameId = typeof notif.metadata?.gameId === "string" ? notif.metadata.gameId : null;
    if (!gameId) return;
    setTagBusy(notif.id);
    const r = answerText(await answerInvite(getToken, gameId, yes));
    setTagBusy(null);
    setTagSaid((s) => ({ ...s, [notif.id]: r.text }));
    if (r.done) await handleMarkRead(notif.id);
  };

  const handleMarkAllRead = async () => {
    // All of them, the ones not on screen too.
    await markAllAsRead(getToken);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnread(0);
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="border border-primary-200 rounded-2xl p-4 animate-pulse bg-white">
            <div className="w-2/3 h-5 bg-primary-100 rounded mb-2" />
            <div className="w-full h-4 bg-primary-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (notifications.length === 0) {
    return (
      <div className="text-center py-14">
        <div className="w-14 h-14 bg-accent-50 border border-accent-500/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <Bell className="w-6 h-6 text-accent-600" />
        </div>
        <p className="text-[15px] font-semibold text-primary-800 mb-1">All caught up</p>
        <p className="text-[13px] text-primary-500 mb-6">You&apos;ll hear from us when someone joins or accepts your game</p>
        <Link
          href="/games"
          className="inline-flex items-center gap-2 bg-accent-500 hover:bg-accent-600 text-white text-sm font-bold px-5 py-3 rounded-full transition-colors shadow-neon focus-neon"
        >
          Find a game
        </Link>
      </div>
    );
  }

  const unreadCount = unread ?? 0;
  const page = alertsPage(notifications, want);

  return (
    <div>
      {unreadCount > 0 && (
        <div className="flex items-center justify-between mb-4">
          <p className="text-[13px] font-semibold text-primary-500">
            <span className="text-accent-600">{unreadCount}</span> unread
          </p>
          <button
            onClick={handleMarkAllRead}
            className="text-[11px] font-semibold text-primary-500 hover:text-accent-600 transition-colors"
          >
            Mark all read
          </button>
        </div>
      )}

      <div className="space-y-2" ref={listRef}>
        {page.shown.map((notif) => {
          const Icon = ICON_MAP[notif.type] || Bell;
          // A game's page, or for a claim decision myTapturf or the turf's page (lib/my/claimNotice.ts).
          const link = notificationLink(notif.type, notif.metadata);

          const inner = (
            <div className="flex items-start gap-3">
              <div className={`mt-0.5 p-2 rounded-full ${
                notif.is_read ? "bg-primary-100" : "bg-accent-500 shadow-neon"
              }`}>
                <Icon className={`w-4 h-4 ${notif.is_read ? "text-primary-500" : "text-white"}`} strokeWidth={2.5} />
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-[14px] ${notif.is_read ? "text-primary-700" : "text-primary-800 font-semibold"}`}>
                  {notif.title}
                </p>
                <p className="text-[12px] text-primary-500 mt-0.5">{notif.message}</p>
                {link?.label && (
                  <p className="mt-1.5 inline-flex items-center gap-0.5 text-[13px] font-semibold text-accent-700">
                    {link.label}
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden />
                  </p>
                )}
                <p className="text-[11px] text-primary-400 mt-1 font-mono">
                  {new Date(notif.created_at).toLocaleDateString("en-IN", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
              </div>
              {!notif.is_read && (
                <div className="w-2 h-2 bg-accent-500 rounded-full mt-2 flex-shrink-0" />
              )}
            </div>
          );

          const cardClass = `block w-full text-left p-4 rounded-2xl border transition-colors ${
            notif.is_read
              ? "border-primary-200 bg-white hover:border-primary-300"
              : "border-accent-500/30 bg-accent-50 hover:border-accent-500"
          }`;

          // A tag still to answer: the two answers, and a link to the game (buttons can't sit inside a link).
          if (notif.type === "game_tagged" && link && (!notif.is_read || tagSaid[notif.id])) {
            return (
              <div key={notif.id} data-alert={notif.id} tabIndex={-1} className={cardClass}>
                {inner}
                <div className="mt-3 pl-11">
                  {tagSaid[notif.id] ? (
                    <p role="status" className="text-[13px] font-semibold text-primary-800">{tagSaid[notif.id]}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={tagBusy === notif.id}
                        onClick={() => handleTag(notif, true)}
                        className="h-10 rounded-full bg-accent-600 hover:bg-accent-700 px-4 text-[14px] font-semibold text-white disabled:opacity-60"
                      >
                        {tagButtons(notif.metadata?.shown === true).yes}
                      </button>
                      <button
                        type="button"
                        disabled={tagBusy === notif.id}
                        onClick={() => handleTag(notif, false)}
                        className="h-10 rounded-full border border-primary-300 bg-white px-4 text-[14px] font-semibold text-primary-900 hover:bg-primary-50 disabled:opacity-60"
                      >
                        {tagButtons(notif.metadata?.shown === true).no}
                      </button>
                    </div>
                  )}
                  <Link href={link.href} className="mt-2 inline-flex min-h-9 items-center gap-0.5 text-[13px] font-semibold text-accent-700">
                    See the game
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden />
                  </Link>
                </div>
              </div>
            );
          }

          // An invitation still to answer: the same two answers its card on the game page has.
          if ((INVITE_TO_PLAYER as readonly string[]).includes(notif.type) && link && (!notif.is_read || tagSaid[notif.id])) {
            return (
              <div key={notif.id} data-alert={notif.id} tabIndex={-1} className={cardClass}>
                {inner}
                <div className="mt-3 pl-11">
                  {tagSaid[notif.id] ? (
                    <p role="status" className="text-[13px] font-semibold text-primary-800">{tagSaid[notif.id]}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={tagBusy === notif.id}
                        onClick={() => handleInvite(notif, true)}
                        className="h-10 rounded-full bg-accent-600 hover:bg-accent-700 px-4 text-[14px] font-semibold text-white disabled:opacity-60"
                      >
                        {INVITE_COPY.yes}
                      </button>
                      <button
                        type="button"
                        disabled={tagBusy === notif.id}
                        onClick={() => handleInvite(notif, false)}
                        className="h-10 rounded-full border border-primary-300 bg-white px-4 text-[14px] font-semibold text-primary-900 hover:bg-primary-50 disabled:opacity-60"
                      >
                        {INVITE_COPY.no}
                      </button>
                    </div>
                  )}
                  <Link href={link.href} className="mt-2 inline-flex min-h-9 items-center gap-0.5 text-[13px] font-semibold text-accent-700">
                    See the game
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden />
                  </Link>
                </div>
              </div>
            );
          }

          // If the notification points somewhere (a game, a claimed turf), tap opens it.
          // Otherwise it's still tappable to mark as read.
          if (link) {
            return (
              <Link
                key={notif.id}
                data-alert={notif.id}
                href={link.href}
                onClick={() => { if (!notif.is_read) handleMarkRead(notif.id); }}
                className={cardClass}
              >
                {inner}
              </Link>
            );
          }
          return (
            <button
              key={notif.id}
              data-alert={notif.id}
              onClick={() => !notif.is_read && handleMarkRead(notif.id)}
              className={cardClass}
            >
              {inner}
            </button>
          );
        })}
      </div>

      {page.more && (
        <div className="mt-4 text-center">
          <button
            type="button"
            data-alerts-more
            onClick={() => void showMore()}
            disabled={moreBusy}
            aria-busy={moreBusy}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border-2 border-primary-200 bg-white px-6 text-[14px] font-bold text-primary-800 hover:border-primary-300 disabled:opacity-60 focus-neon"
          >
            {moreBusy ? "Loading…" : "Show more"}
          </button>
          {moreFailed && (
            <p role="status" className="mt-2 text-[13px] text-primary-500">
              Couldn&apos;t load more. Check your connection and try again.
            </p>
          )}
        </div>
      )}
      {page.capped && <p className="mt-4 text-center text-[13px] text-primary-500">These are your latest {ALERTS_MAX} alerts.</p>}
    </div>
  );
}
