/**
 * The app's launch email: one small message per person per platform, sent
 * only when the site owner presses Send in the admin's App waitlist
 * section (lib/appWaitlist/admin.server.ts), never by a job or a deploy.
 * It goes straight through Resend, as the corporate request's emails do
 * (not the accounts' outbox: a guest on the list has no account and no
 * switches). Plain and small: inline styles, no image, no pixel, no
 * tracked link, no script. The only links are the store's own page (the
 * admin's setting, checked to be Apple's or Google's store) and the stop
 * link. A typed name is escaped. Pure but for sendLaunchMail
 * (npm run test:app).
 */

export type LaunchPlatform = "ios" | "android";
export type LaunchMail = { to: string; subject: string; html: string; text: string; offUrl: string };
export type MailConfig = { apiKey: string; base: string; from: string; replyTo: string };

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const GREEN = "#15803D";
const INK = "#1D1D1F";
const BODY = "#3F3F46";
const MUTED = "#6E6E73";
const LINE = "#E5E7EB";
const PAGE = "#F3F4F6";

/** Text for HTML: every character a browser or mail app could read as markup is escaped. */
export const escapeHtml = (x: unknown): string => String(x ?? "").replace(/[&<>"'`=]/g, (c) => `&#${c.charCodeAt(0)};`);

export const STORE_WORDS: Record<LaunchPlatform, { store: string; phone: string; button: string }> = {
  ios: { store: "the App Store", phone: "iPhone", button: "Get it on the App Store" },
  android: { store: "Google Play", phone: "Android", button: "Get it on Google Play" },
};

/** The store's own page and nothing else: what the database's setting check allows, checked again before it is put in an email. */
export function storeUrlOk(platform: LaunchPlatform, url: string): boolean {
  if (url.length > 200 || /[\s<>"]/.test(url)) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.host === (platform === "ios" ? "apps.apple.com" : "play.google.com");
  } catch {
    return false;
  }
}

const first = (name: string | null): string => {
  const n = (name ?? "").replace(/\s+/g, " ").trim().split(" ")[0] ?? "";
  return n && n.length <= 30 && !/[\d<>@/:;"]/.test(n) ? n : "there";
};

/** The stop link: the page that turns launch emails off for the row this token is on. */
export const offUrlOf = (site: string, token: string): string => `${site}/app/off?t=${token}`;

export function launchMail(o: { platform: LaunchPlatform; to: string; name: string | null; storeUrl: string; site: string; token: string }): LaunchMail {
  const w = STORE_WORDS[o.platform];
  const offUrl = offUrlOf(o.site, o.token);
  const subject = `The TapTurf app is here for ${w.phone}`;
  const hello = `Hi ${first(o.name)},`;
  const lines = [
    `You joined the TapTurf app waitlist and asked us to tell you when it was out. It is: TapTurf is now on ${w.store}.`,
    "Games, turfs, live scores, tournaments, player auctions and the match day tools, on your phone.",
  ];
  const foot = ["You got this because you joined the TapTurf app waitlist. It is the only email that list sends for your platform.", `Stop these emails: ${offUrl}`];
  const p = (t: string) => `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:16px;line-height:1.5;color:${BODY};">${escapeHtml(t)}</p>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAGE};"><tr><td align="center" style="padding:24px 12px 32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 4px 14px 4px;font-family:${FONT};font-size:20px;font-weight:800;letter-spacing:-0.3px;color:${GREEN};">TapTurf</td></tr>
<tr><td style="background:#FFFFFF;border:1px solid ${LINE};border-radius:16px;padding:28px 22px 26px 22px;">
<h1 style="margin:0 0 14px 0;font-family:${FONT};font-size:24px;line-height:1.25;font-weight:700;color:${INK};">It's time to play.</h1>
${p(hello)}
${lines.map(p).join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px 0;"><tr><td style="border-radius:999px;background:${INK};">
<a href="${escapeHtml(o.storeUrl)}" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;">${escapeHtml(w.button)}</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:20px 8px 0 8px;font-family:${FONT};font-size:13px;line-height:1.5;color:${MUTED};">
<p style="margin:0 0 8px 0;">${escapeHtml(foot[0])}</p>
<p style="margin:0 0 8px 0;"><a href="${escapeHtml(offUrl)}" style="color:${MUTED};text-decoration:underline;">Stop these emails</a></p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
  const text = [hello, "", ...lines, "", `${w.button}: ${o.storeUrl}`, "", ...foot].join("\n");
  return { to: o.to, subject, html, text, offUrl };
}

/** The request body Resend gets. One-click stop in the headers, as every TapTurf email has. */
export function resendBody(cfg: MailConfig, m: LaunchMail, platform: LaunchPlatform) {
  return {
    from: cfg.from,
    to: [m.to],
    reply_to: cfg.replyTo,
    subject: m.subject,
    html: m.html,
    text: m.text,
    headers: { "List-Unsubscribe": `<${m.offUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    tags: [{ name: "kind", value: `app_launch_${platform}` }],
  };
}

const TIMEOUT_MS = 10_000;

/** One send. `key`: Resend's Idempotency-Key (the row and the platform), so a retry never sends twice. Never throws; a failure logs the status only, never an address. */
export async function sendLaunchMail(cfg: MailConfig, m: LaunchMail, platform: LaunchPlatform, key: string, f: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await f(`${cfg.base}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(resendBody(cfg, m, platform)),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 200 && res.status < 300) return true;
    console.warn("app waitlist: launch email not sent", res.status);
    return false;
  } catch (e) {
    console.warn("app waitlist: launch email not sent", e instanceof Error ? e.name : "error");
    return false;
  }
}
