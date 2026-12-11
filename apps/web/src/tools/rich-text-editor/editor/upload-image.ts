import { SNIFF_BYTES, admitImage, type AdmissionState, type ImageRefusal } from "../core/admission";
import { IMAGE_ROUTE } from "../core/image";
import type { UploadStage } from "../core/upload-block";
import { normaliseImage } from "./normalise-image";

/**
 * The browser half of an upload: read sixteen bytes and the declared size, admit, normalise, POST
 * to the same-origin route, and answer the stored path.
 *
 * Every expected answer is a discriminated result rather than an exception; a network failure, an
 * abort, a 5xx or a decode the browser could not finish all mean unfinished, while a refusal is
 * only a rule the file broke (`apps/web/src/tools/rich-text-editor/rules.md`).
 *
 * The route, its status vocabulary and its Origin check are
 * `docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`.
 */

/**
 * The statuses whose refusal is one of admission's three rules: 413 is a size refusal and 415 a
 * type refusal. 400 and 403 break no rule of the visitor's file, so they fall through to unfinished
 * rather than borrowing another rule's words.
 */
const REFUSAL_BY_STATUS: Readonly<Partial<Record<number, ImageRefusal>>> = {
  413: "size",
  415: "type",
};

/**
 * What an upload answers: the same-origin path the route returned, the rule the file broke, or
 * unfinished — the one state whose next step is simply choosing the file again.
 */
export type UploadOutcome =
  | { readonly kind: "stored"; readonly path: string }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal }
  | { readonly kind: "unfinished" };

/** What the pipeline needs that a caller or a test may replace. */
export interface UploadDependencies {
  /**
   * The `fetch` the request goes through; the page leaves it out, a test hands in a function that
   * answers without a socket.
   */
  readonly fetch?: typeof fetch;
  /**
   * The caller's abort controller; an aborted request is caught below and answers `unfinished`.
   */
  readonly signal?: AbortSignal;
  /**
   * The stage the upload is entering, for the block that reports it: reading, normalising and
   * sending are reported by the phase that is in them, so the pipeline imports no React.
   */
  readonly onStage?: (stage: UploadStage) => void;
}

/** The same-origin path an answer names, or `null` when it names none. */
function storedPath(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("path" in value)) return null;

  const path = value.path;

  // The document keeps a same-origin path; anything without a leading slash is not
  // one, and the endpoint's own contract is the only place the spelling is made.
  return typeof path === "string" && path.startsWith("/") ? path : null;
}

/**
 * Send already-normalised bytes to the write route and map its answer: the part a test can hold
 * without a browser.
 */
export async function requestUpload(
  bytes: Blob,
  dependencies: UploadDependencies = {},
): Promise<UploadOutcome> {
  const form = new FormData();
  form.set("file", bytes);

  let response: Response;

  try {
    dependencies.onStage?.("uploading");

    // The route is relative, so the request cannot leave this origin: a relative URL
    // names no other host, the `Origin` header a same-origin `fetch` sends is what the
    // route checks, and the browser writes the multipart boundary itself.
    response = await (dependencies.fetch ?? globalThis.fetch)(IMAGE_ROUTE, {
      body: form,
      method: "POST",
      signal: dependencies.signal,
    });
  } catch {
    // A dropped connection and an aborted request are one answer here: nothing was
    // stored, and the reason is not something the visitor can act on differently.
    return { kind: "unfinished" };
  }

  if (!response.ok) {
    const refusal = REFUSAL_BY_STATUS[response.status];

    return refusal === undefined ? { kind: "unfinished" } : { kind: "refused", refusal };
  }

  let body: unknown;

  try {
    body = await response.json();
  } catch {
    // A 2xx whose body is not JSON is not a stored picture, whatever the status
    // said.
    return { kind: "unfinished" };
  }

  const path = storedPath(body);

  return path === null ? { kind: "unfinished" } : { kind: "stored", path };
}

/**
 * The one upload path: read the head and the declared size, admit, normalise, send, answer the
 * stored path. A file over its ceiling is refused without its body being read; `usage` is the
 * document's state at the moment the file arrives.
 */
export async function uploadImageFile(
  file: File,
  usage: AdmissionState,
  dependencies: UploadDependencies = {},
): Promise<UploadOutcome> {
  dependencies.onStage?.("reading");

  let head: Uint8Array;

  try {
    head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  } catch {
    // A local file the browser will not hand back has no rule to name; it is the
    // unfinished answer, exactly like a file that never arrived.
    return { kind: "unfinished" };
  }

  const verdict = admitImage({ head, size: file.size }, usage);

  if (verdict.kind === "refused") return { kind: "refused", refusal: verdict.refusal };

  dependencies.onStage?.("normalising");

  const normalised = await normaliseImage(file, verdict.type);

  if (normalised.kind === "failed") return { kind: "unfinished" };

  return requestUpload(normalised.bytes, dependencies);
}
