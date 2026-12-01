"use client";

import { useLayoutEffect, type ReactNode, type RefObject } from "react";

import { PINNED_ROW_Z_INDEX } from "../core/layers";

/**
 * The pinned wrapper around the row above the canvas (#252).
 *
 * The row stays the card it is: this element has no padding, no margin and no
 * height of its own, so the card's height and y are exactly what they were and the
 * pre-hydration placeholder still stands in the same place. Its width is the
 * column's even though the card's is its content's (#255): this wrapper is the
 * opaque shield that hides the canvas scrolling under a pinned row, and at wide
 * widths the canvas is wider than the card, so a wrapper that shrank with the card
 * would let content show beside it. The card is centred inside it, and because the
 * wrapper adds no box its bottom edge is the card's own — which is what the three
 * floating surfaces clamp below. What the wrapper adds is the two things
 * `position: sticky` cannot: that opaque paint in the page's own background behind
 * the card's rounded corners (otherwise the words scrolling under it would show
 * through), and a layer under the floating surfaces (`core/layers.ts`) so a popover
 * opened from the row still paints above it.
 *
 * It is `sticky; top: 0` rather than `fixed` for the measure's sake. A fixed row
 * leaves the flow, so the canvas would slide up under it and the page would have to
 * grow a spacer and a narrowed reading measure; a sticky row keeps its place in the
 * flow and paints over the content only after the page has scrolled past it. That
 * is why the wrapper adds no height, and why the words' measure does not move when
 * the row arrives at the top.
 *
 * No `data-slot` on purpose: the fingerprint's anchor is the card inside, and a new
 * anchor here would be a declaration the fingerprint does not know, which is a
 * difference rather than a name for a region. `pinnedRowBand` is the one thing this
 * file exports for another one: the three fixed surfaces clamp to it, so the edge
 * they keep clear of is measured where the wrapper is rather than copied into three
 * components. `pinnedRowHeight` and `PINNED_ROW_CLEARANCE` are the caret's own half
 * and have no reader outside this file, so they are not exported — an API with no
 * consumer is a promise to a caller that does not exist.
 */
export interface PinnedRowProps {
  readonly children: ReactNode;
  readonly rowRef: RefObject<HTMLDivElement | null>;
}

export function PinnedRow({ children, rowRef }: PinnedRowProps) {
  /*
   * The caret's line stays below the row (#252).
   *
   * The row is `position: sticky`, so a line scrolled above the viewport is under
   * it. What brings a line back is the browser's own caret scrolling: typing in a
   * place the reader cannot see scrolls it into view, and before this the algorithm
   * put it at the viewport's top, where the row now is. `scroll-padding-top` on the
   * document is the mechanism the browser honours here for that scroll, verified on
   * the production build in Chrome 158 before this was written: with the padding the
   * caret lands at `rowHeight + clearance`, without it at 0. (The measurement, and
   * the fallback that was named but not needed, are in `apps/web/docs/design/log.md`.)
   *
   * The value is the row's *height*, not its bottom edge: the browser scrolls the
   * caret into view when the row is pinned, so the strip to reserve is the row
   * itself. It is measured from this rendered wrapper rather than written as 60,
   * because the row is a card whose height the toolbar's padding owns, and a caret
   * rule that repeated the number could drift from the row it protects. The
   * clearance is the same eight pixels the three fixed surfaces keep below the band.
   *
   * The property is set on the document element because the scrolling container of
   * this page is the viewport; an effect is where a page-level scroll property
   * belongs, and it is restored on unmount so the Tool cannot leave a scroll
   * behaviour behind on another route.
   */
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.style.scrollPaddingTop;
    root.style.scrollPaddingTop = `${pinnedRowHeight(rowRef.current) + PINNED_ROW_CLEARANCE}px`;

    return () => {
      root.style.scrollPaddingTop = previous;
    };
  }, [rowRef]);

  return (
    <div className="sticky top-0 bg-background" ref={rowRef} style={{ zIndex: PINNED_ROW_Z_INDEX }}>
      {children}
    </div>
  );
}

/**
 * The row's bottom edge in viewport coordinates: the usable top of the viewport.
 *
 * `null` (the wrapper is not mounted yet), or a row that has not been laid out,
 * answers 0, which is the viewport's own top and therefore the placement every
 * surface had before the row was pinned. A negative answer would be a row scrolled
 * above the viewport, which `position: sticky` cannot produce; the clamp is there
 * so a caller can never mix the band into an arithmetic with a sign it did not
 * expect.
 */
export function pinnedRowBand(row: HTMLElement | null): number {
  if (row === null) return 0;

  return Math.max(0, row.getBoundingClientRect().bottom);
}

/**
 * The row's own height: what the caret's scroll padding reserves.
 *
 * The band is the row's *bottom* because a floating surface has to clear the row
 * where it currently is; the caret's scroll padding is a different question — the
 * browser scrolls the caret into view when the row is pinned, so what it has to
 * leave at the top is the row's height rather than its distance from a page that is
 * not scrolled. `PINNED_ROW_CLEARANCE` is added below so the caret's line sits under
 * the row with the same eight pixels the floating surfaces keep. Both are this file's
 * own arithmetic: the surfaces outside it read `pinnedRowBand`, not the height.
 */
function pinnedRowHeight(row: HTMLElement | null): number {
  if (row === null) return 0;

  return row.getBoundingClientRect().height;
}

/** The breathing room the caret's line keeps below the row's bottom edge. */
const PINNED_ROW_CLEARANCE = 8;
