import type { ImageKind } from "./admission";

/**
 * What normalisation decides, held without a browser (#274).
 *
 * The browser half (`editor/normalise-image.ts`) decodes a file, draws it on a
 * canvas and asks it for WebP bytes. None of that can be unit-tested here: the
 * tests run in Node with no DOM (`docs/adr/0003-vitest-for-unit-tests.md`). What
 * *can* be wrong without a canvas is decided in this module instead — how far the
 * picture is scaled, whether the bytes that came back are worth sending, and which
 * formats are normalised at all — so the three numbers and predicates that the
 * encoding is not allowed to invent are testable at their own edge.
 *
 * The cap exists because the request has to fit the platform's 4.5 MB body limit
 * and the store's free tier, and it is 1600 px because the reading measure is about
 * 720: 1600 is its double for a dense display, and the picture the document draws
 * is never asked for more (issue #270's Implementation Decisions 3). The re-encode
 * is conditional for the opposite reason: a WebP that is not smaller has spent the
 * visitor's time to deliver fewer pixels for more bytes, so the original stays.
 */

/**
 * The longest edge a normalised picture may have, in pixels.
 *
 * It is a cap, not a target: a smaller picture keeps its own size, because
 * upscaling would spend bytes inventing pixels the visitor never provided.
 */
export const MAX_NORMALISED_EDGE = 1600;

/** A width and a height, in pixels. */
export interface PixelSize {
  readonly width: number;
  readonly height: number;
}

/**
 * The size a decoded picture is drawn at.
 *
 * The long edge is clamped to {@link MAX_NORMALISED_EDGE} and the short edge
 * follows the aspect ratio, rounded to a whole pixel and never below one: a canvas
 * side of zero is not drawable, and a panorama whose short side rounds to zero
 * would otherwise lose the picture entirely. A picture that already fits comes back
 * unchanged rather than scaled up.
 */
export function targetDimensions(size: PixelSize): PixelSize {
  const longEdge = Math.max(size.width, size.height);

  if (longEdge <= MAX_NORMALISED_EDGE) return size;

  const scale = MAX_NORMALISED_EDGE / longEdge;

  return {
    height: Math.max(1, Math.round(size.height * scale)),
    width: Math.max(1, Math.round(size.width * scale)),
  };
}

/**
 * Whether the re-encoded bytes are worth keeping over the original.
 *
 * "Not larger" is not a win: an encode of the same size has cost a decode and a
 * lossy generation and bought nothing, so only strictly fewer bytes replace what
 * the visitor chose. The comparison is on the encoded bytes, not on the pixels —
 * the question is what has to cross the wire.
 */
export function encodeWins(originalBytes: number, encodedBytes: number): boolean {
  return encodedBytes < originalBytes;
}

/**
 * Whether a format is normalised at all.
 *
 * GIF is the one exception: it passes through untouched. Its 2 MB ceiling is what
 * keeps it small, and a still canvas cannot carry an animation — re-encoding one
 * would flatten it, which is the only thing the format was admitted to keep.
 */
export function normalisesType(type: ImageKind): boolean {
  return type !== "gif";
}
