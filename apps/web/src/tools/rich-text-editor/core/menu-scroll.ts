/**
 * Keeping a menu's highlighted row inside the box that scrolls it (#258).
 *
 * The slash menu is capped by the surface that places it, and the highlight moves
 * with the arrow keys — so the row the keys are on has to be brought into that
 * scroller, or the keys move a highlight nobody can see. The arithmetic lives here
 * rather than in the component for the reason every other placement rule in this
 * Tool does: a Node test can hold it, and the component keeps only the reading the
 * browser has to answer (which element scrolls, where the row sits in it).
 *
 * Two rules in the answer have a history. It is always a whole pixel, because a
 * 44px row landed on a fraction reads 41 at the Instrument's resolution (#91, seen
 * on the cover generator's tab row). And it moves only when the row is not fully
 * visible, aligned to the nearest edge: centring every keypress is what
 * `scrollIntoView` would do, and it also walks the page — which an absolutely
 * positioned menu is not allowed to move under the reading.
 */
export interface MenuScroll {
  /** The scroller's visible height (`clientHeight`). */
  readonly viewport: number;
  /** The scroller's full content height (`scrollHeight`). */
  readonly content: number;
  /** The scroller's current `scrollTop`. */
  readonly scrollTop: number;
  /** The row's top, in the scroller's own content coordinates. */
  readonly rowTop: number;
  /** The row's height. */
  readonly rowHeight: number;
}

/**
 * The `scrollTop` that reveals the row, on a whole pixel.
 *
 * A row already inside the scroller answers the offset it is at, so a keypress that
 * stays in view moves nothing. A row above the fold is put against the top edge and
 * one below it against the bottom edge; both are clamped to what the scroller can
 * actually travel, and the answer is rounded because the walk that reads a row's hit
 * area samples whole pixels.
 */
export function revealScrollTop({
  content,
  rowHeight,
  rowTop,
  scrollTop,
  viewport,
}: MenuScroll): number {
  const maxScroll = Math.max(0, content - viewport);

  if (rowTop >= scrollTop && rowTop + rowHeight <= scrollTop + viewport) return scrollTop;

  const target = rowTop < scrollTop ? rowTop : rowTop + rowHeight - viewport;

  return Math.round(Math.min(Math.max(target, 0), maxScroll));
}
