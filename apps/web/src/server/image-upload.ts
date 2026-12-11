import "server-only";
import { randomUUID } from "node:crypto";

import {
  MAX_IMAGE_BYTES,
  SNIFF_BYTES,
  imageByteLimit,
  sniffImageType,
} from "@/tools/rich-text-editor/core/admission";
import { imageDocumentPath } from "@/tools/rich-text-editor/core/image";

import { writeImage } from "./image-store";
import { IMAGE_CONTENT_TYPE, IMAGE_EXTENSION } from "./image-type";

/**
 * The write route's whole decision, in one place outside Next: it repeats every check the
 * editor ran, because a script with the endpoint's URL never ran the editor, and the
 * sniffed type (never the file's name or the browser's declared type) decides the
 * extension and the stored `Content-Type`
 * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */

/** The response body a successful upload answers with. */
export interface StoredUpload {
  readonly pathname: string;
  readonly path: string;
}

/** The write route's answer: a stored picture, or the status that refused it. */
export type UploadResult =
  | { readonly kind: "stored"; readonly image: StoredUpload }
  | { readonly kind: "refused"; readonly status: 400 | 403 | 413 | 415; readonly error: string };

/**
 * How much larger than the largest admitted file a multipart request may declare itself to
 * be before it is refused unread. The platform refuses a body over 4.5 MB before this code
 * runs, but a local server has no such door, so a declared length this far over the
 * ceiling is refused before `formData()` buffers it
 * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

const MAX_REQUEST_BYTES = MAX_IMAGE_BYTES + MULTIPART_OVERHEAD_BYTES;

function refused(status: 400 | 403 | 413 | 415, error: string): UploadResult {
  return { kind: "refused", status, error };
}

/**
 * Whether a request came from this origin. The `Origin` header is the browser's own
 * statement of which site a request started at, so a request without one is refused rather
 * than trusted; the host it is compared with prefers the proxy's `X-Forwarded-Host`,
 * because that is the public host the browser saw
 * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return false;

  let originHost: string;

  try {
    originHost = new URL(origin).host;
  } catch {
    // `Origin: null` is a sandboxed document or a `file:` page; it has no host
    // and is nobody's same origin.
    return false;
  }

  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwarded !== undefined && forwarded !== "" ? forwarded : undefined;
  const declared = host ?? request.headers.get("host") ?? undefined;

  return originHost === (declared ?? new URL(request.url).host);
}

/**
 * Re-validates a file the editor says it checked, and stores it. The order is the order of
 * the answers the caller can act on: is this a write from this site, is the body plausibly
 * small, is there a file, is it an image, is it within its format's ceiling — and a refusal
 * after `formData()` has read only the sixteen bytes a sniff needs
 * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */
export async function acceptImageUpload(request: Request): Promise<UploadResult> {
  if (!isSameOrigin(request)) {
    return refused(403, "this endpoint only accepts uploads from this origin");
  }

  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
    return refused(413, "the request body is larger than this endpoint accepts");
  }

  let form: FormData;

  try {
    form = await request.formData();
  } catch {
    // A body that is not multipart, or a malformed one, has no part to find.
    return refused(400, "the request body is not a multipart form");
  }

  const part = form.get("file");

  if (!(part instanceof Blob)) {
    return refused(400, "the multipart form has no file part named `file`");
  }

  if (part.size > MAX_IMAGE_BYTES) {
    return refused(413, "the file is larger than this endpoint accepts");
  }

  const head = new Uint8Array(await part.slice(0, SNIFF_BYTES).arrayBuffer());
  const type = sniffImageType(head);

  if (type === null) {
    return refused(415, "the file is not a JPEG, PNG, WebP or GIF");
  }

  if (part.size > imageByteLimit(type)) {
    return refused(413, `a ${type.toUpperCase()} may not be larger than its per-format ceiling`);
  }

  const bytes = new Uint8Array(await part.arrayBuffer());
  const pathname = `${randomUUID()}.${IMAGE_EXTENSION[type]}`;

  await writeImage(pathname, bytes, IMAGE_CONTENT_TYPE[type]);

  /*
   * The document's spelling comes from the Tool's image rules, not from a second
   * copy here: `core/image.ts` owns the three spellings, and the read route exists
   * at exactly the path it names.
   */
  return { kind: "stored", image: { pathname, path: imageDocumentPath(pathname) } };
}
