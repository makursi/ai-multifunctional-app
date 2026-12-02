import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor, JSONContent } from "@tiptap/react";

import type { AdmissionState } from "../core/admission";
import { uploadImageFile, type UploadOutcome } from "./upload-image";

/**
 * A draft saved before #270 holds its pictures as `data:` URLs, and opening it
 * migrates them once (#280).
 *
 * The pass is the ticket's shape, and every clause of it is a decision:
 *
 * - **One picture at a time.** Each upload is awaited before the next source is
 *   decoded, so a ten-picture draft holds one decoded file in memory rather than
 *   ten, and a page closed mid-pass has saved whatever finished instead of
 *   losing the lot.
 * - **A picture whose upload does not finish stays exactly as it is.** Its own
 *   bytes still draw it — the image node keeps accepting `data:` sources (#270's
 *   Implementation Decision 15) — and the pictures after it still run. Nothing
 *   retries it: the sources are read once when the pass starts and each is
 *   attempted once, so a failed picture cannot be met again by a later editor
 *   update. Opening the draft on a later visit is a new pass.
 * - **The rewrite is not the visitor's edit.** The transaction carries
 *   `addToHistory: false`, because an undo of the migration would put base64 back
 *   into a document that has already stored the bytes.
 * - **A document with no `data:` pictures does nothing at all**: no upload and no
 *   transaction, so opening a draft written after #270 costs nothing.
 *
 * The pass runs in the editor rather than in `useDraft` because each rewrite is a
 * document change: it emits `update`, which is what schedules the draft's own
 * 800 ms save. A page closed mid-migration therefore leaves the last document the
 * debounce wrote — possibly one holding both kinds of source, which still opens
 * and still draws. Migrating the JSON before the editor existed would either
 * never save the rewritten document (nothing would emit a change) or save it
 * without the visitor's document ever having seen it.
 *
 * What a pass needs from the document is this file's {@link DraftImages}: the
 * sources it starts from and one rewrite. That is what makes the loop a Node
 * test's (`editor/__tests__/migrate-draft.test.ts`) while {@link draftImages} is
 * the page's adapter over a live editor. The editor half is here rather than in
 * `RichTextEditor.tsx` for the same reason `editor/insert-image.ts` holds the
 * insert: the component wires callbacks, and the Tool's behaviour lives in
 * `editor/`.
 */

/** The scheme a draft's own pictures start with, and nothing else does. */
const DATA_URL_PREFIX = "data:";

/** The marker that says a data URL's payload is base64 rather than percent-encoded. */
const BASE64_SUFFIX = ";base64";

/**
 * The pictures a loaded draft draws from its own bytes: the `data:` sources of
 * its image nodes, in document order.
 *
 * Only `image` nodes count. An upload block is a picture that is not there yet
 * (#273), and a picture the store already holds is a same-origin path: neither is
 * something this pass can or should upload. The walk is the document's own order,
 * because that is the order the visitor reads and the order the uploads run in.
 */
export function dataImageSources(document: JSONContent): readonly string[] {
  const sources: string[] = [];

  const walk = (node: JSONContent): void => {
    if (node.type === "image") {
      const src = node.attrs?.src;
      if (typeof src === "string" && src.startsWith(DATA_URL_PREFIX)) sources.push(src);
    }

    for (const child of node.content ?? []) walk(child);
  };

  walk(document);

  return sources;
}

/** The bytes and declared type a base64 `data:` URL carries, or `null` when it names none. */
function decodeDataUrl(
  source: string,
): { readonly buffer: ArrayBuffer; readonly type: string } | null {
  if (!source.startsWith(DATA_URL_PREFIX)) return null;

  const comma = source.indexOf(",");
  if (comma === -1) return null;

  const header = source.slice(DATA_URL_PREFIX.length, comma);
  if (!header.toLowerCase().endsWith(BASE64_SUFFIX)) return null;

  let binary: string;

  try {
    binary = atob(source.slice(comma + 1));
  } catch {
    // `atob` is the browser's and Node's own decoder, and a payload it rejects is
    // not base64. The picture then has no file to upload and is left alone.
    return null;
  }

  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return {
    buffer: bytes.buffer,
    type: header.slice(0, header.length - BASE64_SUFFIX.length),
  };
}

/**
 * The file a `data:` source would have been, or `null` when it carries no bytes.
 *
 * It is the same shape a picker hands over — a `File` whose declared type is the
 * data URL's own — because `uploadImageFile` is the path an insert runs and it
 * takes a `File`. Nothing downstream trusts the declared type: admission sniffs
 * the magic bytes, exactly as it does for a chosen file. The name matters to
 * nobody in that pipeline (the alt text is the document's and the store names the
 * pathname), so it is a constant rather than the source's own guess.
 */
export function draftImageFile(source: string): File | null {
  const decoded = decodeDataUrl(source);
  if (decoded === null) return null;

  return new File([decoded.buffer], "draft-image", { type: decoded.type });
}

/**
 * One picture's upload, as the pass needs it: the file the draft held, and the
 * pipeline's answer. It is a parameter so a Node test can hold the pass without a
 * browser; the page always uses the same pipeline an insert runs.
 */
