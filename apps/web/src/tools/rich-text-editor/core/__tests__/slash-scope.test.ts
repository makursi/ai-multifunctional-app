import { describe, expect, it } from "vitest";

import { slashScopeAllowed, type SlashScopeFacts } from "@/tools/rich-text-editor/core/slash-scope";

/**
 * The slash menu's vertical scope (#299): a paragraph or a heading at any depth,
 * except the document title and a code block.
 *
 * The predicate takes the facts the suggestion extension reads off the editor
 * state — the caret's text block type, its depth, and whether the block is the
 * document's title — and answers whether the menu may open there. Its truth table
 * is the rule, so every case is spelled out rather than derived: a predicate
 * tested against itself would agree with a broken one.
 *
 * The title is the first top-level heading, the rule `core/document.ts`'s
 * `documentTitle` reads, so it can follow a leading paragraph. The extension
 * computes the fact by scanning the top-level children before `$from.index(0)`,
 * which is why the fact is only true at depth 1 and why the gate — rather than
 * this suite — proves that a heading after a paragraph is still the title. A list
 * item's first child must be a paragraph (`listItem: paragraph block*`), which is
 * why a heading is an eligible block only where its container takes it: a body
 * heading, or one nested in a quote or a cell.
 */
describe("the slash menu's vertical scope", () => {
  it("opens in a paragraph or heading at any depth, except the document's title", () => {
    const allowed: SlashScopeFacts[] = [
      // A top-level paragraph: the position the menu always had.
      { blockType: "paragraph", depth: 1, isDocumentTitle: false },
      // A second top-level heading: an earlier top-level heading is the title.
      { blockType: "heading", depth: 1, isDocumentTitle: false },
      // A list item's first paragraph.
      { blockType: "paragraph", depth: 3, isDocumentTitle: false },
      // A quote's paragraph.
      { blockType: "paragraph", depth: 2, isDocumentTitle: false },
      // A table cell's paragraph.
      { blockType: "paragraph", depth: 4, isDocumentTitle: false },
      // A heading nested in a quote or a cell is not top-level, so it is not the title.
      { blockType: "heading", depth: 2, isDocumentTitle: false },
      { blockType: "heading", depth: 4, isDocumentTitle: false },
    ];

    for (const facts of allowed) {
      expect(slashScopeAllowed(facts), JSON.stringify(facts)).toBe(true);
    }
  });

  it("keeps the slash as text in the title, in a code block and in every other block", () => {
    const refused: SlashScopeFacts[] = [
      /*
       * The document title: the first top-level heading, whether it is the first
       * block or follows a paragraph. The extension's scan is what tells those
       * two states apart; the gate pins the non-zero-index one.
       */
      { blockType: "heading", depth: 1, isDocumentTitle: true },
      // A code block's slash is code, at any depth.
      { blockType: "codeBlock", depth: 1, isDocumentTitle: false },
      { blockType: "codeBlock", depth: 2, isDocumentTitle: false },
      // A leaf and a wrapping block are not text blocks at all.
      { blockType: "image", depth: 1, isDocumentTitle: false },
      { blockType: "blockquote", depth: 2, isDocumentTitle: false },
    ];

    for (const facts of refused) {
      expect(slashScopeAllowed(facts), JSON.stringify(facts)).toBe(false);
    }
  });
});
