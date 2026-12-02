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
import { IMAGE_UPLOAD_NODE, newUploadIdentity, type UploadStage } from "../core/upload-block";
import type { UploadEntry } from "../image-upload/upload-state";
import { insertionPointAfterSelectedNode } from "./insertion-point";
import { uploadImageFile, type UploadOutcome } from "./upload-image";

/**
 * The one path from a chosen file to a stored picture (#275).
 *
 * Every way in — the toolbar's 插入图片, the slash menu's 图片 row, 在上方插入, a drop,
 * a paste — ends here, and so does 换一个文件. That is the whole point: the block is
 * inserted, the file is admitted, the bytes are normalised and sent, and the answer
 * is written back, in one place. A second path would be a second admission and a
 * second insert, and the five ways in would start to disagree about what may join
 * the document.
 *
 * The order is the spec's fourth decision (#270): the block exists before the
 * file's head is read. It is the document's reservation for the picture, so a
 * refusal has somewhere to be shown and the visitor sees the picture's place
 * before any bytes move. The block carries only an identity (`core/upload-block.ts`);
 * what the upload is doing lives in the map beside the page (`upload-state.tsx`),
 * and this module is the half that drives it:
 *
 * - `inserted` puts a busy entry in the map with the controller 取消上传 aborts;
 * - `staged` is the pipeline's own report, one word per stage (#274's `onStage`);
 * - `stored` replaces the block with the `image` node the route's path names, in
 *   one transaction, and takes the entry out;
 * - `refused` keeps the rule that refused the file, so the block paints its own
 *   sentence;
 * - `unfinished` and `cancelled` take the entry out, which is what makes the block
 *   read 未完成 with 换一个文件.
 *
 * 换一个文件 is the same path with the block already in the document: it carries a
 * `replace` destination, so the chosen file fills that block rather than inserting
 * a second one beside it. 替换 in the image panel is the other half of the same
 * idea — a replacement rewrites an image's bytes rather than inserting — and it
 * uploads through the same pipeline while keeping the alt text and width the
 * visitor wrote.
 *
 * A refusal is one of admission's four rules and the block owns its sentence. An
 * unfinished upload is everything the visitor cannot act on differently — an
 * aborted request, a dropped connection, a 5xx, a 400 or 403 — and its only next
 * step is the same as a block restored after a reload: choose the file again.
 */

/** Whether a dropped or pasted file is one this Tool should try to admit. */
function looksLikeImage(file: File): boolean {
  // The declared type is the browser's guess and the name is the visitor's, so
  // neither decides anything: a `not-an-image.png` still goes to the sniffer and is
  // refused there. The test is only "is this worth interrupting the drop for".
  return file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif)$/i.test(file.name);
}

/**
 * The image files in a drop or paste, in the order the platform lists them.
 *
 * A drop that carries no files (a moved node, dragged text, a link) answers an
 * empty list, which is how both handlers stay out of ProseMirror's way.
 */
export function imageFiles(data: DataTransfer | null): readonly File[] {
  if (data === null) return [];

  return [...data.files].filter(looksLikeImage);
}

/**
 * Alt text when nothing better is known: the file's own name without its extension.
 *
 * An `<img>` with no alt is announced by its file name at best and skipped at worst;
 * the visitor's name for the picture is the only description available before the
 * image panel (#218) offers a field for it. A name that leaves no words falls back
 * to the copy layer's word, because that fallback is a sentence a visitor reads.
 */
function altFromName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").trim();

  return base === "" ? IMAGE_ALT_FALLBACK : base;
}

/**
 * One change to the live upload map (#275).
 *
 * The six transitions are named rather than folded into "busy" and "gone" because
 * each is a different answer to the visitor and the tests pin them apart: `stored`
 * ends with a picture, `refused` ends with the rule's sentence, and `unfinished` and
 * `cancelled` end with the fourth state. A `cancelled` action is the abort signal's
 * event rather than a button's: the block's control only aborts, and the listener
 * this module attaches turns that into the entry's removal.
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

/**
 * The identity a block carries, or the empty string for one that has none.
 *
 * The node's attribute has no schema default (#273), so a hand-edited draft can
 * reach the editor without one. The block view reads that as the empty identity and
 * shows 未完成; matching the same way here is what lets its 换一个文件 still find the
 * block instead of pressing a control that answers nowhere.
 */
function blockIdentity(node: ProseMirrorNode): string {
  const id: unknown = node.attrs.id;

  return typeof id === "string" ? id : "";
}

