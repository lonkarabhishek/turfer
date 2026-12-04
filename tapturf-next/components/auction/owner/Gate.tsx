"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Arena } from "../ui";

/**
 * What the owner's page says when there is no room to show: the link is
 * being checked, there is no link, the link stopped working, or TapTurf
 * can't be reached. On the dark stage, so nothing flashes white before
 * the room comes up.
 */
export function Gate({ code, name, icon, title, children, watch = true, quiet = false }: { code: string; name: string; icon?: ReactNode; title: string; children?: ReactNode; watch?: boolean; quiet?: boolean }) {
  return (
    <Arena className="-mb-px flex min-h-[calc(100dvh-3.5rem)] flex-col pb-28 md:pb-12">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-4 sm:pt-6">
        <p className="auction-label">
          <span className="auction-gold">TapTurf</span> player auction
        </p>
        <p className="mt-0.5 break-words text-xl font-extrabold leading-tight tracking-tight">{name}</p>
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center" role="status" aria-live="polite">
          {quiet ? (
            <>
              <Loader2 className="h-7 w-7 animate-spin text-white/50 motion-reduce:animate-none" aria-hidden />
              <p className="mt-3 text-[15px] font-semibold text-white/80">{title}</p>
            </>
          ) : (
            <div className="auction-panel w-full px-5 py-7">
              {icon && <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85">{icon}</div>}
              <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">{title}</h1>
              {children && (
                <div className="mt-2 text-[15px] leading-relaxed" style={{ color: "#cbd5e1" }}>
                  {children}
                </div>
              )}
              {watch && (
                <Link href={`/auction/${code}`} prefetch={false} className="auction-gold-fill mt-6 inline-flex min-h-[52px] w-full items-center justify-center rounded-full px-6 text-[16px] font-extrabold active:scale-[0.99]">
                  Watch the auction
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </Arena>
  );
}
