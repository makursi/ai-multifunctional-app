import { imageDocumentSrc, imagePublicUrl } from "./image";

/**
 * The public store host, and the two conversions that need it: `NEXT_PUBLIC_*` is
 * inlined at build time because both exports run in the browser, and an unset host
 * is a supported state (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/**
 * The store's public host, or `null` when the build has none.
 *
 * A pasted origin or trailing slash is tolerated here rather than at every call
 * site; the read happens per call because Next inlines the reference, not the
 * value.
 */
export function publicImageHost(): string | null {
  const configured = process.env.NEXT_PUBLIC_BLOB_HOST?.trim();

  if (configured === undefined || configured === "") return null;

  return configured.replace(/^https?:\/\//iu, "").replace(/\/+$/u, "");
}

/**
 * The source the two exports write for a picture: the absolute public URL of a
 * stored picture, or the same-origin path when the host is unset.
 */
export function exportImageSrc(src: string): string {
  return imagePublicUrl(src, publicImageHost());
}

/**
 * The document's spelling of an imported source, or `null` when it is not one of
 * this Tool's two spellings.
 */
export function importImageSrc(src: unknown): string | null {
  return imageDocumentSrc(src, publicImageHost());
}
