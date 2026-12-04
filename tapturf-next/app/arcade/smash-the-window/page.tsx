import type { Metadata } from "next";
import Link from "next/link";
import { SmashGame } from "@/components/arcade/SmashGame";
import { ARCADE_BASE, arcadeGame } from "@/lib/arcade/games";
import { SLIPPERS_AT } from "@/lib/arcade/smash";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";

const game = arcadeGame("smash-the-window")!;
const URL = `${ARCADE_BASE}/${game.slug}`;

export const metadata: Metadata = {
  title: { absolute: game.title },
  description: game.description,
  alternates: { canonical: URL },
  robots: ROBOTS_INDEX,
  openGraph: { ...OG_BASE, title: game.title, description: game.description, url: URL, images: [DEFAULT_OG_IMAGE] },
  twitter: TWITTER_CARD,
};

export default function Page() {
  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-5 md:py-10">
      <header className="mb-4 text-center">
        <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-accent-600">
          <Link href="/arcade" className="hover:underline">
            TapTurf Arcade
          </Link>
        </p>
        <h1 className="font-display tracking-tight text-primary-900 text-[26px] sm:text-4xl leading-[1.1] mt-1">{game.name}</h1>
      </header>

      <SmashGame />

      <div className="mt-8 max-w-[460px] mx-auto space-y-3 text-[15px] leading-relaxed text-primary-700">
        <h2 className="text-[18px] font-bold text-primary-900">How to play</h2>
        <p>You have a bat and all the tennis balls you want. Tap a window and the ball goes there. Every broken window is points, and so are the flowerpots, the parked car (once its alarm stops, it can go off again) and uncle himself when he walks the roof.</p>
        <p>Hit without a miss and the combo grows: every five in a row adds one to the multiplier, up to five times the points. A window that glows gold pays three times. Tapping the wall or a window that is already broken is a miss, and the combo starts over.</p>
        <p>
          At {SLIPPERS_AT} hits uncle has had enough and starts throwing his chappals. Tap one in the air to bat it away. Let three land and the game is over. Smash a whole building and a bigger one takes its place.
        </p>
        <p>The more windows you smash across your games, the sillier the balls and bats you unlock. Then share your score and see who on your team can beat it.</p>
        <p className="text-[13px] text-primary-500">
          It is a game: please keep the real tennis ball away from the real neighbour. For the real thing,{" "}
          <Link href="/turfs" className="text-accent-700 font-semibold hover:underline">
            find a turf near you
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
