import { TEAM_EMAIL, contactFacts, dayWords, needFacts, oneLine, oneLineOf, phoneWords, timeWords, type CorporateRequest, type Fact } from "./request";

/**
 * The two emails a corporate turf request sends (the site owner, 8 Dec
 * 2026: "send an email to info@tapturf.in and alonkar@tapturf.in for these
 * requests with clear requirements. Send an email confirmation to them
 * saying that we are now searching for you a turf, please stay tuned and
 * look at this mail thread").
 *
 * 1. To the team (TEAM_TO): who is asking and exactly what they need, with
 *    links to call, WhatsApp and email them. Reply-To is the sender, so
 *    Reply writes to them.
 * 2. To the sender: that we are searching, their own request back, and to
 *    watch this thread. It is copied to info@tapturf.in (THREAD_CC) and
 *    Reply-To is info@tapturf.in: the team answers by Reply all on that
 *    copy, so the answer lands in the very thread the sender was told to
 *    watch, and the sender's own reply reaches the team.
 *
 * Both are sent straight through Resend by the route (not the emails'
 * outbox: that one is for accounts and their switches; a request has no
 * account). Plain and small: inline styles, no image, no pixel, no tracked
 * link, no script. Every word a person typed is escaped, and free text
 * takes no link (lib/corporate/request.ts), so nobody can use the
 * confirmation to send a stranger a link. Pure but for sendMail (npm run
 * test:corporate).
 */

/** Who on the team is told. */
export const TEAM_TO = [TEAM_EMAIL, "alonkar@tapturf.in"] as const;
/** Who is copied on the sender's confirmation, so the team has the thread to answer on. */
export const THREAD_CC = [TEAM_EMAIL] as const;

export type Mail = { to: string[]; cc?: string[]; replyTo: string; subject: string; html: string; text: string; tag: string };

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const GREEN = "#15803D";
const INK = "#1D1D1F";
const BODY = "#3F3F46";
const MUTED = "#6E6E73";
const LINE = "#E5E7EB";
const PAGE = "#F3F4F6";
const PANEL = "#F9FAFB";

