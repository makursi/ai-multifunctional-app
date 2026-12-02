"use client";

import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import { UPLOAD_CANCEL_LABEL, UPLOAD_CHOOSE_LABEL } from "../core/copy";
import { uploadBlockIdentity, uploadBlockState } from "../core/upload-block";
import { useUploadState } from "./upload-state";

/**
 * The block a picture is uploaded through (#273).
 *
 * It is the document's own node, drawn by TipTap's node view, because the visitor
 * is looking at the document when they choose a file: the block appears where the
 * picture will be, before anything has been read or sent, and that is where the
 * stage and the refusal have to be. The node itself carries an identity and
 * nothing else; what it is doing comes from the live map (`./upload-state.tsx`),
 * and that separation is what keeps a reload from claiming an upload is still
 * running.
 *
 * The view draws the three states the spec names and nothing else:
 *
 * - busy: a spinner and the stage word, and the cancel control;
 * - refused: the sentence of the rule that refused the file, and "choose another";
 * - unfinished: the sentence that says it did not finish, and "choose another".
 *
 * Every sentence is `core/copy.ts`'s (the stage words, the two labels, the
 * unfinished sentence, and the shared three refusals), because the wording is a
 * rule and this file may only choose which one to paint. Both controls are real
 * `Button`s carrying `.touch-target` on the button itself, so the hit-area
 * instrument would measure them the moment this block is on a page; the buttons
 * are 44px of their own box, and `gap-3` keeps two hit areas from touching.
 *
 * The row is a row inside the 720px reading measure: hairline border, 8px radius,
 * the page's own surface, no shadow, and the one colour on it is the refusal's —
 * the site has no accent colour, and error is the only thing it says with one.
 */
export function ImageUploadBlock({ node }: NodeViewProps) {
  const { cancel, chooseAnotherFile, entries } = useUploadState();
  /*
   * The identity is the key the map is read with, and `core/upload-block.ts` is
   * the one reading of it: the insertion writes it with `newUploadIdentity`, and
   * the fallback only covers a hand-edited draft that reached the editor without
   * one. Such a block reads as unfinished, which is true of it, and its control
   * still asks the page for a file.
   */
  const identity = uploadBlockIdentity(node.attrs);
  const state = uploadBlockState(entries.get(identity));

  return (
    <NodeViewWrapper className="my-4 flex min-h-11 items-center gap-3 rounded-lg border border-border bg-background px-4 py-2">
      {state.kind === "busy" ? (
        <Spinner aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      ) : null}
      {/*
       * One live region for all three states, as the save status is one: `<output>`
       * is the element with the status role rather than a `p` wearing the role, and
       * its implicit live announcement is what turns "读取中" into "处理中" for a
       * screen reader without stealing the caret from the document. The refusal is
       * announced the same way, because it is the answer to the file the visitor
       * chose.
       */}
      <output
        className={`block min-w-0 flex-1 text-sm ${
          state.kind === "refused" ? "text-destructive" : "text-muted-foreground"
        }`}
      >
        {state.text}
      </output>
      {state.kind === "busy" ? (
        <Button
          className="touch-target h-11 shrink-0 px-3"
          onClick={() => cancel(identity)}
          variant="ghost"
        >
          {UPLOAD_CANCEL_LABEL}
        </Button>
      ) : (
        <Button
          className="touch-target h-11 shrink-0 px-3"
          onClick={() => chooseAnotherFile(identity)}
          variant="ghost"
        >
          {UPLOAD_CHOOSE_LABEL}
        </Button>
      )}
    </NodeViewWrapper>
  );
}
