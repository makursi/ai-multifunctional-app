"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { UploadEntry } from "../core/upload-entries";

/**
 * The live state of the upload blocks (#273).
 *
 * The document holds a block and its identity; this context holds what that
 * identity is doing. The split is the spec's fifth decision and it is not an
 * implementation detail: an upload is a thing in this page, while the document is
 * undoable, savable and reopened tomorrow. A block with no entry is the state the
 * visitor sees after a reload or an undo past a finished upload, and it must not
 * be written down as "still uploading" anywhere the document is.
 *
 * A busy entry carries its own `AbortController`; the context's `cancel` reads it
 * and aborts. The page creates the controller, puts the entry in the map and lets
 * the abort reach the request, so the block's cancel control needs no second
 * handle and no knowledge of what an upload is.
 *
 * `chooseAnotherFile` is the page's callback, called with the block's identity: the
 * block says "this one wants another file", and the page decides where a picker
 * comes from. `RichTextEditor.tsx` supplies it — it finds the block by identity and
 * opens the toolbar's file input for it — and the provider's default is a no-op for
 * a block rendered outside that page.
 *
 * The entry type and the transition table that produces it are
 * `core/upload-entries.ts`'s; this file is the React context that carries the map,
 * not the map's definition. The React layer imports from core, never the other way
 * round, which is what keeps the editor's pure half free of a React import.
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
  /** The page's "this block wants another file" callback; omitted only by a caller that renders a block outside the page, where it stays a no-op. */
  readonly onChooseAnotherFile?: (identity: string) => void;
  readonly children: ReactNode;
}

/**
 * Holds the live map above the editor (#273).
 *
 * It is a provider rather than a hook so that the node view can be rendered by
 * TipTap, outside whatever React tree the page builds around the editor, and still
 * read one answer: the provider's value is what every block view sees, and React's
 * own re-render is what turns a stage change into a new row.
 *
 * The value is built on every render rather than memoised, and that is deliberate:
 * the page updates the map however it likes, and a value that kept its identity
 * across a mutated map would leave the block showing the old stage. A re-render of
 * the provider is already the page saying something changed.
 */
export function UploadStateProvider({
  entries,
  onChooseAnotherFile = NOOP,
  children,
}: UploadStateProviderProps) {
  const value: UploadState = {
    cancel(identity) {
      const entry = entries.get(identity);

      // Cancelling a refusal or an absent entry is not an error: the block only
      // offers the control while it is busy, and a press that lands after the
      // upload finished has nothing left to stop.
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
