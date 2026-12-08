import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { FAQ_HEADING, FAQ_LINE, tournamentFaq, type FaqInput } from "@/lib/tournament/faq";

/**
 * "Questions people ask" on a tournament's page (the site owner, 8 Dec
 * 2026; lib/tournament/faq.ts has every question and answer, built from
 * this tournament's own settings, and Ask TapTurf on the page says the
 * same words). Each question folds open with the browser's own
 * <details>, so it works with no script and a screen reader reads it as
 * it is. Under the page's sections, above the Ask entry, on every tab of
 * a phone. Body text only: nothing here is in the page's head or its
 * structured data.
 */
export function TournamentFaq({ input }: { input: FaqInput }) {
  const items = tournamentFaq(input);
  return (
    <section aria-labelledby="t-faq" className="mx-auto mt-8 max-w-5xl" data-tournament-faq="">
      <h2 id="t-faq" className="text-[16px] lg:text-[20px] font-bold text-primary-900">
        {FAQ_HEADING}
      </h2>
      <p className="mt-0.5 text-[13px] leading-snug text-primary-500">{FAQ_LINE}</p>
      <div className="mt-3 divide-y divide-primary-100 rounded-2xl border border-primary-200 bg-white">
        {items.map((x) => (
          <details key={x.id} className="group px-4" data-faq={x.id}>
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 py-2 text-[15px] font-semibold text-primary-900 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">{x.q}</span>
              <ChevronDown className="h-5 w-5 shrink-0 text-primary-400 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <div className="pb-4 text-[14px] leading-relaxed text-primary-700">
              <p>{x.a}</p>
              {x.link && (
                <Link href={x.link.href} prefetch={false} className="mt-1 inline-flex min-h-[44px] items-center font-semibold text-accent-700 underline decoration-accent-300 underline-offset-4 hover:text-accent-800">
                  {x.link.label}
                </Link>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
