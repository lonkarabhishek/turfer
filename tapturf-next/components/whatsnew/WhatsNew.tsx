"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Gavel, Home, Radio, Sparkles, Wrench } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Sheet } from "@/components/account/Sheet";
import { busy, promptedThisVisit } from "@/lib/account/prompts";
import { storedChoice } from "@/lib/consent";
import { WHATS_NEW, WHATS_NEW_KEY, readSeen, whatsNewTurn, type WhatsNewItem } from "@/lib/whatsNew";

/**
 * "What's new on TapTurf": one sheet, once, for someone who has been here
 * before (lib/whatsNew.ts has the note, every word and the rule). It
 * waits until the sign-in is known and the page has been still for a
 * moment, never opens over another dialog or in a visit where a sign-in
 * ask already opened, and is marked seen the moment it opens, so a reload
 * never brings it back. Each row is a link that closes it; "Got it" and a
 * tap outside close it too. A device that is new here is marked without
 * being shown anything. Nothing is sent anywhere.
 */

const ICON: Record<WhatsNewItem["key"], typeof Gavel> = { auction: Gavel, home: Home, live: Radio, tools: Wrench };
/** How long the page is left alone before the note may open. */
const QUIET_MS = 2500;

const seenHere = (): string | null => {
  try {
    return readSeen(localStorage.getItem(WHATS_NEW_KEY));
  } catch {
    // Storage blocked: nothing can be remembered, so nothing is shown (it would come back on every page).
    return WHATS_NEW.id;
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(WHATS_NEW_KEY, WHATS_NEW.id);
  } catch {
    /* nothing kept */
  }
};

export function WhatsNew() {
  const { user, settled } = useAuth();
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const signedIn = !!user;

  useEffect(() => {
    if (!settled || open) return;
    const t = setTimeout(() => {
      // A browser that has answered the cookie question has been here before; so has anyone signed in.
      const returning = signedIn || storedChoice() !== null;
      const turn = whatsNewTurn({ seen: seenHere(), returning, path });
      if (turn === "mark") return markSeen();
      if (turn !== "show") return;
      // Another dialog is up, a field is being typed in, or a sign-in ask already opened this visit: the next page tries again.
      if (busy() || promptedThisVisit() || document.visibilityState !== "visible") return;
      markSeen();
      setOpen(true);
    }, QUIET_MS);
    return () => clearTimeout(t);
  }, [settled, signedIn, path, open]);

  if (!open) return null;
  const close = () => setOpen(false);
  return (
    <Sheet labelledBy="whats-new-title" describedBy="whats-new-lead" onClose={close}>
      <div data-whats-new>
        <p className="flex items-center gap-1.5 text-[12px] font-bold text-accent-700">
          <Sparkles className="h-4 w-4" aria-hidden />
          New
        </p>
        <h2 id="whats-new-title" className="mt-1 font-display text-[22px] font-bold leading-tight text-primary-900">
          {WHATS_NEW.title}
        </h2>
        <p id="whats-new-lead" className="mt-1 text-[14px] leading-snug text-primary-600">
          {WHATS_NEW.lead}
        </p>
        <ul className="mt-4 divide-y divide-primary-100 overflow-hidden rounded-2xl border border-primary-200">
          {WHATS_NEW.items.map((item) => {
            const Icon = ICON[item.key];
            return (
              <li key={item.key}>
                <Link href={item.href} onClick={close} className="flex min-h-[64px] items-center gap-3 bg-white px-3.5 py-3 hover:bg-primary-50 focus-neon">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent-500/30 bg-accent-50" aria-hidden>
                    <Icon className="h-5 w-5 text-accent-600" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug text-primary-900">{item.title}</span>
                    <span className="block text-[13px] leading-snug text-primary-600">{item.line}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={close} className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary-900 px-6 text-[15px] font-semibold text-white hover:bg-primary-800 focus-neon">
          {WHATS_NEW.done}
        </button>
      </div>
    </Sheet>
  );
}
