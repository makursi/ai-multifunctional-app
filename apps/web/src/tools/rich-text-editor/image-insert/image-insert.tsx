"use client";

import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

import { IMAGE_ACCEPT } from "../core/admission";
import { commandById } from "../core/commands";
import { IMAGE_INSERT_LABEL } from "../core/copy";
import type { ImageDestination } from "../core/image";

/**
 * 插入图片: one real button and the hidden file input it opens (#216).
 *
 * The button is the control a visitor presses and the hit-area instrument measures,
 * so it is a `<button>` of its own (`Button` renders one) carrying `.touch-target` —
 * not a wrapper around an input. The input is `sr-only` like the file menu's 导入
 * one: a file input's own box is a replaced element that cannot be drawn as this
 * row's action, and `sr-only` keeps it a real input a browser can open, which is
 * what the gate's file chooser reaches.
 *
 * The input is emptied after every choice so the same file picked twice runs twice:
 * a file input that keeps its value fires no `change` the second time.
 *
 * `openRequest` is the way in for the surfaces that do not own the input: the
 * slash menu's 图片 row, 在上方插入's (#216, #242), and the upload block's 换一个文件
 * (#275). Since #242 the request also says *where* the file it returns belongs,
 * because 在上方插入 names a block: the image it produces is that block's new
 * predecessor rather than an insert at the visitor's caret. #275 adds the block's
 * own answer: 换一个文件 names the block it was pressed on, so the chosen file fills
 * that block instead of inserting a second one beside it. The destination is
 * remembered here, beside the input, because the file is what arrives after the
 * operating system's dialog — a position read at that moment would be a second
 * answer to a question the press already answered — and it is spent by the pick it
 * belongs to: a chosen file and a dismissed dialog both leave the next file
 * starting from the selection. That is the whole of #242: the row writes nothing
 * until a file exists, so a dismissal has nothing to take back.
 */
export interface ImageInsertProps {
  /**
   * The chosen file, and where it belongs: above the named block, at the caret, or
   * into the block 换一个文件 names.
   */
  readonly onFile: (file: File, destination: ImageDestination) => void;
  /** The request that opens the picker, and where that request's file goes. */
  readonly openRequest: ImageOpenRequest;
}

/**
 * One request for the picker (#242).
 *
 * `count` is a counter rather than a boolean for the reason the link's `Mod-K`
 * request is one: the second application must open it again. `destination` is
 * `core/image.ts`'s answer to *where* the file goes — 在上方插入's named block, the
 * visitor's selection (where 插入图片, a drop and a paste put a picture), or the
 * upload block 换一个文件 named (#242, #275).
 */
export interface ImageOpenRequest {
  readonly count: number;
  readonly destination: ImageDestination;
}

/** The destination every path that does not name a block inserts at. */
const AT_THE_CARET: ImageDestination = { kind: "caret" };

export function ImageInsert({ onFile, openRequest }: ImageInsertProps) {
  const input = useRef<HTMLInputElement | null>(null);
  /** Where the file this open returns belongs; spent by the pick that answers it. */
  const destination = useRef<ImageDestination>(AT_THE_CARET);

  useEffect(() => {
    if (openRequest.count > 0) {
      destination.current = openRequest.destination;
      input.current?.click();
    }
  }, [openRequest]);

  /*
   * A dismissed dialog is the browser's `cancel` event on the input, and it spends
   * the destination exactly as a pick does: no file is coming, so the remembered
   * position must not outlive it — the next file can arrive from this input's own
   * keyboard activation, which no request of ours set up, and it belongs at the
   * caret.
   */
  useEffect(() => {
    const picker = input.current;
    if (picker === null) return undefined;

    const spend = () => {
      destination.current = AT_THE_CARET;
    };

    picker.addEventListener("cancel", spend);

    return () => picker.removeEventListener("cancel", spend);
  }, []);

  return (
    <>
      <Button
        aria-label={IMAGE_INSERT_LABEL}
        className="touch-target size-11"
        onClick={() => {
          // The toolbar's own button inserts at the visitor's caret; only a request
          // from a menu names a block.
          destination.current = AT_THE_CARET;
          input.current?.click();
        }}
        size="icon"
        variant="ghost"
      >
        <span aria-hidden className={`icon ${commandById("image").icon}`} />
      </Button>
      <input
        accept={IMAGE_ACCEPT}
        aria-label="插入图片文件"
        className="sr-only"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";

          if (file === undefined) {
            // A `change` with no file is not a pick; the next file still belongs
            // wherever this open said.
            return;
          }

          const chosen = destination.current;
          destination.current = AT_THE_CARET;
          onFile(file, chosen);
        }}
        ref={input}
        type="file"
      />
    </>
  );
}
