import { TextAlign } from "@tiptap/extension-text-align";

import { TEXT_ALIGNMENTS, TEXT_ALIGN_NODE_TYPES } from "../core/align";

/**
 * 对齐: the attribute of paragraphs and headings, over the three values the command table
 * offers, configured from `core/align.ts`.
 *
 * The scope is one node type and every level of it: a global attribute belongs to a node
 * type, not a level, so this extension cannot narrow it per heading level.
 *
 * `addKeyboardShortcuts` is emptied deliberately: the extension ships four key bindings, and
 * the Tool's keyboard rule is StarterKit's keymap plus the command table's commands
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export const Alignment = TextAlign.extend({
  addKeyboardShortcuts() {
    return {};
  },
}).configure({
  alignments: [...TEXT_ALIGNMENTS],
  types: [...TEXT_ALIGN_NODE_TYPES],
});
