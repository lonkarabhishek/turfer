import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ExternalLink, MapPin } from "lucide-react";
import { adminAccess } from "@/lib/admin/auth";
import { AdminGate } from "@/components/admin/AdminGate";
import { ago, istDateTime, tickedIds } from "@/lib/admin/people";
import { getToolUsers, getToolWeeks, getTossFunnel, getTossPage } from "@/lib/queries/adminTools";
import { PAGE_COPY, beforeAfter, pageLine, type PageRow } from "@/lib/tools/tossPageStats";
import { FUNNEL_COPY, funnelRows, windowLine, type TossFunnel } from "@/lib/tools/funnel";
import { WEEKS_COPY, backWords, type ToolWeek } from "@/lib/tools/weeks";
import { adminTickRows } from "@/lib/queries/adminUsers";
import { NameWithTick } from "@/components/account/VerifiedTick";
import { UserAvatar } from "@/components/account/UserAvatar";
import { SectionError } from "@/components/admin/SectionStatus";
import { COUNTED_TOOLS, type CountedTool } from "@/lib/tools/usage";
import {
  TOOL_LABELS,
  WHO_FILTERS,
  activityWhat,
  chipText,
  countFor,
  filterPeople,
  shortDevice,
  toolFilter,
  toolCounts,
  toolLabel,
  toolPeople,
  whoFilter,
  whoName,
  type ToolActivityRow,
  type ToolPerson,
  type WhoFilter,
} from "@/lib/tools/users";

// Who used the free tools and what they used, from 27 Oct 2026
// (supabase/migrations/20261027_tool_users.sql). Site owner only.

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/** People read and shown at most; the newest first (admin_tool_users caps it in the database). */
const MAX_PEOPLE = 300;
const LOG_SINCE = "27 Oct 2026";

const readTime = () => Date.now();

function hrefFor(tool: CountedTool | null, who: WhoFilter): string {
  const q = new URLSearchParams();
  if (tool) q.set("tool", tool);
  if (who !== "all") q.set("who", who);
  const s = q.toString();
  return s ? `/admin/tools?${s}` : "/admin/tools";
}

/** The admin's people list, opened on this account (the sign-ups section on the admin home). */
const personHref = (id: string) => `/admin?person=${encodeURIComponent(id)}#people`;

function Pill({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`shrink-0 h-9 px-4 inline-flex items-center rounded-full text-[14px] font-medium ${
        on ? "bg-primary-900 text-white" : "bg-primary-100 text-primary-900 hover:bg-primary-200"
      }`}
    >
      {children}
    </Link>
  );
}

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${className}`}>{children}</span>;
}

function LiveLink({ code }: { code: string }) {
  return (
    <a href={`/live/${code}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-mono text-[12px] text-accent-700 hover:underline">
      /live/{code} <ExternalLink className="w-3 h-3" aria-hidden />
    </a>
  );
}

/** The signed-in accounts with the verified tick (admin_ticks); none when that couldn't be read. */
type Ticked = ReadonlySet<string>;

