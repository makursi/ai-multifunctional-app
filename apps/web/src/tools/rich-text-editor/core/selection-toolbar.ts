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
 * The two constants are the panel's own numbers: eight pixels between the bar and
 * the words it belongs to, and eight at the viewport's edges. Reading them from one
 * place per surface keeps the selection's two sides and the panel's two sides on one
 * measure rather than two that drift.
 */

/** The gap between the bar and the words, and the margin it keeps from the edges. */
const GAP = 8;
const EDGE = 8;

/** The selection's viewport rectangle, which may span several lines. */
export interface SelectionBox {
  readonly bottom: number;
  readonly left: number;
  readonly top: number;
}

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
  const above = anchor.top - size.height - GAP;
  const below = anchor.bottom + GAP;
  const left = Math.max(EDGE, Math.min(anchor.left, viewport.width - size.width - EDGE));
  const topLimit = Math.max(EDGE, band);

  if (above >= topLimit) return { left, top: above };

  // The band took the eight-pixel gap but not the bar: flush against the row's
  // bottom edge, still above the words rather than on them. No extra margin is
  // added on top of the band: it is where the row ends, and a bar one pixel under
  // it is already clear of the row.
  if (topLimit + size.height <= anchor.top) return { left, top: topLimit };

  return { left, top: below };
}
