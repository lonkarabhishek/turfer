import Link from "next/link";
import { ChevronDown, Info } from "lucide-react";
import { UNCLAIMED_NOTICE as C, unclaimedClaimHref, unclaimedReportMail, type UnclaimedTurf } from "@/lib/turfPage/unclaimed";

/**
 * Under the name of a turf its owner has not claimed: where its details come from, that TapTurf can't vouch for them,
 * and "Report this turf" (a native details element, so it works with no script): something is wrong, take it off, or
 * claim it. Words and links in lib/turfPage/unclaimed.ts. Never on a claimed turf.
 */
export function UnclaimedNotice({ turf }: { turf: UnclaimedTurf }) {
  return (
    <section aria-labelledby="unclaimed-title" data-unclaimed-notice="" className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
      <div className="flex gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden />
        <div className="min-w-0">
          <h2 id="unclaimed-title" className="text-[15px] font-semibold text-primary-900">
            {C.title}
          </h2>
          <p className="mt-0.5 text-[14px] leading-snug text-primary-800">{C.body}</p>
        </div>
      </div>
      <details className="group mt-1">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 pl-[26px] text-[14px] font-semibold text-primary-900 underline underline-offset-2 focus-neon [&::-webkit-details-marker]:hidden">
          {C.report}
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-2 pb-1 pl-[26px]">
          <p className="text-[13px] leading-snug text-primary-600">{C.mailNote}</p>
          {(
            [
              [C.wrong, C.wrongBody, unclaimedReportMail("wrong", turf)],
              [C.remove, C.removeBody, unclaimedReportMail("remove", turf)],
            ] as const
          ).map(([label, sub, href]) => (
            <a key={label} href={href} className="block min-h-11 rounded-xl border border-primary-200 bg-white px-3 py-2 hover:border-primary-400 focus-neon">
              <span className="block text-[14px] font-semibold text-primary-900">{label}</span>
              <span className="block text-[13px] leading-snug text-primary-600">{sub}</span>
            </a>
          ))}
          <Link href={unclaimedClaimHref(turf.id)} prefetch={false} className="block min-h-11 rounded-xl border border-primary-200 bg-white px-3 py-2 hover:border-primary-400 focus-neon">
            <span className="block text-[14px] font-semibold text-primary-900">{C.claim}</span>
            <span className="block text-[13px] leading-snug text-primary-600">{C.claimBody}</span>
          </Link>
        </div>
      </details>
    </section>
  );
}
