import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor, JSONContent } from "@tiptap/react";

import {
  imageUsage,
  imageUsageAfterReplacement,
  type AdmissionState,
  type ImageRefusal,
} from "../core/admission";
import { IMAGE_ALT_FALLBACK } from "../core/copy";
import { DEFAULT_IMAGE_WIDTH, type ImageDestination } from "../core/image";
import { IMAGE_UPLOAD_NODE, newUploadIdentity, uploadBlockIdentity } from "../core/upload-block";
import type { UploadEntryAction } from "../core/upload-entries";
import { insertionPointAfterSelectedNode } from "./insertion-point";
import { uploadImageFile, type UploadOutcome } from "./upload-image";

/**
 * The one path from a chosen file to a stored picture: insert the block, admit the file, normalise
 * and send the bytes, write the answer back.
 *
 * The block exists before the file's head is read, so it is the document's reservation for the
 * picture and a refusal has somewhere to be shown. The map's six transitions are
 * `core/upload-entries.ts`'s, and 换一个文件 is the same path with the block already in the document
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** Whether a dropped or pasted file is one this Tool should try to admit. */
function looksLikeImage(file: File): boolean {
  // The declared type is the browser's guess and the name is the visitor's, so
  // neither decides anything: a `not-an-image.png` still goes to the sniffer and is
  // refused there. The test is only "is this worth interrupting the drop for".
  return file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif)$/i.test(file.name);
}

/**
 * The image files in a drop or paste, in the order the platform lists them; a drop with no files
 * answers an empty list.
 */
export function imageFiles(data: DataTransfer | null): readonly File[] {
  if (data === null) return [];

  return [...data.files].filter(looksLikeImage);
}

/**
 * Alt text when nothing better is known: the file's own name without its extension, falling back
 * to the copy layer's word.
 */
function altFromName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").trim();

  return base === "" ? IMAGE_ALT_FALLBACK : base;
}

/**
 * Where the block carrying `identity` starts, or `null` when the document holds no such block; the
 * position is read again when needed, because the upload is asynchronous.
 */
export function uploadBlockPosition(document: ProseMirrorNode, identity: string): number | null {
  let found: number | null = null;

  document.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== IMAGE_UPLOAD_NODE || uploadBlockIdentity(node.attrs) !== identity) {
      return true;
    }

    found = pos;

    return false;
  });

  return found;
}

/** The upload block at one document position, or `null` when there is none there. */
function uploadBlockAt(document: ProseMirrorNode, pos: number): ProseMirrorNode | null {
  const node = document.nodeAt(pos);

  return node !== null && node.type.name === IMAGE_UPLOAD_NODE ? node : null;
}

/**
 * What the chosen file is measured against: the document's images with this block's own reservation
 * taken out, so nine pictures and a block still have room for a tenth.
 */
function usageForChosenFile(document: JSONContent): AdmissionState {
  const usage = imageUsage(document);

  return { count: Math.max(0, usage.count - 1) };
}

/** The attributes a stored picture takes from the file the visitor chose. */
interface StoredImageAttrs {
  readonly alt: string;
  readonly src: string;
  readonly width: number;
}

/**
 * Rewrite one upload block as the picture it was waiting for, in one transaction, with
 * `closeHistory` opening its own undo group so one 撤销 returns the block rather than removing it.
 */
function replaceUploadBlockWithImage(
  editor: Editor,
  identity: string,
  attrs: StoredImageAttrs,
): void {
  const pos = uploadBlockPosition(editor.state.doc, identity);
  if (pos === null) return;

  const block = editor.state.doc.nodeAt(pos);
  if (block === null) return;

  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      closeHistory(tr);
      return true;
    })
    .insertContentAt({ from: pos, to: pos + block.nodeSize }, { attrs, type: "image" })
    .run();
}

/**
 * Insert the block a chosen file will fill, and run the one upload path.
 *
 * `destination` is `core/image.ts`'s answer; the block is in the document before the file is looked
 * at, and the promise settles when the upload does, so a drop of several files admits them one at a
 * time.
 */
export async function insertImageFile(
  editor: Editor,
  file: File,
  destination: ImageDestination = { kind: "caret" },
  dispatch: (action: UploadEntryAction) => void,
): Promise<void> {
  let identity: string;

  if (destination.kind === "replace") {
    // The block is already there: this file fills it, so no second block is written
    // and the visitor's place in the document does not move.
    const block = uploadBlockAt(editor.state.doc, destination.pos);
    if (block === null) return;

    identity = uploadBlockIdentity(block.attrs);
  } else {
    identity = newUploadIdentity();

    const block = { attrs: { id: identity }, type: IMAGE_UPLOAD_NODE };
    const point =
      destination.kind === "above" ? destination.pos : insertionPointAfterSelectedNode(editor);
    const chain = editor.chain().focus();
    const inserted =
      point === null ? chain.insertContent(block) : chain.insertContentAt(point, block);

    if (!inserted.run()) return;
  }

  const controller = new AbortController();
  controller.signal.addEventListener("abort", () => dispatch({ identity, kind: "cancelled" }), {
    once: true,
  });
  dispatch({ abort: controller, identity, kind: "inserted" });

  let outcome: UploadOutcome;

  try {
    // The usage is read now, after the block is in the document, so the count is
    // the one the visitor's file is really joining; the block's own reservation is
    // the one taken back out (`usageForChosenFile`).
    outcome = await uploadImageFile(file, usageForChosenFile(editor.getJSON()), {
      onStage: (stage) => dispatch({ identity, kind: "staged", stage }),
      signal: controller.signal,
    });
  } catch {
    // Nothing in the pipeline is expected to throw, but a thrown rejection would
    // otherwise leave the block busy forever. The honest answer is the one a dead
    // connection gives.
    dispatch({ identity, kind: "unfinished" });
    return;
  }

  if (outcome.kind === "stored") {
    replaceUploadBlockWithImage(editor, identity, {
      alt: altFromName(file.name),
      src: outcome.path,
      width: DEFAULT_IMAGE_WIDTH,
    });
    dispatch({ identity, kind: "stored" });
    return;
  }

  if (outcome.kind === "refused") {
    dispatch({ identity, kind: "refused", refusal: outcome.refusal });
    return;
  }

  // An aborted request is the `cancelled` transition the abort listener already
  // made; dispatching `unfinished` as well would be a second name for it.
  if (!controller.signal.aborted) dispatch({ identity, kind: "unfinished" });
}

/** The image a replacement targets: the node the panel is drawn for. */
export interface ImageReplacement {
  /** The node's position, which the command needs to reach it after the popover. */
  readonly pos: number;
}

/**
 * Replace one image's bytes with an uploaded file, or answer which rule refused it.
 *
 * `null` means the image now holds the new path, or the upload did not finish and nothing was
 * touched. The position is set explicitly because the picker and its dialog can move the focus, and
 * the alt text and width are left alone.
 */
export async function replaceImageFile(
  editor: Editor,
  image: ImageReplacement,
  file: File,
): Promise<ImageRefusal | null> {
  let outcome: UploadOutcome;

  try {
    outcome = await uploadImageFile(file, imageUsageAfterReplacement(imageUsage(editor.getJSON())));
  } catch {
    return null;
  }

  if (outcome.kind === "refused") return outcome.refusal;
  if (outcome.kind === "unfinished") return null;

  editor
    .chain()
    .focus()
    .setNodeSelection(image.pos)
    .updateAttributes("image", { src: outcome.path })
    .run();

  return null;
}
