import { summariseInventory } from "@/server/image-inventory";
import { isInventoryRequestAuthorised, listStoredObjects } from "@/server/image-store";

/**
 * `GET /api/images/inventory` — the operator's view of what the store holds. It answers
 * only when this App was given `BLOB_INVENTORY_TOKEN` and the request presents it as
 * `Authorization: Bearer <token>`; unset, absent and wrong are all the same 404 a missing
 * picture gets, and the answer is the summary, never a pathname or the listing
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 *
 * No `runtime` or `preferredRegion` is exported; the installed Next.js docs mark both
 * deprecated.
 */

/**
 * A 404 indistinguishable from a missing picture's: the read route's 404 is the shape this
 * one must match, and that route is deliberately unchanged (#281), so the two headers are
 * repeated here rather than exported from it.
 */
function notFound(): Response {
  return new Response(null, {
    status: 404,
    headers: {
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: Request): Promise<Response> {
  if (!isInventoryRequestAuthorised(request)) return notFound();

  const summary = summariseInventory(await listStoredObjects(), new Date());

  return Response.json(summary, {
    headers: {
      // Every upload changes the answer, so a cached inventory is a wrong one.
      "Cache-Control": "no-store",
    },
  });
}
