"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

import type { CommandSpec } from "../core/commands";
import { SLASH_MENU_GROUP_LABEL, SLASH_MENU_LABEL } from "../core/copy";
import { revealScrollTop } from "../core/menu-scroll";

/**
 * The slash menu: the command table's block rows, filtered by what was typed.
 *
 * It is drawn by `ReactRenderer`, not by the page's own tree, because the suggestion
 * plugin owns this element: it appends it to the body, anchors it to the caret and
 * takes it away again. So the component is handed the same props the plugin's render
 * callbacks are, and the keyboard is forwarded into it through the handle below: the
 * caret never leaves the document, which is what keeps a menu you drive with arrow
 * keys from stealing the typing.
 *
 * #236 gave it a second entry: 在上方插入 (`block-handle/block-handle.tsx`) draws
 * this same component in a popover it opens itself. That is why the handle's key
 * event is a bare `{ event }` rather than the suggestion plugin's whole
 * `SuggestionKeyDownProps`: both callers have a keyboard event and nothing else
 * this component needs, so the two entries run the same arrow/Enter code rather
 * than growing a second copy of it. Tab is the one key they do not share: #298's
 * Out of Scope keeps 在上方插入 unchanged, so only the `/` path passes
 * `tabsToApply` and the popover keeps the browser's Tab.
 *
 * #248 draws the list under two labelled groups: 转换为 (the twelve rows whose
 * `convertsBlock` is true) and 插入 (the three that insert a new node instead). The
 * partition is the command table's existing predicate rather than a field, and the
 * heading is drawn whenever it flips from the previous row. The highlight stays one
 * index over the flat `items` list, so a heading is never something the arrow keys
 * or Enter can land on, and filtering narrows both groups together.
 *
 * The list is the command table's, in the table's order (`core/commands.ts`), so it
 * cannot disagree with the pinned toolbar about what exists or what a command is
 * called. What this component adds is the one thing a table cannot: which row the
 * arrow keys are on.
 *
 * It is only drawn while its rows exist. The `/` path unmounts it when the filter
 * matches nothing and mounts it again when a later query matches (#296), so the
 * empty state is the extension's absence rather than a branch in here.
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
   * What the surface that places the menu adds to its root (#258).
   *
   * The cap is a placement decision, not the menu's: `/` opens in the document and
   * needs a maximum height with its own scroll, while 在上方插入 is drawn in a
   * popover that already owns its height through Radix. A height in this component
   * would nest a second scroller inside that popover, so the class is passed in and
   * the popover passes nothing.
   */
  className?: string;
  /**
   * Whether Tab applies the highlighted row (#300).
   *
   * The `/` gesture owns Tab; the suggestion extension mounts the menu with this
   * `true`. 在上方插入 draws the same component in a popover it opens itself and
   * is outside #298's scope, so it passes nothing and keeps Enter as its only
   * apply key. Shift+Tab is never the menu's at either entry: it stays the
   * browser's move back through the page.
   */
  tabsToApply?: boolean;
}

/**
 * The menu's own frame, before the placement surface adds anything.
 *
 * `relative z-50` is its layer, not its position (see the root's comment below).
 */
const MENU_CLASS = "relative z-50 w-56 rounded-lg border border-border bg-background p-1 shadow-sm";

/**
 * The element that scrolls this row: the menu's own root when the surface that
 * placed it passed a cap (#258), otherwise the popover that owns the height.
 *
 * The page is never it. `scrollIntoView` walks every ancestor up to the document,
 * and this menu is positioned in the document rather than fixed to the viewport, so
 * scrolling the page under it moves the menu too — which is what the Instrument
 * already had to work around (#251). Reading the ancestor is what keeps this rule
 * true at both entrances without a second prop: the popover's content is the
 * scroller there, and the menu root is the scroller here.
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
 * The menu's rows split where `convertsBlock` flips (#248).
 *
 * The command table lists the twelve conversion rows before the three insert rows,
 * so one comparison turns the flat list into 转换为 and 插入. Splitting here rather
 * than in the props is what keeps the arrow-key index flat: every row carries the
 * index it has in `items`, and the highlight, Enter and the pointer never learn that
 * a heading exists. The pure test pins the contiguity this rule depends on; an
 * interleaved table would draw a second 转换为 heading.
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
  // clamped to what is drawn rather than trusted: a query that matches one command
  // must never leave Enter pointing at a row that no longer exists.
  const active = items.length === 0 ? -1 : Math.min(selected, items.length - 1);

  /*
   * Keep the highlighted row in view (#258). The menu is 726px of rows and the
   * surface that places it caps that at 352px, so after a few ArrowDown presses the
   * row the keys are on is below the fold unless the scroller follows it — the
   * arrow keys would move a highlight nobody can see. This is the row's own
   * container, never the page, and the move is a whole pixel: the arithmetic and
   * its reasons are `core/menu-scroll.ts`, and this effect only reads where the row
   * and the scroller are.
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
      // difference plus what the scroller has already travelled, less its border.
      rowTop: rowBox.top - scrollerBox.top - scroller.clientTop + scroller.scrollTop,
      scrollTop: scroller.scrollTop,
      visibleHeight: scroller.clientHeight,
    });

    if (scrollTop !== scroller.scrollTop) scroller.scrollTop = scrollTop;
    // `active` is the whole dependency: the rows are uniform, so a filter that
    // leaves the index where it was leaves the row's offset where it was. A filter
    // that takes the row away clamps `active`, which is this effect running again.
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
         * Enter is the menu's apply key at both entries; Tab is the `/` gesture's
         * second one (#300), and only when this component is told to answer it.
         * Unconsumed, Tab would move the focus out of the editing surface (and, in
         * a contenteditable, could insert a tab character) instead of applying the
         * row the keys are on. 在上方插入 keeps that native behaviour, because
         * #298's Out of Scope leaves it unchanged. Shift+Tab is never consumed at
         * either entry: it is the browser's move back through the page.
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
     * `relative z-50` is the menu's layer, not its position. The suggestion
     * plugin's mount appends this element's outer shell to the body and places it
     * absolutely, but it does not choose a `z-index`; since #252 the row above the
     * canvas is a positioned wrapper with a layer of its own, so a menu that flips
     * above a low caret would paint behind the pinned row (measured: the row was
     * `elementFromPoint`'s answer at a point inside both). The slash menu is a
     * popover, and the registry's popovers are `z-50`, so it joins that layer rather
     * than gaining the row's z-index or the floating layer's. This is the menu's
     * own root, so the 在上方插入 copy — which is drawn inside an already `z-50`
     * popover — keeps its order inside that context.
     */
    <div
      aria-label={SLASH_MENU_LABEL}
      className={className === undefined ? MENU_CLASS : `${MENU_CLASS} ${className}`}
      ref={root}
      role="menu"
    >
      {/*
       * One heading per group, drawn from the rows themselves: a group with no
       * surviving row has no heading, which is what a query that matches only
       * 分隔线 leaves behind (插入 alone).
       */}
      {slashGroups(items).map((group) => {
        const label = group.convertsBlock
          ? SLASH_MENU_GROUP_LABEL.convert
          : SLASH_MENU_GROUP_LABEL.insert;

        return (
          /*
           * A `<fieldset>` is the native element whose implicit role is `group`:
           * it is what makes each heading announce its rows as a list rather than
           * as one undifferentiated run of items, without a `role` standing in for
           * an element the browser already has. `min-w-0` releases the fieldset's
           * UA `min-inline-size` so the 224px menu can still clamp its rows.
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
                  // Keep the caret where it is: a mousedown that moves focus would
                  // close the menu before the click that applies the command arrives.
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