/** Text for HTML: every character a browser or mail app could read as markup is escaped. */
export const escapeHtml = (x: unknown): string => String(x ?? "").replace(/[&<>"'`=]/g, (c) => `&#${c.charCodeAt(0)};`);

const p = (text: string) => `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:16px;line-height:1.5;color:${BODY};">${escapeHtml(text)}</p>`;
const h2 = (text: string) => `<p style="margin:18px 0 6px 0;font-family:${FONT};font-size:13px;line-height:1.4;font-weight:700;letter-spacing:0.3px;text-transform:uppercase;color:${MUTED};">${escapeHtml(text)}</p>`;

function factsHtml(facts: Fact[]): string {
  const rows = facts
    .map(
      (f) =>
        `<tr><td valign="top" style="padding:8px 12px 8px 0;width:96px;font-family:${FONT};font-size:13px;line-height:1.4;color:${MUTED};">${escapeHtml(f.label)}</td>` +
        `<td valign="top" style="padding:8px 0;font-family:${FONT};font-size:15px;line-height:1.4;color:${INK};font-weight:600;">${escapeHtml(f.value)}</td></tr>`,
    )
    .join("");
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px 0;background:${PANEL};border:1px solid ${LINE};border-radius:12px;"><tr><td style="padding:6px 16px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr></table>`
  );
}

const linkHtml = (label: string, href: string) => `<a href="${escapeHtml(href)}" style="font-family:${FONT};font-size:15px;font-weight:700;color:${GREEN};text-decoration:underline;">${escapeHtml(label)}</a>`;

function page(subject: string, preheader: string, title: string, inner: string, foot: string[]): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${PAGE};">${escapeHtml(preheader)}${"&#8203;&nbsp;".repeat(30)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAGE};"><tr><td align="center" style="padding:24px 12px 32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 4px 14px 4px;font-family:${FONT};font-size:20px;font-weight:800;letter-spacing:-0.3px;color:${GREEN};">TapTurf</td></tr>
<tr><td style="background:#FFFFFF;border:1px solid ${LINE};border-radius:16px;padding:28px 22px 26px 22px;">
<h1 style="margin:0 0 14px 0;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:700;color:${INK};">${escapeHtml(title)}</h1>
${inner}
</td></tr>
<tr><td style="padding:20px 8px 0 8px;font-family:${FONT};font-size:13px;line-height:1.5;color:${MUTED};">
${foot.map((f) => `<p style="margin:0 0 8px 0;">${escapeHtml(f)}</p>`).join("\n")}
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const factsText = (facts: Fact[]) => facts.map((f) => `${f.label}: ${f.value}`);
const first = (name: string) => oneLine(name).split(" ")[0] || "there";
const subjectLine = (s: string) => {
  const one = oneLine(s);
  return one.length <= 140 ? one : `${one.slice(0, 139).trimEnd()}…`;
};

/** The words of the sender's confirmation: the site owner's own message, and nothing it cannot keep (no time by which, no turf promised). */
export const CONFIRM_COPY = {
  title: "We're searching for a turf for you",
  body: "Thanks for sending this. We are now searching for a turf that fits what you need. Please stay tuned and keep an eye on this email thread: we reply here.",
  yours: "What you asked for",
  change: "Something changed, or we got a detail wrong? Reply to this email and tell us.",
  why: "You got this because this address was given in the corporate turf request form on tapturf.in.",
  notYou: "If that wasn't you, reply and say so, and we will remove it.",
} as const;

/** The WhatsApp chat with the sender, a first line written for the team to send. */
export function whatsappLink(r: CorporateRequest, ref: string): string {
  const text = `Hi ${first(r.name)}, this is TapTurf about your turf request ${ref} (${oneLineOf(r)}).`;
  return `https://wa.me/91${r.phone}?text=${encodeURIComponent(text)}`;
}

/** The team's email: the request, whole and plain. */
export function teamMail(r: CorporateRequest, ref: string, site: string): Mail {
  const subject = subjectLine(`Corporate turf request ${ref}: ${oneLineOf(r)}`);
  const who = contactFacts(r);
  const need = needFacts(r);
  const lead = `${r.name} from ${r.company} is asking for a turf. Their confirmation says we are searching and will reply on its thread: it is in the ${TEAM_EMAIL} inbox as "${themSubject(r, ref)}". Answer with Reply all on that one, so they see it in the thread they were told to watch.`;
  const links = [
    r.whatsapp ? linkHtml("WhatsApp", whatsappLink(r, ref)) : null,
    linkHtml(`Call ${phoneWords(r.phone)}`, `tel:+91${r.phone}`),
    linkHtml("See all requests in Admin", `${site}/admin#corporate-requests`),
  ].filter(Boolean);
  const html = page(
    subject,
    `${r.players} players, ${dayWords(r.date)}, ${timeWords(r.start, r.hours)}.`,
    `Corporate turf request ${ref}`,
    [p(lead), h2("What they need"), factsHtml(need), h2("Who is asking"), factsHtml(who), `<p style="margin:16px 0 0 0;line-height:2;">${links.join(" &nbsp;&middot;&nbsp; ")}</p>`].join("\n"),
    ["Sent to TapTurf's team by the corporate turf request form. Reply writes to the person who asked."],
  );
  const text = [
    `Corporate turf request ${ref}`,
    "",
    lead,
    "",
    "WHAT THEY NEED",
    ...factsText(need),
    "",
    "WHO IS ASKING",
    ...factsText(who),
    "",
    ...(r.whatsapp ? [`WhatsApp: ${whatsappLink(r, ref)}`] : []),
    `Call: +91${r.phone}`,
    `Admin: ${site}/admin#corporate-requests`,
  ].join("\n");
  return { to: [...TEAM_TO], replyTo: r.email, subject, html, text, tag: "corporate_team" };
}

export const themSubject = (r: CorporateRequest, ref: string) => subjectLine(`We're searching for a turf for ${r.company} (${ref})`);

/** The sender's confirmation: we are searching, here is what you asked for, watch this thread. */
export function themMail(r: CorporateRequest, ref: string): Mail {
  const subject = themSubject(r, ref);
  const hello = `Hi ${first(r.name)},`;
  const facts = [...needFacts(r), ...contactFacts(r)];
  const html = page(
    subject,
    "Stay tuned and keep an eye on this thread: we reply here.",
    CONFIRM_COPY.title,
    [p(hello), p(CONFIRM_COPY.body), h2(CONFIRM_COPY.yours), factsHtml([{ label: "Reference", value: ref }, ...facts]), `<div style="height:14px;line-height:14px;">&nbsp;</div>`, p(CONFIRM_COPY.change)].join("\n"),
    [`${CONFIRM_COPY.why} ${CONFIRM_COPY.notYou}`, "TapTurf, tapturf.in"],
  );
  const text = [CONFIRM_COPY.title, "", hello, "", CONFIRM_COPY.body, "", CONFIRM_COPY.yours.toUpperCase(), `Reference: ${ref}`, ...factsText(facts), "", CONFIRM_COPY.change, "", "--", CONFIRM_COPY.why, CONFIRM_COPY.notYou, "TapTurf, tapturf.in"].join("\n");
  return { to: [r.email], cc: [...THREAD_CC], replyTo: TEAM_EMAIL, subject, html, text, tag: "corporate_confirm" };
}

/** Where and as whom this deployment sends (lib/email/send.ts emailConfig hands this over). */
export type MailConfig = { apiKey: string; base: string; from: string };

/** The request body Resend gets for one of the two. */
export function resendBody(cfg: MailConfig, m: Mail) {
  return {
    from: cfg.from,
    to: m.to,
    ...(m.cc?.length ? { cc: m.cc } : {}),
    reply_to: m.replyTo,
    subject: m.subject,
    html: m.html,
    text: m.text,
    tags: [{ name: "kind", value: m.tag }],
  };
}

const TIMEOUT_MS = 10_000;

/**
 * One send through Resend. `key`: the Idempotency-Key (the request's id and
 * which of the two), so a retry never sends twice. true: Resend took it.
 * Never throws; a failure logs the status only, never an address.
 */
export async function sendMail(cfg: MailConfig, m: Mail, key: string, f: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await f(`${cfg.base}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(resendBody(cfg, m)),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 200 && res.status < 300) return true;
    console.warn(`corporate request: ${m.tag} email not sent`, res.status);
    return false;
  } catch (e) {
    console.warn(`corporate request: ${m.tag} email not sent`, e instanceof Error ? e.name : "error");
    return false;
  }
}
