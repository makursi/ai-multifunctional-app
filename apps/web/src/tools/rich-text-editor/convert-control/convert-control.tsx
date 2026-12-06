"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { conversionCommands, type CommandId } from "../core/commands";
import { CONVERT_LABEL } from "../core/copy";
import { activeConversionCommand, runCommand } from "../editor/execute";
import { firstEnabledRow } from "../value-menu/menu-focus";
import { ValueMenuList } from "../value-menu/value-menu";

/**
 * 转换为 in the selection row: the command table's twelve conversion rows (#286).
 *
 * A writer who has just selected a sentence already knows what the words should
 * become; until this control existed the row beside them could change how the words
 * look and could not change what the block is. The block handle carries the same
 * twelve rows, but reaching them costs three presses and a pointer trip to the
 * margin — and on a phone, a small target beside the text. This is the third
 * entrance to the list the Tool already owns, and it is the first thing the row
 * reads because it is the row's widest-scope action.
 *
 * **The rows are the table's.** `conversionCommands()` is the same filter 块操作's
 * submenu and the slash menu's group use, in the table's order, so a construct added
 * there appears here with no second edit. What this component adds is what the
 * selection already is: the row in force, from `activeConversionCommand` — TipTap's
 * own active test, so a selection spanning two constructs marks none.
 *
 * **The list is the shared one.** `value-menu/value-menu.tsx` draws the rows, the
 * `aria-current` marker, the arrow walk and the first-row focus; this component
 * supplies the placement, the layer, the outside press and the close rule. There is
 * no fourth renderer of a row. The one thing the list does not own is the height:
 * the surface that places it passes the cap, the same seam `SlashMenu` has (#258),
 * and 块操作's column passes nothing because its card already scrolls.
 *
 * **The three closes are 块操作's rule** minus the submenu's ArrowLeft — this list has
 * no parent menu to go back into. Commit: the command has already focused the
 * canvas, so the hand-back is suppressed. Escape: the focus returns to the trigger.
 * Outside press: the focus stays where the visitor put it.
 *
 * **The menu opens below the trigger and caps itself.** The `bottom` side is the
 * only direction that cannot run into the pinned row's band: the row sits under the
 * trigger by construction. Collision avoidance is off for the same reason — left on,
 * the popper measures the twelve uncapped rows, sees that 528px does not fit below
 * and flips the menu *above* the trigger, where it covers the pinned row and the
 * selected words (measured on the built page: 1024×900 put the menu at y 3..443 with
 * the row's card ending at 342). The size middleware still caps the list to the room
 * the chosen side has, so a menu taller than that room scrolls inside itself — the
 * block card's answer to the same arithmetic. The menu covering the selection while
 * it is open is accepted: it is transient, it is what the link field already does
 * from this row, and the row itself still never covers the words.
 *
 * The trigger is drawn only inside the row's selection branch, so the link-only row
 * at a caret has no control with nothing to convert.
 */

/**
 * The list's cap and its own scroll (#286).
 *
 * The cap is on the list rather than on the popover's content because the list is
 * what the visitor sees and what the hit-area Instrument reads: the `role="menu"`
 * element's own box is the one that has to stay inside the viewport, and the
 * falsification injects `max-height: none` on exactly that element. The value is the
 * room the popper measured for the side it chose — Radix exposes it as
 * `--radix-popper-available-height` — so a short window caps the menu instead of
 * being overrun by a fixed number. `overscroll-contain` keeps a flick that reaches
 * the last row from scrolling the page behind it.
 *
 * The rows are 44px, so twelve of them are 528px: more than a 375×667 window leaves
 * below the trigger, which is why this cap is not decoration.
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
   * The row in force, read through TipTap's selector: the same derivation the menu
   * marks, re-read when the selection's construct changes rather than on every
   * keystroke. `activeConversionCommand` returns a primitive, so a transaction that
   * leaves the construct where it is does not re-render this control.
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
       * The trigger's accessible name is the copy layer's word, not a second spelling
       * of it: the menu says 转换为 because the action does, and the row's region
       * stays 选中文本的格式 (a block construct is a format of the selected text).
       * `aria-haspopup="menu"` overrides the popover primitive's own `dialog`: the
       * surface this opens is a `role="menu"`, and a screen reader should hear the
       * kind of thing it is opening.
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
           * `ph--arrows-left-right-bold` rather than a `text-*` glyph: the row already
           * carries five `text-*` marks, and this trigger is not a sixth.
           */}
          <span aria-hidden className="icon icon-[ph--arrows-left-right-bold]" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // See the header: the menu must not flip above the trigger and over the pinned
        // row. `size` still caps it, so this trades a flip for the list's own scroll.
        avoidCollisions={false}
        className="w-56 p-1"
        collisionPadding={8}
        onCloseAutoFocus={(event) => {
          // A commit's command focused the canvas itself, so pulling the focus back
          // here would undo it; Escape is the one close that came from the trigger and
          // returns there; an outside press leaves the focus where the visitor put it.
          event.preventDefault();

          const back = !committed.current && !outsidePress.current;
          committed.current = false;
          outsidePress.current = false;

          if (back) trigger.current?.focus();
        }}
        onOpenAutoFocus={(event) => {
          // The popover's own container is prevented: the row is what a keyboard acts
          // on, and a nameless stop before it is a stop the visitor has to Tab past.
          // The shared list focuses its first row on mount too; this prevents Radix's
          // focus from winning the race against that effect.
          event.preventDefault();

          const content = event.currentTarget;
          if (content instanceof HTMLElement) firstEnabledRow(content);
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
