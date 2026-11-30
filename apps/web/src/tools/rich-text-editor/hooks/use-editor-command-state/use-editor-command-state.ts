"use client";

import { useEditorState, type Editor } from "@tiptap/react";

import type { CommandId } from "../../core/commands";

/**
 * The state at the cursor, read through TipTap's own selector.
 *
 * It is a hook rather than a block inside a surface because the row above the canvas
 * and the toolbar that follows a selection both need the same answer: whether the
 * history can step, whether the caret is inside a table, and which of the six marks
 * is on. Two readers of the editor's state are fine, because neither keeps a copy: a
 * "bold is on" flag of our own would be a second answer that goes stale between a
 * keystroke and a render.
 *
 * The block's own type is deliberately not read here any more (#251). The 块类型
 * trigger that named the caret's block left the row with the rest of its formatting
 * commands; the block handle's 转换为 names the type of *the block it names* with
 * `aria-current`, which is a different question (the handle may point at a block the
 * caret is not in), so this hook must not keep a second answer to it.
 *
 * `pressed` therefore covers exactly the commands the selection toolbar renders as
 * on/off: the six inline marks and the link. The row keeps two history buttons whose
 * state is `canUndo` / `canRedo`, and 插入图片 and 表格 are one-shot actions with no
 * pressed state. A command the document carries but no toggle surface renders asks a
 * question this map does not answer, and reads as not pressed — the partial type is
 * the shape that keeps the answer honest.
 */
export interface EditorCommandState {
  readonly canRedo: boolean;
  readonly canUndo: boolean;
  /**
   * Whether the caret is inside a table.
   *
   * It is the 表格 control's presence: the toolbar draws the control only while this
   * is true (#250), and the control then opens the contextual row/column menu (#217).
   * It is read from the selection rather than from a copy of the document, like every
   * other field here, so moving the caret in or out of a table makes the control
   * appear or disappear without the toolbar keeping a second answer.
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
