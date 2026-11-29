"use client";

import type { Editor } from "@tiptap/react";

import { commandById, commandsInGroup, type CommandId } from "../core/commands";
import { runCommand } from "../editor/execute";
import { ValueMenu } from "../value-menu/value-menu";

/**
 * 对齐 (#230): the toolbar's second "current value" trigger.
 *
 * The shape is `value-menu/value-menu.tsx` (#238), so this file is only what
 * alignment supplies to it: the command table's `align` group as the three rows,
 * `pressed` as the answer to which one is in force, and `runCommand` as the select.
 * The trigger's accessible name is `对齐：<当前>` and its glyph is the value in
 * force's own icon, so the state is readable without opening the menu; the row in
 * force carries `aria-current`.
 *
 * Left is the absence of the attribute, so the left row is the one in force by
 * default: there is always exactly one, and the trigger always has a value to name.
 */
export function AlignControl({
  editor,
  pressed,
}: {
  readonly editor: Editor;
  readonly pressed: Record<CommandId, boolean>;
}) {
  const commands = commandsInGroup("align");
  const current = commands.find((command) => pressed[command.id]) ?? commandById("align-left");

  return (
    <ValueMenu
      icon={current.icon}
      label="对齐"
      onSelect={(id) => runCommand(editor, id)}
      rows={commands.map((command) => ({
        active: pressed[command.id],
        icon: command.icon,
        id: command.id,
        label: command.label,
        reason: null,
      }))}
      value={current.label}
    />
  );
}
