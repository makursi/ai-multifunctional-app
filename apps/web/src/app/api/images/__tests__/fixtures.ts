/**
 * The two image route tests share these fixtures: one real one-pixel PNG, and
 * the constructed requests the handlers are called with. They are requests a
 * browser could send — multipart with one part named `file`, and the
 * same-origin `Origin` a `fetch` sends on a cross-origin-eligible method — so
 * the tests exercise the validation the visitor's upload meets, not a shape
 * chosen to pass it.
 */

/** The origin the constructed requests come from and go to. */
export const ORIGIN = "http://localhost:3000";

/** The upload endpoint's own URL. */
export const UPLOAD_URL = `${ORIGIN}/api/images`;

/** A 1 × 1 PNG; the route reads only its signature and stores the bytes as they are. */
export const PNG_BYTES = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  ),
  (character) => character.charCodeAt(0),
);

/** A multipart body carrying {@link PNG_BYTES} as the part named `file`. */
export function pngForm(): FormData {
  const form = new FormData();
  form.set("file", new File([PNG_BYTES], "pixel.png", { type: "image/png" }));

  return form;
}

/** A POST to the upload endpoint from `origin`, with `form` as its body. */
export function uploadRequest(form: FormData, origin = ORIGIN): Request {
  return new Request(UPLOAD_URL, {
    method: "POST",
    headers: { origin },
    body: form,
  });
}

/** A GET of a picture's same-origin path. */
export function readRequest(path: string): Request {
  return new Request(`${ORIGIN}${path}`);
}

/** What a successful upload answers with. */
export interface UploadAnswer {
  readonly pathname: string;
  readonly path: string;
}

/** The upload answer, narrowed from `Response.json()`'s unknown shape. */
export async function readUploadAnswer(response: Response): Promise<UploadAnswer> {
  const value: unknown = await response.json();

  if (
    typeof value !== "object" ||
    value === null ||
    !("pathname" in value) ||
    typeof value.pathname !== "string" ||
    !("path" in value) ||
    typeof value.path !== "string"
  ) {
    throw new Error("the upload route did not answer a pathname and a path");
  }

  return { pathname: value.pathname, path: value.path };
}
