import type { ReactNode } from "react";
import { CircleDollarSign, Coins, Gavel, MapPin, Radio, Trophy, Users, Wrench } from "lucide-react";
import type { Chapter } from "@/lib/appWaitlist/waitlist";
import { SIDE_ART, shotOf, type ShotKey } from "@/lib/appWaitlist/shots";

/**
 * The pictures on the app's page: a phone's outline with, inside it, a real
 * screen of the iPhone build where the site owner supplied one
 * (lib/appWaitlist/shots.ts names each; Screen below shows it), and a
 * drawing everywhere else. Each drawing is a small poster for one chapter of
 * the story (a pitch and a pin, a circle of players, a ball by ball over, a
 * bracket, a gavel), made of CSS and SVG: no image file, so nothing to
 * download and nothing blurred on any screen. A drawing is decorative
 * (aria-hidden): the words beside it say what it means. A real screen is
 * named to a screen reader by its own words (Phone's `label`).
 */

/** A phone's outline. `children` is what is shown where its screen is; `label` names a real screen, and without it the phone is decoration. */
export function Phone({ children, className = "", tone = "dark", label }: { children: ReactNode; className?: string; tone?: "dark" | "glow"; label?: string }) {
  return (
    <div {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} className={`relative aspect-[9/19] [container-type:inline-size] rounded-[13%/6.2%] p-[2.6%] bg-gradient-to-b from-[#3a3f3c] via-[#141816] to-[#2b302d] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.08)_inset] ${tone === "glow" ? "app-phone-glow" : ""} ${className}`}>
      <div className="relative h-full w-full overflow-hidden rounded-[11.5%/5.4%] bg-[#050806] text-[11cqw] leading-tight">
        {children}
        <span className="absolute left-1/2 top-[2.2%] h-[2.9%] w-[30%] -translate-x-1/2 rounded-full bg-black" />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-transparent to-white/[0.07]" />
      </div>
    </div>
  );
}

const Scene = ({ children, from = "#0B3B22", to = "#030604" }: { children: ReactNode; from?: string; to?: string }) => (
  <div className="absolute inset-0" style={{ background: `radial-gradient(120% 70% at 50% 18%, ${from} 0%, ${to} 70%)` }}>
    {children}
  </div>
);

const Word = ({ children }: { children: ReactNode }) => <p className="absolute inset-x-0 bottom-[9%] text-center text-[0.62em] font-bold uppercase tracking-[0.28em] text-white/45">{children}</p>;

/** The hero's drawing: a floodlit pitch from above, and the words. */
export function HeroArt() {
  return (
    <Scene from="#0F5A31">
      <svg viewBox="0 0 180 380" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="app-hero-light" cx="0.5" cy="0.42" r="0.6">
            <stop offset="0" stopColor="#4ADE80" stopOpacity="0.55" />
            <stop offset="1" stopColor="#4ADE80" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="180" height="380" fill="url(#app-hero-light)" />
        <g fill="none" stroke="#DCFCE7" strokeOpacity="0.5" strokeWidth="1.2">
          <rect x="26" y="70" width="128" height="240" rx="10" />
          <line x1="26" y1="190" x2="154" y2="190" />
          <circle cx="90" cy="190" r="26" />
          <rect x="62" y="70" width="56" height="30" />
          <rect x="62" y="280" width="56" height="30" />
        </g>
        <circle cx="90" cy="190" r="5" fill="#F5C542" />
        <circle cx="90" cy="190" r="11" fill="none" stroke="#F5C542" strokeOpacity="0.5" className="app-pulse" />
      </svg>
      <div className="absolute inset-x-0 top-[12%] text-center">
        <p className="text-[0.6em] font-bold uppercase tracking-[0.3em] text-accent-300">TapTurf</p>
      </div>
      <Word>Coming soon</Word>
    </Scene>
  );
}

