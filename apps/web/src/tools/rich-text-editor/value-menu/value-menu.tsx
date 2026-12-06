"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { firstEnabledRow, stepMenuFocus } from "./menu-focus";

/**
 * The "current value" menu's list: the rows, the value in force, and the arrow-key
 * walk (#238, #249, #251).
 *
 * 块类型, 对齐 and 块操作's 转换为 were the same surface written three times: a
 * trigger whose accessible name carries the value in force, rows from one filter
 * over the command table, `aria-current` on the row in force, and one rule for
 * where the focus goes when the menu closes. This module is that decision.
 *
 * **Owner.** The Tool, not the site: `src/tools/rich-text-editor/value-menu/`. Only
 * this editor has a command table to filter and a value in force to name, so there
 * is nothing site-level to lift (`docs/adr/0014-tool-scoped-rules-live-with-the-tool.md`).
 *
 * **What it owns now: the list.** The rows' rendering — each row's glyph, its words,
 * `aria-current="true"` on the one in force, and the look of that row carried by the
 * attribute itself (`aria-[current=true]:bg-secondary`, the slash menu's row) so a
 * marker and the attribute cannot disagree — the arrow-key walk (ArrowDown / ArrowUp
 * step through the rows and wrap at both ends), and the focus the first row takes on
 * open. There is no disabled row here: none of the surfaces can produce one, and the
 * block menu's own rows — which can — carry their reasons in `block-handle/` where
 * that plan lives.
 *
 * **The trigger half retired with 块类型 (#251).** Until #251 this module also owned
 * a popover (`ValueMenu`) whose trigger named the value in force. Its last reader was
 * 块类型 in the row above the canvas, and that row lost its formatting commands in
 * #251, so the popover half was deleted with its consumer rather than kept as an API
 * for a surface that does not exist. 转换为 and 对齐 remain, and both are *submenus*:
 * a row of 块操作 opens them, the parent owns the placement and the layer while this
 * module owns the list and its keys. The submenu's extra key — ArrowLeft, the one way
 * back into its parent — is the only thing the deleted popover did not have, because a
 * popover has no parent menu to return to; it stays.
 *
 * **What the consumer supplies.** The rows and what to do on a select. Nothing about
 * commands, alignment or the block handle crosses this boundary: the component never
 * reads the command table. Each surface builds its rows from its own filter —
 * `core/commands.ts`'s `conversionCommands()` and `commandsInGroup("align")` — because
 * a list here would be the second copy of the table this Tool exists without.
 */

/**
 * One row of a value menu.
 *
 * The id is the consumer's: this component only hands it back to `onSelect`, so the
 * same rows can name commands, operations or anything else a surface filters.
 */
export interface ValueMenuRow<Id extends string = string> {
  /** Whether this row is the value in force; it is the one that carries `aria-current`. */
  readonly active: boolean;
  /** The row's glyph, from the command table. */
  readonly icon: string;
  /** What `onSelect` receives; this component never interprets it. */
  readonly id: Id;
  /** The words a visitor reads. */
  readonly label: string;
}

export interface ValueMenuListProps<Id extends string = string> {
  /**
   * What the surface that places the list adds to its root (#286).
   *
   * The same seam `SlashMenu` has (#258), for the same reason: the surface owns the
   * height, and the list owns the rows. 块操作's submenus are drawn inside a card
   * that already scrolls, so they pass nothing; the selection row's 转换为 is its own
   * popover, and the list takes the cap the popper measured there. Putting the cap
   * here rather than on the popover's content keeps the `role="menu"` element's own
   * box the one the Instrument reads and the one a falsification injection breaks.
   */
  readonly className?: string;
  /** The menu's name; `转换为` and `对齐` are the ones a submenu carries. */
  readonly label: string;
  /**
   * A submenu's one extra key: ArrowLeft closes this list into the menu that opened
   * it.
   */
  readonly onExit?: () => void;
  readonly onSelect: (id: Id) => void;
  readonly rows: readonly ValueMenuRow<Id>[];
}

/**
 * The list's own frame, before the surface that places it adds anything.
 *
 * It is a column of rows and nothing else: the placement surface supplies the card,
 * the padding and — where it needs one — the height. The two are merged through the
 * site's `cn` rather than concatenated, so a class a future placement passes that
 * conflicts with `flex flex-col` replaces it instead of surviving beside it.
 */
const LIST_CLASS = "flex flex-col";

/**
 * The menu list itself: the rows, their current value, and the arrow-key walk.
 *
 * It is the whole of a value menu now: 转换为 and 对齐 draw it inside 块操作's own
 * card (#249), and one renderer for the rows means the surfaces cannot drift apart
 * about what a row looks like or what the arrows do. Since #286 it also draws the
 * selection row's 转换为, whose popover passes the height cap through `className`.
 */
export function ValueMenuList<Id extends string>({
  className,
  label,
  onExit,
  onSelect,
  rows,
}: ValueMenuListProps<Id>) {
  const menu = useRef<HTMLDivElement | null>(null);

  /*
   * The row is what a keyboard acts on, so the row takes the focus when the menu
   * appears rather than the container. A submenu's column exists only while the menu
   * is open, so mounting is the event to hang that focus on.
   */
  useEffect(() => {
    if (menu.current !== null) firstEnabledRow(menu.current);
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      stepMenuFocus(event.currentTarget, event.key === "ArrowDown" ? 1 : -1);
      return;
    }

    // A submenu's one departure: the key that goes back into the menu that opened
    // it.
    if (event.key === "ArrowLeft" && onExit !== undefined) {
      event.preventDefault();
      onExit();
    }
  };

  return (
    <div
      aria-label={label}
      className={cn(LIST_CLASS, className)}
      onKeyDown={onKeyDown}
      ref={menu}
      role="menu"
      tabIndex={-1}
    >
      {rows.map((row) => (
        <Button
          aria-current={row.active ? "true" : undefined}
          className="touch-target h-11 w-full justify-start gap-2 px-3 text-sm font-normal aria-[current=true]:bg-secondary"
          key={row.id}
          onClick={() => onSelect(row.id)}
          role="menuitem"
          variant="ghost"
        >
          <span aria-hidden className={`icon ${row.icon} shrink-0`} />
          <span className="truncate">{row.label}</span>
        </Button>
      ))}
    </div>
  );
}
