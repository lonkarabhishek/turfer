"use client";

import Link from "next/link";
import { LogIn } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { SAVED_COPY as W } from "@/lib/matches/saved";

/**
 * Under a scorer's saved matches (the site owner, 30 Nov 2026: "Offer
 * optional registration to save match history and player statistics").
 * Signed out: one quiet card saying what signing in keeps, and a Sign in
 * button; never a pop-up, never in the way of scoring, and nothing is
 * drawn until the sign-in has been read, so it never flashes at someone
 * who is signed in. Signed in: one line saying finished matches are kept,
 * with a link to the history. Every word is lib/matches/saved.ts.
 */
export function SaveOffer({ className = "" }: { className?: string }) {
  const { user, settled, login } = useAuth();
  if (!settled) return null;
  if (user) {
    return (
      <p className={`text-[13px] leading-snug text-primary-500 ${className}`} data-save-offer="kept">
        {W.kept}{" "}
        <Link href={W.href} prefetch={false} className="font-semibold text-accent-700 underline underline-offset-2">
          {W.keptLink}
        </Link>
      </p>
    );
  }
  return (
    <section className={`rounded-2xl border border-primary-200 bg-primary-50 p-4 ${className}`} aria-label={W.offer} data-save-offer="offer">
      <p className="text-[15px] font-bold leading-snug text-primary-900">{W.offer}</p>
      <p className="mt-1 text-[13px] leading-snug text-primary-600">{W.offerSub}</p>
      <button type="button" onClick={login} className="press-tight mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary-900 px-5 text-[14px] font-bold text-white hover:bg-primary-800 focus-neon cursor-pointer">
        <LogIn className="h-4 w-4" aria-hidden /> {W.offerButton}
      </button>
    </section>
  );
}