export type DraftImageUpload = (file: File) => Promise<UploadOutcome>;

/**
 * What a draft picture is measured against: no reservation.
 *
 * Admission's count is the ten-image ceiling, and it exists for inserts: a chosen
 * file may not become the eleventh picture. A draft's picture is already in the
 * document — migrating it swaps its bytes for a path rather than adding a node —
 * so re-checking the ceiling against the document would refuse to lighten exactly
 * the drafts this ticket is about, and a ten-picture old draft would migrate
 * nothing at all (#280's acceptance: "the ten-image ceiling is not re-checked as
 * an insert"). The type and size rules still run: they are the pipeline's, and a
 * source that carries no admitted picture stays as it is like any other unfinished
 * upload.
 */
const NOT_AN_INSERT: AdmissionState = { count: 0 };

/**
 * The one upload path, as the migration calls it (#275).
 *
 * It is `uploadImageFile` and nothing else: the same read, admission,
 * normalisation and request an insert runs, so a migrated picture meets the rules
 * a chosen file meets. Only the reservation is the draft's own ({@link NOT_AN_INSERT}).
 */
export function uploadDraftImage(file: File): Promise<UploadOutcome> {
  return uploadImageFile(file, NOT_AN_INSERT);
}

/**
 * The document a pass reads and the rewrite it makes.
 *
 * `sources` is a snapshot: the pass lists the pictures that were there when the
 * draft opened and never re-lists, so a failed picture is not met again on a
 * later update. `replace` answers whether the picture was still in the document
 * when the bytes landed — a visitor may have deleted it, or undone past it, while
 * the upload was moving — and a missing picture is not an error.
 */
export interface DraftImages {
  /** The `data:` sources the loaded document holds, in document order. */
  readonly sources: readonly string[];
  /** Write `path` over the picture whose source is `source`; `false` when it is gone. */
  readonly replace: (source: string, path: string) => boolean;
  /** Whether the page has gone away; a late answer then has no document to write. */
  readonly stopped?: () => boolean;
}

/**
 * Migrate every picture a loaded draft carries inline, one at a time (#280).
 *
 * Resolves when the pass is over, whichever way each picture ended. It never
 * throws: an upload that rejects is the same answer as one that answers
 * `unfinished` — the picture keeps its own bytes and the pass moves on.
 */
export async function migrateDraftImages(
  images: DraftImages,
  upload: DraftImageUpload = uploadDraftImage,
): Promise<void> {
  for (const source of images.sources) {
    if (images.stopped?.() === true) return;

    const file = draftImageFile(source);
    if (file === null) continue;

    let outcome: UploadOutcome;

    try {
      outcome = await upload(file);
    } catch {
      // Nothing in the pipeline is expected to throw, but a thrown rejection is
      // the same answer a dead connection gives: nothing was stored, and the
      // picture stays as it is.
      continue;
    }

    if (outcome.kind !== "stored") continue;

    images.replace(source, outcome.path);
  }
}

/** Where the picture whose source is `source` starts, or `null` when the document has none. */
function imageSourcePosition(document: ProseMirrorNode, source: string): number | null {
  let found: number | null = null;

  document.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== "image" || node.attrs.src !== source) return true;

    found = pos;

    return false;
  });

  return found;
}

/**
 * Write `path` over the picture whose source is `source`, without entering the
 * history.
 *
 * The position is looked up again when the answer arrives rather than remembered
 * from the start of the pass: the upload is asynchronous, and the visitor can
 * type, delete or undo while the bytes move. Re-reading the document is what makes
 * the rewrite land on the picture the draft opened with, wherever it has moved to
 * — and on nothing at all when the visitor has deleted it.
 *
 * `setNodeMarkup` rewrites the node's attributes and nothing else, so the alt text,
 * the width and the picture's place in the document survive. The transaction
 * carries `addToHistory: false` because this is not the visitor's edit: an undo of
 * it would restore base64 into a document that has already stored the bytes.
 */
function replaceImageSource(editor: Editor, source: string, path: string): boolean {
  if (editor.isDestroyed) return false;

  const pos = imageSourcePosition(editor.state.doc, source);
  if (pos === null) return false;

  const node = editor.state.doc.nodeAt(pos);
  if (node === null) return false;

  const transaction = editor.state.tr
    .setNodeMarkup(pos, undefined, { ...node.attrs, src: path })
    .setMeta("addToHistory", false);

  // Dispatching the state's own transaction — rather than a command chain — is what
  // keeps the pass from taking the focus or writing a second transaction the
  // history could group: one transaction, one document state, no undo step.
  editor.view.dispatch(transaction);

  return true;
}

/**
 * The page's adapter: the loaded document's inline pictures, and the transaction
 * that rewrites one in place.
 *
 * It exists so `RichTextEditor.tsx` hands the pass an argument rather than a
 * callback soup, and so the loop above stays testable without an editor.
 */
export function draftImages(editor: Editor): DraftImages {
  return {
    replace: (source, path) => replaceImageSource(editor, source, path),
    sources: dataImageSources(editor.getJSON()),
    stopped: () => editor.isDestroyed,
  };
}
