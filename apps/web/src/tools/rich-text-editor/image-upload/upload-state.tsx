"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { UploadEntry } from "../core/upload-entries";

/**
 * The live state of the upload blocks: the document holds a block and its identity,
 * this context holds what that identity is doing
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** What a block reads from the context: the entries and the two actions it offers. */
export interface UploadState {
  /** The live uploads, keyed by the identity the block carries in the document. */
  readonly entries: ReadonlyMap<string, UploadEntry>;
  /** Stop one upload in flight, if this identity has one. */
  readonly cancel: (identity: string) => void;
  /** Ask the page to open a picker for this block, whenever it wires one up. */
  readonly chooseAnotherFile: (identity: string) => void;
}

const NOOP = () => {};

/** No uploads, and nothing to press: the buttons still work as no-ops rather than as errors. */
const IDLE: UploadState = {
  cancel: NOOP,
  chooseAnotherFile: NOOP,
  entries: new Map(),
};

const UploadStateContext = createContext<UploadState>(IDLE);

export interface UploadStateProviderProps {
  /** The live uploads, keyed by the identity the block carries in the document. */
  readonly entries: ReadonlyMap<string, UploadEntry>;
  /** The page's "this block wants another file" callback; missing outside the page, where it stays a no-op. */
  readonly onChooseAnotherFile?: (identity: string) => void;
  readonly children: ReactNode;
}

/**
 * Holds the live map above the editor: the provider is what the node view reads, and
 * the value is built on every render rather than memoised, because a value that kept
 * its identity across a mutated map would leave the block showing the old stage.
 */
export function UploadStateProvider({
  entries,
  onChooseAnotherFile = NOOP,
  children,
}: UploadStateProviderProps) {
  const value: UploadState = {
    cancel(identity) {
      const entry = entries.get(identity);

      // Cancelling a refusal or an absent entry is not an error: the control exists only
      // while the block is busy, and a press after the upload finished has nothing to stop.
      if (entry?.kind === "busy") entry.abort.abort();
    },
    chooseAnotherFile: onChooseAnotherFile,
    entries,
  };

  return <UploadStateContext.Provider value={value}>{children}</UploadStateContext.Provider>;
}

/** The live map and the two actions, from the nearest provider (or the idle default). */
export function useUploadState(): UploadState {
  return useContext(UploadStateContext);
}
