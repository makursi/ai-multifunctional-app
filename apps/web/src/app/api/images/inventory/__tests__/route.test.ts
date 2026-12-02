import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as readImageRoute } from "@/app/api/images/[...pathname]/route";
import { GET } from "@/app/api/images/inventory/route";
import { POST } from "@/app/api/images/route";
import { listStoredObjects } from "@/server/image-store";

import {
  ORIGIN,
  PNG_BYTES,
  pngForm,
  readUploadAnswer,
  uploadRequest,
} from "../../__tests__/fixtures";

/**
 * `GET /api/images/inventory` is the operator's view of the store, and it is the
 * one route in the App that answers to a token. Unset means off: the same 404 a
 * missing picture gets, down to the headers, so a deployment that never set
 * `BLOB_INVENTORY_TOKEN` inherits nothing it did not ask for and a stranger
 * cannot tell the route exists. Set means the bearer token is compared in
 * constant time, and the answer is the pure summary — never the listing.
 */

const INVENTORY_URL = `${ORIGIN}/api/images/inventory`;

/** The token these tests configure; long enough to look like a real secret. */
const TOKEN = "8b3f0c9d2e7a4156b8d0c2e4f60718293a4b5c6d7e8f9012";

/** A request to the inventory route, carrying `authorization` when given. */
function inventoryRequest(authorization?: string): Request {
  return new Request(INVENTORY_URL, {
    headers: authorization === undefined ? undefined : { authorization },
  });
}

/** What the summary answers, narrowed from `Response.json()`'s unknown shape. */
interface InventoryAnswer {
  readonly count: number;
  readonly totalBytes: number;
  readonly buckets: readonly {
    readonly bucket: string;
    readonly count: number;
    readonly bytes: number;
  }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function readInventoryAnswer(response: Response): Promise<InventoryAnswer> {
  const value: unknown = await response.json();

  if (
    !isRecord(value) ||
    typeof value.count !== "number" ||
    typeof value.totalBytes !== "number" ||
    !Array.isArray(value.buckets)
  ) {
    throw new Error("the inventory route did not answer a count, a total size and buckets");
  }

  const buckets: InventoryAnswer["buckets"][number][] = [];
  const entries: readonly unknown[] = value.buckets;

  for (const entry of entries) {
    if (
      !isRecord(entry) ||
      typeof entry.bucket !== "string" ||
      typeof entry.count !== "number" ||
      typeof entry.bytes !== "number"
    ) {
      throw new Error("the inventory route answered a bucket without a name, a count and bytes");
    }

    buckets.push({ bucket: entry.bucket, count: entry.count, bytes: entry.bytes });
  }

  return { count: value.count, totalBytes: value.totalBytes, buckets };
}

/** The two hardening headers, and the status, of a read-route 404. */
function hardening(response: Response) {
  return {
    policy: response.headers.get("content-security-policy"),
    nosniff: response.headers.get("x-content-type-options"),
  };
}

beforeEach(() => {
  // Empty is the same as unset: the route must answer nothing until a real
  // token is configured. A developer's own shell value cannot leak in.
  vi.stubEnv("BLOB_INVENTORY_TOKEN", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/images/inventory — authorisation", () => {
  it("answers the same 404 a missing picture gets when no token is configured", async () => {
    const response = await GET(inventoryRequest(`Bearer ${TOKEN}`));

    const absent = "00000000-0000-4000-8000-000000000000.png";
    const missingPicture = await readImageRoute(new Request(`${ORIGIN}/api/images/${absent}`), {
      params: Promise.resolve({ pathname: [absent] }),
    });

    expect(response.status).toBe(missingPicture.status);
    expect(await response.text()).toBe(await missingPicture.text());
    expect(hardening(response)).toEqual(hardening(missingPicture));
  });

  it("answers 404 when the configured token is not presented", async () => {
    vi.stubEnv("BLOB_INVENTORY_TOKEN", TOKEN);

    for (const authorization of [
      undefined,
      TOKEN,
      `Basic ${TOKEN}`,
      "Bearer",
      "Bearer ",
      `Bearer ${TOKEN} extra`,
    ]) {
      const response = await GET(inventoryRequest(authorization));

      expect(response.status, `authorization: ${String(authorization)}`).toBe(404);
    }
  });

  it("answers 404 for a wrong token of any length", async () => {
    vi.stubEnv("BLOB_INVENTORY_TOKEN", TOKEN);

    // The comparison must not throw on a shorter or longer value: `timingSafeEqual`
    // does, which is why the tokens are hashed to one length before it runs.
    for (const presented of [`${TOKEN.slice(0, -1)}0`, "short", `${TOKEN}${TOKEN}`]) {
      const response = await GET(inventoryRequest(`Bearer ${presented}`));

      expect(response.status, `presented ${presented.length} characters`).toBe(404);
    }
  });

  it("answers the summary for the right token, bearer scheme case-insensitively", async () => {
    vi.stubEnv("BLOB_INVENTORY_TOKEN", TOKEN);

    const response = await GET(inventoryRequest(`bearer ${TOKEN}`));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const answer = await readInventoryAnswer(response);

    expect(answer.buckets).toHaveLength(4);
    expect(answer.buckets.map((bucket) => bucket.bucket)).toEqual([
      "day",
      "week",
      "month",
      "older",
    ]);
    expect(answer.buckets.reduce((sum, bucket) => sum + bucket.count, 0)).toBe(answer.count);
    expect(answer.buckets.reduce((sum, bucket) => sum + bucket.bytes, 0)).toBe(answer.totalBytes);
  });
});

describe("GET /api/images/inventory — the listing behind the summary", () => {
  it("lists an uploaded picture as minimal data: pathname, size and uploaded time", async () => {
    const upload = await POST(uploadRequest(pngForm()));
    const { pathname } = await readUploadAnswer(upload);

    const stored = (await listStoredObjects()).find((object) => object.pathname === pathname);

    expect(stored).toBeDefined();
    if (stored === undefined) throw new Error("the seam did not list the uploaded picture");

    expect(Object.keys(stored)).toHaveLength(3);
    expect(Object.keys(stored)).toEqual(expect.arrayContaining(["pathname", "size", "uploadedAt"]));
    expect(stored.size).toBe(PNG_BYTES.length);
    expect(stored.uploadedAt).toBeInstanceOf(Date);
    expect(Math.abs(stored.uploadedAt.getTime() - Date.now())).toBeLessThan(60_000);
  });

  it("counts a fresh upload in the summary the right token sees", async () => {
    vi.stubEnv("BLOB_INVENTORY_TOKEN", TOKEN);

    const upload = await POST(uploadRequest(pngForm()));
    await readUploadAnswer(upload);

    const response = await GET(inventoryRequest(`Bearer ${TOKEN}`));
    const answer = await readInventoryAnswer(response);

    expect(answer.count).toBeGreaterThanOrEqual(1);
    expect(answer.totalBytes).toBeGreaterThanOrEqual(PNG_BYTES.length);
    expect(answer.buckets[0]?.count).toBeGreaterThanOrEqual(1);
  });
});
