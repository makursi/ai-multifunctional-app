import { SNIFF_BYTES, admitImage, type AdmissionState, type ImageRefusal } from "../core/admission";
import { IMAGE_ROUTE } from "../core/image";
import type { UploadStage } from "../core/upload-block";
import { normaliseImage } from "./normalise-image";

/**
 * The browser half of an upload: read, admit, normalise, POST, answer the path
 * (#274).
 *
 * One function is the whole path, and it exists so the document can keep a picture
 * that will actually exist: the file's sixteen-byte head and declared size are read
 * first, `core/admission.ts` keeps or refuses the file without reading it, the
 * admitted bytes are normalised (`editor/normalise-image.ts`) and only then does a
 * same-origin multipart request leave. The route is #271's, and its answer is the
 * same-origin path the document stores — the client does not spell that path a
 * second time, so the three spellings stay issue #272's to own.
 *
 * The request is same-origin by construction: a relative URL cannot name another
 * host, the `Origin` header a same-origin `fetch` sends is what the route checks,
 * and the browser writes the multipart boundary. Nothing here reads the
 * environment, the store or any sentence: the refusal is one of admission's four
 * rule ids, and the block that paints it reads `core/copy.ts` (#273, #275).
 *
 * Every expected answer is a discriminated result rather than an exception. A
 * network failure, an aborted request, a 5xx, an answer without a path, and a
 * decode the browser could not finish all mean the same thing to the visitor: the
 * upload did not finish, and the block offers the file again. A refusal is only a
 * rule the file broke, because telling the visitor to shrink or convert a picture
 * that was never the problem is worse than saying nothing.
 */

/**
 * The statuses whose refusal is one of admission's three rules.
 *
 * 413 is a file over its format's ceiling and 415 is not one of the four formats,
 * and both already have a sentence in `core/copy.ts`. 400 (no file part) and 403
 * (a foreign `Origin`) are not rules the visitor's file broke and have no sentence
 * of their own; they fall through to the unfinished answer rather than borrowing
 * another rule's words, which would send the visitor to fix a file that is fine.
 */
const REFUSAL_BY_STATUS: Readonly<Partial<Record<number, ImageRefusal>>> = {
  413: "size",
  415: "type",
};

/**
 * What an upload answers.
 *
 * `stored` carries the same-origin path the route returned, which is what the
 * document's `src` becomes. `refused` names the admission rule the file broke, and
 * the sentence for it lives in the copy layer. `unfinished` is everything else:
 * the visitor's only next step is the same as a block restored after a reload,
 * choosing the file again.
 */
export type UploadOutcome =
  | { readonly kind: "stored"; readonly path: string }
  | { readonly kind: "refused"; readonly refusal: ImageRefusal }
  | { readonly kind: "unfinished" };

/** What the pipeline needs that a caller or a test may replace. */
export interface UploadDependencies {
  /**
   * The `fetch` the request goes through.
   *
   * The page leaves it out and gets the browser's own; the unit test hands in a
   * function that answers without a socket, which is what keeps this module
   * testable while the route and its store are #271's.
   */
  readonly fetch?: typeof fetch;
  /**
   * The caller's abort controller.
   *
   * Cancel lives in the block's live state (#273) and reaches the request through
   * this signal; an aborted request is caught below and answers `unfinished`, the
   * same terminal state a dropped connection leaves.
   */
  readonly signal?: AbortSignal;
  /**
   * The stage the upload is entering, for the block that reports it (#273, #275).
   *
   * The pipeline knows when it moves from reading the file to normalising it and
   * from normalising to sending, and those are exactly the three words the block
   * paints (`core/copy.ts`'s `UPLOAD_STAGE_TEXT`, keyed by `core/upload-block.ts`'s
   * `UPLOAD_STAGES`). The callback is the seam: this module names the stage it is
   * in and the page decides where that is written, so the pipeline does not import
   * React and the block does not know what an upload is. Each phase reports its own
   * stage — `uploadImageFile` reads and normalises, `requestUpload` sends — so a
   * direct `requestUpload` caller still gets the sending word.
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
 * Send already-normalised bytes to the write route and map its answer.
 *
 * This is the part a test can hold without a browser: the multipart shape, the
 * relative URL, and every status the route can answer. It takes bytes rather than a
 * `File` because by this point the bytes are the encoder's
 * (`editor/normalise-image.ts`), not the file the visitor chose.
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
 * The one upload path: read sixteen bytes and the declared size, admit, normalise,
 * send, answer the stored path.
 *
 * The head is read through `slice` and the size comes from the file's metadata, so
 * a file over its ceiling is refused without its body being read — the same order
 * the insert path uses (#216), and the reason a 200 MB file costs sixteen bytes
 * rather than a shot at the store. `usage` is the document's state at the moment
 * the file arrives; the caller owns which images and reservations it counts
 * (#275), because only the editor knows the document.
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