function Turfs() {
  return (
    <Scene>
      <svg viewBox="0 0 180 380" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="#86EFAC" strokeOpacity="0.28">
          {[40, 74, 108, 142].map((r) => (
            <circle key={r} cx="90" cy="176" r={r} />
          ))}
        </g>
        <g fill="#22C55E">
          <circle cx="48" cy="118" r="4" opacity="0.7" />
          <circle cx="136" cy="230" r="4" opacity="0.55" />
          <circle cx="60" cy="262" r="3.5" opacity="0.45" />
          <circle cx="140" cy="108" r="3" opacity="0.4" />
        </g>
      </svg>
      <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 text-accent-300 app-bob">
        <MapPin className="h-[2.6em] w-[2.6em] drop-shadow-[0_0_18px_rgba(74,222,128,0.8)]" strokeWidth={1.8} fill="rgba(34,197,94,0.25)" />
      </div>
      <Word>Near you</Word>
    </Scene>
  );
}

function Games() {
  // Ten places round the centre circle; seven taken.
  const spots = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    return { x: 90 + 54 * Math.cos(a), y: 176 + 54 * Math.sin(a), on: i < 7 };
  });
  return (
    <Scene from="#0C4427">
      <svg viewBox="0 0 180 380" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
        <circle cx="90" cy="176" r="54" fill="none" stroke="#DCFCE7" strokeOpacity="0.18" strokeDasharray="3 5" />
        {spots.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r="9" fill={s.on ? "#22C55E" : "transparent"} stroke={s.on ? "#BBF7D0" : "#DCFCE7"} strokeOpacity={s.on ? 0.9 : 0.4} strokeWidth="1.4" strokeDasharray={s.on ? undefined : "2.5 2.5"} />
        ))}
        <circle cx="90" cy="176" r="15" fill="#F5C542" opacity="0.95" />
        <path d="M 82 176 h 16 M 90 168 v 16" stroke="#3B2A05" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <Word>Game on</Word>
    </Scene>
  );
}

function Players() {
  const dots = [
    [90, 150, 17, "#22C55E"],
    [48, 196, 12, "#38BDF8"],
    [132, 204, 13, "#F5C542"],
    [66, 250, 10, "#F472B6"],
    [120, 118, 9, "#A78BFA"],
    [110, 262, 9, "#FB923C"],
  ] as const;
  return (
    <Scene from="#0A3A3F">
      <svg viewBox="0 0 180 380" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
        <g stroke="#DCFCE7" strokeOpacity="0.25" strokeWidth="1">
          {dots.slice(1).map(([x, y], i) => (
            <line key={i} x1="90" y1="150" x2={x} y2={y} />
          ))}
        </g>
        {dots.map(([x, y, r, c], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill={c} opacity="0.92" />
            <circle cx={x} cy={y - r * 0.18} r={r * 0.34} fill="#03130A" opacity="0.55" />
            <path d={`M ${x - r * 0.58} ${y + r * 0.62} a ${r * 0.58} ${r * 0.5} 0 0 1 ${r * 1.16} 0`} fill="#03130A" opacity="0.55" />
          </g>
        ))}
      </svg>
      <div className="absolute right-[14%] top-[22%] text-white/50">
        <Users className="h-[1.2em] w-[1.2em]" />
      </div>
      <Word>Your Turfers</Word>
    </Scene>
  );
}

function Live() {
  const balls = ["1", "4", "•", "6", "W", "2"];
  return (
    <Scene from="#3B0D12" to="#050304">
      <div className="absolute inset-x-0 top-[17%] flex items-center justify-center gap-[0.4em] text-[0.62em] font-bold uppercase tracking-[0.24em] text-hot-400">
        <Radio className="h-[1.3em] w-[1.3em] app-pulse" />
        Live
      </div>
      <div className="absolute inset-x-[10%] top-[36%] grid grid-cols-3 gap-[7%]">
        {balls.map((b, i) => (
          <span
            key={i}
            className={`flex aspect-square items-center justify-center rounded-full text-[1.05em] font-extrabold ${b === "W" ? "bg-hot-500 text-white" : b === "6" ? "bg-[#7C3AED] text-white" : b === "4" ? "bg-accent-500 text-white" : "bg-white/10 text-white/85"}`}
          >
            {b}
          </span>
        ))}
      </div>
      <Word>Ball by ball</Word>
    </Scene>
  );
}

