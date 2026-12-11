/**
 * The slash menu's vertical scope: a paragraph or a heading at any depth, except
 * the document title and a code block.
 *
 * The prefix rule (`core/slash-trigger.ts`) and this predicate are one gate, and
 * the suggestion extension's `allow` reads both
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export interface SlashScopeFacts {
  /** The caret's text block, as named by the schema (`$from.parent.type.name`). */
  readonly blockType: string;
  /** The block's depth in the document: 1 is a top-level block. */
  readonly depth: number;
  /**
   * Whether the caret's block is the document's title: its heading at depth 1 with
   * no heading among the top-level siblings before it. `allow` computes it, because
   * scanning the document is ProseMirror's business.
   */
  readonly isDocumentTitle: boolean;
}

/**
 * Whether the menu may open in the block the caret is in: a paragraph or a heading,
 * never the document's own title.
 */
export function slashScopeAllowed({ blockType, depth, isDocumentTitle }: SlashScopeFacts): boolean {
  if (blockType !== "paragraph" && blockType !== "heading") return false;

  return !(blockType === "heading" && depth === 1 && isDocumentTitle);
}
