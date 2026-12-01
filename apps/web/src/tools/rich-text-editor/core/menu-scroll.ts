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
  readonly visibleHeight: number;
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
 * A row already inside the scroller answers the whole pixel nearest the offset it
 * is at, so a keypress that stays in view moves nothing — or at most half a pixel,
 * when the platform left the scroller on a fraction. A row above the fold is put
 * against the top edge and one below it against the bottom edge; both are clamped
 * to what the scroller can actually travel, and the answer is rounded because the
 * walk that reads a row's hit area samples whole pixels.
 */
export function revealScrollTop({
  content,
  rowHeight,
  rowTop,
  scrollTop,
  visibleHeight,
}: MenuScroll): number {
  const maxScroll = Math.max(0, content - visibleHeight);

  if (rowTop >= scrollTop && rowTop + rowHeight <= scrollTop + visibleHeight) {
    /*
     * The row costs no movement, but the scroller can sit on a fraction the platform
     * left there (a zoomed page, a scroll the browser made itself), and the answer
     * is a whole pixel. The rounding stays inside the row's own visible band rather
     * than being free to cut the edge it was just found clear of: 12.4 answers 12,
     * and a row whose top is 12.9 answers 12 rather than 13.
     */
    const lowest = Math.max(Math.ceil(rowTop + rowHeight - visibleHeight), 0);
    const highest = Math.min(Math.floor(rowTop), Math.floor(maxScroll));

    return Math.min(Math.max(Math.round(scrollTop), lowest), highest);
  }

  const target = rowTop < scrollTop ? rowTop : rowTop + rowHeight - visibleHeight;

  return Math.round(Math.min(Math.max(target, 0), maxScroll));
}
