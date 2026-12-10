import type { Editor } from "@tiptap/react";

import type { CommandSpec } from "../core/commands";
import { TABLE_DEFAULT_SIZE } from "../core/table";
import { insertTable, runCommand } from "../editor/execute";

/**
 * What applying one 插入内容 row does, for both entries into that menu (#208, #236).
 *
 * 在上方插入 draws the table's fifteen rows from `slashCommands("")` and the
 * slash menu draws the subset that can act at the caret (#299) — the row list is
 * the same command table either way — and both run a chosen row through this
 * function, so "apply a row" exists once: 表格 inserts the documented 3 × 3
 * through the table command's one insert path (its row has no second step, and
 * since #250 this row is the only entrance that inserts a table), 图片 asks the
 * surface that owns the file input to open it (the row runs no chain), and every
 * other row is the command table's own executor.
 *
 * What is *not* here is where the block lands: typing `/` applies to the empty
 * paragraph the slash was typed into, while 在上方插入 first puts a paragraph above
 * the named block and calls this with the caret in it. That division is what keeps
 * the row list and the keyboard behaviour one implementation across the two
 * entries while their positions differ.
 *
 * 在上方插入's 图片 row does not come here (#242): its image is inserted above the
 * block the row names rather than at a caret in a paragraph of its own, so that row
 * hands the picker the named position and writes nothing. `onImageRequest` is
 * therefore the slash menu's seam, where the `/图片` range has just been deleted and
 * the caret *is* where the visitor wants the picture.
 */
export function applySlashCommand(
  editor: Editor,
  command: CommandSpec,
  onImageRequest?: () => void,
): void {
  if (command.id === "table") {
    insertTable(editor, TABLE_DEFAULT_SIZE);
    return;
  }

  const ran = runCommand(editor, command.id);

  if (!ran && command.id === "image") onImageRequest?.();
}
