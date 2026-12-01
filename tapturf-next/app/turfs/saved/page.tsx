import type { Metadata } from "next";
import { SavedTurfs } from "@/components/myTurfs/SavedTurfs";
import { MY_TURFS_COPY } from "@/lib/myTurfs/store";

// A visitor's own favourites and recently viewed turfs, drawn in the browser from what it keeps
// (lib/myTurfs/store.ts). The page is the same empty shell for everyone, so it is static, and it is
// about one person's phone, so it is kept out of search.
export const metadata: Metadata = {
  title: { absolute: "Your turfs | TapTurf" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 md:py-10">
      <h1 className="text-[28px] md:text-[36px] font-bold text-primary-900 font-serif leading-tight">{MY_TURFS_COPY.pageTitle}</h1>
      <p className="mt-2 max-w-2xl text-[14px] text-primary-600 leading-relaxed">{MY_TURFS_COPY.pageLead}</p>
      <div className="mt-8">
        <SavedTurfs />
      </div>
    </div>
  );
}
