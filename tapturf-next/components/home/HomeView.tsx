import { AppAnnounce } from "@/components/app/AppAnnounce";
import { getHomeData } from "@/lib/home/data";
import { MyTurfsRows } from "@/components/myTurfs/MyTurfsRows";
import { AskPageContext } from "@/components/ask/AskPageContext";
import { scopeHome } from "@/lib/home/select";
import { homeJsonLd } from "@/lib/seo/pageMetadata";
import { cityLineFor } from "@/lib/cityLine";
import { HomeShell } from "./HomeShell";
import { TopTurfsByCity } from "./TopTurfsByCity";
import { EveryCityList } from "./EveryCityList";
import { OpenGames } from "./OpenGames";
import { SportGrid } from "./SportGrid";
import { NearMeBand } from "./NearMeBand";
import { ToolsRow } from "./ToolsRow";
import { GuidesRow } from "./GuidesRow";
import { FinalBand } from "./FinalBand";
import { ClosingLine } from "./ClosingLine";
import { plural } from "@/lib/home/format";
import { jsonLdHtml } from "@/lib/seo/jsonLd";
import { tagShownList } from "@/lib/queries/listScope";

/**
 * The home, for one city or all of India. `requested` is the city from
 * the URL the proxy rewrote to (app/c/[city]), or null for the public
 * all-India page, which only crawlers get at /: humans without a
 * confirmed city get the pick screen (app/c/pick) instead. Never reads
 * cookies or headers, so every variant stays a static ISR page.
 *
 * City view: that city's hero, top turfs, games and sports, then every
 * other city nearest first under "Turfs in other cities" (folded). All-India view: the
 * national picks with each city named, then every city biggest first.
 */
export async function HomeView({ requested }: { requested: string | null }) {
  const d = await getHomeData();
  const s = scopeHome(d, requested);
  // A city with no live turfs shows a nearby city's (or India's): its posts purge this page too.
  await tagShownList(requested, s.scope);
  const line = cityLineFor(s.scope, "#all-cities", "/");
  const india = s.scope.kind === "india";

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(homeJsonLd(d)) }} />
      <div id="tt-scope" data-scope={requested ?? ""} hidden />
      {/* Ask follows the city on screen (a fallback view shows a nearby one). */}
      <AskPageContext city={s.scope.kind === "city" ? s.scope.id : null} />

      {/* Visitors: the hero. Signed in: LoggedInHome. Everything below is shared. */}
      <HomeShell hero={s.hero} scope={s.scope} line={line} />

      {s.strip.tiles.length > 0 && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 md:mt-10">
          <TopTurfsByCity scope={s.scope} tiles={s.strip.tiles} n={s.strip.n} curated={s.strip.curated} spotlight={s.spotlight} />
        </div>
      )}

      <OpenGames scope={s.scope} rows={s.games.rows} inScope={s.games.inScope} total={s.games.total} />

      {/* The app's announcement, the home page's own place for it: shown only while this place is off the screen. */}
      <AppAnnounce slot />

      <SportGrid scope={s.scope} primary={s.sports.primary} more={s.sports.more} inCity={s.sports.inCity} />

      {/* This browser's own favourites and recently viewed turfs; nothing for anyone with neither. */}
      <MyTurfsRows />

      {s.cityList.rows.length > 0 && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 mt-12">
          {india ? (
            <EveryCityList
              title="Every city on TapTurf"
              caption={`${plural(s.cityList.total, "city", "cities")}, biggest first.`}
              rows={s.cityList.rows}
              total={s.cityList.total}
            />
          ) : (
            <EveryCityList
              title="Turfs in other cities"
              caption={`${plural(s.cityList.total, "city", "cities")}, nearest first`}
              rows={s.cityList.rows}
              total={s.cityList.total}
              showKm
              folded
            />
          )}
        </section>
      )}

      <NearMeBand pins={d.pins} />
      <ToolsRow />
      <GuidesRow posts={d.posts} />
      <FinalBand />
      <ClosingLine />
    </>
  );
}
