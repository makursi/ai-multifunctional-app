import type { ImageKind } from "./admission";

/**
 * What normalisation decides, held without a browser: how far a picture is scaled,
 * whether the re-encode is worth keeping, and which formats are normalised at all.
 *
 * The cap is 1600 px — the double of the 720 px reading measure, and small enough
 * for a WebP to fit the platform's 4.5 MB request body limit
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/**
 * The longest edge a normalised picture may have, in pixels.
 *
 * A cap, not a target: a smaller picture keeps its own size.
 */
export const MAX_NORMALISED_EDGE = 1600;

/** A width and a height, in pixels. */
export interface PixelSize {
  readonly width: number;
  readonly height: number;
}

/**
 * The size a decoded picture is drawn at: the long edge clamped to
 * {@link MAX_NORMALISED_EDGE}, the short edge rounded to a whole pixel and never
 * below one, because a canvas side of zero is not drawable.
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
 * Whether the re-encoded bytes are worth keeping: only strictly fewer bytes replace
 * the original, because an encode of the same size has bought nothing.
 */
export function encodeWins(originalBytes: number, encodedBytes: number): boolean {
  return encodedBytes < originalBytes;
}

/**
 * Whether a format is normalised at all: GIF passes through untouched, because a
 * still canvas would flatten the animation that is the only thing it was admitted
 * to keep.
 */
export function normalisesType(type: ImageKind): boolean {
  return type !== "gif";
}