function Who({ p, ticked }: { p: Pick<ToolPerson, "userId" | "name" | "username" | "device">; ticked: Ticked }) {
  if (p.userId) {
    return (
      <span className="inline-flex flex-wrap items-baseline gap-x-1.5 min-w-0">
        <Link href={personHref(p.userId)} className={`font-semibold hover:text-accent-600 break-words ${p.name?.trim() ? "text-primary-900" : "text-primary-400"}`}>
          {/* The tick on the name's last line: a wrapping name never strands it. */}
          <NameWithTick name={whoName(p)} ticked={ticked.has(p.userId.toLowerCase())} />
        </Link>
        {p.username && <span className="text-[13px] text-primary-500 truncate">@{p.username}</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <span className="font-semibold text-primary-700">Guest</span>
      {p.device ? (
        <span className="font-mono text-[12px] text-primary-400" title={`Device tag ${p.device}`}>
          #{shortDevice(p.device)}
        </span>
      ) : (
        <span className="text-[12px] text-primary-400">no device tag</span>
      )}
    </span>
  );
}

function PersonRow({ p, now, ticked }: { p: ToolPerson; now: number; ticked: Ticked }) {
  return (
    <li className="border-t border-primary-100 first:border-t-0 px-4 py-3.5">
      <div className="flex items-start gap-3">
        {p.userId ? (
          <UserAvatar name={whoName(p)} size={36} />
        ) : (
          <span aria-hidden className="shrink-0 w-9 h-9 rounded-full inline-flex items-center justify-center text-[14px] font-semibold bg-primary-100 text-primary-500">
            G
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <Who p={p} ticked={ticked} />
            <span className="text-[13px] font-semibold text-primary-800 whitespace-nowrap">{ago(p.last, now)}</span>
          </div>
          <p className="text-[13px] text-primary-600">
            {p.city ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-primary-400" aria-hidden />
                {p.city}
              </span>
            ) : (
              <span className="text-primary-400">City not known</span>
            )}
            <span className="text-primary-400"> · {p.uses} use{p.uses === 1 ? "" : "s"}</span>
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Tools used">
            {p.tools.map((c) => (
              <li key={c.tool} className="rounded-full bg-primary-100 px-2.5 py-1 text-[12px] font-medium text-primary-800" title={c.finished ? `${c.finished} finished` : undefined}>
                {chipText(c)}
              </li>
            ))}
          </ul>
          {p.tools.some((c) => c.codes.length > 0) && (
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              {p.tools.flatMap((c) => c.codes).map((code) => (
                <LiveLink key={code} code={code} />
              ))}
            </p>
          )}
          <p className="mt-1.5 font-mono text-[11px] text-primary-400">
            First {istDateTime(p.first)} · last {istDateTime(p.last)} IST
          </p>
        </div>
      </div>
    </li>
  );
}

function ActivityRow({ r, ticked }: { r: ToolActivityRow; ticked: Ticked }) {
  const who = { userId: r.user_id, name: r.name, username: r.username, device: r.user_id ? null : r.device };
  return (
    <li className="border-t border-primary-100 first:border-t-0 px-4 py-3 flex flex-col sm:flex-row sm:items-baseline gap-x-4 gap-y-1">
      <span className="shrink-0 sm:w-40 font-mono text-[12px] text-primary-500">{istDateTime(Date.parse(r.used_at))}</span>
      <span className="min-w-0 sm:w-56 text-[14px]">
        <Who p={who} ticked={ticked} />
      </span>
      <span className="min-w-0 flex-1 text-[14px] text-primary-800">
        <span className="font-medium">{toolLabel(r.tool)}</span>
        <span className="text-primary-500"> · {activityWhat(r)}</span>
        {r.code && (
          <span className="ml-2">
            <LiveLink code={r.code} />
          </span>
        )}
      </span>
      {r.city && <span className="shrink-0 text-[12px] text-primary-400">{r.city}</span>}
    </li>
  );
}

/**
 * Weekly returning tool users (lib/tools/weeks.ts has every word): one row a
 * week, this week first. Counts only, for everyone, whatever the page's
 * filters say.
 */
/** The Cricket Toss page before and after its ad (lib/tools/tossPageStats.ts has every word and the sums). */
function TossPageTable({ rows }: { rows: PageRow[] }) {
  const P = PAGE_COPY;
  const split = beforeAfter(rows);
  const head = (
    <thead>
      <tr className="text-[12px] text-primary-500">
        {[P.cols.what, P.cols.view, P.cols.first, P.cols.tools, P.cols.share, P.cols.ad].map((c, i) => (
          <th key={i} scope="col" className={`px-4 py-2.5 font-semibold ${i === 0 ? "" : "text-right"}`}>
            {c}
          </th>
        ))}
      </tr>
    </thead>
  );
  const line = (l: ReturnType<typeof pageLine>, strong = false) => (
    <tr key={l.label} className="border-t border-primary-100">
      <th scope="row" className={`px-4 py-2.5 text-primary-900 whitespace-nowrap ${strong ? "font-semibold" : "font-normal"}`}>
        {l.label}
      </th>
      {[l.view, l.first, l.tools, l.share, l.ad].map((v, i) => (
        <td key={i} className="px-4 py-2.5 text-right tabular-nums text-primary-900 whitespace-nowrap">
          {v}
        </td>
      ))}
    </tr>
  );
  return (
    <section className="mb-8" aria-labelledby="toss-page">
      <h2 id="toss-page" className="text-xs font-bold text-primary-500 mb-1">
        {P.heading}
      </h2>
      <p className="text-[13px] text-primary-500 mb-3 max-w-3xl">{P.sub}</p>
      {rows.length === 0 ? (
        <div className="rounded-2xl bg-white border border-primary-200">
          <p className="px-5 py-8 text-center text-sm text-primary-400">{P.none}</p>
        </div>
      ) : (
        <>
          <p className="text-[13px] font-semibold text-primary-800 mb-2">{split.adsFrom ? P.adsFrom(split.adsFrom) : P.noAds}</p>
          <div className="rounded-2xl bg-white border border-primary-200 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-[14px]">
              {head}
              <tbody>
                {line(pageLine(P.before(split.before), split.before), true)}
                {split.adsFrom && line(pageLine(P.after(split.after), split.after), true)}
              </tbody>
            </table>
          </div>
          {split.adsFrom && !split.comparable && <p className="mt-2 text-[12px] text-primary-500 max-w-3xl">{P.thin}</p>}
          <details className="mt-3">
            <summary className="cursor-pointer text-[13px] font-semibold text-primary-700">{P.daily}</summary>
            <div className="mt-2 rounded-2xl bg-white border border-primary-200 overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-[14px]">
                {head}
                <tbody>{rows.map((r) => line(pageLine(P.dayLabel(r.day), r)))}</tbody>
              </table>
            </div>
          </details>
          <p className="mt-2 text-[12px] text-primary-500 max-w-3xl">{P.limits}</p>
        </>
      )}
    </section>
  );
}

/** What people did after a Cricket Toss: each step's count and its share of the tosses (lib/tools/funnel.ts has every word). */
function FunnelTable({ funnel }: { funnel: TossFunnel }) {
  const F = FUNNEL_COPY;
  const rows = funnelRows(funnel.totals);
  return (
    <section className="mb-8" aria-labelledby="toss-funnel">
      <h2 id="toss-funnel" className="text-xs font-bold text-primary-500 mb-1">
        {F.heading}
      </h2>
      <p className="text-[13px] text-primary-500 mb-3 max-w-3xl">
        {F.sub} {windowLine(funnel)}.
      </p>
      <div className="rounded-2xl bg-white border border-primary-200 overflow-x-auto">
        {funnel.totals.toss === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-primary-400">{F.none}</p>
        ) : (
          <table className="w-full min-w-[26rem] text-left text-[14px]">
            <thead>
              <tr className="text-[12px] text-primary-500">
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {F.cols.step}
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold text-right">
                  {F.cols.n}
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold text-right">
                  {F.cols.share}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.step} className="border-t border-primary-100">
                  <th scope="row" className={`px-4 py-2.5 text-primary-900 ${r.step === "toss" ? "font-semibold" : "font-normal"}`}>
                    {r.label}
                  </th>
                  <td className="px-4 py-2.5 text-right tabular-nums text-primary-900">{r.n.toLocaleString("en-IN")}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-primary-500">{r.share ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-2 text-[12px] text-primary-400 max-w-3xl">{F.limits}</p>
    </section>
  );
}

function WeeksTable({ weeks }: { weeks: readonly ToolWeek[] }) {
  const W = WEEKS_COPY;
  const untagged = weeks.reduce((n, w) => n + w.untagged, 0);
  const any = weeks.some((w) => w.people > 0 || w.uses > 0);
  return (
    <section className="mb-8" aria-labelledby="tool-weeks">
      <h2 id="tool-weeks" className="text-xs font-bold text-primary-500 mb-1">
        {W.heading}
      </h2>
      <p className="text-[13px] text-primary-500 mb-3 max-w-3xl">{W.sub}</p>
      <div className="rounded-2xl bg-white border border-primary-200 overflow-x-auto">
        {!any ? (
          <p className="px-5 py-8 text-center text-sm text-primary-400">{W.none}</p>
        ) : (
          <table className="w-full min-w-[34rem] text-left text-[14px]">
            <thead>
              <tr className="text-[12px] text-primary-500">
                {[W.cols.week, W.cols.people, W.cols.back, W.cols.fresh, W.cols.uses].map((c, i) => (
                  <th key={c} scope="col" className={`px-4 py-2.5 font-semibold ${i >= 3 ? "text-right" : ""}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.start} className="border-t border-primary-100 align-top">
                  <th scope="row" className="px-4 py-2.5 font-medium text-primary-900 whitespace-nowrap">
                    {w.label}
                    {w.current && <span className="ml-1.5 text-[12px] font-normal text-primary-400">{W.soFar}</span>}
                  </th>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold tabular-nums text-primary-900">{w.people}</span>
                    <span className="block text-[12px] text-primary-500">{W.people(w)}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold tabular-nums text-primary-900">{w.back}</span>
                    {backWords(w) && <span className="block text-[12px] text-primary-500">{backWords(w)}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-primary-800">{w.fresh}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-primary-800">{w.uses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-2 text-[12px] text-primary-500 max-w-3xl">
        {W.limits}
        {untagged > 0 ? ` ${W.untagged(untagged)}` : ""}
      </p>
    </section>
  );
}

export default async function ToolUsersPage({ searchParams }: { searchParams: Promise<{ tool?: string; who?: string }> }) {
  const access = await adminAccess();
  if (!access.allowed) return <AdminGate ended={access.ended} next="/admin/tools" />;
  const sp = await searchParams;
  const tool = toolFilter(sp.tool);
  const who = whoFilter(sp.who);
  // The tick next to signed-in people: the same owner-only read as the people list; without it, no ticks.
  // The weekly table is everyone's, whatever the filters: null when it can't be read, and the page is as it was.
  const [res, tickRows, weeks, funnel, tossPage] = await Promise.all([getToolUsers(tool, who, MAX_PEOPLE), adminTickRows(), getToolWeeks(), getTossFunnel(), getTossPage()]);
  const ticked = tickedIds(tickRows);
  const now = readTime();

  // The database read only the newest people for this tool and who; this keeps that and puts the tool's chip first.
  const people = res.ok ? filterPeople(toolPeople(res.rows), tool, who).slice(0, MAX_PEOPLE) : [];
  // The totals and the filters' counts are everyone's (admin_tool_counts), not only those shown.
  const counts = toolCounts(res.ok ? res.counts : []);
  const total = countFor(counts, tool);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm text-primary-500 hover:text-primary-900 mb-4">
        <ChevronLeft className="w-4 h-4" /> Admin
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
        <h1 className="font-display text-3xl md:text-4xl text-primary-900">
          Tool users
          <span className="ml-3 text-primary-400 text-2xl tabular-nums">{res.ok ? total.people.toLocaleString("en-IN") : ""}</span>
        </h1>
      </div>
      <p className="text-[13px] text-primary-500 mb-5 max-w-3xl">
        Everyone who started or finished something in the free tools since {LOG_SINCE}: signed-in people by their account, guests by a
        random tag their browser keeps. The city is where their internet connection points to (approximate), else the city they picked.
        A live link is the one their browser sent with the use (only links that exist are shown). Times are India time.
      </p>

      {weeks && <WeeksTable weeks={weeks} />}
      {funnel && <FunnelTable funnel={funnel} />}
      {tossPage && <TossPageTable rows={tossPage} />}

      <div className="flex gap-2 overflow-x-auto scrollbar-hide mb-3 -mx-4 px-4 sm:mx-0 sm:px-0">
        {(Object.keys(WHO_FILTERS) as WhoFilter[]).map((w) => (
          <Pill key={w} href={hrefFor(tool, w)} on={w === who}>
            {WHO_FILTERS[w]}
          </Pill>
        ))}
      </div>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide mb-5 -mx-4 px-4 sm:mx-0 sm:px-0">
        <Pill href={hrefFor(null, who)} on={tool === null}>
          All tools
        </Pill>
        {COUNTED_TOOLS.map((t) => (
          <Pill key={t} href={hrefFor(t, who)} on={t === tool}>
            {TOOL_LABELS[t]}
            {res.ok && <span className={`ml-1.5 tabular-nums ${t === tool ? "text-white/70" : "text-primary-500"}`}>{countFor(counts, t).people}</span>}
          </Pill>
        ))}
      </div>

      {!res.ok ? (
        res.reason === "not_set_up" ? (
          <p className="text-primary-500 py-10 text-center text-sm">The tool users log isn&apos;t set up in the database yet.</p>
        ) : (
          <SectionError reason={res.reason} what="who used the tools" />
        )
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-3 text-[13px]">
            <Badge className="bg-primary-100 text-primary-700">
              {total.people} {total.people === 1 ? "person" : "people"}
            </Badge>
            <Badge className="bg-accent-50 text-accent-700">{total.signed} signed in</Badge>
            <Badge className="bg-primary-100 text-primary-700">
              {total.guests} guest{total.guests === 1 ? "" : "s"}
            </Badge>
            <Badge className="bg-white border border-primary-200 text-primary-700">
              {total.uses} use{total.uses === 1 ? "" : "s"}
              {tool ? ` of ${TOOL_LABELS[tool]}` : ""}
            </Badge>
          </div>

          <section className="mb-8">
            <div className="rounded-2xl bg-white border border-primary-200 overflow-hidden">
              {people.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-primary-400">No one yet. Uses show here from the moment they happen.</p>
              ) : (
                <ul>
                  {people.map((p) => (
                    <PersonRow key={p.key} p={p} now={now} ticked={ticked} />
                  ))}
                </ul>
              )}
            </div>
            {total.people > people.length && (
              <p className="mt-2 text-[12px] text-primary-500">
                Showing the {people.length} who used {tool ? TOOL_LABELS[tool] : "a tool"} most recently, of {total.people.toLocaleString("en-IN")}.
                {tool ? "" : " Pick a tool to narrow it down."}
              </p>
            )}
          </section>

          <section className="mb-8">
            <p className="text-xs font-bold text-primary-500 mb-3">
              Recent activity{tool ? ` · ${TOOL_LABELS[tool]}` : ""}
              {who !== "all" ? ` · ${WHO_FILTERS[who]}` : ""}
            </p>
            <div className="rounded-2xl bg-white border border-primary-200 overflow-hidden">
              {res.activity.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-primary-400">Nothing here.</p>
              ) : (
                <ul>
                  {res.activity.map((r, i) => (
                    <ActivityRow key={`${r.used_at}-${i}`} r={r} ticked={ticked} />
                  ))}
                </ul>
              )}
            </div>
            {/* Starts and finishes, one row each: not "uses", which count a start (the badge and the rows above). */}
            <p className="mt-2 text-[12px] text-primary-400">
              The latest {res.activity.length} {res.activity.length === 1 ? "entry" : "entries"} (starts and finishes), newest first.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
