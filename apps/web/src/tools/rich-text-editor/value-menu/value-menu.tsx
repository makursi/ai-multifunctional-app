"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { firstEnabledRow, stepMenuFocus } from "./menu-focus";

/**
 * The "current value" menu: one trigger that names the value in force, and the rows
 * that value can take (#238).
 *
 * 块类型, 对齐 and 块操作's 转换为 were the same surface written three times: a
 * trigger whose accessible name carries the value in force, rows from one filter
 * over the command table, `aria-current` on the row in force, and one rule for where
 * the focus goes when the menu closes. They read different state — the caret's
 * block type, the caret's alignment, the block the handle names — which is why the
 * shape waited for an owner and an API. This module is that decision.
 *
 * **Owner.** The Tool, not the site: `src/tools/rich-text-editor/value-menu/`. Only
 * this editor has a command table to filter and a value in force to name, so there
 * is nothing site-level to lift (`docs/adr/0014-tool-scoped-rules-live-with-the-tool.md`).
 *
 * **What it owns.**
 *
 * - The trigger, whose accessible name is the label, a full-width colon and the value
 *   in force (`块类型：正文`) — so the value is readable without opening the menu.
 * - The menu surface: `role="menu"`, named by `label`, rows that are
 *   `role="menuitem"` buttons.
 * - The rows' rendering: the row's glyph, its words, `aria-current="true"` on the
 *   one in force, and a disabled row's reason on both channels a disabled control
 *   has (`title` for the pointer, an `aria-describedby` sentence for a screen
 *   reader, the sentences kept outside the `role="menu"` element so it contains
 *   nothing but its items). The look of the row in force is the attribute itself
 *   (`aria-[current=true]:bg-secondary`, the slash menu's row), so a marker and the
 *   attribute cannot disagree about which row is in force.
 * - The arrow-key walk: ArrowDown / ArrowUp step through the enabled rows and wrap
 *   at both ends, and the first enabled row takes the focus when the menu appears.
 * - The close rule, which is `rules.md`'s block-menu rule rather than a second
 *   one: **a commit leaves the focus where the command put it, an outside press
 *   leaves it where the visitor put it, and Escape returns it to the trigger.**
 *
 * **What the consumer supplies.** The label prefix, the value in force as a string,
 * the rows, and what to do on a select. Nothing about commands, alignment or the
 * block handle crosses this boundary: the component never reads the command table.
 * Each surface still builds its rows from its own filter — `commandsInGroup("block")`,
 * `commandsInGroup("align")`, `conversionCommands()` — because a list here would be
 * the second copy of the table this Tool exists without.
 *
 * **The two homes.** A value menu is either a popover its trigger opens (`ValueMenu`,
 * which is 块类型 and 对齐) or a list drawn beside its trigger inside another menu
 * (`ValueMenuList`, which is 转换为). A submenu's trigger is a row of 块操作 and its
 * list is a column of 块操作's own card, so the parent owns the placement and the
 * layer while this module owns the list and its keys. `ValueMenu` is that same list
 * in a popover, so both homes share one row renderer, one walk and one close rule;
 * the submenu's extra key — ArrowLeft, the one way back into its parent — is the
 * only thing `ValueMenu` does not have, because a popover has no parent menu to
 * return to.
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
  /** The sentence a disabled row carries, or null when the row can be pressed. */
  readonly reason: string | null;
}

export interface ValueMenuProps<Id extends string = string> {
  /** The value's glyph, for a trigger that draws one instead of the value's words. */
  readonly icon?: string;
  /** The menu's name, and the prefix of the trigger's: `块类型：正文`. */
  readonly label: string;
  readonly onSelect: (id: Id) => void;
  readonly rows: readonly ValueMenuRow<Id>[];
  /** The value in force, as the trigger says it. */
  readonly value: string;
}

export interface ValueMenuListProps<Id extends string = string> {
  /** The menu's name; `转换为` is the one a submenu carries. */
  readonly label: string;
  /**
   * A submenu's one extra key: ArrowLeft closes this list into the menu that opened
   * it. A popover has no parent menu, so it passes none.
   */
  readonly onExit?: () => void;
  readonly onSelect: (id: Id) => void;
  readonly rows: readonly ValueMenuRow<Id>[];
}

