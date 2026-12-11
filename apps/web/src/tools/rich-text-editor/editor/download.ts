import { imageDocumentSrc } from "../core/image";
import { imageFileName } from "../core/naming";

/**
 * The one blob-and-anchor download this Tool has: both exports and 下载图片 build the bytes,
 * hand them to a Blob, mint a temporary object URL, click an anchor and revoke the URL on the
 * next task — the browser has to take the bytes before the URL goes away.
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
 * A `data:` URL parsed once: its type and the bytes it carries, both spellings needing both; a
 * source that is not a decodable `data:` URL answers `null`.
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
   * The `fetch` a stored picture's bytes come through; the page leaves it out, a test hands in a
   * function that answers without a socket.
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
 * The file one image's source downloads: a `data:` source is decoded, a same-origin path is
 * fetched through the read route.
 *
 * `null` means this source is not one of the Tool's spellings, or the fetch failed; either way
 * nothing is written rather than an empty file.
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
 * 下载图片: the named image's own source, under the name the document gives it; both spellings
 * become the same blob-and-anchor write.
 *
 * `false` means nothing was written — a source this path cannot write, or a failed fetch.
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
