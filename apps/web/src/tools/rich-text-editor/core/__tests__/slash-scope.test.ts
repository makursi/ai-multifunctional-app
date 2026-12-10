import { describe, expect, it } from "vitest";

import { slashScopeAllowed, type SlashScopeFacts } from "@/tools/rich-text-editor/core/slash-scope";

/**
 * The slash menu's vertical scope (#299): a paragraph or a heading at any depth,
 * except the document title and a code block.
 *
 * The predicate takes the three facts the suggestion extension reads off the
 * editor state — the caret's text block type, its depth, and whether it is the
 * document's first top-level node — and answers whether the menu may open there.
 * Its truth table is the rule, so every case is spelled out rather than derived:
 * a predicate tested against itself would agree with a broken one.
 *
 * A list item's first child must be a paragraph (`listItem: paragraph block*`),
 * which is why a heading is an eligible block only where its container takes it:
 * a body heading, or one nested in a quote or a cell. The title is the first
 * top-level node when it is a heading; the depth is part of the title's test so a
 * nested heading can never be mistaken for it.
 */
describe("the slash menu's vertical scope", () => {
  it("opens in a paragraph or heading at any depth, except the document's title", () => {
    const allowed: SlashScopeFacts[] = [
      // A top-level paragraph: the position the menu always had.
      { blockType: "paragraph", depth: 1, firstTopLevel: false },
      // A body heading.
      { blockType: "heading", depth: 1, firstTopLevel: false },
      // A list item's first paragraph.
      { blockType: "paragraph", depth: 3, firstTopLevel: false },
      // A quote's paragraph.
      { blockType: "paragraph", depth: 2, firstTopLevel: false },
      // A table cell's paragraph.
      { blockType: "paragraph", depth: 4, firstTopLevel: false },
      // A heading nested in a quote or a cell.
      { blockType: "heading", depth: 2, firstTopLevel: false },
      { blockType: "heading", depth: 4, firstTopLevel: false },
      /*
       * A nested block is never the document's first top-level node, so the
       * depth is what refuses this contradiction rather than the flag alone.
       */
      { blockType: "heading", depth: 2, firstTopLevel: true },
    ];

    for (const facts of allowed) {
      expect(slashScopeAllowed(facts), JSON.stringify(facts)).toBe(true);
    }
  });

  it("keeps the slash as text in the title, in a code block and in every other block", () => {
    const refused: SlashScopeFacts[] = [
      // The document title: the first top-level node when it is a heading.
      { blockType: "heading", depth: 1, firstTopLevel: true },
      // A code block's slash is code, at any depth.
      { blockType: "codeBlock", depth: 1, firstTopLevel: false },
      { blockType: "codeBlock", depth: 2, firstTopLevel: false },
      // A leaf and a wrapping block are not text blocks at all.
      { blockType: "image", depth: 1, firstTopLevel: false },
      { blockType: "blockquote", depth: 2, firstTopLevel: false },
    ];

    for (const facts of refused) {
      expect(slashScopeAllowed(facts), JSON.stringify(facts)).toBe(false);
    }
  });
});
