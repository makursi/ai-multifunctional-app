"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

import type { CommandSpec } from "../core/commands";
import { SLASH_MENU_GROUP_LABEL, SLASH_MENU_LABEL } from "../core/copy";
import { revealScrollTop } from "../core/menu-scroll";

/**
 * The slash menu: the command table's block rows, filtered by what was typed, with a
 * flat highlight index over the flat row list so the two group headings are never
 * something the keys can land on
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export interface SlashMenuKeyDown {
  readonly event: KeyboardEvent;
}

export interface SlashMenuHandle {
  /**
   * Handle one key while the menu is open. `true` means the menu used it, and the
   * editor must not also act on it — Enter would otherwise insert a paragraph as
   * well as apply a command, and where the entry answers Tab, Tab would otherwise
   * move the focus out of the editing surface.
   */
  onKeyDown: (props: SlashMenuKeyDown) => boolean;
}

export interface SlashMenuProps {
  /** The commands the query matched, in the table's order. */
  items: readonly CommandSpec[];
  /** Apply one command; the plugin removes the typed `/query` first. */
  command: (item: CommandSpec) => void;
  /**
   * What the surface that places the menu adds to its root: the surface owns the
   * height, so a height here would nest a second scroller in the popover's.
   */
  className?: string;
  /**
   * Whether Tab applies the highlighted row: the `/` gesture owns Tab, 在上方插入
   * passes nothing and keeps Enter as its only apply key.
   */
  tabsToApply?: boolean;
}

/**
 * The menu's own frame. `relative z-50` is its layer, not its position.
 */
const MENU_CLASS = "relative z-50 w-56 rounded-lg border border-border bg-background p-1 shadow-sm";

/**
 * The element that scrolls this row: the menu's own root when the surface passed a
 * cap, otherwise the popover that owns the height — never the page.
 */
function scrollingAncestor(row: HTMLElement): HTMLElement | null {
  for (let node = row.parentElement; node !== null; node = node.parentElement) {
    if (node === document.body || node === document.documentElement) return null;

    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }

  return null;
}

/** One labelled group as it is drawn: a heading and the rows under it. */
interface SlashGroup {
  /** Whether these rows convert the line in place; the label is chosen from it. */
  readonly convertsBlock: boolean;
  readonly rows: readonly { readonly index: number; readonly item: CommandSpec }[];
  /** The flat-list index of the group's first row, used as its key. */
  readonly start: number;
}

/**
 * The menu's rows split where `convertsBlock` flips; every row keeps its index in
 * `items`, so the highlight, Enter and the pointer never learn a heading exists.
 */
function slashGroups(items: readonly CommandSpec[]): readonly SlashGroup[] {
  const groups: {
    convertsBlock: boolean;
    rows: { index: number; item: CommandSpec }[];
    start: number;
  }[] = [];

  items.forEach((command, index) => {
    const group = groups.at(-1);

    if (group !== undefined && group.convertsBlock === command.convertsBlock) {
      group.rows.push({ index, item: command });
      return;
    }

    groups.push({
      convertsBlock: command.convertsBlock,
      rows: [{ index, item: command }],
      start: index,
    });
  });

  return groups;
}

