/**
 * Where the page's two floating rows go: above the anchor one gap away, flush
 * against the pinned row's bottom edge when the gap does not fit but the row
 * does, then below it.
 *
 * `band` is that edge, measured from the pinned wrapper
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/**
 * The gap a row keeps from its anchor, and from the viewport: both are the site's
 * eight-pixel step.
 */
export const FLOATING_GAP = 8;
export const FLOATING_EDGE = 8;

/** The anchor's viewport rectangle: a selection that may span lines, or a picture. */
export interface FloatingAnchor {
  readonly bottom: number;
  readonly left: number;
  readonly top: number;
}

/** The row's own measured box. */
export interface FloatingSize {
  readonly height: number;
  readonly width: number;
}

/** The viewport the row has to stay inside. */
export interface FloatingViewport {
  readonly height: number;
  readonly width: number;
}

/** Which step of the cascade the row landed on. */
export type FloatingSide = "above" | "below" | "flush";

/** Where the row goes, in viewport coordinates, and which step put it there. */
export interface FloatingPlacement {
  readonly left: number;
  readonly side: FloatingSide;
  readonly top: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(max, min));
}

/**
 * Where a floating row sits for an anchor's box.
 *
 * The width is clamped before the left edge, so a row wider than the viewport
 * cannot push its right end past it; the side is the cascade above.
 */
export function placeFloatingSurface(
  anchor: FloatingAnchor,
  size: FloatingSize,
  viewport: FloatingViewport,
  band: number,
): FloatingPlacement {
  const width = Math.min(size.width, viewport.width - 2 * FLOATING_EDGE);
  const left = clamp(anchor.left, FLOATING_EDGE, viewport.width - width - FLOATING_EDGE);

  const topLimit = Math.max(FLOATING_EDGE, band);
  const above = anchor.top - size.height - FLOATING_GAP;

  if (above >= topLimit) return { left, side: "above", top: above };

  // The band took the eight-pixel gap but not the row: flush against the pinned
  // row's bottom edge, still above the anchor rather than on it.
  if (topLimit + size.height <= anchor.top) return { left, side: "flush", top: topLimit };

  return { left, side: "below", top: anchor.bottom + FLOATING_GAP };
}
