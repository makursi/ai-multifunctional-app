"use client";

import type { Editor } from "@tiptap/react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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
 */
export interface TableControlProps {
  readonly editor: Editor;
}

export function TableControl({ editor }: TableControlProps) {
  const [open, setOpen] = useState(false);
  /*
   * Whether the popover is closing because one of its own actions ran. Radix returns
   * the focus to the trigger on every close, which is right after Escape or a click
   * outside and wrong after a commit: every action chains `.focus()`, so the caret
   * is already where it belongs — in the paragraph 删除表格 leaves behind — and
   * sending it back to the toolbar button would take it away. The flag is what tells
   * the two closes apart.
   */
  const committed = useRef(false);
  const command = commandById("table");

  const run = (id: TableOperationId) => {
    committed.current = true;
    runTableOperation(editor, id);
    setOpen(false);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={command.label}
          className="touch-target size-11"
          size="icon"
          variant="ghost"
        >
          <span aria-hidden className={`icon ${command.icon}`} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto p-2"
        onCloseAutoFocus={(event) => {
          if (!committed.current) return;

          committed.current = false;
          event.preventDefault();
        }}
      >
        <TableMenu onRun={run} />
      </PopoverContent>
    </Popover>
  );
}

/** The contextual menu's seven rows, in `TABLE_OPERATIONS`' order. */
function TableMenu({ onRun }: { readonly onRun: (id: TableOperationId) => void }) {
  return (
    <div aria-label={TABLE_MENU_LABEL} className="flex w-44 flex-col" role="menu">
      {TABLE_OPERATIONS.map((operation) => (
        <Button
          className="touch-target h-11 w-full justify-start px-3 text-sm font-normal"
          key={operation.id}
          onClick={() => onRun(operation.id)}
          role="menuitem"
          variant="ghost"
        >
          {operation.label}
        </Button>
      ))}
    </div>
  );
}
