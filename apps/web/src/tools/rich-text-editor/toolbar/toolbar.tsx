"use client";

import type { Editor } from "@tiptap/react";
import { Fragment, useId } from "react";

import { Button } from "@/components/ui/button";

import { CommandToggle } from "../command-toggle/command-toggle";
import type { ImageRefusal } from "../core/admission";
import { commandById, commandsInGroup, type CommandId, type CommandSpec } from "../core/commands";
import { HISTORY_DISABLED_REASON, SAVE_RETRY_LABEL, SAVE_STATUS_TEXT } from "../core/copy";
import type { ImageDestination } from "../core/image";
import type { SaveStatus } from "../core/save";
import { runCommand } from "../editor/execute";
import { FileMenu } from "../file-menu/file-menu";
import { useEditorCommandState } from "../hooks/use-editor-command-state/use-editor-command-state";
import { ImageInsert, type ImageOpenRequest } from "../image-insert/image-insert";
import { LinkControl } from "../link-control/link-control";
import { TableControl } from "../table-control/table-control";
import { ValueMenu } from "../value-menu/value-menu";

/**
 * The toolbar above the canvas: every command the table names, grouped the way
 * the table groups them, and the save status at the right end beside the file
 * menu.
 *
 * It is the table's renderer, not a second list. The groups come from
 * `commandsInGroup` in table order, so a command added to the core appears here
 * without an edit. What each command does is `runCommand` (`editor/execute.ts`),
 * which the slash menu, the selection toolbar and the block menu's block-type
 * rows run too: one table, one executor, four surfaces. The file menu's four
 * actions are the exception, and they say why in `file-menu/file-menu.tsx`: they
 * are file I/O around the document rather than editor commands, so they have no
 * row in the table and no executor.
 *
 * The state at the cursor comes from `useEditorCommandState`, so a mark that is on
 * says so and the block menu names the block the caret is in, without this component
 * keeping a copy of the document. Alignment is deliberately not among the states
 * read here (#249): its entrance moved to the block handle, which reads the alignment
 * of the block it names rather than the caret's, so the row above the canvas keeps no
 * second answer to the same question. 表格 is the one command whose control is
 * conditional (#250): it is drawn only while `inTable` says the caret is inside a
 * table, because its one state is the contextual menu — the grid picker that made it
 * a two-state control was deleted with the size choice it offered.
 *
 * The save status beside the file menu is the draft's own state (#209); its
 * sentences come from the Tool's pure copy layer, and the retry control exists
 * only while a write is refused. 清空 goes through the same draft store: the
 * writing surface empties the canvas and removes the record in one action, so a
 * cleared document is not saved back as an empty one.
 */

export interface EditorToolbarProps {
  readonly editor: Editor;
  /** Bumped when `Mod-K` asks for the link action (#207). */
  readonly linkRequest: number;
  readonly saveStatus: SaveStatus;
  /** 重试, shown only in the failure state. */
  readonly onRetry: () => void;
  /** 清空, which the writing surface routes through the draft store. */
  readonly onClear: () => void;
  /**
   * 插入图片: the file the picker returned, and where it belongs — above a named
   * block for 在上方插入, at the visitor's caret for this toolbar's button (#216,
   * #242). The button and its input live in `ImageInsert`; the sentence a refusal
   * shows lives beside the canvas, where the drop and paste paths reach it too.
   */
  readonly onInsertImage: (file: File, destination: ImageDestination) => void;
  /** Bumped when a menu applies 图片, so the picker opens (#216), and that row's destination (#242). */
  readonly imageRequest: ImageOpenRequest;
  /**
   * An imported file's refused images (#220): the surface paints the first rule's
   * sentence in the same line a refused insert uses, because it is the same rule
   * saying it. `null` means the import kept everything it read.
   */
  readonly onImportRefusal: (refusal: ImageRefusal | null) => void;
}

/** Commands that read as on/off at the cursor; the rest are one-shot actions. */
const TOGGLE_COMMANDS: ReadonlySet<CommandId> = new Set([
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "highlight",
  "bullet-list",
  "ordered-list",
  "task-list",
  "blockquote",
  "code-block",
]);

/** A hairline between two groups of controls. */
function Separator() {
  return <span aria-hidden className="h-6 w-px shrink-0 bg-border" />;
}