/**
 * Where the block carrying `identity` starts, or `null` when the document holds no
 * such block.
 *
 * The position is read from the document rather than remembered from the insertion:
 * the upload is asynchronous, and the visitor can type, delete or undo while the
 * bytes move. Looking the identity up again is what makes the replacement land on
 * the block the visitor chose a file for, wherever it has moved to.
 */
export function uploadBlockPosition(document: ProseMirrorNode, identity: string): number | null {
  let found: number | null = null;

  document.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== IMAGE_UPLOAD_NODE || blockIdentity(node) !== identity) return true;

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
 * What the chosen file is measured against: the document's images and reservations,
 * with this block's own reservation taken out.
 *
 * The block is the document's place for this picture (#273), so it must not compete
 * with the file it is reserved for: nine pictures and a block have room for the
 * tenth, and measuring the file against the block's own reservation would refuse it.
 * Every other reservation stays counted — a second block is another picture's place,
 * and that is exactly what the ceiling is for. The block contributes no bytes, so
 * the total is the document's own.
 */
function usageForChosenFile(document: JSONContent): AdmissionState {
  const usage = imageUsage(document);

  return { count: Math.max(0, usage.count - 1), totalBytes: usage.totalBytes };
}

/** The attributes a stored picture takes from the file the visitor chose. */
interface StoredImageAttrs {
  readonly alt: string;
  readonly src: string;
  readonly width: number;
}

/**
 * Rewrite one upload block as the picture it was waiting for, in one transaction.
 *
 * One chain, so undo is one step: the replacement is a single transaction rather
 * than a delete and an insert, and the history stops at the state the visitor sees.
 * The block is found by identity at this moment rather than at its insertion
 * position, because the upload may have outlived a document change.
 *
 * `closeHistory` opens a new undo group, and it is not decoration. ProseMirror's
 * history joins two changes that happen close together and touch adjacent content,
 * and the insertion that put this block there and the replacement that fills it are
 * exactly that pair: at a fast upload one 撤销 would take the block away instead of
 * bringing it back. The spec's undo wart says an undo after a finished upload shows
 * the block as 未完成, so the replacement has to be its own group. The image panel's
 * 删除 carries the same expression for the same reason (#218).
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
 * Insert the block a chosen file will fill, and run the one upload path (#275).
 *
 * `destination` is `core/image.ts`'s answer to where the file belongs: `above` is
 * 在上方插入's named block, `caret` is every path that inserts at the visitor's
 * selection (the toolbar's button, the slash menu's row, a drop and a paste), and
 * `replace` is 换一个文件's block, which is already in the document and must be
 * filled rather than duplicated.
 *
 * The block is in the document before the file is looked at. Its identity is
 * written with `newUploadIdentity()` — the attribute has no schema default, because
 * a default function would give every block the same identity — and the map entry
 * that follows carries the controller 取消上传 aborts.
 *
 * The promise settles when the upload does, which is what lets a drop of several
 * files admit them one at a time: the next file is measured against a document in
 * which this one's block already exists (and is counted as a reservation).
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

    identity = blockIdentity(block);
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
  /** The source it holds now, which is the bytes its replacement frees. */
  readonly src: string;
}

/**
 * Replace one image's bytes with an uploaded file, or answer which rule refused it
 * (#218, #275).
 *
 * `null` means the image now holds the new path, or that the upload did not finish
 * and nothing was touched: both leave the image as the visitor meant it, and neither
 * shows a sentence. A refusal is the four rules' and shows the copy layer's sentence
 * on the line the import and the clipboard use, with the picture exactly as it was:
 * a replacement has no block to carry the sentence, because the picture it targets
 * is already in the document.
 *
 * A replacement is not a second insert: it is measured with the replaced image taken
 * out (`imageUsageAfterReplacement`), so the tenth picture can be corrected and a
 * document's byte total is not charged twice for the same place. The position is set
 * explicitly rather than trusting whatever the selection is when the file arrives:
 * opening the picker, and the OS dialog in front of it, is enough time for a focus
 * change, and a replacement that rewrote the wrong image would be a silent edit of
 * the document. The alt text and width are deliberately not passed to
 * `updateAttributes` — it merges, so they keep the values the document already has.
 */
export async function replaceImageFile(
  editor: Editor,
  image: ImageReplacement,
  file: File,
): Promise<ImageRefusal | null> {
  let outcome: UploadOutcome;

  try {
    outcome = await uploadImageFile(
      file,
      imageUsageAfterReplacement(imageUsage(editor.getJSON()), image.src),
    );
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
