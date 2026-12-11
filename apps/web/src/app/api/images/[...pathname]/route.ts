import { readImage } from "@/server/image-store";

/**
 * `GET /api/images/[...pathname]` — the read route: one same-origin GET that streams the
 * stored object rather than buffering it, with the two hardening headers user-uploaded
 * content needs, a year of caching, and the same 404 for a missing object and a stored type
 * that is not an image (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 *
 * No `runtime` or `preferredRegion` is exported; the installed Next.js docs mark both
 * deprecated.
 */

/** The headers both answers carry: this origin serving user-uploaded content. */
const HARDENING_HEADERS = {
  "Content-Security-Policy": "default-src 'none'",
  "X-Content-Type-Options": "nosniff",
} as const;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ pathname: string[] }> },
): Promise<Response> {
  const { pathname } = await params;
  const image = await readImage(pathname.join("/"));

  if (image === null) {
    return new Response(null, { headers: HARDENING_HEADERS, status: 404 });
  }

  return new Response(image.body, {
    headers: {
      ...HARDENING_HEADERS,
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
