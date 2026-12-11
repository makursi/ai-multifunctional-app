"use client";

import { Toggle } from "@/components/ui/toggle";

import type { CommandSpec } from "../core/commands";

/**
 * One command as a toggle: the control the mark row draws. A pressed toggle is ink
 * and stays ink under the pointer, because the vendored toggle's own on-state is the
 * hover surface (1.1:1) and would read as "hovered" rather than "on"
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
const COMMAND_TOGGLE_CLASS =
  "touch-target size-11 shrink-0 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground";

export function CommandToggle({
  command,
  onPressed,
  pressed,
}: {
  command: CommandSpec;
  onPressed: () => void;
  /**
   * The caret's answer for this command; an absent one means the caller asked about
   * a row that is not a toggle, drawn as off.
   */
  pressed: boolean | undefined;
}) {
  return (
    <Toggle
      aria-label={command.label}
      className={COMMAND_TOGGLE_CLASS}
      onPressedChange={onPressed}
      pressed={pressed === true}
    >
      <span aria-hidden className={`icon ${command.icon}`} />
    </Toggle>
  );
}
