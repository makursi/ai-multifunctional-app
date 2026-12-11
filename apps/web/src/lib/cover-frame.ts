import type { ImageSize } from "@/lib/image-header";

/**
 * The card's frame, and the sentence a cover that does not fill it earns: the claim is
 * that the file covers the card's 4:3 box, not that the file is 4:3
 * (`apps/web/docs/design/assets.md`).
 */

/** The two sides of a ratio in their reduced terms — a shape, not pixels. */
type Ratio = readonly [width: number, height: number];

/** The card's frame: the 4:3 shape the card reserves for a cover. */
const cardRatio: Ratio = [4, 3];

/**
 * The smallest 4:3 frame a cover may leave: a quality margin six times the card's 220×165
 * wide-screen box, not the point at which it would upscale (about 480×360).
 */
const cardFloor: ImageSize = { width: 1320, height: 990 };

/**
 * The largest centred 4:3 frame that fits inside `size`. The derived side is floored,
 * never rounded: the floored side is the largest one that still has the ratio, and a
 * rounded side would exceed it.
 */
export function centredFrame(size: ImageSize): ImageSize {
  const [ratioWidth, ratioHeight] = cardRatio;

  if (size.width * ratioHeight <= size.height * ratioWidth) {
    return {
      width: size.width,
      height: Math.floor((size.width * ratioHeight) / ratioWidth),
    };
  }

  return {
    width: Math.floor((size.height * ratioWidth) / ratioHeight),
    height: size.height,
  };
}

/**
 * The sentence a maintainer can act on, or `null` when the cover fills the card.
 *
 * `cover` is the URL the registry declares, so the sentence points at the exact
 * string to fix. The numbers are all in it — the file's size, the frame its
 * centred 4:3 crop leaves, and the floor — because "too small" alone sends the
 * reader back to the image to measure it again.
 */
export function coverFrameRefusal(cover: string, size: ImageSize | null): string | null {
  if (size === null) {
    return `cover ${cover} has no readable header: its bytes are not a JPEG, PNG or WebP this reader knows`;
  }

  const frame = centredFrame(size);

  if (frame.width >= cardFloor.width && frame.height >= cardFloor.height) return null;

  return `cover ${cover} is ${size.width}×${size.height}; its centred 4:3 frame is ${frame.width}×${frame.height}, under the card's ${cardFloor.width}×${cardFloor.height} minimum`;
}
