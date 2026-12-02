import { acceptImageUpload } from "@/server/image-upload";

/**
 * `POST /api/images` — the write route.
 *
 * It holds no environment read and no storage call: the server layer decides,
 * stores and answers a pathname plus the same-origin path, and this file turns
 * that answer into a response. The status codes are the refusal vocabulary the
 * client maps to sentences: 403 a foreign origin, 400 no file part, 415 not an
 * image, 413 too large.
 *
 * No `runtime` or `preferredRegion` is exported: the installed Next.js docs mark
 * both deprecated, and the default Node.js runtime is what `@vercel/blob` and
 * `node:crypto` need.
 */
export async function POST(request: Request): Promise<Response> {
  const result = await acceptImageUpload(request);

  if (result.kind === "refused") {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json(result.image);
}
