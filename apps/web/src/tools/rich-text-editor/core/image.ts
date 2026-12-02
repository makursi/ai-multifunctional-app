/**
 * The image node's shared rules: the width it may be drawn at, what remains of an
 * image that cannot be drawn (#216, #220), where an inserted picture lands or which
 * block a chosen file fills (#242, #275), and the three spellings of a stored
 * picture (#272).
 *
 * The first two used to live twice. The node (`editor/image-extension.ts`) parsed
 * and rendered the percentage, and the HTML writer (`core/html.ts`) clamped the same
 * value again from JSON; the Markdown reader, the HTML sanitiser and the two
 * places that flatten a refused image each spelled out "its alt text, or nothing"
 * for themselves. A rule with two copies is a rule that can disagree with itself,
 * and the width is document content: a hand-edited draft, an imported file and a
 * node attribute have to be bounded by the same numbers.
 *
 * The third spelling is the same argument. A picture the store holds has one
 * meaning and three forms: the store's pathname, the same-origin path the
 * document stores (`/api/images/<pathname>`), and the absolute public URL the
 * two exports write. The three conversions are pure functions here and take the
 * public host as an argument; `core/blob-host.ts` is the one module that reads
 * the host out of the environment, so a test of this arithmetic sets nothing.
 */

/** The width a freshly inserted image takes: the whole of the reading measure. */
export const DEFAULT_IMAGE_WIDTH = 100;

/**
 * The same-origin route every stored picture is read through (#272), and the
 * collection URL the write route answers on.
 *
 * It is exported so the browser's upload path can name the endpoint without
 * spelling the prefix a second time: the route, the document path and the
 * request are one location with three uses.
 */
export const IMAGE_ROUTE = "/api/images";

/** The scheme the absolute spelling uses: the store's public URL is always HTTPS. */
const PUBLIC_SCHEME = "https://";

/**
 * Where an inserted picture goes (#242, #275).
 *
 * It is a decision rather than a position, and the type is what says so: `above` is
 * a named top-level block the image becomes the predecessor of, which is 在上方插入's
 * row and nothing else, while `caret` is the visitor's own selection, which is the
 * toolbar's button, a drop and a paste. `replace` is the block a chosen file fills
 * instead of preceding — 换一个文件's request — and it names the same kind of
 * top-level position for the same reason: the picker's file arrives after the system
 * dialog, so the request that opened it has to carry the decision across that gap.
 * A bare `number | null` left the meanings in a doc comment, where "before this
 * block" and "not asked yet" were the same value and a call site could pass either.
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
 * A width from either form HTML can carry, kept inside the measure, or `null` when
 * the value names no number at all.
 *
 * `width="50%"` is how a writer may type it, `width="50"` is what a browser
 * serialises a percentage attribute to in some cases, and `style.width` is the form
 * the node renders. All three mean the same number here, and a value that is not a
 * number is `null` rather than a default: the caller is the one that knows what to
 * fall back to, and an `<img>` attribute and a ProseMirror node may want different
 * ones.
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
 * has none.
 *
 * A source the Tool cannot draw — a remote URL, a `data:` URL that is not
 * measurable base64, or an image over one of the admission limits — becomes the
 * words that were written about it; an image with no alt leaves nothing rather than
 * an empty block. The HTML sanitiser and the Markdown reader both answer this way,
 * and so does the Markdown reader's inline flattening, which is why the answer is
 * here instead of in each parser.
 *
 * This is not `IMAGE_ALT_FALLBACK` (`core/copy.ts`): that word is for an accepted
 * file whose name says nothing, while this is the refusal's answer.
 */
export function imageAltText(alt: unknown): string | null {
  return typeof alt === "string" && alt !== "" ? alt : null;
}

/**
 * The document's spelling of a stored picture: `/api/images/<pathname>` (#272).
 *
 * The pathname is the store's own answer, and a leading slash is taken off rather
 * than doubled, so a caller that has just read a pathname out of a URL does not
 * have to know which shape it arrived in.
 */
export function imageDocumentPath(pathname: string): string {
  return `${IMAGE_ROUTE}/${pathname.replace(/^\/+/u, "")}`;
}

/**
 * The store pathname a source names, or `null` when it names none of this Tool's
 * two spellings (#272).
 *
 * The two spellings are the same-origin path the document stores and the
 * absolute public URL the exports write. `host` is the store's public host, and
 * `null` means none is configured: without it an absolute URL cannot be told
 * from another site's, so only the same-origin spelling is recognised.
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
 * The source an export writes for a picture (#272): the absolute public URL of a
 * stored picture, or the same-origin path when no public host is configured.
 *
 * The fallback is deliberate rather than a default. An export that wrote
 * `https://undefined/<pathname>` would be a download that looks fine and shows
 * nothing; the same-origin path is at least the picture this page draws.
 *
 * A `data:` source, and any address that is not one of this Tool's spellings, is
 * written as it stands: an existing draft's pictures are still its own bytes,
 * and a writer is not the place that decides a foreign address is wrong — the
 * importers are.
 */
export function imagePublicUrl(src: string, host: string | null): string {
  const pathname = imagePathname(src, host);

  if (pathname === null) return src;

  return host === null ? imageDocumentPath(pathname) : `${PUBLIC_SCHEME}${host}/${pathname}`;
}

/**
 * The document's spelling of an imported source, or `null` when the source is
 * not one of this Tool's two spellings (#272).
 *
 * This is the reader's half of the pair above: an export writes the absolute
 * public URL, so an import has to put the document back to the same-origin path
 * for the picture to be the same picture. A `data:` source answers `null` — it
 * is not this module's spelling, and the importers keep their existing data-URL
 * path, admission included.
 */
export function imageDocumentSrc(src: unknown, host: string | null): string | null {
  const pathname = imagePathname(src, host);

  return pathname === null ? null : imageDocumentPath(pathname);
}
