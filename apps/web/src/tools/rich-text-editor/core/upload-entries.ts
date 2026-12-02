import type { ImageRefusal } from "./admission";
import type { UploadStage } from "./upload-block";

/**
 * The live upload map's transitions (#273, #275).
 *
 * The block the visitor watches is a node in the document, but what an upload is
 * doing is not: the document holds an identity and nothing else, and a map keyed
 * by that identity holds the stage or the refusal (`image-upload/upload-state.tsx`
 * is the React context that carries it). This module is the pure half of that map:
 * one action in, the next map out.
 *
 * It lives in `core/` beside `upload-block.ts` because it is a transition table
 * with no React and no editor in it — the editor layer drives it, and the React
 * layer reads it, but neither defines it. The alternative was an upward import:
 * `editor/insert-image.ts` held the table and imported its entry type from the
 * context component, which made the editor layer depend on React for a value a
 * Node test already exercised (`docs/adr/0003-vitest-for-unit-tests.md`).
 */

/**
 * What the live map holds for one identity: the stage it is in, with the abort
 * handle the block's cancel control reads, or the rule that refused its file.
 *
 * A refusal is an entry rather than an absent one: "no entry" means the upload did
 * not finish, while a refusal means the tool looked at the file and said no. The
 * two need different sentences and different controls, so they cannot share the
 * empty answer.
 */
export type UploadEntry =
  | { readonly kind: "busy"; readonly stage: UploadStage; readonly abort: AbortController }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal };

/**
 * One change to the live upload map (#275).
 *
 * The six transitions are named rather than folded into "busy" and "gone" because
 * each is a different answer to the visitor and the tests pin them apart: `stored`
 * ends with a picture, `refused` ends with the rule's sentence, and `unfinished` and
 * `cancelled` end with the fourth state. A `cancelled` action is the abort signal's
 * event rather than a button's: the block's control only aborts, and the listener
 * the insert module attaches turns that into the entry's removal.
 */
export type UploadEntryAction =
  | { readonly kind: "inserted"; readonly identity: string; readonly abort: AbortController }
  | { readonly kind: "staged"; readonly identity: string; readonly stage: UploadStage }
  | { readonly kind: "stored"; readonly identity: string }
  | { readonly kind: "refused"; readonly identity: string; readonly refusal: ImageRefusal }
  | { readonly kind: "unfinished"; readonly identity: string }
  | { readonly kind: "cancelled"; readonly identity: string };

/**
 * The live map after one transition.
 *
 * Pure, and the state it returns is a new map when anything changed: the provider
 * renders from this value, so a mutated map would leave the block showing the
 * previous stage. Only `inserted` creates an entry; every other action names a block
 * the map already holds and is a no-op when it does not. That is what keeps a late
 * stage from resurrecting a cancelled upload — and a refusal that lands after the
 * visitor cancelled the same file from flipping the block back to its sentence.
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
