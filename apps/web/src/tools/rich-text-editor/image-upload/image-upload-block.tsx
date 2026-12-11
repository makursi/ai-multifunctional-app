"use client";

import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import { UPLOAD_CANCEL_LABEL, UPLOAD_CHOOSE_LABEL } from "../core/copy";
import { uploadBlockIdentity, uploadBlockState } from "../core/upload-block";
import { useUploadState } from "./upload-state";

/**
 * The block a picture is uploaded through: the document's own node, drawn by TipTap's
 * node view, whose three states and their sentences are `core/copy.ts`'s and the live
 * map's (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export function ImageUploadBlock({ node }: NodeViewProps) {
  const { cancel, chooseAnotherFile, entries } = useUploadState();
  /*
   * The map is read with the node's identity, with `core/upload-block.ts` as the one
   * reading; the fallback covers a hand-edited draft that reached the editor without
   * one, and such a block reads as unfinished, which is true of it.
   */
  const identity = uploadBlockIdentity(node.attrs);
  const state = uploadBlockState(entries.get(identity));

  return (
    <NodeViewWrapper className="my-4 flex min-h-11 items-center gap-3 rounded-lg border border-border bg-background px-4 py-2">
      {state.kind === "busy" ? (
        <Spinner aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      ) : null}
      {/*
       * One live region for all three states, as the save status is one: `<output>` is
       * the element with the status role, so a stage change is announced without
       * stealing the caret.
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
