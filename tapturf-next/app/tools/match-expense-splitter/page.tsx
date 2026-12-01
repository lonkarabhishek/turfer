import type { Metadata } from "next";
import Link from "next/link";
import { ToolPage } from "@/components/tools/ToolPage";
import { ExpenseSplitter } from "@/components/tools/ExpenseSplitter";
import { toolBySlug, TOOLS_BASE } from "@/lib/tools/registry";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";

const tool = toolBySlug("match-expense-splitter")!;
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
    q: "How do I split the turf cost between players?",
    a: "Set how many played, type what was paid (the turf, balls, water) and pick who paid each one. The tool shows what every player owes and who pays whom, so the people who paid get their money back.",
  },
  {
    q: "What if the total does not divide evenly?",
    a: "Everyone owes the same round amount in whole rupees, and one of the players who paid covers the few rupees left over. The summary says so in one line.",
  },
  {
    q: "Can I share the split with my group?",
    a: "Yes. Share summary sends it as plain text to WhatsApp or any app, with a link that opens the same split here. The names and amounts travel inside that link itself; nothing is uploaded to TapTurf.",
  },
  {
    q: "Does it collect or move any money?",
    a: "No. It only does the maths. Players pay each other the way they already do.",
  },
  {
    q: "Is anything saved?",
    a: "The split you are typing is kept in this browser so a reload does not lose it. Start over clears it. Nothing is sent to TapTurf.",
  },
];

export default function Page() {
  return (
    <ToolPage
      tool={tool}
      intro="Set how many played, add what was paid and who paid it, and see what each player owes and who pays whom. Share the summary with your group in one tap."
      explainer={[
        {
          title: "Who pays whom",
          body: (
            <>
              <p>
                One person usually pays the turf and someone else brings the balls or the water. Add each of those with who paid it. Every player owes the same share, and the tool works out a short list of payments that settles it: the people who paid nothing pay the people who paid more than their share.
              </p>
              <p>
                Still picking sides? Use the{" "}
                <Link href="/tools/cricket-team-generator" className="text-accent-700 font-semibold hover:underline">
                  team generator
                </Link>{" "}
                first, and the{" "}
                <Link href="/tools/cricket-toss" className="text-accent-700 font-semibold hover:underline">
                  toss
                </Link>{" "}
                to start the match.
              </p>
            </>
          ),
        },
      ]}
      faq={FAQ}
    >
      <ExpenseSplitter cta={tool.cta} />
    </ToolPage>
  );
}