function Tournament() {
  return (
    <Scene from="#3A2A06" to="#060502">
      <svg viewBox="0 0 180 380" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="#FDE68A" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 30 268 v -22 h 30 v 22 M 45 246 v -24 h 45" />
          <path d="M 150 268 v -22 h -30 v 22 M 135 246 v -24 h -45" />
          <path d="M 90 222 v -30" />
        </g>
        <g fill="#FDE68A" fillOpacity="0.85">
          {[30, 60, 120, 150].map((x) => (
            <rect key={x} x={x - 9} y="270" width="18" height="8" rx="3" />
          ))}
        </g>
      </svg>
      <div className="absolute left-1/2 top-[33%] -translate-x-1/2 -translate-y-1/2 text-amber-300 app-bob">
        <Trophy className="h-[2.7em] w-[2.7em] drop-shadow-[0_0_20px_rgba(245,197,66,0.7)]" strokeWidth={1.6} />
      </div>
      <Word>Champions</Word>
    </Scene>
  );
}

function Auction() {
  return (
    <Scene from="#2A1150" to="#040208">
      <div className="absolute inset-x-[16%] bottom-[24%] flex items-end justify-between gap-[5%] h-[26%]">
        {[38, 52, 61, 78, 100].map((h, i) => (
          <span key={i} className="flex-1 rounded-t-[0.3em] bg-gradient-to-t from-[#7C3AED]/40 to-[#C4B5FD]" style={{ height: `${h}%`, opacity: 0.45 + i * 0.13 }} />
        ))}
      </div>
      <div className="absolute left-1/2 top-[30%] -translate-x-1/2 -translate-y-1/2 text-violet-200 app-knock">
        <Gavel className="h-[2.6em] w-[2.6em] drop-shadow-[0_0_20px_rgba(167,139,250,0.8)]" strokeWidth={1.6} />
      </div>
      <p className="absolute left-1/2 top-[47%] -translate-x-1/2 -rotate-6 rounded-[0.4em] border-2 border-amber-300 px-[0.7em] py-[0.15em] text-[0.8em] font-black uppercase tracking-[0.18em] text-amber-300">Sold</p>
      <Word>Going once</Word>
    </Scene>
  );
}

function Tools() {
  const tiles = [
    { icon: Coins, c: "#F5C542" },
    { icon: Users, c: "#38BDF8" },
    { icon: CircleDollarSign, c: "#4ADE80" },
    { icon: Trophy, c: "#FB923C" },
    { icon: Radio, c: "#F87171" },
    { icon: Wrench, c: "#C4B5FD" },
  ];
  return (
    <Scene from="#10313A">
      <div className="absolute inset-x-[13%] top-[24%] grid grid-cols-2 gap-[9%]">
        {tiles.map((t, i) => (
          <span key={i} className="flex aspect-square items-center justify-center rounded-[26%] border border-white/10 bg-white/[0.06]" style={{ color: t.c }}>
            <t.icon className="h-[1.5em] w-[1.5em]" strokeWidth={1.8} />
          </span>
        ))}
      </div>
      <Word>Kit bag</Word>
    </Scene>
  );
}

const ART: Record<Chapter["art"], () => ReactNode> = { turfs: Turfs, games: Games, players: Players, live: Live, tournament: Tournament, auction: Auction, tools: Tools };

/** One chapter's drawing. */
export function ChapterArt({ art }: { art: Chapter["art"] }) {
  const Draw = ART[art];
  return <Draw />;
}

/**
 * What goes inside a phone: the real screen for that place when there is
 * one, else its drawing. The picture fills the frame from the top (an
 * iPhone screen is a little taller than the frame, so its last few points
 * are cut, never its top), is named by the frame's own label, and is
 * fetched only as it nears the screen, but for the hero's three, which are
 * in view from the start.
 */
export function Screen({ at }: { at: ShotKey }) {
  const shot = shotOf(at);
  if (!shot) return at === "hero" ? <HeroArt /> : <ChapterArt art={at === "hero-left" || at === "hero-right" ? SIDE_ART[at] : at} />;
  // eslint-disable-next-line @next/next/no-img-element -- a fixed local file in a frame of its own size; nothing for the image optimiser to do, and the page stays free of its script.
  return <img src={shot.src} alt="" loading={at.startsWith("hero") ? "eager" : "lazy"} decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover object-top" data-app-shot={at} />;
}
