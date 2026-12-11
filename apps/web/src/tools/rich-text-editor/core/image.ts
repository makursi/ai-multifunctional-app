/**
 * The image node's shared rules: the width it may be drawn at, what remains of an
 * image that cannot be drawn, where an inserted picture lands, and the three
 * spellings of a stored picture.
 *
 * Every rule here has one reader per surface, so the node, the two writers and the
 * two readers cannot disagree (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** The width a freshly inserted image takes: the whole of the reading measure. */
export const DEFAULT_IMAGE_WIDTH = 100;

/**
 * The same-origin route every stored picture is read through, and the collection
 * URL the write route answers on.
 */
export const IMAGE_ROUTE = "/api/images";

/** The scheme the absolute spelling uses: the store's public URL is always HTTPS. */
const PUBLIC_SCHEME = "https://";

/**
 * Where an inserted picture goes: `above` a named top-level block, `caret` at the
 * visitor's selection, or `replace` the block a chosen file fills.
 *
 * The decision travels because the picker's file arrives after the system dialog
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export type ImageDestination =
  /** The image is inserted directly before the top-level block that starts at `pos`. */
  | { readonly kind: "above"; readonly pos: number }
  /** The image is inserted at the visitor's selection, as every other path inserts. */
  | { readonly kind: "caret" }
  /** The upload block that starts at `pos` is the one this file fills. */
  | { readonly kind: "replace"; readonly pos: number };

/** The narrowest a picture may be drawn, in percent of the measure. */
const MIN_IMAGE_WIDTH = 1;

/** The widest a picture may be drawn: never past the measure. */
const MAX_IMAGE_WIDTH = 100;

/**
 * A width from either form HTML can carry — `50%`, `50`, or `style.width` — kept
 * inside the measure, or `null` when the value names no number.
 *
 * The caller owns the fallback: an `<img>` attribute and a node may want different
 * defaults.
 */
export function asImageWidth(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;

    return Math.min(MAX_IMAGE_WIDTH, Math.max(MIN_IMAGE_WIDTH, Math.round(value)));
  }

  if (typeof value !== "string") return null;

  const match = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/u.exec(value);
  if (match === null) return null;

  const parsed = Number.parseFloat(match[1] ?? "");

  return Number.isFinite(parsed) ? asImageWidth(parsed) : null;
}

/**
 * The alt text an image leaves behind when it cannot be drawn, or `null` when it
 * has none: the words are what the reader can still use.
 *
 * This is the refusal's answer, not `IMAGE_ALT_FALLBACK`, which names an accepted
 * file whose name says nothing.
 */
export function imageAltText(alt: unknown): string | null {
  return typeof alt === "string" && alt !== "" ? alt : null;
}

/**
 * The document's spelling of a stored picture: `/api/images/<pathname>`.
 *
 * A leading slash is taken off the store's pathname rather than doubled.
 */
export function imageDocumentPath(pathname: string): string {
  return `${IMAGE_ROUTE}/${pathname.replace(/^\/+/u, "")}`;
}

/**
 * The store pathname a source names, or `null` when it names neither spelling.
 *
 * Without a configured host an absolute URL cannot be told from another site's, so
 * only the same-origin spelling is recognised then.
 */
function imagePathname(src: unknown, host: string | null): string | null {
  if (typeof src !== "string") return null;

  if (src.startsWith(`${IMAGE_ROUTE}/`)) {
    const pathname = src.slice(IMAGE_ROUTE.length + 1);

    return pathname === "" ? null : pathname;
  }

  if (host === null) return null;

  const prefix = `${PUBLIC_SCHEME}${host}/`;

  if (!src.startsWith(prefix)) return null;

  const pathname = src.slice(prefix.length);

  return pathname === "" ? null : pathname;
}

/**
 * The source an export writes for a picture: the absolute public URL of a stored
 * picture, or the same-origin path when no host is configured.
 *
 * A `data:` source and a foreign address are written as they stand; the importers
 * decide what is not this Tool's spelling.
 */
export function imagePublicUrl(src: string, host: string | null): string {
  const pathname = imagePathname(src, host);

  if (pathname === null) return src;

  return host === null ? imageDocumentPath(pathname) : `${PUBLIC_SCHEME}${host}/${pathname}`;
}

/**
 * The document's spelling of an imported source, or `null` when the source is not
 * one of this Tool's two spellings; a `data:` source answers `null` and keeps its
 * own path.
 */
export function imageDocumentSrc(src: unknown, host: string | null): string | null {
  const pathname = imagePathname(src, host);

  return pathname === null ? null : imageDocumentPath(pathname);
}
