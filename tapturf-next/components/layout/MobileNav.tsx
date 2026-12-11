"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, MapPin, Gamepad2, PlusCircle, User } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { UserAvatar } from "@/components/account/UserAvatar";
import { bottomBarOf } from "@/lib/nav/bottomBar";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/turfs", label: "Turfs", icon: MapPin },
  { href: "/games", label: "Games", icon: Gamepad2 },
  { href: "/game/create", label: "Host", icon: PlusCircle, requiresAuth: true },
  { href: "/dashboard", label: "Me", icon: User, requiresAuth: true },
];

/**
 * Full-width bottom nav. Solid white, always fixed to the bottom.
 * Uses padding-bottom: env(safe-area-inset-bottom) so on iOS PWAs
 * (Add to Home Screen) the nav clears the home indicator instead
 * of stretching under it. layout viewport uses viewportFit "cover"
 * so the env() value is populated even in standalone mode.
 * Signed in, "Me" is the person's own picture (photo, avatar or
 * initials), ringed in green on their page; the User icon is only for
 * signed out.
 * Not on the app's coming-soon page, and dark on the auction's dark
 * pages (lib/nav/bottomBar.ts).
 */
export function MobileNav() {
  const pathname = usePathname() ?? "";
  const { user, login } = useAuth();
  const bar = bottomBarOf(pathname);
  if (bar === "none") return null;
  const dark = bar === "dark";

  return (
    <nav
      data-bottom-bar=""
      data-bar-tone={bar}
      className={`fixed bottom-0 left-0 right-0 z-30 border-t md:hidden ${dark ? "material-thin-dark border-white/10" : "material-thin border-primary-100/60"}`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Primary"
    >
      <ul className="flex items-stretch h-14">
        {NAV_ITEMS.map(({ href, label, icon: Icon, requiresAuth }) => {
          const isActive =
            pathname === href ||
            (href !== "/" && pathname.startsWith(href)) ||
            (href === "/turfs" && pathname.startsWith("/turf/"));

          const me = href === "/dashboard" && user;
          const inner = (
            <span
              className={`flex flex-col items-center justify-center gap-0.5 h-full w-full ${
                isActive ? (dark ? "text-accent-400" : "text-accent-500") : dark ? "text-white/60" : "text-primary-400"
              }`}
            >
              {me ? (
                <UserAvatar
                  src={user.profile_image_url}
                  name={user.name}
                  size={24}
                  eager
                  className={isActive ? `ring-2 ring-offset-2 ${dark ? "ring-accent-400 ring-offset-[#05070f]" : "ring-accent-500 ring-offset-white"}` : dark ? "ring-1 ring-white/25" : "ring-1 ring-primary-200"}
                />
              ) : (
                <Icon
                  className="w-6 h-6"
                  strokeWidth={isActive ? 2.25 : 1.75}
                />
              )}
              <span className={`text-[10px] ${me && isActive ? "font-semibold" : "font-medium"}`}>
                {label}
              </span>
            </span>
          );

          if (requiresAuth && !user) {
            return (
              <li key={href} className="flex-1">
                <button
                  onClick={login}
                  aria-label={label}
                  className="w-full h-full"
                >
                  {inner}
                </button>
              </li>
            );
          }

          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                // No viewport prefetch (10 Nov): every page view prefetched
                // the home, /turfs and /games twins, and a stale one
                // regenerated even when nobody tapped it. A tap loads it.
                prefetch={false}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                className="block w-full h-full"
              >
                {inner}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
