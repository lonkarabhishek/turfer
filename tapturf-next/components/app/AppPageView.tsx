import Link from "next/link";
import { Smartphone } from "lucide-react";
import { APP_COPY, CHAPTERS, countWords, statsShown, type AppState } from "@/lib/appWaitlist/waitlist";
import { ChapterArt, HeroArt, Phone } from "./AppArt";
import { FoundingBadge } from "./FoundingBadge";
import { HeroCtas } from "./HeroCtas";
import { Reveal } from "./Reveal";
import { WaitlistForm } from "./WaitlistForm";

/**
 * The app's coming-soon page, drawn from one state (app/app/page.tsx reads
 * it; lib/appWaitlist/waitlist.ts has every word). A server component with
 * four client parts: the hero's buttons, the blocks that rise into place,
 * and the waitlist. No screenshot of the app: the phones hold drawings.
 */

const KICKER = "text-[12px] font-bold uppercase tracking-[0.26em] text-accent-400";

export function AppPageView({ state }: { state: AppState }) {
  const stats = statsShown(state);
  const stores = [
    { key: "ios", word: APP_COPY.ios, url: state.ios, get: "Get it on the App Store" },
    { key: "android", word: APP_COPY.android, url: state.android, get: "Get it on Google Play" },
  ];

  return (
    <div className="overflow-x-clip bg-[#040705] text-white">
      <noscript>
        <style>{`.app-reveal{opacity:1;transform:none}`}</style>
      </noscript>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-[-18%] h-[70vh] w-[120vw] -translate-x-1/2 rounded-[100%] bg-[radial-gradient(closest-side,rgba(34,197,94,0.28),transparent)]" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#040705]" />
        </div>
        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-12 sm:px-8 md:grid-cols-[1.05fr_0.95fr] md:items-center md:gap-8 md:pb-28 md:pt-24">
          <div>
            <p className={`${KICKER} app-rise inline-flex items-center gap-2 rounded-full border border-accent-400/30 bg-accent-500/10 px-3.5 py-1.5`}>
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent-400 app-pulse" />
              {APP_COPY.eyebrow}
            </p>
            <h1 className="mt-6 font-display text-[clamp(46px,13.5vw,104px)] leading-[0.94] tracking-[-0.04em]">
              {APP_COPY.headline.map((line, i) => (
                <span key={line} className={`app-rise block ${i === 2 ? "bg-gradient-to-r from-accent-300 via-accent-400 to-[#F5C542] bg-clip-text text-transparent" : ""}`} style={{ "--app-delay": `${120 + i * 110}ms` } as React.CSSProperties}>
                  {line}
                </span>
              ))}
            </h1>
            <p className="app-rise mt-6 max-w-xl text-[17px] leading-relaxed text-white/75 sm:text-[19px]" style={{ "--app-delay": "480ms" } as React.CSSProperties}>
              {APP_COPY.sub}
            </p>
            <div className="app-rise mt-8" style={{ "--app-delay": "580ms" } as React.CSSProperties}>
              <HeroCtas />
            </div>
            <ul className="app-rise mt-8 flex flex-wrap gap-2.5" style={{ "--app-delay": "680ms" } as React.CSSProperties} aria-label="Platforms">
              {stores.map((s) =>
                s.url ? (
                  <li key={s.key}>
                    <a href={s.url} rel="noopener" className="flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 text-[14px] font-bold text-[#111113]">
                      <Smartphone className="h-4 w-4" aria-hidden />
                      {s.get}
                    </a>
                  </li>
                ) : (
                  <li key={s.key} className="flex min-h-[44px] items-center gap-2.5 rounded-full border border-white/12 bg-white/[0.04] pl-3.5 pr-4 text-[14px] text-white/85" data-app-platform={s.key}>
                    <Smartphone className="h-4 w-4 text-white/60" aria-hidden />
                    <span className="font-semibold">{s.word}</span>
                    <span aria-hidden className="h-3.5 w-px bg-white/20" />
                    <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-accent-300">{APP_COPY.soon}</span>
                  </li>
                ),
              )}
            </ul>
          </div>

          {/* Three phones, drawn. Not the app's screens. */}
          <div aria-hidden className="relative mx-auto h-[118vw] max-h-[620px] w-full max-w-[520px] md:h-[620px]">
            <div className="absolute left-[2%] top-[16%] w-[38%] -rotate-[9deg] opacity-80">
              <div className="app-float-slow">
                <Phone>
                  <ChapterArt art="auction" />
                </Phone>
              </div>
            </div>
            <div className="absolute right-[2%] top-[20%] w-[38%] rotate-[9deg] opacity-80">
              <div className="app-float-slow">
                <Phone>
                  <ChapterArt art="live" />
                </Phone>
              </div>
            </div>
            <div className="absolute left-1/2 top-0 w-[52%] -translate-x-1/2">
              <div className="app-float">
                <Phone tone="glow">
                  <HeroArt />
                </Phone>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── What's coming ── */}
      <section id="story" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 md:pt-16">
          <Reveal className="max-w-3xl">
            <p className={KICKER}>{APP_COPY.storyKicker}</p>
            <h2 className="mt-4 font-display text-[clamp(34px,8vw,64px)] leading-[1.02] tracking-[-0.03em]">{APP_COPY.storyTitle}</h2>
          </Reveal>
        </div>
        <ol className="mx-auto max-w-6xl px-5 sm:px-8">
          {CHAPTERS.map((c, i) => (
            <li key={c.id} className="grid items-center gap-8 border-b border-white/[0.07] py-14 last:border-b-0 md:grid-cols-2 md:gap-16 md:py-24" data-app-chapter={c.id}>
              <Reveal className={`mx-auto w-[56vw] max-w-[250px] md:w-[270px] md:max-w-none ${i % 2 === 1 ? "md:order-2" : ""}`}>
                <Phone tone="glow">
                  <ChapterArt art={c.art} />
                </Phone>
              </Reveal>
              <Reveal delay={90}>
                <p className={KICKER}>
                  <span className="mr-3 text-white/35 tabular">{String(i + 1).padStart(2, "0")}</span>
                  {c.kicker}
                </p>
                <h3 className="mt-4 font-display text-[clamp(32px,8.4vw,60px)] leading-[1.02] tracking-[-0.03em]">{c.title}</h3>
                <p className="mt-4 max-w-md text-[17px] leading-relaxed text-white/70">{c.line}</p>
                <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-white/60">
                  {c.points.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent-400" />
                      {p}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </li>
          ))}
        </ol>
        <p className="mx-auto max-w-2xl px-5 pb-4 text-center text-[13px] leading-relaxed text-white/45 sm:px-8">{APP_COPY.storyNote}</p>
      </section>

      {/* ── Already on TapTurf: counted, never typed in ── */}
      {stats.length >= 2 && (
        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-24" data-app-proof>
          <Reveal>
            <p className={KICKER}>{APP_COPY.proofKicker}</p>
            <h2 className="mt-4 font-display text-[clamp(32px,7.6vw,56px)] leading-[1.03] tracking-[-0.03em]">{APP_COPY.proofTitle}</h2>
          </Reveal>
          <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:flex lg:justify-between">
            {stats.map((s, i) => (
              <Reveal key={s.key} delay={i * 70}>
                <dd className="font-display tabular text-[clamp(40px,11vw,72px)] leading-none tracking-[-0.04em] text-white">{countWords(s.n)}</dd>
                <dt className="mt-2 text-[14px] text-white/55">{s.label}</dt>
              </Reveal>
            ))}
          </dl>
        </section>
      )}

      {/* ── Founding Players ── */}
      <section className="relative overflow-hidden" data-app-founding>
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(245,197,66,0.16),transparent)]" />
        <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-5 py-16 sm:px-8 md:grid-cols-[auto_1fr] md:gap-16 md:py-28">
          <Reveal className="mx-auto">
            <FoundingBadge size={220} title="The Founding Player badge" className="drop-shadow-[0_24px_60px_rgba(245,197,66,0.28)]" />
          </Reveal>
          <Reveal delay={90}>
            <p className="text-[12px] font-bold uppercase tracking-[0.26em] text-amber-300">{APP_COPY.foundingKicker}</p>
            <h2 className="mt-4 font-display text-[clamp(32px,7.6vw,56px)] leading-[1.03] tracking-[-0.03em]">{APP_COPY.foundingTitle}</h2>
            {state.foundingOpen ? (
              <>
                <div className="mt-5 space-y-2.5 text-[17px] leading-relaxed text-white/75">
                  {APP_COPY.foundingLines.map((l) => (
                    <p key={l}>{l}</p>
                  ))}
                </div>
                <p className="mt-5 text-[14px] text-white/50">{APP_COPY.foundingGuest}</p>
              </>
            ) : (
              <p className="mt-5 text-[17px] leading-relaxed text-white/75">{APP_COPY.foundingClosed}</p>
            )}
          </Reveal>
        </div>
      </section>

      {/* ── The waitlist ── */}
      <section id="join" className="scroll-mt-20 px-5 pb-20 pt-6 sm:px-8 md:pb-32">
        <Reveal className="relative mx-auto max-w-lg">
          <div aria-hidden className="pointer-events-none absolute -inset-10 rounded-[3rem] bg-[radial-gradient(closest-side,rgba(34,197,94,0.22),transparent)]" />
          <div className="relative rounded-[2rem] border border-white/10 bg-[#0A0F0C]/90 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] backdrop-blur sm:p-9">
            <WaitlistForm foundingOpen={state.foundingOpen} />
          </div>
        </Reveal>
        <p className="mx-auto mt-10 max-w-lg text-center text-[14px] text-white/50">
          {APP_COPY.owners}{" "}
          <Link href="/my" className="inline-block py-3 font-semibold text-white/75 underline underline-offset-4 hover:text-white">
            {APP_COPY.ownersLink}
          </Link>
        </p>
      </section>
    </div>
  );
}
