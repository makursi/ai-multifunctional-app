import type { ImageRefusal } from "./admission";
import { IMAGE_REFUSAL_TEXT, UPLOAD_STAGE_TEXT, UPLOAD_UNFINISHED_TEXT } from "./copy";

/**
 * The upload block's live state, derived outside the document: the document holds an
 * identity, and a map keyed by it holds the stage or the refusal
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 *
 * Putting the stage in the node would let a draft claim "still uploading" after the
 * tab is gone, which is the claim the unfinished state exists to avoid.
 */

/**
 * The document's node type for a picture being uploaded: one spelling for the node
 * and the admission walk, and no HTML parses into one.
 */
export const IMAGE_UPLOAD_NODE = "imageUpload";

/**
 * The three stages an upload is in, in the order they happen: reading the file,
 * normalising the picture, sending the bytes.
 */
export const UPLOAD_STAGES = ["reading", "normalising", "uploading"] as const;

/** One stage of an upload in flight. */
export type UploadStage = (typeof UPLOAD_STAGES)[number];

/**
 * What the live map holds for one identity: the stage it is in, or the rule that
 * refused its file. A refusal is an entry rather than an absent one, because "no
 * entry" means the upload did not finish.
 */
export type UploadBlockEntry =
  | { readonly kind: "busy"; readonly stage: UploadStage }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal };

/**
 * What the block shows: a stage word, the rule's sentence, or the unfinished
 * sentence — the `text` travels with the state, so the view only paints it.
 *
 * No entry is the honest unfinished answer: after a reload and after an undo past a
 * finished upload the tool cannot tell the two apart.
 */
export type UploadBlockState =
  | { readonly kind: "unfinished"; readonly text: string }
  | { readonly kind: "busy"; readonly stage: UploadStage; readonly text: string }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal; readonly text: string };

/**
 * What the block with this entry shows; each branch is a different entry kind, and
 * only the absent entry is about absence.
 */
export function uploadBlockState(entry: UploadBlockEntry | undefined): UploadBlockState {
  if (entry === undefined) return { kind: "unfinished", text: UPLOAD_UNFINISHED_TEXT };

  if (entry.kind === "refused") {
    return { kind: "refused", refusal: entry.refusal, text: IMAGE_REFUSAL_TEXT[entry.refusal] };
  }

  return { kind: "busy", stage: entry.stage, text: UPLOAD_STAGE_TEXT[entry.stage] };
}

/**
 * A fresh identity for a block that is about to exist: random rather than
 * positional, because ProseMirror positions change as the visitor types, and the
 * identity is the live map's key.
 */
export function newUploadIdentity(): string {
  return crypto.randomUUID();
}

/**
 * The identity a block carries, or the empty string for one that has none: the
 * attribute has no schema default, so a hand-edited draft can reach the editor
 * without one, and both the view and the insert path read it through here.
 */
export function uploadBlockIdentity(attrs: Readonly<Record<string, unknown>> | undefined): string {
  const id = attrs?.id;

  return typeof id === "string" ? id : "";
}