export function EditorToolbar({
  editor,
  linkRequest,
  saveStatus,
  onRetry,
  onClear,
  onInsertImage,
  imageRequest,
  onImportRefusal,
}: EditorToolbarProps) {
  const state = useEditorCommandState(editor);
  const historyReasonId = useId();

  const run = (command: CommandSpec) => {
    runCommand(editor, command.id);
  };

  const blockLabel = commandById(state.block).label;

  const toggle = (command: CommandSpec) => (
    <CommandToggle
      command={command}
      key={command.id}
      onPressed={() => run(command)}
      pressed={state.pressed[command.id]}
    />
  );

  const action = (command: CommandSpec) => (
    <Button
      aria-label={command.label}
      className="touch-target size-11"
      key={command.id}
      onClick={() => run(command)}
      size="icon"
      variant="ghost"
    >
      <span aria-hidden className={`icon ${command.icon}`} />
    </Button>
  );

  return (
    /*
     * The row is the content column's width, not the canvas's 720px: sixteen
     * controls at the 44px floor do not fit a reading measure, and the toolbar
     * is page chrome above the measure rather than part of it. The middle groups
     * scroll as one region and the file menu is a sibling outside that region,
     * which is what keeps the right end still at 390px.
     */
    <div
      aria-label="格式工具栏"
      className="flex items-center gap-2 rounded-lg border border-border bg-background p-1"
      data-slot="rich-text-toolbar"
      role="toolbar"
    >
      <div
        className="flex min-w-0 flex-1 [scrollbar-width:thin] items-center gap-2.5 overflow-x-auto px-1 py-1 [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border"
        data-slot="rich-text-toolbar-scroll"
      >
        {commandsInGroup("history").map((command) => {
          /*
           * 撤销 and 重做 are the only controls in this toolbar that are disabled
           * at rest, and a greyed control with no reason is a dead end
           * (`apps/web/docs/design/components.md`). The sentence follows the
           * state, comes from the pure copy layer, and reaches both channels a
           * disabled button has: `title` for the pointer, an associated
           * description for a screen reader. It is carried on the control rather
           * than in a line beside it because this is one pinned row of icon
           * buttons, and a second line appearing on the first keystroke would move
           * the canvas under the caret.
           */
          const disabled = command.id === "undo" ? !state.canUndo : !state.canRedo;
          const reason = disabled
            ? HISTORY_DISABLED_REASON[command.id === "undo" ? "undo" : "redo"]
            : null;
          const describedBy = reason === null ? undefined : `${historyReasonId}-${command.id}`;

          return (
            <Fragment key={command.id}>
              <Button
                aria-describedby={describedBy}
                aria-label={command.label}
                className="touch-target size-11"
                disabled={disabled}
                onClick={() => run(command)}
                size="icon"
                title={reason ?? undefined}
                variant="ghost"
              >
                <span aria-hidden className={`icon ${command.icon}`} />
              </Button>
              {reason === null ? null : (
                <span className="sr-only" id={describedBy}>
                  {reason}
                </span>
              )}
            </Fragment>
          );
        })}

        <Separator />

        {/*
         * 块类型 is the toolbar's first "current value" trigger (#238). The shape is
         * `value-menu/value-menu.tsx`, so this is only what the block group supplies
         * to it: the command table's seven rows (正文 and 标题 1–6), `state.block` as
         * the value in force, and `runCommand` as the select. The trigger's name is
         * `块类型：<当前块>` and the row in force carries `aria-current`, so the
         * state is readable without opening the menu.
         */}
        <ValueMenu
          label="块类型"
          onSelect={(id) => runCommand(editor, id)}
          rows={commandsInGroup("block").map((command) => ({
            active: state.block === command.id,
            icon: command.icon,
            id: command.id,
            label: command.label,
          }))}
          value={blockLabel}
        />

        <Separator />

        {commandsInGroup("mark").map(toggle)}

        <Separator />

        {commandsInGroup("list").map(toggle)}

        <Separator />

        {commandsInGroup("insert").map((command) =>
          command.id === "link" ? (
            <LinkControl
              editor={editor}
              key={command.id}
              openRequest={linkRequest}
              pressed={state.pressed.link ?? false}
            />
          ) : command.id === "image" ? (
            /*
             * 图片 is interface-shaped like the link: it has a row in the table and
             * no chain in the executor map, because what it opens is a file input.
             * This is that input, and the row renders as the button beside it. The
             * slash menu applies the same row and reaches this input through
             * `imageRequest`.
             */
            <ImageInsert key={command.id} onFile={onInsertImage} openRequest={imageRequest} />
          ) : command.id === "table" ? (
            /*
             * 表格 is the other interface command, and since #250 it has one state:
             * it exists only while the caret is inside a table, and then it opens the
             * contextual menu. Outside a table there is no control at all — a
             * disabled one with no reason is the dead end this Tool has a rule
             * against, and 重试 is the precedent for a control that exists in one
             * state. `state.inTable` is the selection's own answer, so the control
             * cannot disagree with the caret, and it sits in the flexing middle
             * region, so its appearance never moves the save status or 文件.
             */
            state.inTable ? (
              <TableControl editor={editor} key={command.id} />
            ) : null
          ) : TOGGLE_COMMANDS.has(command.id) ? (
            toggle(command)
          ) : (
            action(command)
          ),
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-l border-border pl-2.5">
        {/*
         * The save status is page chrome beside the file menu, not a control in
         * the scrolling groups: it must stay readable while the middle scrolls,
         * and it is the one thing on this row that changes without the visitor
         * pressing anything. `<output>` carries the implicit `role="status"` a
         * screen reader announces politely for each sentence; the region's
         * `data-slot` is what the fingerprint anchors. The minimum width stops
         * 未保存 and 保存中 from shifting the file menu on every keystroke, while
         * the failure sentence is allowed to be its own width because it is both
         * longer and rarer.
         */}
        <div className="flex items-center gap-1.5" data-slot="rich-text-save-status">
          <output
            aria-atomic="true"
            aria-live="polite"
            className={`min-w-[6em] text-xs whitespace-nowrap ${
              saveStatus === "failed" ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            {SAVE_STATUS_TEXT[saveStatus]}
          </output>
          {saveStatus === "failed" ? (
            <Button className="touch-target h-11 px-2.5 text-xs" onClick={onRetry} variant="ghost">
              {SAVE_RETRY_LABEL}
            </Button>
          ) : null}
        </div>

        <FileMenu editor={editor} onClear={onClear} onImageRefusal={onImportRefusal} />
      </div>
    </div>
  );
}
