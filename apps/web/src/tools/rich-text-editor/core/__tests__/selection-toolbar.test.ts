import { describe, expect, it } from "vitest";

import { placeSelectionToolbar } from "@/tools/rich-text-editor/core/selection-toolbar";

/**
 * The selection toolbar's placement, as arithmetic (#207, #252).
 *
 * The function is handed the selection's box, the bar's own measured box, the
 * viewport and the pinned row's bottom edge, and answers where the bar goes. Whether
 * the browser draws it there is the hit-area Instrument's question
 * (`selection-toolbar-clearance`); whether the rule is right is this file's.
 *
 * The two promises are the same as the image panel's: the bar never sits on the
 * words it acts on, and it never lands inside the band the pinned command row
 * occupies. The band is the row's bottom edge rather than a constant, because the
 * row is only pinned after the page has scrolled past it.
 */

/** The selection's viewport rectangle: a line of words at a known height. */
const selection = (top: number, bottom: number, left = 60) => ({ bottom, left, top });

/** The bar's own measured box: one row of six marks and the link. */
const SIZE = { height: 44, width: 300 };

/** A desktop viewport with room on both sides of the selection. */
const DESKTOP = { height: 900, width: 1024 };

/** The phone the ticket names. */
const PHONE = { height: 844, width: 390 };

describe("placeSelectionToolbar", () => {
  it("sits above the words, one gap away, when there is room for the bar", () => {
    expect(placeSelectionToolbar(selection(400, 600), SIZE, DESKTOP, 0)).toEqual({
      left: 60,
      top: 400 - 44 - 8,
    });
  });

  it("flips below the words when the viewport's top leaves no room above", () => {
    expect(placeSelectionToolbar(selection(20, 60), SIZE, DESKTOP, 0)).toEqual({
      left: 60,
      top: 60 + 8,
    });
  });

  it("treats the pinned row's bottom edge as the usable top of the viewport (#252)", () => {
    // 100px down is clear of the viewport's top but not of a 60px row: the bar
    // flips below the words rather than being drawn behind the row.
    expect(placeSelectionToolbar(selection(100, 140), SIZE, DESKTOP, 60)).toEqual({
      left: 60,
      top: 140 + 8,
    });
    // Far enough down, the row no longer changes the answer: the bar goes above at
    // the same one-gap distance it always had.
    expect(placeSelectionToolbar(selection(200, 400), SIZE, DESKTOP, 60)).toEqual({
      left: 60,
      top: 200 - 44 - 8,
    });
    // Close enough that the eight-pixel gap does not fit, but the bar itself does:
    // it is flush with the row's bottom edge rather than on the words or in the band.
    expect(placeSelectionToolbar(selection(108, 288), SIZE, DESKTOP, 60)).toEqual({
      left: 60,
      top: 60,
    });
  });

  it("never covers the words it belongs to, with or without the band", () => {
    for (const band of [0, 60]) {
      for (const top of [0, 40, 60, 68, 100, 140, 300, 500, 700]) {
        const placement = placeSelectionToolbar(selection(top, top + 180), SIZE, DESKTOP, band);
        const clear = placement.top + SIZE.height <= top || placement.top >= top + 180;

        expect(
          clear,
          `words at ${top}…${top + 180} were covered by a bar at ${placement.top} with a band of ${band}`,
        ).toBe(true);
      }
    }
  });

  it("never lands inside the band when the selection is below it", () => {
    const band = 60;

    for (const top of [60, 68, 80, 100, 108, 140, 200, 400, 700]) {
      const placement = placeSelectionToolbar(selection(top, top + 180), SIZE, DESKTOP, band);

      expect(
        placement.top,
        `words at ${top} placed their bar at ${placement.top}, inside the row's band`,
      ).toBeGreaterThanOrEqual(band);
    }
  });

  it("stays inside the viewport horizontally, at 390px and next to its right edge", () => {
    const placement = placeSelectionToolbar(selection(400, 600, 330), SIZE, PHONE, 0);

    // 300px of bar leaves 82px of room at the left of a 390px viewport before the
    // 8px margin on the right runs out; a selection further right is clamped there.
    expect(placement.left).toBe(82);
    expect(placement.left + SIZE.width).toBeLessThanOrEqual(PHONE.width - 8);
  });

  it("keeps room at both edges for a bar as wide as the phone itself", () => {
    const placement = placeSelectionToolbar(
      selection(400, 600, 12),
      { height: 44, width: 374 },
      PHONE,
      0,
    );

    expect(placement.left).toBe(8);
    expect(placement.left + 374).toBeLessThanOrEqual(PHONE.width - 8);
  });
});
