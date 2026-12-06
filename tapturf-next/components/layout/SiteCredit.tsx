import { CREDIT_HREF, CREDIT_LABEL, CREDIT_LEAD } from "@/lib/credit";

/**
 * "This site was developed by studio.workwithabhi.online": the last line of
 * the site (lib/credit.ts). `dark` on the footer's dark band, `light` under
 * a phone's page. A plain link in a new tab; nothing is loaded from there.
 */
export function SiteCredit({ tone }: { tone: "dark" | "light" }) {
  const text = tone === "dark" ? "text-primary-400" : "text-primary-500";
  const link = tone === "dark" ? "text-primary-200 hover:text-white" : "text-primary-700 hover:text-accent-700";
  return (
    <p data-site-credit="" className={`text-xs ${text}`}>
      {CREDIT_LEAD}{" "}
      <a href={CREDIT_HREF} target="_blank" rel="noopener" className={`font-medium underline underline-offset-2 transition-colors ${link}`}>
        {CREDIT_LABEL}
      </a>
    </p>
  );
}
