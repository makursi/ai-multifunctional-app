import { describe, expect, it } from "vitest";

import {
  TEXT_ALIGNMENTS,
  TEXT_ALIGN_HEADING_LEVELS,
  TEXT_ALIGN_NODE_TYPES,
  blockAlignment,
  canonicalTextAlign,
  headingTakesAlignment,
} from "@/tools/rich-text-editor/core/align";

/** A paragraph node as the document model sees it, for the alignment reader. */
const paragraph = (textAlign?: string) => ({
  attrs: textAlign === undefined ? {} : { textAlign },
  type: { name: "paragraph" },
});

/** A heading node with a level, and an alignment when it carries one. */
const heading = (level: number, textAlign?: string) => ({
  attrs: textAlign === undefined ? { level } : { level, textAlign },
  type: { name: "heading" },
});

/**
 * Alignment's shape: the value set, the two node types it is a property of, and the one canonical form
 * both writers share. `left` is the attribute's absence.
 */
describe("the alignment attribute", () => {
  it("accepts the two values HTML writes, in any spelling, and treats left as absence", () => {
    expect(canonicalTextAlign("center")).toBe("center");
    expect(canonicalTextAlign("right")).toBe("right");
    expect(canonicalTextAlign(" right ")).toBe("right");
    expect(canonicalTextAlign("CENTER")).toBe("center");
    expect(canonicalTextAlign("left")).toBeNull();
    expect(canonicalTextAlign("justify")).toBeNull();
    expect(canonicalTextAlign("")).toBeNull();
    expect(canonicalTextAlign(undefined)).toBeNull();
    expect(canonicalTextAlign(2)).toBeNull();
  });

  it("names the node types it is a property of and the values the toolbar offers", () => {
    expect(TEXT_ALIGN_NODE_TYPES).toEqual(["paragraph", "heading"]);
    expect(TEXT_ALIGNMENTS).toEqual(["left", "center", "right"]);
  });

  /**
   * Alignment's heading scope is every level: a level outside 1–6 is not a level, and a heading of any held
   * level answers its own alignment.
   */
  it("admits every heading level the document can hold", () => {
    expect(TEXT_ALIGN_HEADING_LEVELS).toEqual([1, 2, 3, 4, 5, 6]);

    for (const level of [1, 2, 3, 4, 5, 6]) {
      expect(headingTakesAlignment(level), `heading ${level}`).toBe(true);
    }

    expect(headingTakesAlignment(0)).toBe(false);
    expect(headingTakesAlignment(7)).toBe(false);
  });

  /**
   * "This block's alignment", read off the node itself: a paragraph or heading answers its own value,
   * `left` is the absence, and a type that cannot carry the attribute answers `null`.
   */
  it("answers the alignment the named block carries, and null for a type that cannot", () => {
    expect(blockAlignment(paragraph())).toBe("left");
    expect(blockAlignment(paragraph("center"))).toBe("center");
    expect(blockAlignment(paragraph("right"))).toBe("right");
    // A hand-edited draft can carry `left` as a value; it is the same document as no
    // attribute at all, which is why the reader answers the canonical form.
    expect(blockAlignment(paragraph("left"))).toBe("left");
    expect(blockAlignment(paragraph("justify"))).toBe("left");

    expect(blockAlignment(heading(1))).toBe("left");
    expect(blockAlignment(heading(4, "center"))).toBe("center");
    expect(blockAlignment(heading(6, "right"))).toBe("right");

    for (const name of ["bulletList", "blockquote", "table", "image", "codeBlock"]) {
      expect(blockAlignment({ attrs: {}, type: { name } }), name).toBeNull();
    }
  });
});
