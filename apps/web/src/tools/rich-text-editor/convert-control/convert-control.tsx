"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { conversionCommands, type CommandId } from "../core/commands";
import { CONVERT_LABEL } from "../core/copy";
import { activeConversionCommand, runCommand } from "../editor/execute";
import { ValueMenuList } from "../value-menu/value-menu";

/**
 * 转换为 in the selection row: the command table's twelve conversion rows, drawn by
 * the shared list inside a registry popover that opens below the trigger
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/**
 * The list's cap and its own scroll: the cap sits on the list because the list is
 * what the visitor sees and what the hit-area Instrument reads, and the value is the
 * room the popper measured for the side it chose. The rows are 44px, so twelve of
 * them are 528px — more than a phone window leaves below the trigger.
 */
const MENU_CLASS =
  "max-h-[var(--radix-popper-available-height)] overflow-y-auto overscroll-contain";

export function ConvertControl({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  /** Whether this close was a row being applied: a commit leaves the canvas focused. */
  const committed = useRef(false);
  /** Whether this close was a press outside: the visitor's own focus stays there. */
  const outsidePress = useRef(false);

  /*
   * The row in force, read through TipTap's selector: `activeConversionCommand`
   * returns a primitive, so a transaction that leaves the construct where it is does
   * not re-render this control.
   */
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => activeConversionCommand(current),
  });

  const apply = (id: CommandId) => {
    committed.current = true;
    runCommand(editor, id);
    setOpen(false);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      {/*
       * The trigger's accessible name is the copy layer's word, and
       * `aria-haspopup="menu"` overrides the popover primitive's own `dialog`, because
       * what opens is a `role="menu"`.
       */}
      <PopoverTrigger asChild>
        <Button
          aria-haspopup="menu"
          aria-label={CONVERT_LABEL}
          className="touch-target size-11"
          ref={trigger}
          size="icon"
          variant="ghost"
        >
          {/*
           * `ph--arrows-left-right-bold` rather than a `text-*` glyph: this trigger is
           * not a sixth mark.
           */}
          <span aria-hidden className="icon icon-[ph--arrows-left-right-bold]" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // The menu must not flip above the trigger and over the pinned row; `size`
        // still caps it, so this trades a flip for the list's own scroll.
        avoidCollisions={false}
        className="w-56 p-1"
        collisionPadding={8}
        onCloseAutoFocus={(event) => {
          // A commit's command focused the canvas; Escape returned from the trigger and
          // goes back there; an outside press leaves the focus where the visitor put it.
          event.preventDefault();

          const back = !committed.current && !outsidePress.current;
          committed.current = false;
          outsidePress.current = false;

          if (back) trigger.current?.focus();
        }}
        onOpenAutoFocus={(event) => {
          // The popover's own container is prevented so the list's first-row focus
          // wins, and so no nameless stop sits before the rows.
          event.preventDefault();
        }}
        onPointerDownOutside={() => {
          outsidePress.current = true;
        }}
      >
        <ValueMenuList
          className={MENU_CLASS}
          label={CONVERT_LABEL}
          onSelect={apply}
          rows={conversionCommands().map((command) => ({
            active: command.id === active,
            icon: command.icon,
            id: command.id,
            label: command.label,
          }))}
        />
      </PopoverContent>
    </Popover>
  );
}
