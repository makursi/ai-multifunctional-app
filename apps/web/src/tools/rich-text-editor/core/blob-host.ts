import { imageDocumentSrc, imagePublicUrl } from "./image";

/**
 * The public store host, and the two conversions that need it (#272).
 *
 * The exports and the imports both have to know where the store serves from: an
 * export writes the absolute public URL so a downloaded file still shows its
 * pictures somewhere else, and an import has to recognise that URL as this
 * Tool's own. The value is a `NEXT_PUBLIC_*` environment variable because the
 * two exports run in the browser, and Next inlines such a variable into the
 * client bundle at build time — which is why this module is the one place that
 * reads it, and why the conversions themselves stay pure in `core/image.ts`.
 *
 * Unset is a supported state, not an error: with no host the export falls back
 * to the same-origin path the document already stores. `https://undefined/…` is
 * a download that shows nothing; the same-origin path is at least the picture
 * this page draws, and it is also what the fake store serves in development.
 *
 * A `data:` source and a foreign address pass through both directions: they are
 * not this module's spelling, and what an export does with them is
 * `imagePublicUrl`'s answer rather than a second rule here.
 */

/**
 * The store's public host, or `null` when the build has none.
 *
 * The value is a bare host, but an origin is the natural thing to paste and a
 * trailing slash is the other half of the same copy-and-paste, so both are
 * tolerated here rather than at every call site. It is read on every call
 * rather than at module load so a test can set it and restore it; Next's
 * inlining replaces the reference, not the value.
 */
export function publicImageHost(): string | null {
  const configured = process.env.NEXT_PUBLIC_BLOB_HOST?.trim();

  if (configured === undefined || configured === "") return null;

  return configured.replace(/^https?:\/\//iu, "").replace(/\/+$/u, "");
}

/**
 * The source the two exports write for a picture (#272): the absolute public URL
 * of a stored picture, or the same-origin path when the host is unset.
 *
 * Both writers call this one function, so the two files cannot spell the URL
 * differently; the arithmetic behind it is `imagePublicUrl`.
 */
export function exportImageSrc(src: string): string {
  return imagePublicUrl(src, publicImageHost());
}

/**
 * The document's spelling of an imported source, or `null` when it is not one of
 * this Tool's two spellings (#272).
 *
 * Both importers call this one function, so a file exported from this Tool
 * imports back as the same picture and another site's absolute URL stays what it
 * is today: its alt text.
 */
export function importImageSrc(src: unknown): string | null {
  return imageDocumentSrc(src, publicImageHost());
}
