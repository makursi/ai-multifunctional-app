import { imageDocumentSrc } from "../core/image";
import { imageFileName } from "../core/naming";

/**
 * The one blob-and-anchor download this Tool has (#210, #236).
 *
 * Both exports and 下载图片 write a file the same way: build the bytes, hand them
 * to a Blob, mint a temporary object URL, click an anchor named for the file, and
 * revoke the URL on the next task. The revoke is not immediate because the
 * browser has to have taken the bytes before the URL goes away, and an empty file
 * is the one failure a download cannot retry.
 *
 * It lives in `editor/` rather than `core/` because it is the browser half of the
 * job: the name is `core/naming.ts`'s rule and the bytes are the caller's, so the
 * only thing here is the anchor the platform needs. Two copies of it — one for
 * the exports, one for the image — would be two places for the revoke timing to
 * drift.
 */
export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.download = fileName;
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

/** The type a `data:` URL declares, or `application/octet-stream` when it has none. */
function dataUrlMime(header: string): string {
  const [mime] = header.split(";");

  return mime === undefined || mime === "" ? "application/octet-stream" : mime;
}

/** The bytes a `data:` URL carries, decoded the way its header says. */
function dataUrlBytes(header: string, payload: string) {
  try {
    if (header.split(";").includes("base64")) {
      const binary = atob(payload);

      return Uint8Array.from(binary, (character) => character.charCodeAt(0));
    }

    return new TextEncoder().encode(decodeURIComponent(payload));
  } catch {
    return null;
  }
}

/**
 * A `data:` URL parsed once: its type, and the bytes it carries.
 *
 * Both spellings below need the type (for the `Blob` and, for an image, the file
 * extension) and the bytes, so the prefix and the comma are walked here once. A
 * source that is not a `data:` URL with a decodable payload answers `null`.
 */
interface ParsedDataUrl {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly mime: string;
}

function parseDataUrl(src: string): ParsedDataUrl | null {
  if (!src.startsWith("data:")) return null;

  const comma = src.indexOf(",");
  if (comma < 0) return null;

  const header = src.slice("data:".length, comma);
  const bytes = dataUrlBytes(header, src.slice(comma + 1));

  return bytes === null ? null : { bytes, mime: dataUrlMime(header) };
}

/** What the download path needs that a caller or a test may replace. */
export interface DownloadDependencies {
  /**
   * The `fetch` a stored picture's bytes come through.
   *
   * The page leaves it out and gets the browser's own; the unit test hands in a
   * function that answers without a socket, which is what keeps this half
   * testable while the read route has a server behind it.
   */
  readonly fetch?: typeof fetch;
}

/** One image's download before the browser is handed it: the bytes and the name. */
export interface ImageDownloadFile {
  readonly blob: Blob;
  readonly fileName: string;
}

/** The type a response declares, or `application/octet-stream` when it declares none. */
function responseMime(response: Response): string {
  const [mime] = (response.headers.get("content-type") ?? "").split(";");

  return mime === undefined || mime === "" ? "application/octet-stream" : mime.trim();
}

/**
 * The file one image's source downloads (#236, #278).
 *
 * A `data:` source is decoded here, as it always was: a draft written before #270
 * still carries its pictures' own bytes, and storing new pictures does not make
 * those unreadable. A stored picture is the same-origin path the document holds,
 * and its bytes come through the read route — the same GET the page drew the
 * picture with.
 *
 * `null` means this source is neither spelling: a hand-edited draft can hold an
 * address the node would draw but this path cannot write, and the answer is
 * "nothing happened" rather than a download of an empty file. A fetch that fails,
 * and a route with no picture at that path, are the same answer.
 */
export async function imageDownloadFile(
  alt: string,
  src: string,
  dependencies: DownloadDependencies = {},
): Promise<ImageDownloadFile | null> {
  const parsed = parseDataUrl(src);

  if (parsed !== null) {
    return {
      blob: new Blob([parsed.bytes], { type: parsed.mime }),
      fileName: imageFileName(alt, parsed.mime, new Date()),
    };
  }

  // With no public host configured the rules answer only for the document's
  // same-origin spelling, which is exactly the spelling a fetch can request.
  const path = imageDocumentSrc(src, null);

  if (path === null) return null;

  let response: Response;

  try {
    /*
     * The read route answers `Cache-Control: public, max-age=31536000, immutable`,
     * so a second download of the same picture is a cache hit rather than another
     * walk to the store: cheap enough to fetch on every click.
     */
    response = await (dependencies.fetch ?? globalThis.fetch)(path);
  } catch {
    // A dropped connection and an aborted request are one answer here: there are
    // no bytes to write.
    return null;
  }

  if (!response.ok) return null;

  let bytes: ArrayBuffer;

  try {
    bytes = await response.arrayBuffer();
  } catch {
    return null;
  }

  const mime = responseMime(response);

  return {
    blob: new Blob([bytes], { type: mime }),
    fileName: imageFileName(alt, mime, new Date()),
  };
}

/**
 * 下载图片: the named image's own source, under the name the document gives it
 * (#236, #278).
 *
 * Both spellings of an image's source are one path here: a `data:` source is
 * decoded and a same-origin `/api/images/<pathname>` source is fetched, and both
 * become the same blob-and-anchor write. The alt text is the visitor's own
 * description of the picture (`core/naming.ts` turns it into a filename), and the
 * type is the source's own, so an admitted PNG is written as a `.png` and a
 * hand-edited WebP as a `.webp`.
 *
 * `false` means this source is not one this path can write — a hand-edited draft
 * can hold an address the node would draw but the download cannot fetch — and
 * nothing is written, rather than an empty file. A failed fetch answers the same;
 * either way nothing appears.
 */
export async function downloadImageSource(
  alt: string,
  src: string,
  dependencies: DownloadDependencies = {},
): Promise<boolean> {
  const download = await imageDownloadFile(alt, src, dependencies);

  if (download === null) return false;

  downloadBlob(download.fileName, download.blob);

  return true;
}
