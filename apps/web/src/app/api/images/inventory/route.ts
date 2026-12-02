import { summariseInventory } from "@/server/image-inventory";
import { isInventoryRequestAuthorised, listStoredObjects } from "@/server/image-store";

/**
 * `GET /api/images/inventory` — the operator's view of what the store holds.
 *
 * It answers only when this App was given `BLOB_INVENTORY_TOKEN` and the request
 * presents it as `Authorization: Bearer <token>`. Unset, absent and wrong are
 * all the same 404 a missing picture gets — the same status, the same empty body
 * and the same two hardening headers — so a deployment that never set the token
 * has no listing route to find, and a stranger cannot tell one exists. The
 * comparison itself is the server layer's (`image-store.ts`); this file holds no
 * environment read and no storage call.
 *
 * The answer is the summary, not the listing: a count, the total bytes and four
 * age buckets, and never a pathname. Nothing links here and the sitemap does not
 * name it — the token is the whole discovery mechanism. Nothing deletes either:
 * an object may still be the picture of a draft in some visitor's browser, so
 * the decision and its consequence belong to the operator, in the Tool's
 * `rules.md`.
 *
 * No `runtime` or `preferredRegion` is exported; the installed Next.js docs mark
 * both deprecated.
 */

/**
 * A 404 indistinguishable from a missing picture's.
 *
 * The read route's 404 is the shape this one must match, and that route is
 * deliberately unchanged (#281), so the two headers are repeated here rather
 * than exported from it. The body is empty in both answers.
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
