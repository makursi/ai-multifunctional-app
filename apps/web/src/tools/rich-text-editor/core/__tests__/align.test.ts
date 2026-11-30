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
 * Alignment's shape (#230), the half both formats share.
 *
 * The value set, the two node types it is a property of, and the one canonical
 * form the HTML writer and the sanitiser must agree about: the document stores an
 * attribute, HTML stores a style, and the style a file carries has to come back as
 * the same tree it left as. Left is the absence of the attribute, so a `left` that
 * arrives in either form is the same document as no alignment at all.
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
   * Alignment's heading scope is every level, not 1–3 (#234).
   *
   * The scope existed because the toolbar could only name 正文 and 标题 1–3, so an
   * alignment on a level 4–6 heading was a value the canvas painted and the HTML
   * export refused to write — the Tool's only format-rule degradation. The three
   * block rows removed that reason, so the one constant both writers and the
   * sanitiser read now admits all six levels the document can hold. It stays a
   * scope of headings rather than of blocks: a level outside 1–6 is not a level.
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
   * "This block's alignment", read off the node itself (#249, asserted here since
   * #253's review).
   *
   * 对齐's rows mark the value of the block the *handle names*, not the caret's, and
   * the half that decides what that block carries is arithmetic over its type and
   * attributes. It used to live inside the handle's component, where only a browser
   * could ask it; the gate proves the other half — that the block the handle names is
   * the one that changes — and this is the half a Node test can hold: a paragraph or
   * heading answers its own value, `left` is the attribute's absence, and a node
   * whose type cannot carry the attribute answers `null` rather than a made-up
   * default.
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
