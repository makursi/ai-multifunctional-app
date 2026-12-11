/**
 * Site identity, shared by metadata, sitemap and robots. `SITE_URL` is deliberately not a
 * `NEXT_PUBLIC_*` variable, so it is read at build time on the server rather than inlined
 * into the client bundle (`AGENTS.md`).
 */
import type { Metadata } from "next";

const fallbackUrl = "http://localhost:3000";

export const siteName = "马库斯的大书箱";

/**
 * What the site is, in one sentence, for the homepage and the default metadata.
 *
 * It describes the site and stops there: the promise about files is the footer's
 * (`apps/web/docs/design/copy.md`).
 */
export const siteDescription = "一批单一用途的浏览器小工具。打开就能用。";

/**
 * Canonical origin, falling back to localhost so dev needs no configuration.
 *
 * An empty value is treated as unset: `??` would pass `SITE_URL=` straight
 * through, and `new URL("")` throws while the build collects page data.
 */
function resolveSiteUrl(): string {
  const configured = process.env.SITE_URL?.trim();
  return configured ? configured : fallbackUrl;
}

export const siteUrl = resolveSiteUrl();

/**
 * The share-card fields every page inherits, spread by this helper rather than
 * set field by field (`apps/web/docs/adding-a-tool.md`).
 */
export function shareMetadata(
  title: string,
  description: string,
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: { type: "website", siteName, locale: "zh_CN", title, description },
    twitter: { card: "summary", title, description },
  };
}
