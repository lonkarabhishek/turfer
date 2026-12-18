import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/contact";
import { CLAIM_APP_LINE } from "@/lib/appFaq";

// Contact and support (the site owner, 16 Dec 2026: a page for the App Store's Support URL). One page of how to reach
// TapTurf, for the website and the app. Kept out of search: it is a page to be sent to, not found.
const UPDATED = "2026-12-16";

export const metadata: Metadata = {
  title: { absolute: "Contact and support | TapTurf" },
  description: "How to reach TapTurf: help with the app or the website, your account, a turf listing, or reporting something.",
  alternates: { canonical: "https://www.tapturf.in/contact" },
  robots: { index: false, follow: true },
};

const Email = () => <a href={CONTACT_MAILTO}>{CONTACT_EMAIL}</a>;

const SECTIONS: LegalSection[] = [
  {
    id: "email",
    title: "Write to us",
    body: (
      <p>
        Email <Email /> for anything about TapTurf: the app, the website, your account, a game, a live score, a
        tournament or an auction. Tell us which page or screen it is about and, if you can, add a screenshot. We
        reply by email, usually within a day.
      </p>
    ),
  },
  {
    id: "report",
    title: "Report something or someone",
    body: (
      <p>
        In the app, use Report on a player&rsquo;s profile, a join request or a game page, or &ldquo;Report
        this&rdquo; on a live score, a tournament or an auction. On the website, or for anything else, email{" "}
        <Email /> with the link. We look at every report within 24 hours. If your name is on someone else&rsquo;s
        scorecard and you want it off, use &ldquo;Remove my name&rdquo; on that scorecard in the app, or email us
        its link.
      </p>
    ),
  },
  {
    id: "account",
    title: "Your account and your data",
    body: (
      <p>
        You can delete your account yourself on the <Link href="/delete-account">Delete your account</Link> page
        or in the app under Settings. What we keep and why is in our <Link href="/privacy">Privacy Policy</Link>.
      </p>
    ),
  },
  {
    id: "owners",
    title: "Turf owners",
    body: (
      <p>
        To claim your turf, sign in on <Link href="/my">myTapturf</Link> and search for it under &ldquo;Claim a
        turf&rdquo;. {CLAIM_APP_LINE} To correct or remove a listing, email <Email /> from an address or number we can check.
      </p>
    ),
  },
];

export default function ContactPage() {
  return (
    <LegalPage
      title="Contact and support"
      intro="Questions, problems or reports: write to us and we reply by email."
      updated={UPDATED}
      sections={SECTIONS}
      sibling={{ href: "/terms", label: "Terms of Service" }}
    />
  );
}
