import type { ImageRefusal } from "./admission";
import type { UploadStage } from "./upload-block";

/**
 * The live upload map's transitions: one action in, the next map out, with no React
 * and no editor, so the editor layer can drive it and a Node test can hold it
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/**
 * What the live map holds for one identity: the stage it is in with the abort
 * handle its cancel control reads, or the rule that refused its file.
 */
export type UploadEntry =
  | { readonly kind: "busy"; readonly stage: UploadStage; readonly abort: AbortController }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal };

/**
 * One change to the live upload map: six transitions, each a different answer to
 * the visitor. `cancelled` is the abort signal's event, not a button's — the block's
 * control only aborts.
 */
export type UploadEntryAction =
  | { readonly kind: "inserted"; readonly identity: string; readonly abort: AbortController }
  | { readonly kind: "staged"; readonly identity: string; readonly stage: UploadStage }
  | { readonly kind: "stored"; readonly identity: string }
  | { readonly kind: "refused"; readonly identity: string; readonly refusal: ImageRefusal }
  | { readonly kind: "unfinished"; readonly identity: string }
  | { readonly kind: "cancelled"; readonly identity: string };

/**
 * The live map after one transition: a new map when anything changed, and a no-op
 * for any action naming a block the map does not hold — which keeps a late stage
 * from resurrecting a cancelled upload.
 */
export function uploadEntries(
  entries: ReadonlyMap<string, UploadEntry>,
  action: UploadEntryAction,
): ReadonlyMap<string, UploadEntry> {
  if (action.kind === "inserted") {
    const next = new Map(entries);
    next.set(action.identity, { abort: action.abort, kind: "busy", stage: "reading" });
    return next;
  }

  if (!entries.has(action.identity)) return entries;

  if (action.kind === "staged") {
    const entry = entries.get(action.identity);
    if (entry?.kind !== "busy") return entries;

    const next = new Map(entries);
    next.set(action.identity, { ...entry, stage: action.stage });
    return next;
  }

  if (action.kind === "refused") {
    const next = new Map(entries);
    next.set(action.identity, { kind: "refused", refusal: action.refusal });
    return next;
  }

  const next = new Map(entries);
  next.delete(action.identity);

  return next;
}
