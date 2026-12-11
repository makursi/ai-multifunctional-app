"use client";

import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

import { IMAGE_ACCEPT } from "../core/admission";
import { commandById } from "../core/commands";
import { IMAGE_INSERT_LABEL } from "../core/copy";
import type { ImageDestination } from "../core/image";

/**
 * 插入图片: one real button and the hidden file input it opens; the destination a
 * request carries is remembered beside the input and spent by the pick that answers
 * it (`apps/web/src/tools/rich-text-editor/rules.md`).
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
 * One request for the picker: `count` makes the second application a second open, and
 * `destination` is `core/image.ts`'s answer to where the file goes.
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
   * A dismissed dialog is the browser's `cancel` event on the input, and it spends the
   * destination exactly as a pick does: no file is coming, so the remembered position
   * must not outlive it.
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
          // The toolbar's own button inserts at the caret; only a request from a menu
          // names a block.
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
