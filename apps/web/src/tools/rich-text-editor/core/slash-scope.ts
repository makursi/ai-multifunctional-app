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
 * top-level node when it is a heading, which the writer must not be able to turn
 * into a list or a quote — and a code block, whose slash is code rather than a
 * command gesture.
 *
 * The predicate is pure and takes the three facts the editor state supplies, so
 * its truth table is the test beside it. The row filtering — which commands may be
 * offered in that block — is a separate question and lives with the executor map
 * (`editor/execute.ts`'s `canRunCommand`).
 */
export interface SlashScopeFacts {
  /** The caret's text block, as named by the schema (`$from.parent.type.name`). */
  readonly blockType: string;
  /** The block's depth in the document: 1 is a top-level block. */
  readonly depth: number;
  /**
   * Whether the block is the document's first top-level node (`$from.index(0) === 0`).
   *
   * It can only be true for a top-level block; the depth is still part of the
   * title's test, so a nested heading is never mistaken for the document's own.
   */
  readonly firstTopLevel: boolean;
}

/**
 * Whether the menu may open in the block the caret is in.
 *
 * A block that is not a paragraph or a heading — a code block, a leaf, a wrapping
 * construct — is refused before the title question is asked, because the title can
 * only ever be a heading.
 */
export function slashScopeAllowed({ blockType, depth, firstTopLevel }: SlashScopeFacts): boolean {
  if (blockType !== "paragraph" && blockType !== "heading") return false;

  return !(blockType === "heading" && depth === 1 && firstTopLevel);
}
