import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor, JSONContent } from "@tiptap/react";

import type { AdmissionState } from "../core/admission";
import { uploadImageFile, type UploadOutcome } from "./upload-image";

/**
 * Opening a draft whose pictures are still `data:` URLs migrates them once, one at a time, by the same
 * upload path an insert runs.
 *
 * A picture whose upload does not finish keeps its own bytes and is not retried; the rewrite carries
 * `addToHistory: false` because it is not the visitor's edit. The pass runs in the editor because
 * each rewrite emits the update that schedules the draft's save
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** The scheme a draft's own pictures start with, and nothing else does. */
const DATA_URL_PREFIX = "data:";

/** The marker that says a data URL's payload is base64 rather than percent-encoded. */
const BASE64_SUFFIX = ";base64";

/**
 * The pictures a loaded draft draws from its own bytes: the `data:` sources of its image nodes, in
 * document order. Only `image` nodes count; an upload block and a stored picture are not something
 * this pass can upload.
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
 * The file a `data:` source would have been, or `null` when it carries no bytes; the declared type is
 * the URL's own, and admission still sniffs the magic bytes.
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
 * What a draft picture is measured against: no reservation, because the picture is already in the
 * document, so re-checking the ten-image ceiling would refuse to migrate exactly the drafts this pass
 * exists for. The type and size rules still run.
 */
const NOT_AN_INSERT: AdmissionState = { count: 0 };

/**
 * The one upload path, as the migration calls it: `uploadImageFile` with the draft's own reservation.
 */
export function uploadDraftImage(file: File): Promise<UploadOutcome> {
  return uploadImageFile(file, NOT_AN_INSERT);
}

/**
 * The document a pass reads and the rewrite it makes: `sources` is a snapshot, so a failed picture is
 * not met again, and `replace` answers whether the picture was still in the document when the bytes
 * landed.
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
 * Migrate every picture a loaded draft carries inline, one at a time; it never throws, and a failed
 * upload leaves the picture as it is.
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
 * Write `path` over the picture whose source is `source`, without entering the history: the position
 * is looked up again when the answer arrives, and `setNodeMarkup` keeps the alt text, width and place.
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
 * The page's adapter: the loaded document's inline pictures, and the transaction that rewrites one in
 * place.
 */
export function draftImages(editor: Editor): DraftImages {
  return {
    replace: (source, path) => replaceImageSource(editor, source, path),
    sources: dataImageSources(editor.getJSON()),
    stopped: () => editor.isDestroyed,
  };
}
