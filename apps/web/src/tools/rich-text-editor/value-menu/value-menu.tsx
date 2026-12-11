"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { firstEnabledRow, stepMenuFocus } from "./menu-focus";

/**
 * The "current value" menu's list: the rows, the value in force and the arrow-key
 * walk, drawn wherever a surface needs a filtered list
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/**
 * One row of a value menu: the id is the consumer's, handed back to `onSelect`
 * unchanged.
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
   * What the surface that places the list adds to its root — the same seam
   * `SlashMenu` has: the surface owns the height and the list owns the rows.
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
 * The list's own frame; the placement surface supplies the card, the padding and,
 * where it needs one, the height, merged through `cn` so a conflicting class replaces
 * it.
 */
const LIST_CLASS = "flex flex-col";

/**
 * The menu list itself: the rows, their current value and the arrow-key walk; one
 * renderer for every surface means they cannot drift apart.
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
   * The row takes the focus when the menu appears rather than the container; a
   * submenu's column exists only while the menu is open, so mount is the event.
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

    // A submenu's one departure: the key that goes back into the menu that opened it.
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
