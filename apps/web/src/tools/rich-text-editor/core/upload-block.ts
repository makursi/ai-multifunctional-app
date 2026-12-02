import type { ImageRefusal } from "./admission";
import { IMAGE_REFUSAL_TEXT, UPLOAD_STAGE_TEXT, UPLOAD_UNFINISHED_TEXT } from "./copy";

/**
 * The upload block's live state, derived outside the document (#273).
 *
 * The block the visitor watches is a node in the document, but what an upload is
 * doing is not: the document holds an identity and nothing else, and a map keyed
 * by that identity holds the stage or the refusal. The separation is the point.
 * The document is undoable and savable — an undo past a finished upload, a reload
 * with a block that never finished, a draft opened tomorrow — while an upload is a
 * thing in flight on this page and in no other. Putting a stage in the node would
 * make the draft claim "still uploading" after the tab that was uploading is gone,
 * which is exactly the claim the fourth state exists to avoid.
 *
 * So this module is the one place the two meet: it reads the entry the map has
 * for an identity and answers what the block shows. It is pure and takes no React
 * and no document, so every state can be held by a table in Vitest rather than by
 * a browser (`docs/adr/0003-vitest-for-unit-tests.md`).
 *
 * The words are not here. `core/copy.ts` holds all four states' sentences, for the
 * reason every sentence in this Tool lives there: the wording is a rule a unit test
 * can read, and the node view only chooses which one to paint.
 */

/**
 * The document's node type for a picture being uploaded (#273).
 *
 * One spelling for the node, the admission walk and anything else that has to
 * recognise a block without knowing its view. It is a JSON node type, not an
 * element name: the node parses from no HTML, so no markup spelling of it exists.
 */
export const IMAGE_UPLOAD_NODE = "imageUpload";

/**
 * The three stages an upload is in, in the order they happen.
 *
 * Reading is the file coming off the disk, normalising is the picture being
 * brought inside the upload's size, and uploading is the bytes being sent. The
 * order is the vocabulary's own, so a reader (and a test) can walk it rather than
 * spell the three out a second time.
 */
export const UPLOAD_STAGES = ["reading", "normalising", "uploading"] as const;

/** One stage of an upload in flight. */
export type UploadStage = (typeof UPLOAD_STAGES)[number];

/**
 * What the live map holds for one identity: the stage it is in, or the rule that
 * refused its file.
 *
 * A refusal is an entry rather than an absent one: "no entry" means the upload did
 * not finish (the page was reloaded, or the history was undone past it), while a
 * refusal means the tool looked at the file and said no. The two need different
 * sentences and different controls, so they cannot share the empty answer.
 */
export type UploadBlockEntry =
  | { readonly kind: "busy"; readonly stage: UploadStage }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal };

/**
 * What the block shows, as one of three answers.
 *
 * `unfinished` is the fourth state of the spec's map — no entry — and its name is
 * deliberate: after a reload it is the honest word, and after an undo past a
 * finished upload it is the honest word too, because the tool cannot tell the two
 * apart and "interrupted" would be a guess about which one happened.
 *
 * The `text` travels with the state rather than being looked up by the component,
 * so the component cannot show a stage word for a refusal or a sentence for a
 * stage it does not have: the shape is the answer, and the view only paints it.
 */
export type UploadBlockState =
  | { readonly kind: "unfinished"; readonly text: string }
  | { readonly kind: "busy"; readonly stage: UploadStage; readonly text: string }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal; readonly text: string };

/**
 * What the block with this entry shows.
 *
 * The order is not a decision: each branch is a different entry kind, and the
 * empty case is the only one that is about absence. A busy entry that also carries
 * an abort handle reads the same as one without it — the handle is the page's, and
 * the block's words are not a function of it.
 */
export function uploadBlockState(entry: UploadBlockEntry | undefined): UploadBlockState {
  if (entry === undefined) return { kind: "unfinished", text: UPLOAD_UNFINISHED_TEXT };

  if (entry.kind === "refused") {
    return { kind: "refused", refusal: entry.refusal, text: IMAGE_REFUSAL_TEXT[entry.refusal] };
  }

  return { kind: "busy", stage: entry.stage, text: UPLOAD_STAGE_TEXT[entry.stage] };
}

/**
 * A fresh identity for a block that is about to exist (#273).
 *
 * The value is the key the live map uses, and it is random rather than positional
 * on purpose: ProseMirror positions change as the visitor types around the block,
 * and a draft reloaded tomorrow must not find the map entries of a different
 * block. `crypto.randomUUID` is the platform's own randomness and needs no
 * dependency; it is not a security token — the identity never leaves the page —
 * so the only property required is that two blocks in one document do not share
 * it.
 */
export function newUploadIdentity(): string {
  return crypto.randomUUID();
}

/**
 * The identity a block carries, or the empty string for one that has none (#273).
 *
 * The node's attribute has no schema default, so a hand-edited draft can reach the
 * editor without one. The block view reads that as the empty identity and shows
 * 未完成; the insert path matches the same way, which is what lets its 换一个文件
 * still find the block instead of pressing a control that answers nowhere. The
 * view and the insertion are two readers of one attribute, so the reading is here
 * once: a second spelling would be a second answer to what a block's identity is.
 */
export function uploadBlockIdentity(attrs: Readonly<Record<string, unknown>> | undefined): string {
  const id = attrs?.id;

  return typeof id === "string" ? id : "";
}
