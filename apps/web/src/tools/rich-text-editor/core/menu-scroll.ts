/**
 * Keeping a menu's highlighted row inside the box that scrolls it: only when the
 * row is not fully visible, aligned to the nearest edge, and always on a whole
 * pixel — a 44px row landed on a fraction reads 41 at the Instrument's resolution.
 *
 * Centring every keypress is what `scrollIntoView` would do, and it walks the page
 * as well; the arithmetic lives here so a Node test can hold it.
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
 * A row already inside the scroller answers the whole pixel nearest where it is;
 * otherwise it is put against the nearest edge and clamped to the scroller's
 * travel.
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
