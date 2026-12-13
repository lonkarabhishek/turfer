import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccount } from "@/components/account/DeleteAccount";
import { CLOSE_COPY, CLOSE_DAYS } from "@/lib/account/close";

// Deleting your own TapTurf account (the site owner, 13 Dec 2026: "Can you also enable Account Deletion on the
// website? Which we can use in our app as well?"). One address for everyone: the Me tab links here, the app can
// open it, and it is the address an app store asks for. It says how it works to anyone, and does it for whoever
// is logged in (components/account/DeleteAccount.tsx; lib/account/close.ts has the rule and the words).
//
// Not a search page: noindex, and in no sitemap. Its title and description are its own and new; no other page's
// head changes.
export const metadata: Metadata = {
  title: { absolute: "Delete your account | TapTurf" },
  description: `How to delete your TapTurf account, what is deleted and what stays. You have ${CLOSE_DAYS} days to change your mind.`,
  robots: { index: false, follow: true },
  alternates: { canonical: "https://www.tapturf.in/delete-account" },
};

export default function DeleteAccountPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-28 pt-6 sm:pt-10">
      <h1 className="font-display text-[26px] font-bold leading-tight text-gray-900">{CLOSE_COPY.title}</h1>
      <div className="mt-4">
        <DeleteAccount />
      </div>
      <p className="mt-5 text-[13px] leading-relaxed text-gray-500">
        What we keep and for how long is in our{" "}
        <Link href="/privacy#rights" className="font-medium text-gray-700 underline underline-offset-2">
          privacy policy
        </Link>
        .
      </p>
    </main>
  );
}
