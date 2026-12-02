import "server-only";

/**
 * What the store holds, summarised: the inventory the operator route answers.
 *
 * The seam's listing (`image-store.ts`) answers one object at a time — a
 * pathname, a size and an upload time, never an SDK object. This module turns
 * that list into the three facts an operator can act on: how many objects, how
 * many bytes, and how they are distributed over four age buckets. It is pure on
 * purpose: the arithmetic is table-tested with no bucket, credential or clock,
 * and the route supplies the only impure input, `now`.
 *
 * Nothing here deletes. A picture may be the picture of a draft in some
 * visitor's browser, and the server cannot know which; the decision to remove an
 * object is the operator's, and the consequence is written in the Tool's
 * `rules.md` (#270's Decision 20, #281).
 */

/** One stored object, as far as the store can see it. */
export interface StoredObject {
  /**
   * The store's name for the bytes. The document's path is built from it, and
   * the real store's page cursor is not part of this answer.
   */
  readonly pathname: string;
  /** The byte size the store recorded. */
  readonly size: number;
  /** When the store says the object arrived. */
  readonly uploadedAt: Date;
}

/**
 * The four age buckets, youngest first. They are exclusive ranges: `day` is
 * under 24 hours, `week` is 24 hours to under 7 days, `month` is 7 days to under
 * 30, and `older` is 30 days or more. The boundaries are documented here once;
 * the summary and its table test read the same list.
 */
export const INVENTORY_AGE_BUCKETS = ["day", "week", "month", "older"] as const;

export type InventoryAgeBucket = (typeof INVENTORY_AGE_BUCKETS)[number];

/** One age bucket's share of the inventory. */
export interface InventoryBucket {
  readonly bucket: InventoryAgeBucket;
  readonly count: number;
  readonly bytes: number;
}

/** The route's answer: how many objects, how big, and how old. */
export interface InventorySummary {
  readonly count: number;
  readonly totalBytes: number;
  readonly buckets: readonly InventoryBucket[];
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;

/**
 * The bucket an object falls in.
 *
 * A timestamp the store says is in the future — clock skew between the writing
 * machine and the reading one — is clamped to age zero rather than producing a
 * negative duration that matches no range: it is the youngest object there can
 * be, not a missing answer.
 */
function bucketOf(uploadedAt: Date, now: Date): InventoryAgeBucket {
  const age = Math.max(0, now.getTime() - uploadedAt.getTime());

  if (age < DAY_MS) return "day";
  if (age < WEEK_MS) return "week";
  if (age < MONTH_MS) return "month";
  return "older";
}

/**
 * Counts and sizes the listing, and sorts it into the age buckets.
 *
 * `now` is a parameter rather than a read of the clock so a table test can put
 * an object exactly on a boundary; the route passes its own `new Date()` once,
 * so every object in one answer is measured against the same instant.
 */
export function summariseInventory(objects: readonly StoredObject[], now: Date): InventorySummary {
  const counts: Record<InventoryAgeBucket, number> = { day: 0, week: 0, month: 0, older: 0 };
  const bytes: Record<InventoryAgeBucket, number> = { day: 0, week: 0, month: 0, older: 0 };

  let totalBytes = 0;

  for (const object of objects) {
    const bucket = bucketOf(object.uploadedAt, now);

    counts[bucket] += 1;
    bytes[bucket] += object.size;
    totalBytes += object.size;
  }

  return {
    count: objects.length,
    totalBytes,
    buckets: INVENTORY_AGE_BUCKETS.map((bucket) => ({
      bucket,
      count: counts[bucket],
      bytes: bytes[bucket],
    })),
  };
}
