"use client";

import { useEditorState, type Editor } from "@tiptap/react";

import { headingCommand, type CommandId } from "../../core/commands";

/**
 * The state at the cursor, read through TipTap's own selector.
 *
 * It is a hook rather than a block inside the toolbar because two surfaces need the
 * same answer: the pinned toolbar, whose block menu names the block the caret is in,
 * and the toolbar that follows a selection, whose marks show whether they are on.
 * Two readers of the editor's state are fine, because neither keeps a copy: a
 * "bold is on" flag of our own would be a second answer that goes stale between a
 * keystroke and a render.
 *
 * `pressed` answers every command the row renders as on/off, which is what keeps a
 * command added to the table from quietly arriving without an answer. It is partial
 * since #249 rather than exhaustive: the three alignment rows left it together with
 * their trigger, because their entrance is the block handle now and the value it
 * names is the *named block's* attribute rather than the caret's
 * (`block-handle/block-handle.tsx`, `blockAlignment`). A row that has no toggle to
 * draw asks a question the map does not answer, and reads as not pressed.
 */
export interface EditorCommandState {
  /** The block at the cursor, as the id of the command that produces it. */
  readonly block: CommandId;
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
    selector: ({ editor: current }): EditorCommandState => {
      /*
       * The block at the caret, named by the command that produces it. The level is
       * read through the extension's own attributes and mapped by
       * `core/commands.ts`'s `headingCommand`, which is the same mapping the block
       * menu uses: since #234 every level the document can hold has a row, so a
       * heading typed as `####` is named 标题 4 rather than falling back to 正文.
       * The fallback remains for a value outside 1–6 — a guarded boundary, because
       * the same range is what `core/document.ts` clamps the writers to.
       */
      const level = current.isActive("heading")
        ? Number(current.getAttributes("heading").level ?? 1)
        : null;
      const block: CommandId =
        level === null ? "paragraph" : (headingCommand(level) ?? "paragraph");

      return {
        block,
        canRedo: current.can().redo(),
        canUndo: current.can().undo(),
        inTable: current.isActive("table"),
        pressed: {
          undo: false,
          redo: false,
          paragraph: block === "paragraph",
          "heading-1": block === "heading-1",
          "heading-2": block === "heading-2",
          "heading-3": block === "heading-3",
          "heading-4": block === "heading-4",
          "heading-5": block === "heading-5",
          "heading-6": block === "heading-6",
          bold: current.isActive("bold"),
          italic: current.isActive("italic"),
          underline: current.isActive("underline"),
          strike: current.isActive("strike"),
          code: current.isActive("code"),
          highlight: current.isActive("highlight"),
          "bullet-list": current.isActive("bulletList"),
          "ordered-list": current.isActive("orderedList"),
          "task-list": current.isActive("taskList"),
          blockquote: current.isActive("blockquote"),
          "code-block": current.isActive("codeBlock"),
          "horizontal-rule": false,
          link: current.isActive("link"),
          image: false,
          table: false,
        },
      };
    },
  });
}
