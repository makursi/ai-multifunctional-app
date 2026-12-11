import { acceptImageUpload } from "@/server/image-upload";

/**
 * `POST /api/images` — the write route: the server layer decides and stores, and this file
 * turns that answer into a response. The status codes are the refusal vocabulary the client
 * maps to sentences (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 *
 * No `runtime` or `preferredRegion` is exported: the installed Next.js docs mark both
 * deprecated, and the default Node.js runtime is what `@vercel/blob` and `node:crypto` need.
 */
export async function POST(request: Request): Promise<Response> {
  const result = await acceptImageUpload(request);

  if (result.kind === "refused") {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json(result.image);
}
