import type { Editor } from "@tiptap/react";

import type { CommandSpec } from "../core/commands";
import { TABLE_DEFAULT_SIZE } from "../core/table";
import { insertTable, runCommand } from "../editor/execute";

/**
 * What applying one 插入内容 row does, for both entries into that menu: the same
 * command table either way, and "apply a row" exists once
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
