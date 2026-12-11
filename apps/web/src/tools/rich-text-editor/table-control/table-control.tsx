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
 * The toolbar's 表格 control, in its one state: it exists only while the caret is
 * inside a table and opens the contextual menu
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export interface TableControlProps {
  readonly editor: Editor;
}

export function TableControl({ editor }: TableControlProps) {
  /*
   * Whether the menu is closing because one of its own actions ran: every action
   * chains `.focus()`, so a commit must not have the focus pulled back to the button.
   */
  const committed = useRef(false);
  const command = commandById("table");

  const run = (id: TableOperationId) => {
    committed.current = true;
    runTableOperation(editor, id);
  };

  return (
    /*
     * `modal={false}` for the reason the file menu carries: a toolbar dropdown must
     * not freeze the page's scroll while it is open.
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
         * The menu keeps the Tool's own name rather than the trigger's: the registry
         * names it from the trigger with `aria-labelledby`, which would also silence
         * this `aria-label`.
         */
        aria-labelledby={undefined}
        /*
         * 184px, not the primitive's padding added to a 176px list: the replaced menu
         * gave each row 176px, and the primitive pads 4px a side.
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
