"use client";

import { useLayoutEffect, type ReactNode, type RefObject } from "react";

import { PINNED_ROW_Z_INDEX } from "../core/layers";

/**
 * The pinned wrapper around the row above the canvas: sticky, no box of its own, the
 * page's own background behind the card's rounded corners and a layer under the
 * floating surfaces (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export interface PinnedRowProps {
  readonly children: ReactNode;
  readonly rowRef: RefObject<HTMLDivElement | null>;
}

export function PinnedRow({ children, rowRef }: PinnedRowProps) {
  /*
   * The caret's line stays below the row: the browser's own caret scrolling honours
   * `scroll-padding-top`, and the value is the row's measured height plus the same
   * eight pixels the floating surfaces keep (`apps/web/src/tools/rich-text-editor/rules.md`).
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
 * The row's bottom edge in viewport coordinates: the usable top of the viewport. A
 * missing or unlaid-out wrapper answers 0, which is the viewport's own top, and the
 * clamp keeps a sign out of the callers' arithmetic.
 */
export function pinnedRowBand(row: HTMLElement | null): number {
  if (row === null) return 0;

  return Math.max(0, row.getBoundingClientRect().bottom);
}

/**
 * The row's own height: what the caret's scroll padding reserves. The band is the
 * row's bottom because a floating surface clears the row where it is; the caret
 * wants the row's height, because the browser scrolls it into view when the row is
 * pinned.
 */
function pinnedRowHeight(row: HTMLElement | null): number {
  if (row === null) return 0;

  return row.getBoundingClientRect().height;
}

/** The breathing room the caret's line keeps below the row's bottom edge. */
const PINNED_ROW_CLEARANCE = 8;
