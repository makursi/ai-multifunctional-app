/**
 * Site identity, shared by metadata, sitemap and robots.
 *
 * Server-only: SITE_URL is deliberately not a NEXT_PUBLIC_* variable, so it is
 * read at build time on the server rather than inlined into the client bundle.
 */
import type { Metadata } from "next";

const fallbackUrl = "http://localhost:3000";

export const siteName = "马库斯的大书箱";

/**
 * What the site is, in one sentence, for the homepage and the default metadata.
 *
 * It describes the site and stops there. The promise about files belongs to the
 * footer, which tells the truth for the page it is on — the rich-text editor's
 * footer names the one exception, every other page states the promise whole. A
 * description that restated the promise would state it twice on the homepage, in
 * two versions, and the lower sentence would deny the upper one; the one-promise
 * rule is `apps/web/docs/design/copy.md`'s, and the decision behind the footer's
 * per-page wording is `docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`.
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
 * The metadata that makes a shared link a card rather than a bare line of text.
 *
 * A page that sets these fields *replaces* the ones it inherits whole, so the
 * site name and locale would silently disappear from every Tool page that only
 * wanted to change its own title. One helper is that rule in one place.
 *
 * No `images`: there is no share image, and no placeholder graphic is invented
 * to stand in for one (see `apps/web/docs/design/assets.md`), so the card is
 * meant to be text-only.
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
