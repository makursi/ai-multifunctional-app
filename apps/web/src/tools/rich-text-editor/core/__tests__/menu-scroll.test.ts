import { describe, expect, it } from "vitest";

import { revealScrollTop } from "@/tools/rich-text-editor/core/menu-scroll";

/**
 * The scroll that keeps a menu's highlighted row in view (#258).
 *
 * The slash menu is 726px of rows inside a 352px cap, so the arrow keys walk a
 * highlight past the fold; the row the keys land on has to be brought into the
 * menu's own scroller. This is the arithmetic of that move, and the three things it
 * has to keep true are all here: a row already in view costs no movement, a row
 * outside it lands against the nearest edge, and the answer is a whole pixel — a
 * 44px row on a fraction reads 41 at the Instrument's resolution (#91).
 */
describe("the menu's reveal scroll", () => {
  /** The slash menu at 375×667: fifteen 44px rows in a 352px cap. */
  const menu = { content: 726, scrollTop: 0, visibleHeight: 352 };

  it("moves nothing when the row is already inside the scroller", () => {
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 0 })).toBe(0);
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 352 - 44 })).toBe(0);
  });

  it("puts a row below the fold against the bottom edge", () => {
    // 正文 is at 28 (a group heading above it), so the fifth row's top is 28 + 4 × 44.
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 28 + 8 * 44 })).toBe(
      28 + 8 * 44 + 44 - 352,
    );
  });

  it("puts a row above the fold against the top edge", () => {
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 88, scrollTop: 200 })).toBe(88);
  });

  it("lands on a whole pixel even when the row's top is a fraction", () => {
    // The caret decides the menu's top, and the caret's rectangle is fractional:
    // scrollIntoView would keep the fraction and the walk would read 41.
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 88.5, scrollTop: 200 })).toBe(89);
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 352.5 })).toBe(45);
  });

  it("leaves a fractional scroller on a whole pixel, with the row still in view", () => {
    // A platform scroll can rest on a fraction (#91); the answer is a whole pixel,
    // rounded inward so the adjustment does not cut the row it found visible.
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 88.5, scrollTop: 12.4 })).toBe(12);
    // The row's top is just inside the fold: rounding up to 13 would put it above.
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 12.9, scrollTop: 12.6 })).toBe(12);
  });

  it("brings the last row fully into view and stops at the content", () => {
    // 表格 is the fifteenth row: its bottom is the scroller's own content bottom,
    // so the answer is the greatest offset the scroller can travel.
    expect(revealScrollTop({ ...menu, rowHeight: 44, rowTop: 726 - 44 })).toBe(726 - 352);
  });

  it("leaves a scroller with nothing to scroll alone", () => {
    const oneRow = { content: 352, scrollTop: 0, visibleHeight: 352 };
    expect(revealScrollTop({ ...oneRow, rowHeight: 44, rowTop: 88 })).toBe(0);
  });
});
