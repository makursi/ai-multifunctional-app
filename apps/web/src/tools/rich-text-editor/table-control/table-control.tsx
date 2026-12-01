"use client";

import type { Editor } from "@tiptap/react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { commandById } from "../core/commands";
import { TABLE_MENU_LABEL, TABLE_OPERATIONS, type TableOperationId } from "../core/table";
import { runTableOperation } from "../editor/execute";

/**
 * The toolbar's 表格 control, in its one state (#250).
 *
 * It exists only while the caret is inside a table: the toolbar renders it from
 * `useEditorCommandState`'s `inTable` and nothing at all otherwise. It is absent
 * rather than disabled outside a table, because a disabled control with no reason is
 * the dead end this Tool has a rule against; 重试 is the precedent for a control that
 * exists in one state only.
 *
 * Pressing it opens the contextual menu: 上方插入行 / 下方插入行 / 左侧插入列 /
 * 右侧插入列 / 删除行 / 删除列 / 删除表格. Inserting a table is not this control's
 * job any more: the 10 × 10 grid picker it used to open outside a table was deleted
 * with the size choice it offered (#250), and a writer who wants a table types
 * `/表格` for the documented 3 × 3 (`TABLE_DEFAULT_SIZE`).
 *
 * The state is not read in this component: the toolbar gets it from
 * `useEditorCommandState` (`inTable`), which observes the selection, and renders
 * this component only while it is true. Two readers of TipTap's state would be two
 * answers, and the one that is not observed is the one that goes stale.
 *
 * The control is conditional, so it is not in the hit-area instrument's resting
 * list; the Instrument's `table` hook reaches the in-table state itself and measures
 * this control and the menu's seven rows at the 44px floor (#250).
 *
 * The menu is the registry's dropdown menu since #262: the trigger owns
 * `aria-haspopup` and `aria-expanded`, focus lands on the first row on open, the
 * arrows walk the rows and Escape returns to the trigger. The seven rows are one
 * flat list with no groups — they are one family of operations on the table under
 * the caret, so a heading for them would be a new shape rather than a conversion.
 * The one place this surface keeps its own rule is the close after a commit, whose
 * reason is beside the flag.
 */
export interface TableControlProps {
  readonly editor: Editor;
}

export function TableControl({ editor }: TableControlProps) {
  /*
   * Whether the menu is closing because one of its own actions ran (#262). The
   * registry's menu returns the focus to its trigger on every close, which is right
   * after Escape or an outside press and wrong after a commit: every action chains
   * `.focus()`, so the caret is already where it belongs — in the paragraph 删除表格
   * leaves behind — and sending it back to the toolbar button would take it away.
   * The flag is what tells the two closes apart, and it is the one place this
   * surface does not take the primitive's default.
   */
  const committed = useRef(false);
  const command = commandById("table");

  const run = (id: TableOperationId) => {
    committed.current = true;
    runTableOperation(editor, id);
  };

  return (
    /*
     * `modal={false}` for the reason the file menu carries: a toolbar dropdown must not
     * freeze the page's scroll while it is open.
     */
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={command.label}
          className="touch-target size-11"
          size="icon"
          variant="ghost"
        >
          <span aria-hidden className={`icon ${command.icon}`} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        aria-label={TABLE_MENU_LABEL}
        /*
         * The menu keeps the Tool's own name rather than the trigger's. The registry
         * names a menu from the element that opened it (`aria-labelledby` on the
         * trigger), and an `aria-label` beside it is silently ignored — so the
         * attribute is cleared here, the way 块操作 and 插入内容 are named for what
         * they do and not for the control that opens them. Without this the page has
         * two names for one region: the Tool's word and the button's.
         */
        aria-labelledby={undefined}
        /*
         * 184px, not the primitive's own `p-1` breathing room added to a 176px list:
         * the menu this replaced was a 176px list inside an 8px-padded card, so each
         * row was 176px wide. The primitive pads 4px a side, so the content has to be
         * 184 for the rows to keep the box a pointer already knows.
         */
        className="w-[184px]"
        onCloseAutoFocus={(event) => {
          if (!committed.current) return;

          committed.current = false;
          event.preventDefault();
        }}
      >
        {TABLE_OPERATIONS.map((operation) => (
          <DropdownMenuItem
            className="touch-target h-11 w-full justify-start px-3 text-sm font-normal"
            key={operation.id}
            onSelect={() => run(operation.id)}
          >
            {operation.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
