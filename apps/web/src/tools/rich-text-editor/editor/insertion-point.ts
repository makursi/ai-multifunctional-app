import { NodeSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";

/**
 * Where a block insert goes when the selection is a selected node rather than a caret: an
 * insert over a non-empty selection replaces it, so a selected image or table is an insertion
 * point at its end rather than a range to overwrite.
 *
 * `null` means a caret or a text range, where the caller keeps the extension's own command
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export function insertionPointAfterSelectedNode(editor: Editor): number | null {
  const { selection } = editor.state;

  return selection instanceof NodeSelection ? selection.to : null;
}
