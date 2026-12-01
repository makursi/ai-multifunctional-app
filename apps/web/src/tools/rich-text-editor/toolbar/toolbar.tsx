"use client";

import type { Editor } from "@tiptap/react";
import { Fragment, useId } from "react";

import { Button } from "@/components/ui/button";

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
 * The row above the canvas: 撤销, 重做 and 插入图片 in the middle, the save status and
 * the 文件 menu at the right end — and 表格, but only while the caret is inside a
 * table (#250, #251).
 *
 * It is no longer the command table's renderer. Since #251 nothing at rest needs a
 * menu, so the six inline marks, the three lists, the 块类型 trigger, 链接, 引用,
 * 代码块 and 分隔线 left this row for the surfaces that already own them: the slash
 * menu (headings, lists, 引用, 代码块, 分隔线), the toolbar that follows a selection
 * (the six marks and the link), and the block handle (block types and alignment,
 * through 转换为 and 对齐). The three things left here are the ones a writer reaches
 * mid-sentence without selecting anything: the recovery the keyboard cannot always
 * give a phone, the picture insert, and the two page-level states — whether the draft
 * is safe and the file menu. A command added to the table therefore does not appear
 * here; its home is decided by what it acts on, not by the table's `group` axis.
 *
 * The middle region is a horizontal scroller again, and a plain one (#253's review
 * of #251). #251 removed the region with the controls that needed it, on the premise
 * that four controls always fit — true of the resting row, and false of two states
 * the spec did not enumerate: 表格 is present (+44px and its gaps) and the failure
 * sentence brings 重试 (+134px at the right end). Those two states are rare, and the
 * row's own height is committed to the 60px placeholder, so the answer is a region
 * that scrolls sideways rather than children drawn over each other: the resting row
 * still fits at 360, 375 and 390 without scrolling, and the wider states are reached
 * by a swipe. It carries no `data-slot` and no claim: the retired `toolbar-scroll-end`
 * claim required the region to overflow, which the resting row never does, so
 * resurrecting it would redden the row by construction.
 *
 * No scrollbar is drawn (`[scrollbar-width:none]` and the webkit counterpart): a bar
 * takes four pixels out of the region's 44px content box, and the padding that used
 * to hold it is exactly what #251 narrowed to reach 60px, so a drawn bar would either
 * clip the controls' 44px boxes or grow the row past the height the placeholder
 * promises. The overflow is clipped at the region's own padding box, which is inside
 * the row's content box — the reading `pinned-toolbar-row` takes with 表格 present
 * and with the failure sentence showing.
 *
 * Its own vertical padding is load-bearing: the row's 60px is 44px of controls plus
 * 3px above and below here, 4px above and below on the outer card, and the card's
 * two 1px hairlines — the same 60 the pre-hydration placeholder commits to
 * (`RichTextEditor.tsx`). Drop the padding and the row silently becomes 54px, so the
 * placeholder would promise a height the row no longer has and the canvas would
 * move on the first paint.
 *
 * 表格 is the one conditional control (#250): it is drawn only while `inTable` says
 * the caret is inside a table, because its one state is the contextual menu. It sits
 * inside the flexing middle, so its appearance never moves the save status or 文件.
 *
 * The save status beside the file menu is the draft's own state (#209); its
 * sentences come from the Tool's pure copy layer, and the retry control exists only
 * while a write is refused. 清空 goes through the same draft store: the writing
 * surface empties the canvas and removes the record in one action, so a cleared
 * document is not saved back as an empty one.
 *
 * The region's name is 编辑器工具栏 rather than 格式工具栏: a row with no formatting
 * command left in it cannot go on being called a format toolbar, and the name is
 * what a screen reader reads for the region it is in. `role="toolbar"` stays.
 */

export interface EditorToolbarProps {
  readonly editor: Editor;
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

/** A hairline between two groups of controls. */
function Separator() {
  return <span aria-hidden className="h-6 w-px shrink-0 bg-border" />;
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
     * The row hugs its content and is centred over the canvas (#255). It is capped
     * at the content column's width, so a phone keeps the same cap — but not quite
     * the same box: at 360 / 375 / 390 the resting row is 324px against columns of
     * 328 / 343 / 358, so it is a few pixels narrower and centred rather than
     * flush. Decision 4 of the spec accepts that difference. The two wider states —
     * 表格 present, and the failure sentence with 重试 — are reached by a sideways
     * swipe rather than by children drawn over each other.
     *
     * Until #251 this row carried sixteen controls at the 44px floor, so it was the
     * content column's width and the middle absorbed every spare pixel — correct
     * while the controls needed the width. Four controls later the same rule left
     * roughly 600px of nothing between 插入图片 and the save status, so the width
     * rule was amended rather than deleted: its premise died with #251, and a
     * narrower-than-the-measure row is the document's status bar rather than page
     * chrome. The rule and its history are in `rules.md`.
     *
     * `data-slot` is the fingerprint's anchor for the region, and the card keeps its
     * own box, so a move of the row still reads as a move of the row.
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
           * 撤销 and 重做 are the only controls in this row that are disabled at
           * rest, and a greyed control with no reason is a dead end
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

        <Separator />

        {/*
         * 插入图片 is the row's one insert action. The command table's `insert`
         * group still names it (and 链接, 引用, 代码块, 分隔线 and 表格 beside it),
         * but only 表格 has a second home in this row: the other rows left for the
         * slash menu and the floating toolbar in #251. 表格 is drawn from
         * `state.inTable` rather than from the group, because its presence is the
         * selection's answer.
         */}
        <ImageInsert onFile={onInsertImage} openRequest={imageRequest} />

        {state.inTable ? <TableControl editor={editor} /> : null}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-l border-border pl-2.5">
        {/*
         * The save status is page chrome beside the file menu, not a control in
         * the middle: it is the one thing on this row that changes without the
         * visitor pressing anything. `<output>` carries the implicit `role="status"`
         * a screen reader announces politely for each sentence; the region's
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
