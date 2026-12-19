"use client";

import Link from "next/link";
import { Bell, RotateCw } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { quietPath, useAuth } from "@/components/auth/AuthProvider";
import { useState, useEffect, useRef } from "react";
import { getUnreadCount } from "@/lib/queries/notifications";
import { quietToken } from "@/lib/account/client";
import { firebaseAuthStarted } from "@/lib/firebase/client";
import { notify } from "@/lib/notifications/browser";
import { syncPush } from "@/lib/push/client";
import { unreadWait, wakeWait } from "@/lib/notifications/unreadPoll";
import { HeaderMenu } from "@/components/layout/HeaderMenu";
import { UserAvatar } from "@/components/account/UserAvatar";
import { useRouter } from "next/navigation";

const NAV_LINK = "text-sm text-primary-500 hover:text-primary-900 px-3 py-2 rounded-full transition-colors";

export function Header() {
  const { user, loading, login, signedInWith } = useAuth();
  // No viewport prefetch on the nav (10 Nov): every page view prefetched
  // the home, /turfs, /games, near me, two sport pages and the blog, and a
  // stale one regenerated even when nobody tapped it. A pointer resting on
  // a link (or focus on it) still prefetches that one page.
  const router = useRouter();
  const navLink = (href: string) => ({
    href,
    prefetch: false as const,
    onMouseEnter: () => router.prefetch(href),
    onFocus: () => router.prefetch(href),
  });
  // Tagged with whose count it is, so signing out shows 0 without a reset.
  const [unreadFor, setUnreadFor] = useState<{ userId: string; n: number } | null>(null);
  const prevUnreadRef = useRef<number | null>(null);

  const userId = user?.id ?? null;
  const unread = unreadFor && unreadFor.userId === userId ? unreadFor.n : 0;

  // Unread count: on load, when the tab comes back or gets focus, then
  // every 5 min while visible, backing off when the database fails (was
  // every 30 s in every tab, hidden or not; see lib/notifications/unreadPoll.ts).
  // Keyed on the id, so a profile refresh (a new user object) does not
  // restart it with an extra check.
  useEffect(() => {
    prevUnreadRef.current = null;
    if (!userId || !signedInWith) return;
    // Read quietly: a phone sign-in missing on this device never signs anyone out from a poll.
    const readToken = quietToken(signedInWith);
    // A phone sign-in's token comes from the Firebase SDK, and starting it
    // (with Google's auth iframe on mobile) is not something a page view
    // should pay for just for the badge: the first check waits until the
    // page is idle, and none runs on live and tools pages or a data-saving
    // connection until something else has started the SDK in this tab.
    const phone = signedInWith === "phone";
    const mayRead = () => {
      if (!phone || firebaseAuthStarted()) return true;
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      return !quietPath() && !conn?.saveData;
    };

    let alive = true;
    let busy = false;
    let lastAt = 0;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let idle: number | undefined;
    const visible = () => document.visibilityState === "visible";
    // No timer while the tab is hidden; showing it again checks.
    const schedule = (ms: number) => {
      clearTimeout(timer);
      if (alive && visible()) timer = setTimeout(poll, ms);
    };

    const poll = async () => {
      if (busy || !alive) return;
      // Not here: the next timed check, or the tab coming back, looks again.
      if (!mayRead()) {
        schedule(unreadWait(failures));
        return;
      }
      busy = true;
      lastAt = Date.now();
      const { data: nextCount, error } = await getUnreadCount(readToken).catch(() => ({ data: 0, error: "network" }));
      busy = false;
      if (!alive) return;
      if (error) {
        failures += 1;
        schedule(unreadWait(failures));
        return;
      }
      failures = 0;
      const prev = prevUnreadRef.current;
      // Only fire a browser notification when the count grew, and only
      // after the first successful load (so we don't ping on page open).
      if (prev !== null && nextCount > prev) {
        const delta = nextCount - prev;
        notify(
          delta === 1 ? "New notification" : `${delta} new notifications`,
          "Open TapTurf to see what's new",
          "tapturf-unread"
        );
      }
      prevUnreadRef.current = nextCount;
      setUnreadFor({ userId, n: nextCount });
      schedule(unreadWait(0));
    };

    const onWake = () => {
      if (!visible()) { clearTimeout(timer); return; }
      if (busy || idle !== undefined) return;
      const wait = wakeWait(Date.now(), lastAt, failures);
      if (wait === 0) poll();
      else schedule(wait);
    };

    // A push just came in (public/sw.js tells open tabs): the count, now.
    const onPush = (e: MessageEvent) => {
      if ((e.data as { type?: unknown } | null)?.type === "tapturf-push" && visible() && idle === undefined) poll();
    };

    if (phone) {
      const first = () => {
        idle = undefined;
        poll();
      };
      idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(first, { timeout: 5000 }) : (setTimeout(first, 2000) as unknown as number);
    } else poll();
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      alive = false;
      clearTimeout(timer);
      if (idle !== undefined) {
        if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
        else clearTimeout(idle);
      }
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [userId, signedInWith]);

  // Phone notifications (lib/push): the service worker, for signed-in visits only, once the page has
  // loaded and gone idle; this browser's subscription checked with the server at most once a day.
  // Like the badge, a phone sign-in's token is not fetched for it where the Firebase SDK isn't running yet
  // on live and tools pages or a data-saving connection: there only the worker is registered.
  useEffect(() => {
    if (!userId || !signedInWith) return;
    let idle: number | undefined;
    let gone = false;
    const start = () => {
      idle = undefined;
      if (gone) return;
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      const mayAsk = signedInWith !== "phone" || firebaseAuthStarted() || (!quietPath() && !conn?.saveData);
      void syncPush(quietToken(signedInWith), userId, mayAsk).catch(() => {});
    };
    const later = () => {
      idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(start, { timeout: 10_000 }) : (setTimeout(start, 3000) as unknown as number);
    };
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
    return () => {
      gone = true;
      window.removeEventListener("load", later);
      if (idle !== undefined) {
        if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
        else clearTimeout(idle);
      }
    };
  }, [userId, signedInWith]);

  return (
    <header className="sticky top-0 z-40 material-thin border-b border-primary-100/60">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-2 min-w-0">
        {/* Logo. The artwork carries the wordmark, so no text beside it. */}
        <Link {...navLink("/")} className="flex items-center group min-w-0 flex-shrink" aria-label="TapTurf home">
          <Logo height={46} priority className="md:hidden" />
          <Logo height={54} priority className="hidden md:block" />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-1">
          <Link {...navLink("/games")} className={NAV_LINK}>
            Games
          </Link>
          <Link {...navLink("/turfs")} className={NAV_LINK}>
            Turfs
          </Link>
          <Link {...navLink("/turf-near-me")} className={NAV_LINK}>
            Near me
          </Link>
          <Link {...navLink("/sport/box-cricket")} className={NAV_LINK}>
            Box Cricket
          </Link>
          <Link {...navLink("/sport/football")} className={NAV_LINK}>
            Football
          </Link>
          <Link {...navLink("/blog")} className={NAV_LINK}>
            Blog
          </Link>
          {/* The app's page: the App Store's link and Android's waitlist (lib/appWaitlist/waitlist.ts). "New" since the iPhone app is out (the site owner, 19 Dec 2026); it said "Soon" before. */}
          <Link href="/app?from=nav" className={`${NAV_LINK} inline-flex items-center gap-1.5`}>
            The app
            <span className="rounded-full bg-accent-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-700">New</span>
          </Link>

          {loading ? (
            <div className="ml-3 w-20 h-8 bg-primary-100 rounded-full animate-pulse" />
          ) : user ? (
            <div className="flex items-center gap-2 ml-3">
              <Link
                href="/dashboard?tab=notifications"
                className="relative p-2 rounded-full hover:bg-primary-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5 text-primary-700" />
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-hot-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </Link>

              <Link
                href="/dashboard"
                className="flex items-center gap-2 border border-primary-200 rounded-full pl-3 pr-1.5 py-1 hover:border-primary-300 hover:shadow-soft bg-white transition-all"
              >
                <span className="text-sm font-medium text-primary-800 max-w-[80px] truncate">
                  {user.name?.split(" ")[0] || "Account"}
                </span>
                <UserAvatar src={user.profile_image_url} name={user.name} size={28} eager />
              </Link>
            </div>
          ) : (
            <button
              onClick={login}
              className="ml-3 text-sm font-semibold text-white bg-accent-500 hover:bg-accent-600 px-4 py-2 min-h-[36px] rounded-full transition-colors focus-neon"
            >
              Log in
            </button>
          )}
          <div className="ml-2">
            <HeaderMenu />
          </div>
        </nav>

        {/* Mobile right side */}
        <div className="flex md:hidden items-center gap-1.5 flex-shrink-0">
          <HeaderMenu />
          {/* Refresh — iOS PWA won't reload when you re-open the app,
              so give people a one-tap way to pull fresh data. */}
          <button
            onClick={() => window.location.reload()}
            aria-label="Refresh"
            className="flex-shrink-0 flex items-center justify-center w-9 h-9 rounded-full active:bg-primary-100 transition-colors"
          >
            <RotateCw className="w-[18px] h-[18px] text-accent-500" />
          </button>

          {loading ? (
            <div className="flex-shrink-0 w-9 h-9 rounded-full bg-primary-100 animate-pulse" />
          ) : user ? (
            <Link
              href="/dashboard?tab=notifications"
              className="flex-shrink-0 relative flex items-center justify-center w-9 h-9"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5 text-accent-500" />
              {unread > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 bg-hot-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
          ) : (
            <button
              onClick={login}
              className="flex-shrink-0 flex items-center justify-center h-8 px-3.5 rounded-full bg-accent-500 active:bg-accent-600 transition-colors"
            >
              <span className="text-[13px] font-semibold text-white">Log in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
