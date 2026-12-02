import { readImage } from "@/server/image-store";

/**
 * `GET /api/images/[...pathname]` — the read route.
 *
 * One same-origin GET that streams the stored object rather than buffering it.
 * The response is user-uploaded content served from this origin, so besides the
 * picture it carries the two headers the store itself sets — `nosniff`, and a
 * policy that lets the response load nothing — plus a year of caching, which is
 * safe because a pathname is randomly suffixed and never rewritten.
 *
 * A pathname that names no stored image, or names one whose stored type is not
 * an image, is the same 404: the route never says whether an object exists.
 *
 * No `runtime` or `preferredRegion` is exported; the installed Next.js docs mark
 * both deprecated.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ pathname: string[] }> },
): Promise<Response> {
  const { pathname } = await params;
  const image = await readImage(pathname.join("/"));

  if (image === null) {
    return new Response(null, { status: 404 });
  }

  return new Response(image.body, {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
