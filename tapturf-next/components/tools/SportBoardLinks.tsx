import Link from "next/link";
import { SPORT_BOARDS, sportBoardPath } from "@/lib/tools/sportBoards";

/**
 * "Scoreboards by sport": a link to each sport's own scoreboard page
 * (lib/tools/sportBoards.ts) and to the Live Cricket Scorer, so every
 * scoring tool is one tap from the tools hub and from each other. Plain
 * links, drawn on the server.
 */
export function SportBoardLinks({ except, heading = "Scoreboards by sport" }: { except?: string; heading?: string }) {
  const items = [{ href: "/tools/cricket-live-scorer", icon: "🏏", label: "Cricket" }, ...SPORT_BOARDS.filter((b) => b.slug !== except).map((b) => ({ href: sportBoardPath(b), icon: b.icon, label: b.name.replace(/ Scoreboard$/, "") }))];
  return (
    <section aria-labelledby="sport-boards-h" className="mt-10">
      <h2 id="sport-boards-h" className="font-display text-2xl text-primary-900">
        {heading}
      </h2>
      <ul className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="press-tight flex items-center gap-2 min-h-12 rounded-2xl border border-primary-200 bg-white px-3.5 text-[15px] font-semibold text-primary-900 hover:border-accent-400 transition-colors">
              <span aria-hidden>{i.icon}</span>
              <span className="min-w-0 truncate">{i.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
