import "server-only";
import type { ImageKind } from "@/tools/rich-text-editor/core/admission";

/**
 * The four image formats in the spellings a stored object needs.
 *
 * What an image *is* — the magic bytes and the byte ceilings — already lives in
 * the Tool's `core/admission.ts`, and this layer reads it from there rather
 * than restating it: the endpoint has to admit exactly what the editor admits,
 * or a picture the browser accepted would be refused at the door. What is added
 * here is the pair of names the store and the read route need — an extension
 * for the pathname, and the `Content-Type` the response carries back.
 */

/** The content type of each admitted format. */
export const IMAGE_CONTENT_TYPE: Readonly<Record<ImageKind, string>> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/** The pathname extension of each admitted format; JPEG's is the three-letter one. */
export const IMAGE_EXTENSION: Readonly<Record<ImageKind, string>> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
};

const CONTENT_TYPES = new Set(Object.values(IMAGE_CONTENT_TYPE));

const CONTENT_TYPE_BY_EXTENSION = new Map<string, string>([
  [IMAGE_EXTENSION.jpeg, IMAGE_CONTENT_TYPE.jpeg],
  [IMAGE_EXTENSION.png, IMAGE_CONTENT_TYPE.png],
  [IMAGE_EXTENSION.webp, IMAGE_CONTENT_TYPE.webp],
  [IMAGE_EXTENSION.gif, IMAGE_CONTENT_TYPE.gif],
]);

/** Whether a stored object's own type is one this App may serve. */
export function isImageContentType(value: string | null | undefined): boolean {
  return value !== null && value !== undefined && CONTENT_TYPES.has(value);
}

/**
 * The content type a stored pathname's extension implies.
 *
 * The real store records the type it was given and the read route uses that; the
 * fake has only the file it wrote, so it derives the type from the name the
 * write route generated. Anything else is not an image and the read route
 * answers 404.
 */
export function contentTypeForPathname(pathname: string): string | null {
  const dot = pathname.lastIndexOf(".");
  if (dot === -1) return null;

  return CONTENT_TYPE_BY_EXTENSION.get(pathname.slice(dot + 1).toLowerCase()) ?? null;
}
