import type { Editor } from "@tiptap/react";

import type { CommandSpec } from "../core/commands";
import { TABLE_DEFAULT_SIZE } from "../core/table";
import { insertTable, runCommand } from "../editor/execute";

/**
 * What applying one 插入内容 row does, for both entries into that menu (#208, #236).
 *
 * The slash menu and 在上方插入 draw the same rows from `slashCommands("")` and
 * run them through this function, so "apply a row" exists once: 表格 inserts the
 * documented 3 × 3 through the picker's own insert (its row has no second step),
 * 图片 asks the surface that owns the file input to open it (the row runs no
 * chain), and every other row is the command table's own executor.
 *
 * What is *not* here is where the block lands: typing `/` applies to the empty
 * paragraph the slash was typed into, while 在上方插入 first puts a paragraph above
 * the named block and calls this with the caret in it. That division is what keeps
 * the row list and the keyboard behaviour one implementation across the two
 * entries while their positions differ.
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
