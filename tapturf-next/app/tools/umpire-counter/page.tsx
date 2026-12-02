import type { Metadata } from "next";
import Link from "next/link";
import { ToolPage } from "@/components/tools/ToolPage";
import { UmpireCounter } from "@/components/tools/UmpireCounter";
import { toolBySlug, TOOLS_BASE } from "@/lib/tools/registry";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";

const tool = toolBySlug("umpire-counter")!;
const URL = `${TOOLS_BASE}/${tool.slug}`;

export const metadata: Metadata = {
  title: { absolute: tool.title },
  description: tool.description,
  alternates: { canonical: URL },
  robots: ROBOTS_INDEX,
  openGraph: { ...OG_BASE, title: tool.title, description: tool.description, url: URL, images: [DEFAULT_OG_IMAGE] },
  twitter: TWITTER_CARD,
};

const FAQ = [
  {
    q: "How do I count balls and overs with it?",
    a: "Tap Ball for every ball of the over. The counter shows the over and the ball, and tells you when the over is done. Wide, No ball and Wicket have their own buttons, and byes, leg byes and dead balls are one tap away.",
  },
  {
    q: "What if I tap the wrong button?",
    a: "Tap Undo. It takes back the last tap, and you can keep tapping it to go further back. The tap you took back stays in the activity, marked as taken back, so the record is complete.",
  },
  {
    q: "Can I use my ground's rules?",
    a: "Yes. Under Rules you can set the balls in an over, the overs in the innings and the wickets that end it, and choose whether a wide or a no-ball is bowled again or counts as a ball. You can also turn the free hit reminder off.",
  },
  {
    q: "How does it help settle a dispute?",
    a: "The Activity list shows every tap with the time it was made and where the count stood after it. You can show it on your phone, copy it, or send it to the group on WhatsApp.",
  },
  {
    q: "Does it work without a network?",
    a: "Yes. Once you have opened the page with a network, your phone keeps a copy of it, so it opens again at a ground with no signal. The count is saved on your phone after every tap, so closing the page or a reload does not lose it.",
  },
  {
    q: "Is anything sent to TapTurf?",
    a: "No. The taps, the times and the rules stay in your browser. New match clears them.",
  },
];

export default function Page() {
  return (
    <ToolPage
      tool={tool}
      compact
      intro="Count balls, overs, wickets and extras with one thumb. Every tap is saved with its time."
      explainer={[
        {
          title: "Built for the umpire's hand",
          body: (
            <>
              <p>
                The big button is the ball. Wide, No ball and Wicket sit right under it, and Undo under those, so you can hold the phone in one hand and never look for a button. Your phone buzzes on every tap where the browser allows it, with a longer buzz when the over is done, and the screen stays on while the page is open.
              </p>
              <p>
                The counter keeps the balls, not the runs. To score the match ball by ball, use the{" "}
                <Link href="/tools/cricket-live-scorer" className="text-accent-700 font-semibold hover:underline">
                  live cricket scorer
                </Link>
                , and start with the{" "}
                <Link href="/tools/cricket-toss" className="text-accent-700 font-semibold hover:underline">
                  toss
                </Link>
                .
              </p>
            </>
          ),
        },
      ]}
      faq={FAQ}
    >
      <UmpireCounter cta={tool.cta} />
    </ToolPage>
  );
}