export const SlashMenu = forwardRef<SlashMenuHandle, SlashMenuProps>(function SlashMenu(
  { className, items, command, tabsToApply = false },
  ref,
) {
  const [selected, setSelected] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  // A filter can shrink the list under the highlight, so the row the keys are on is
  // clamped to what is drawn rather than trusted.
  const active = items.length === 0 ? -1 : Math.min(selected, items.length - 1);

  /*
   * Keep the highlighted row in view: after a few ArrowDown presses the row the keys
   * are on is below the fold unless the scroller follows it. The move is a whole
   * pixel, and the arithmetic is `core/menu-scroll.ts`'s.
   */
  useEffect(() => {
    const menu = root.current;
    if (menu === null || active < 0) return;

    const row = menu.querySelector<HTMLElement>('[aria-current="true"]');
    if (row === null) return;

    const scroller = scrollingAncestor(row);
    if (scroller === null) return;

    const scrollerBox = scroller.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    const scrollTop = revealScrollTop({
      content: scroller.scrollHeight,
      rowHeight: rowBox.height,
      // The row's top in the scroller's own content coordinates: the two boxes'
      // difference plus what the scroller has travelled, less its border.
      rowTop: rowBox.top - scrollerBox.top - scroller.clientTop + scroller.scrollTop,
      scrollTop: scroller.scrollTop,
      visibleHeight: scroller.clientHeight,
    });

    if (scrollTop !== scroller.scrollTop) scroller.scrollTop = scrollTop;
    // `active` is the whole dependency: the rows are uniform, so a filter that leaves
    // the index where it was leaves the row's offset where it was, and a filter that
    // takes the row away clamps `active`, which is this effect running again.
  }, [active]);

  useImperativeHandle(
    ref,
    () => ({
      onKeyDown: ({ event }) => {
        if (items.length === 0) return false;

        if (event.key === "ArrowDown") {
          setSelected((active + 1) % items.length);
          return true;
        }

        if (event.key === "ArrowUp") {
          setSelected((active - 1 + items.length) % items.length);
          return true;
        }

        /*
         * Enter is the apply key at both entries; Tab is the `/` gesture's second one
         * and only when this component is told to answer it. Unconsumed, Tab would
         * move the focus out of the editing surface.
         */
        if (event.key === "Enter" || (tabsToApply && event.key === "Tab" && !event.shiftKey)) {
          const item = items[active];
          if (item === undefined) return false;
          command(item);
          return true;
        }

        // Everything else, Escape included, is the plugin's or the editor's:
        // the plugin closes the menu on Escape itself, and letters are the filter.
        return false;
      },
    }),
    [active, command, items, tabsToApply],
  );

  return (
    /*
     * `relative z-50` is the menu's layer, not its position: since the pinned row is a
     * positioned wrapper with a layer of its own, a menu flipped above a low caret
     * would paint behind it. The registry's popovers are `z-50`, so the menu joins
     * that layer rather than gaining the row's.
     */
    <div
      aria-label={SLASH_MENU_LABEL}
      className={className === undefined ? MENU_CLASS : `${MENU_CLASS} ${className}`}
      ref={root}
      role="menu"
    >
      {/*
       * One heading per group, drawn from the rows themselves: a group with no
       * surviving row has no heading.
       */}
      {slashGroups(items).map((group) => {
        const label = group.convertsBlock
          ? SLASH_MENU_GROUP_LABEL.convert
          : SLASH_MENU_GROUP_LABEL.insert;

        return (
          /*
           * A `<fieldset>` is the native element whose implicit role is `group`, so
           * each heading announces its rows as a list without a `role` standing in for
           * the element; `min-w-0` releases its UA `min-inline-size` so the rows still
           * clamp.
           */
          <fieldset aria-label={label} className="min-w-0" key={group.start}>
            <p aria-hidden className="px-3 py-1.5 text-xs font-medium text-muted-foreground">
              {label}
            </p>
            {group.rows.map(({ index, item }) => (
              <button
                aria-current={index === active ? "true" : undefined}
                className="touch-target flex h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm aria-[current=true]:bg-secondary"
                key={item.id}
                onClick={() => command(item)}
                onMouseDown={(event) => {
                  // Keep the caret where it is: a mousedown that moves focus would close
                  // the menu before the click that applies the command arrives.
                  event.preventDefault();
                }}
                onMouseEnter={() => setSelected(index)}
                role="menuitem"
                tabIndex={-1}
                type="button"
              >
                <span aria-hidden className={`icon ${item.icon} shrink-0`} />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </fieldset>
        );
      })}
    </div>
  );
});
