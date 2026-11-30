/**
 * Where the page's two floating rows go (#207, #218, #252).
 *
 * The toolbar that follows a selection and the panel that edits a picture are the
 * same gesture in geometry: a fixed row that belongs to a box in the document, sits
 * above it with one gap, and keeps a margin from the viewport's edges. Until #252
 * each file carried the cascade and its own pair of eights — `GAP` and `EDGE` twice
 * — so a change to the one rule would have had to be made twice, in two files that
 * both looked authoritative.
 *
 * `band` is the usable top of the viewport: the pinned command row's bottom edge,
 * which the components measure from the wrapper rather than assume. The cascade is
 * three steps and the band decides the first two:
 *
 * 1. **above** the anchor, one gap away — where a row that belongs to the words (or
 *    the picture) goes, and what keeps it off them;
 * 2. **flush against the band** when the gap does not fit but the row itself does —
 *    the row's bottom edge is where the usable viewport starts, so a row one pixel
 *    under it is already clear of the pinned row and still off the anchor;
 * 3. **below** the anchor, one gap away, when the space above is not the row's.
 *
 * No margin is added on top of the band: it is where the pinned row ends, not an
 * edge of the viewport, and the eight pixels this module does keep are the two the
 * row itself asks for — its gap from its anchor and its margin from the viewport.
 *
 * The answer also says which step it took, because the image panel has one more
 * case than the selection toolbar: a picture taller than the viewport has no room
 * above or below, and its own function clamps the third step rather than inventing
 * a fourth. The step is therefore part of the reading, not an internal detail of
 * the arithmetic.
 */

/**
 * The gap a row keeps from its anchor, and the margin it keeps from the viewport.
 *
 * One number for two jobs, which is what the two surfaces had written separately.
 * Eight is the site's spacing step and the same eight the caret's own scroll
 * padding keeps below the pinned row.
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
 * The horizontal rule is one clamp: the row keeps {@link FLOATING_EDGE} from either
 * side, and its width is clamped first, because a row measured wider than the
 * viewport (a window narrower than one row of controls) would otherwise make the
 * left clamp impossible and put the row's right end past the edge.
 *
 * The vertical rule is the cascade above. A row that has to go below an anchor whose
 * own bottom is already past the viewport's edge is the caller's problem: the
 * selection toolbar flips below only when the anchor is near the top, so its own
 * placement is inside the viewport by construction, and the image panel clamps the
 * third step itself.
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
