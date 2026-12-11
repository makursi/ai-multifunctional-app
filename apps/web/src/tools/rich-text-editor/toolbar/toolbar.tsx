"use client";

import type { Editor } from "@tiptap/react";
import { Fragment, useId } from "react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

import type { ImageRefusal } from "../core/admission";
import { commandsInGroup, type CommandSpec } from "../core/commands";
import { HISTORY_DISABLED_REASON, SAVE_RETRY_LABEL, SAVE_STATUS_TEXT } from "../core/copy";
import type { ImageDestination } from "../core/image";
import type { SaveStatus } from "../core/save";
import { runCommand } from "../editor/execute";
import { FileMenu } from "../file-menu/file-menu";
import { useEditorCommandState } from "../hooks/use-editor-command-state/use-editor-command-state";
import { ImageInsert, type ImageOpenRequest } from "../image-insert/image-insert";
import { TableControl } from "../table-control/table-control";

/**
 * The row above the canvas — 撤销, 重做, 插入图片, the save status and 文件, with 表格
 * only while the caret is in a table — keeps its two wider states inside a middle
 * region that scrolls sideways (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

export interface EditorToolbarProps {
  readonly editor: Editor;
  readonly saveStatus: SaveStatus;
  /** 重试, shown only in the failure state. */
  readonly onRetry: () => void;
  /** 清空, which the writing surface routes through the draft store. */
  readonly onClear: () => void;
  /**
   * The file the picker returned, and where it belongs: above a named block for
   * 在上方插入, at the caret for this toolbar's button.
   */
  readonly onInsertImage: (file: File, destination: ImageDestination) => void;
  /** Bumped when a menu applies 图片, so the picker opens; also carries that row's destination. */
  readonly imageRequest: ImageOpenRequest;
  /**
   * An imported file's refused images, or `null` when the import kept everything.
   */
  readonly onImportRefusal: (refusal: ImageRefusal | null) => void;
}

export function EditorToolbar({
  editor,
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

  return (
    /*
     * The row hugs its content and is centred over the canvas, capped at the
     * content column's width (`apps/web/src/tools/rich-text-editor/rules.md`).
     */
    <div
      aria-label="编辑器工具栏"
      className="mx-auto flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-background p-1"
      data-slot="rich-text-toolbar"
      role="toolbar"
    >
      <div className="flex min-w-0 flex-1 [scrollbar-width:none] items-center gap-2.5 overflow-x-auto px-1 py-[3px] [&::-webkit-scrollbar]:hidden">
        {commandsInGroup("history").map((command) => {
          /*
           * 撤销 and 重做 are the row's only disabled-at-rest controls, so each
           * carries its reason on the control itself — `title` and an associated
           * description — rather than in a line beside it that would push the
           * canvas down on the first keystroke
           * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
                className="touch-target size-11 shrink-0"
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

        <Separator className="h-6" orientation="vertical" />

        <ImageInsert onFile={onInsertImage} openRequest={imageRequest} />

        {/*
         * 表格 is drawn from `state.inTable` rather than from the command table's
         * `insert` group, because its presence is the selection's answer.
         */}
        {state.inTable ? <TableControl editor={editor} /> : null}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-l border-border pl-2.5">
        {/*
         * The save status is the one thing on this row that changes without a press;
         * its minimum width keeps the file menu still across the resting sentences
         * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
