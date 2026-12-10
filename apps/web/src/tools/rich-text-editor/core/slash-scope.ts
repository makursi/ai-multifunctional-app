/**
 * The slash menu's vertical scope (#299): a paragraph or a heading at any depth,
 * except the document title and a code block.
 *
 * The prefix rule (`core/slash-trigger.ts`) says where in the line the slash may
 * open the menu; this predicate says which block the caret may be in. The two are
 * one gate, so the suggestion extension's `allow` reads both rather than growing a
 * second copy of either.
 *
 * A paragraph and a heading are the schema's two text blocks, and the menu opens in
 * either wherever its container holds it: a top-level block, a list item's first
 * paragraph, a quote's or a table cell's paragraph, and a heading nested in a
 * quote or a cell. The two exceptions are the document's own title — the first
 * top-level heading, which is what `core/document.ts`'s `documentTitle` reads —
 * and a code block, whose slash is code rather than a command gesture.
 *
 * The predicate is pure and takes the facts the editor state supplies, so its
 * truth table is the test beside it. The row filtering — which commands may be
 * offered in that block — is a separate question and lives with the executor map
 * (`editor/execute.ts`'s `canRunCommand`).
 */
export interface SlashScopeFacts {
  /** The caret's text block, as named by the schema (`$from.parent.type.name`). */
  readonly blockType: string;
  /** The block's depth in the document: 1 is a top-level block. */
  readonly depth: number;
  /**
   * Whether the caret's block is the document's title: its heading at depth 1
   * with no heading among the top-level siblings before it.
   *
   * `allow` computes it, because scanning the document is ProseMirror's business
   * and this module stays free of it. A nested heading is never the title, so the
   * fact is only ever true at depth 1; the scan compares `$from.index(0)` with
   * the top-level children before that ancestor, which is why a heading nested in
   * the document's first block cannot be mistaken for it.
   */
  readonly isDocumentTitle: boolean;
}

/**
 * Whether the menu may open in the block the caret is in.
 *
 * A block that is not a paragraph or a heading — a code block, a leaf, a wrapping
 * construct — is refused before the title question is asked, because the title can
 * only ever be a heading. The title's shape is stated here as well as in the fact:
 * a caller that computed the fact for a nested block still cannot turn that block
 * into the document's title.
 */
export function slashScopeAllowed({ blockType, depth, isDocumentTitle }: SlashScopeFacts): boolean {
  if (blockType !== "paragraph" && blockType !== "heading") return false;

  return !(blockType === "heading" && depth === 1 && isDocumentTitle);
}
