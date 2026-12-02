import { describe, expect, it } from "vitest";

import {
  MAX_NORMALISED_EDGE,
  encodeWins,
  normalisesType,
  targetDimensions,
} from "@/tools/rich-text-editor/core/normalise";

/**
 * Normalisation's decisions, held without a browser (#274).
 *
 * The encoding itself is the platform's — `createImageBitmap`, a canvas and
 * `toBlob` — and it cannot run in the Node environment these tests use, which is
 * the same line admission draws between a rule and a `File`. What can be wrong
 * without a browser is decided here instead: the size a picture is drawn at, the
 * comparison that keeps the original when the re-encode did not pay, and the one
 * format the Tool deliberately leaves alone.
 *
 * The cap is written out as 1600 rather than read back from the constant, the way
 * the copy tests spell out their numbers: the sinew of the rule is the number, and
 * a test that compares a constant to itself would stay green while the spec moved.
 */

describe("targetDimensions", () => {
  it("caps the long edge at 1600 px and keeps the aspect ratio", () => {
    expect(targetDimensions({ height: 2000, width: 3000 })).toEqual({ height: 1067, width: 1600 });
    expect(targetDimensions({ height: 3000, width: 4000 })).toEqual({ height: 1200, width: 1600 });
    // The same rule for a portrait: the long edge is the height, not a width that
    // happens to be larger on a landscape picture.
    expect(targetDimensions({ height: 3000, width: 2000 })).toEqual({ height: 1600, width: 1067 });
    expect(targetDimensions({ height: 2000, width: 2000 })).toEqual({ height: 1600, width: 1600 });
    expect(targetDimensions({ height: 1000, width: 2000 })).toEqual({ height: 800, width: 1600 });
  });

  it("leaves a picture that already fits, and never upscales one", () => {
    expect(targetDimensions({ height: 900, width: 1600 })).toEqual({ height: 900, width: 1600 });
    // A picture smaller than the cap is not "normalised up": that would spend bytes
    // to invent pixels, which is the opposite of what this step is for.
    expect(targetDimensions({ height: 600, width: 800 })).toEqual({ height: 600, width: 800 });
    expect(targetDimensions({ height: 1, width: 1 })).toEqual({ height: 1, width: 1 });
  });

  it("never rounds the long edge over the cap, or a side down to nothing", () => {
    // One pixel over is scaled down to exactly the cap; the short edge lands on 1599
    // rather than 1600, because a rounded side must not become the long edge.
    expect(targetDimensions({ height: 1601, width: 1600 })).toEqual({ height: 1600, width: 1599 });
    // A one-pixel-high banner still keeps its one pixel: a zero side is a canvas
    // the platform refuses to draw, so the minimum is one.
    expect(targetDimensions({ height: 1, width: 10000 })).toEqual({ height: 1, width: 1600 });
  });

  it("pins the cap to the number the spec chose: 2× the reading measure", () => {
    expect(MAX_NORMALISED_EDGE).toBe(1600);
  });
});

describe("encodeWins", () => {
  it("keeps the re-encode only when it is smaller than the original", () => {
    expect(encodeWins(1000, 999)).toBe(true);
    // Equal is not a win: re-encoding to the same size has cost time and quality
    // and bought nothing, so the bytes the visitor chose stay the bytes that go.
    expect(encodeWins(1000, 1000)).toBe(false);
    expect(encodeWins(1000, 1001)).toBe(false);
  });
});

describe("normalisesType", () => {
  it("normalises the three still formats and leaves GIF untouched", () => {
    expect(normalisesType("jpeg")).toBe(true);
    expect(normalisesType("png")).toBe(true);
    expect(normalisesType("webp")).toBe(true);
    // A GIF's 2 MB ceiling is what keeps it small; flattening it into a WebP would
    // lose the animation, which is the only reason the format is admitted.
    expect(normalisesType("gif")).toBe(false);
  });
});
