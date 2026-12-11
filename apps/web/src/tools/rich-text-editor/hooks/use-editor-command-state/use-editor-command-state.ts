"use client";

import { useEditorState, type Editor } from "@tiptap/react";

import type { CommandId } from "../../core/commands";

/**
 * The state at the cursor, read through TipTap's own selector: whether the history can step, whether
 * the caret is inside a table, and which inline marks are on.
 *
 * It is a hook rather than a copy inside a surface, so the two toolbar surfaces read one answer and
 * nothing here goes stale between a keystroke and a render. The block's own type is not read here: the
 * block handle names the type of the block it points at, which is a different question
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export interface EditorCommandState {
  readonly canRedo: boolean;
  readonly canUndo: boolean;
  /**
   * Whether the caret is inside a table: the 表格 control's presence, read from the selection rather
   * than from a copy of the document.
   */
  readonly inTable: boolean;
  readonly pressed: Readonly<Partial<Record<CommandId, boolean>>>;
}

export function useEditorCommandState(editor: Editor): EditorCommandState {
  return useEditorState({
    editor,
    selector: ({ editor: current }): EditorCommandState => ({
      canRedo: current.can().redo(),
      canUndo: current.can().undo(),
      inTable: current.isActive("table"),
      pressed: {
        bold: current.isActive("bold"),
        italic: current.isActive("italic"),
        underline: current.isActive("underline"),
        strike: current.isActive("strike"),
        code: current.isActive("code"),
        highlight: current.isActive("highlight"),
        link: current.isActive("link"),
      },
    }),
  });
}
