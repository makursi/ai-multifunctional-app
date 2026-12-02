import "server-only";
import { randomUUID } from "node:crypto";

import {
  MAX_IMAGE_BYTES,
  SNIFF_BYTES,
  imageByteLimit,
  sniffImageType,
} from "@/tools/rich-text-editor/core/admission";

import { writeImage } from "./image-store";
import { IMAGE_CONTENT_TYPE, IMAGE_EXTENSION } from "./image-type";

/**
 * The write route's whole decision, in one place outside Next.
 *
 * The editor validates a file before sending it, and this repeats every check
 * because a script with the endpoint's URL never ran the editor: the origin, the
 * magic bytes, and the per-format ceiling. The sniffed type — never the file's
 * name or the browser's declared type — decides the extension and the stored
 * `Content-Type`, which is also what makes the forty-character pathname
 * unguessable: a random identity and an extension that says it is a picture.
 *
 * The byte ceiling is the editor's own (`core/admission.ts`), read from there
 * rather than copied: what crosses the wire is the normalised bytes, so the
 * admitted 5 MB is still the number, and a GIF keeps its 2 MB limit because an
 * animation is the one file that can be enormous without looking it.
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
 * The same-origin path the document stores.
 *
 * The three spellings of a picture — the store's pathname, this path, and the
 * absolute public URL the exporters write — are the Tool's image rules' to keep
 * (issue #272); this is the one conversion the write route has to make, and the
 * read route exists at exactly the path it names.
 */
export function imagePath(pathname: string): string {
  return `/api/images/${pathname}`;
}

/**
 * How much larger than the largest admitted file a multipart request may declare
 * itself to be before it is refused unread.
 *
 * The platform refuses a request body over 4.5 MB before this code runs, but a
 * local server has no such door: a declared length this far over the ceiling is
 * refused before `formData()` buffers it, which is what keeps a 200 MB request
 * from being parsed only to be told it is 200 MB.
 */
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

const MAX_REQUEST_BYTES = MAX_IMAGE_BYTES + MULTIPART_OVERHEAD_BYTES;

function refused(status: 400 | 403 | 413 | 415, error: string): UploadResult {
  return { kind: "refused", status, error };
}

/**
 * Whether a request came from this origin.
 *
 * The `Origin` header is the browser's own statement of which site a request
 * started at, and a write has to carry one: a request without it is not a
 * same-origin `fetch` from this App, so it is refused rather than trusted. The
 * host it is compared with prefers the proxy's `X-Forwarded-Host`, because that
 * is the public host the browser saw, and falls back to the URL the platform
 * built for this request.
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
 * Re-validates a file the editor says it checked, and stores it.
 *
 * The order is the order of the answers the caller can act on: is this a write
 * from this site at all, then is the body plausibly small, then is there a file,
 * then is it an image, then is this particular file within its format's ceiling.
 * A refusal before `formData()` parses buffers nothing; a refusal after it has
 * read only the sixteen bytes a sniff needs, except the admitted file itself.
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

  return { kind: "stored", image: { pathname, path: imagePath(pathname) } };
}