/** The row in force is the one the trigger names; the trigger says so in its name. */
export function ValueMenu<Id extends string>({
  icon,
  label,
  onSelect,
  rows,
  value,
}: ValueMenuProps<Id>) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  /*
   * The same two flags 块操作 keeps, for the same two closes: a row's command focuses
   * the canvas itself, so a commit must not be pulled back to the trigger; an
   * outside press is the visitor moving the focus deliberately, so it must be left
   * where they put it. Escape — neither flag set — is the one close that returns
   * the focus here.
   */
  const committed = useRef(false);
  const outsidePress = useRef(false);

  const select = (id: Id) => {
    committed.current = true;
    onSelect(id);
    setOpen(false);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        {/*
         * The trigger is a real `<button>` in the toolbar's tab order, 44px on its
         * own box with `.touch-target` on the button itself rather than on a
         * wrapper. `aria-haspopup` is overridden from Radix's default because what
         * this opens is a menu, not a dialog, and the value in force is in the
         * accessible name rather than in the visible glyph.
         */}
        <Button
          aria-haspopup="menu"
          aria-label={`${label}：${value}`}
          className="touch-target h-11 gap-1.5 px-3 text-sm font-normal"
          ref={trigger}
          variant="ghost"
        >
          {icon === undefined ? (
            <span>{value}</span>
          ) : (
            <span aria-hidden className={`icon ${icon}`} />
          )}
          <span aria-hidden className="icon icon-[ph--caret-down-bold] text-[12px]" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[var(--radix-popper-available-height)] w-44 overflow-y-auto overscroll-contain p-1"
        collisionPadding={8}
        onCloseAutoFocus={(event) => {
          event.preventDefault();

          const back = !committed.current && !outsidePress.current;
          committed.current = false;
          outsidePress.current = false;

          if (back) trigger.current?.focus();
        }}
        onOpenAutoFocus={(event) => {
          // The list focuses its own first row; Radix's default would put the focus
          // on the content container, a nameless stop before it.
          event.preventDefault();
        }}
        onPointerDownOutside={() => {
          outsidePress.current = true;
        }}
      >
        <ValueMenuList label={label} onSelect={select} rows={rows} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * The menu list itself: the rows, their current value, and the arrow-key walk.
 *
 * It is the whole of a value menu except the trigger, which is why `ValueMenu` is a
 * thin popover around it and why 转换为 can draw it inside 块操作's own card: one
 * renderer for the rows, so the three surfaces cannot drift apart about what a row
 * looks like or what the arrows do.
 */
export function ValueMenuList<Id extends string>({
  label,
  onExit,
  onSelect,
  rows,
}: ValueMenuListProps<Id>) {
  const menu = useRef<HTMLDivElement | null>(null);
  const reasonId = useId();

  /*
   * The row is what a keyboard acts on, so the row takes the focus when the menu
   * appears rather than the container. Mounting is the same event in both homes —
   * the popover's content and the submenu's column exist only while the menu is
   * open — which is what lets one effect serve both.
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
    // it. A popover has no parent menu, so it has no `onExit`.
    if (event.key === "ArrowLeft" && onExit !== undefined) {
      event.preventDefault();
      onExit();
    }
  };

  const reasons = rows.filter((row) => row.reason !== null);

  return (
    <>
      {/*
       * The disabled reasons are descriptions of their rows, kept out of the menu's
       * own list so the region contains nothing but its items.
       */}
      {reasons.length === 0 ? null : (
        <div className="sr-only">
          {reasons.map((row) => (
            <span id={`${reasonId}-${row.id}`} key={row.id}>
              {row.reason}
            </span>
          ))}
        </div>
      )}
      <div
        aria-label={label}
        className="flex flex-col"
        onKeyDown={onKeyDown}
        ref={menu}
        role="menu"
        tabIndex={-1}
      >
        {rows.map((row) => (
          <Button
            aria-current={row.active ? "true" : undefined}
            aria-describedby={row.reason === null ? undefined : `${reasonId}-${row.id}`}
            className="touch-target h-11 w-full justify-start gap-2 px-3 text-sm font-normal aria-[current=true]:bg-secondary"
            disabled={row.reason !== null}
            key={row.id}
            onClick={() => onSelect(row.id)}
            role="menuitem"
            title={row.reason ?? undefined}
            variant="ghost"
          >
            <span aria-hidden className={`icon ${row.icon} shrink-0`} />
            <span className="truncate">{row.label}</span>
          </Button>
        ))}
      </div>
    </>
  );
}
