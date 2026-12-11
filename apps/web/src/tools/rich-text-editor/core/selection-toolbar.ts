/**
 * Where the toolbar that follows a selection goes: the cascade is
 * `core/floating-placement.ts`, shared with the image panel, and what stays here is
 * the part that is this surface's — a bar that belongs to words
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

import { placeFloatingSurface, type FloatingAnchor } from "./floating-placement";

/** The selection's viewport rectangle, which may span several lines. */
export type SelectionBox = FloatingAnchor;

/** The bar's own measured box. */
export interface SelectionToolbarSize {
  readonly height: number;
  readonly width: number;
}

/** The viewport the bar has to stay inside. */
export interface SelectionToolbarViewport {
  readonly height: number;
  readonly width: number;
}

/** Where the bar goes, in viewport coordinates. */
export interface SelectionToolbarPlacement {
  readonly left: number;
  readonly top: number;
}

/**
 * Where the bar sits for a selection's box: above the selection one gap away, flush
 * against the pinned row's bottom edge when the gap does not fit, then below it.
 *
 * `band` is that edge. A selection inside the band keeps the words' side; the
 * clearance claim (`selection-toolbar-clearance`) says a reached state never lands
 * in the band.
 */
export function placeSelectionToolbar(
  anchor: SelectionBox,
  size: SelectionToolbarSize,
  viewport: SelectionToolbarViewport,
  band: number,
): SelectionToolbarPlacement {
  const placement = placeFloatingSurface(anchor, size, viewport, band);

  return { left: placement.left, top: placement.top };
}
