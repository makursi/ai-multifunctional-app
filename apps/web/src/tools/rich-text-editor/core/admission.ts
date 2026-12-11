import type { JSONContent } from "@tiptap/react";

import { IMAGE_UPLOAD_NODE } from "./upload-block";

/**
 * Whether an image may join the document, decided from its first bytes and its
 * declared size rather than from the file itself, so a refused file is never read.
 *
 * The four formats, their limits and the document's ten-image ceiling are the
 * Tool's rules (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** One megabyte, in the unit the limits are written in. */
const MB = 1024 * 1024;

/** The per-file limit for JPEG, PNG and WebP. */
export const MAX_IMAGE_BYTES = 5 * MB;

/** The per-file limit for GIF, which can carry a whole animation. */
export const MAX_GIF_BYTES = 2 * MB;

/** How many images one document may hold. */
export const MAX_IMAGES_PER_DOCUMENT = 10;

/**
 * How many bytes a sniff reads: sixteen covers the longest signature, WebP's
 * `WEBP` fourcc ending at byte 12.
 */
export const SNIFF_BYTES = 16;

/**
 * What a picker offers as a hint; a dragged or pasted file never meets it, so the
 * sniffer stays the authority.
 */
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

/** The four formats the editor keeps. */
export type ImageKind = "jpeg" | "png" | "webp" | "gif";

/**
 * A file as admission sees it: the head the sniffer reads and the `File`'s declared
 * size, which is known before any of its content is read.
 */
export interface ImageProbe {
  readonly head: Uint8Array;
  readonly size: number;
}

/** What a document already holds: the one limit that is about the document. */
export interface AdmissionState {
  readonly count: number;
}

/**
 * Which rule refused a file; each has its own sentence in `core/copy.ts`.
 */
export type ImageRefusal = "count" | "size" | "type";

/** The decision: kept, with what was sniffed, or refused, with which rule. */
export type AdmissionVerdict =
  | { readonly kind: "admitted"; readonly type: ImageKind; readonly size: number }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal };

function startsWith(head: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (head.length < offset + signature.length) return false;

  return signature.every((byte, index) => head[offset + index] === byte);
}

function ascii(head: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...head.slice(offset, offset + length));
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * The format the first bytes name, or `null` when they name none of the four.
 *
 * The checks are the magic numbers, most specific first: PNG's eight-byte
 * signature, JPEG's `FF D8 FF`, GIF's `GIF87a`/`GIF89a`, then RIFF, whose fourcc
 * at byte 8 separates WebP from a WAV that shares the header.
 */
export function sniffImageType(head: Uint8Array): ImageKind | null {
  if (startsWith(head, PNG_SIGNATURE)) return "png";
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "jpeg";

  if (ascii(head, 0, 4) === "GIF8" && (head[4] === 0x37 || head[4] === 0x39) && head[5] === 0x61) {
    return "gif";
  }

  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 4) === "WEBP") return "webp";

  return null;
}

/** The size a format may reach, in bytes. */
export function imageByteLimit(type: ImageKind): number {
  return type === "gif" ? MAX_GIF_BYTES : MAX_IMAGE_BYTES;
}

/** What a data URL's payload holds, in bytes, or `0` when it is not a base64 URL. */
function dataUrlByteLength(src: unknown): number {
  const payload = base64Payload(src);
  if (payload === null) return 0;

  // Base64 packs four characters into three bytes, and the trailing `=` padding
  // is not one of the bytes: without subtracting it every three-image document is
  // two bytes closer to the limit than it really is.
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;

  return Math.floor((payload.length * 3) / 4) - padding;
}

/**
 * The base64 payload of a `data:` URL, or `null` when it does not say `;base64`:
 * text without it has no byte length to measure.
 */
function base64Payload(src: unknown): string | null {
  if (typeof src !== "string" || !src.startsWith("data:")) return null;

  const comma = src.indexOf(",");
  if (comma === -1) return null;
  if (!src.slice(5, comma).toLowerCase().endsWith(";base64")) return null;

  const payload = src.slice(comma + 1);

  return payload === "" ? null : payload;
}

/** The bytes a run of base64 text carries, or `null` when it is not base64 at all. */
function decodeBase64(text: string): Uint8Array | null {
  try {
    const binary = atob(text);

    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    // `atob` is the browser's and Node's own decoder; a payload it rejects is not
    // base64, which is the same answer as no data URL at all.
    return null;
  }
}

/**
 * A `data:` URL read as the file a picker would have handed over.
 *
 * The head is decoded from the payload's first 24 characters rather than 16: base64
 * packs four characters into three bytes, so 24 is a whole number of groups and
 * lands on the signature's first byte. A source that is not a base64 `data:` URL
 * answers `null`, because there is no file there to measure.
 */
export function dataUrlImageProbe(src: unknown): ImageProbe | null {
  const payload = base64Payload(src);
  if (payload === null) return null;

  const head = decodeBase64(payload.slice(0, 24));
  if (head === null) return null;

  return { head, size: dataUrlByteLength(src) };
}

/**
 * A whole document's images arriving at once: the same rule asked of a batch, with
 * the count starting empty because an import replaces the document.
 *
 * `refusals` keeps each broken rule in document order, so an importer can say the
 * first one. A source this module cannot measure answers `null` and adds no rule.
 */
export interface ImportAdmission {
  /** The rule each refused image broke, in the order the images appeared. */
  readonly refusals: readonly ImageRefusal[];
  /** Which rule an image source ran into, or `null` for a source that is not a measurable data URL. */
  admit(src: unknown): AdmissionVerdict | null;
}

export function importAdmission(): ImportAdmission {
  let usage: AdmissionState = { count: 0 };
  const refusals: ImageRefusal[] = [];

  return {
    refusals,
    admit(src) {
      const file = dataUrlImageProbe(src);
      if (file === null) return null;

      const verdict = admitImage(file, usage);

      if (verdict.kind === "admitted") {
        usage = { count: usage.count + 1 };
      } else {
        refusals.push(verdict.refusal);
      }

      return verdict;
    },
  };
}

/**
 * What the document already holds, read by walking the document rather than by a
 * counter beside the editor: a counter would still count an image an undo removed.
 *
 * An upload block counts as one image: it is inserted before its file is looked
 * at, so it is the document's reservation for the picture that is about to arrive.
 */
export function imageUsage(document: JSONContent): AdmissionState {
  let count = 0;

  const walk = (node: JSONContent): void => {
    if (node.type === IMAGE_UPLOAD_NODE || node.type === "image") count += 1;

    for (const child of node.content ?? []) walk(child);
  };

  walk(document);

  return { count };
}

/**
 * Whether one file may join a document that already holds `usage`.
 *
 * The order is the visitor's questions: type, then room in the document, then this
 * file's size. Room comes before size so a full document does not send the visitor
 * to shrink a file that still could not be inserted.
 */
export function admitImage(file: ImageProbe, usage: AdmissionState): AdmissionVerdict {
  const type = sniffImageType(file.head);
  if (type === null) return { kind: "refused", refusal: "type" };

  if (usage.count >= MAX_IMAGES_PER_DOCUMENT) return { kind: "refused", refusal: "count" };

  if (file.size > imageByteLimit(type)) return { kind: "refused", refusal: "size" };

  return { kind: "admitted", size: file.size, type };
}

/**
 * What a document would hold if an image it already carries were swapped for
 * another file: a replacement adds no image, so a full document can still correct
 * its tenth picture.
 */
export function imageUsageAfterReplacement(usage: AdmissionState): AdmissionState {
  return { count: Math.max(0, usage.count - 1) };
}
