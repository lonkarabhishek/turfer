import type { Metadata } from "next";
import Link from "next/link";
import { CorporateForm } from "@/components/corporate/CorporateForm";
import { AI_FIELDS, aiPrompt, exampleRequest, prefillLink } from "@/lib/corporate/prefill";
import { AI_NOTES, CORPORATE_COPY as C, CORPORATE_META, CORPORATE_PATH, addDays, indiaDay } from "@/lib/corporate/request";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, SITE_URL, TWITTER_CARD } from "@/lib/seo/defaults";

// "Book Turf For Corporate matches" (the site owner, 8 Dec 2026): someone from an office says who they are and what
// turf they need; TapTurf's team is emailed it, looks for a turf by hand and replies by email
// (lib/corporate/request.ts has what a request is and every word; components/corporate/CorporateForm.tsx the form).
// Made to be read by an assistant too: the prompt at the top, the form's plain controls, and "For AI assistants"
// under it are all in the first render. The title and the description are the site owner's to approve before this
// goes live. No read of the database: the page is static, rebuilt once a day so the example's day is never past.

export const revalidate = 86400;

export const metadata: Metadata = {
  title: CORPORATE_META.title,
  description: CORPORATE_META.description,
  alternates: { canonical: CORPORATE_PATH },
  robots: ROBOTS_INDEX,
  openGraph: { ...OG_BASE, title: `${CORPORATE_META.title} | TapTurf`, description: CORPORATE_META.description, url: CORPORATE_PATH, images: [DEFAULT_OG_IMAGE] },
  twitter: TWITTER_CARD,
};

/** A day three weeks on for the example link (worked out when the page is built, never in a browser). */
const exampleDayNow = () => addDays(indiaDay(Date.now()), 21);

export default function CorporateTurfPage() {
  const exampleDay = exampleDayNow();
  const prompt = aiPrompt(SITE_URL, exampleDay);
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <nav aria-label="Breadcrumb" className="text-[13px] text-primary-500">
        <Link href="/" className="hover:text-primary-800 hover:underline">
          Home
        </Link>
        <span aria-hidden> / </span>
        <span className="text-primary-700">Corporate matches</span>
      </nav>

      <header className="mt-3">
        <h1 className="font-display text-[30px] font-bold leading-[1.1] tracking-tight text-primary-900 sm:text-[40px]">{C.title}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-primary-700 sm:text-[17px]">{C.lead}</p>
        <ol className="mt-5 grid gap-3 sm:grid-cols-3">
          {C.steps.map(([title, line], i) => (
            <li key={title} className="rounded-2xl border border-primary-200 bg-white p-4">
              <p className="flex items-center gap-2 text-[15px] font-bold text-primary-900">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-900 text-[12px] font-bold text-white">{i + 1}</span>
                {title}
              </p>
              <p className="mt-1.5 text-[14px] leading-snug text-primary-600">{line}</p>
            </li>
          ))}
        </ol>
      </header>

      <div className="mt-6">
        <CorporateForm prompt={prompt} />
      </div>

      {/* For an assistant reading the page: what it is, how to prepare the form, and what not to do. */}
      <section className="mt-10 rounded-3xl border border-primary-200 bg-white p-4 sm:p-6" aria-labelledby="for-assistants" id="assistants">
        <h2 id="for-assistants" className="font-display text-[18px] font-bold text-primary-900">
          {AI_NOTES.title}
        </h2>
        {AI_NOTES.lines.map((l) => (
          <p key={l} className="mt-2 text-[14px] leading-relaxed text-primary-700">
            {l}
          </p>
        ))}
        <h3 className="mt-4 text-[13px] font-semibold text-primary-800">{AI_NOTES.fields}</h3>
        <dl className="mt-1.5 divide-y divide-primary-100 text-[13px] leading-snug">
          {AI_FIELDS.map((f) => (
            <div key={f.key} className="flex gap-3 py-1.5">
              <dt className="w-20 shrink-0 font-mono font-semibold text-primary-900">{f.key}</dt>
              <dd className="min-w-0 text-primary-700 [overflow-wrap:anywhere]">
                {f.what}
                {f.optional ? " (optional)" : ""}
              </dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-4 text-[13px] font-semibold text-primary-800">{AI_NOTES.example}</h3>
        <p className="mt-1.5 rounded-xl bg-primary-50 p-3 font-mono text-[12px] leading-relaxed text-primary-800 [overflow-wrap:anywhere]">{prefillLink(SITE_URL, exampleRequest(exampleDay))}</p>
      </section>
    </main>
  );
}
