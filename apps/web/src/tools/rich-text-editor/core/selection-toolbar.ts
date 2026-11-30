/**
 * Where the toolbar that follows a selection goes (#207, #252).
 *
 * It was inline arithmetic in `selection-toolbar/selection-toolbar.tsx` until the
 * row above the canvas was pinned: the band the row occupies is now an input the
 * placement has to read, and a rule that moves a control off the words is the kind
 * the Tool keeps in the pure core so a Node test can hold it without a DOM. The
 * image panel's placement (#218) has been in the core since it was written for the
 * same reason, and the block handle's (#229) too.
 *
 * The cascade itself is `core/floating-placement.ts` since #253's review: the
 * selection toolbar and the image panel carried the same three steps and their own
 * pair of eights, and one rule written twice is one rule that can drift. What stays
 * here is the part that is this surface's: a bar that belongs to words, which has
 * nowhere to go but above, flush against the band, or below.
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
 * Where the bar sits for a selection's box.
 *
 * Above the selection with one gap between them, which is where a row that belongs
 * to the words goes and what keeps it off them; a selection too near the *usable*
 * top for the whole bar flips below it instead. `band` is that usable top — the
 * pinned command row's bottom edge (#252), which is also what
 * `placeImagePanel` and `placeBlockHandle` receive — so a selection near the top of
 * the viewport no longer puts its bar inside the row. No margin is added on top of
 * the band: it is where the row ends, and a bar one pixel under it is already clear.
 *
 * A selection whose box is itself inside the band has nowhere below the row to
 * place its bar without covering the words; it is also a state the page cannot
 * usefully reach, because the row is painting over those words. The function keeps
 * the words' side as the deciding fact there rather than silently parking the bar
 * off the selection it acts on; the clearance claim (`selection-toolbar-clearance`)
 * is what says a reached state never lands in the band. A selection close enough to
 * the row that the eight-pixel gap does not fit still gets the bar above it when the
 * bar itself does: its top is then the row's bottom edge, which keeps it out of the
 * band and off the words at a tighter gap rather than below them.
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
