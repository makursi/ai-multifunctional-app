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
 * Both callers below need the type (for the `Blob` and, for an image, the file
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

/** Write one parsed source under `name`; the only place a data URL becomes a file. */
function downloadParsed(name: string, parsed: ParsedDataUrl): void {
  downloadBlob(name, new Blob([parsed.bytes], { type: parsed.mime }));
}

/**
 * Write the bytes a `data:` URL carries to a download (#236).
 *
 * 下载图片 is the caller: the image node's own `src` is the source, so the file
 * the visitor gets is exactly the bytes the document holds — no second read of
 * disk, no upload, and nothing that could disagree with the exports.
 *
 * `false` means this source is not a `data:` URL with a payload: a hand-edited
 * draft can hold an address the node would draw but this path cannot write, and
 * the answer is "nothing happened" rather than a download of an empty file.
 */
export function downloadDataUrl(name: string, src: string): boolean {
  const parsed = parseDataUrl(src);

  if (parsed === null) return false;

  downloadParsed(name, parsed);

  return true;
}

/**
 * 下载图片: the named image's own source, under the name the document gives it.
 *
 * The alt text is the visitor's own description of the picture (`core/naming.ts`
 * turns it into a filename), and the type comes from the source's header, so an
 * admitted PNG is written as a `.png` and a hand-edited WebP as a `.webp`.
 *
 * The source is parsed once: the same parse that decides the type and the bytes
 * also names the file, so this path cannot walk the `data:` prefix a second time
 * and disagree with `downloadDataUrl` about where the payload starts.
 */
export function downloadImageSource(alt: string, src: string): boolean {
  const parsed = parseDataUrl(src);

  if (parsed === null) return false;

  downloadParsed(imageFileName(alt, parsed.mime, new Date()), parsed);

  return true;
}
