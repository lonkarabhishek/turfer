import { Gavel, Mail } from "lucide-react";
import { CONTACT_EMAIL } from "@/lib/contact";
import { QUOTA_COPY, moreMailto, quotaLeft, quotaLine, type Quota } from "@/lib/auction/quota";

/**
 * What the signed-in account has this month, on the create page
 * (lib/auction/quota.ts has the rule and every word; the site owner, 8 Dec
 * 2026: 2 auctions a month, "If they want more, ask them to contact us";
 * 11 Dec: more may cost a reasonable amount, said as an example, and the
 * limit is there to prevent misuse and spam).
 * With some left: one quiet line and where to write for more. With none
 * left: a card that says so, when the next month opens, and a button that
 * opens an email to TapTurf with the account's username in it. Nothing for
 * an account that is not counted. No hooks: it draws what it is given.
 */
export function QuotaNote({ quota, username, cardRef }: { quota: Quota; username?: string | null; cardRef?: React.Ref<HTMLDivElement> }) {
  if ("own" in quota) return null;
  const href = moreMailto(CONTACT_EMAIL, username);
  if (quotaLeft(quota) > 0) {
    return (
      <p className="rounded-2xl border border-primary-200 px-4 py-3 text-[13px] leading-snug text-primary-600" data-auction-quota="left">
        <span className="font-semibold text-primary-900">{quotaLine(quota)}</span> {QUOTA_COPY.more}{" "}
        <a href={href} className="font-semibold text-accent-700 underline decoration-accent-300 underline-offset-4 hover:text-accent-800">
          {CONTACT_EMAIL}
        </a>
      </p>
    );
  }
  return (
    <div ref={cardRef} tabIndex={-1} role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 focus:outline-none focus:ring-2 focus:ring-amber-400" data-auction-quota="none">
      <p className="flex items-center gap-2 text-[16px] font-bold leading-snug text-primary-900">
        <Gavel className="h-5 w-5 shrink-0 text-amber-700" aria-hidden />
        {QUOTA_COPY.noneTitle}
      </p>
      <p className="mt-1.5 text-[14px] leading-snug text-primary-800">{quotaLine(quota)}</p>
      <p className="mt-1 text-[14px] leading-snug text-primary-800">{QUOTA_COPY.more}</p>
      <p className="mt-1 text-[13px] leading-snug text-primary-600">{QUOTA_COPY.why}</p>
      <a href={href} className="press-tight mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary-900 px-5 text-[15px] font-semibold text-white hover:bg-primary-700 sm:w-auto">
        <Mail className="h-4 w-4" aria-hidden />
        {QUOTA_COPY.moreCta}
      </a>
      <p className="mt-2 text-[12px] leading-snug text-primary-600">
        Or write to <span className="font-semibold text-primary-800 [overflow-wrap:anywhere]">{CONTACT_EMAIL}</span> from any email app.
      </p>
    </div>
  );
}
