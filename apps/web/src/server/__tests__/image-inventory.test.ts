import { describe, expect, it } from "vitest";

import {
  INVENTORY_AGE_BUCKETS,
  type InventoryAgeBucket,
  type StoredObject,
  summariseInventory,
} from "@/server/image-inventory";

/**
 * The inventory summary is the whole arithmetic behind the operator route: the
 * seam answers a list of stored objects, and this module turns it into a count,
 * a total size and four age buckets. `now` is a parameter, so every boundary can
 * be put exactly on the edge in a table rather than approximated with a clock.
 */

/** The instant every case measures age against. */
const NOW = new Date("2026-12-02T00:00:00.000Z");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** One stored object that arrived `ageMs` before {@link NOW}. */
function objectAt(ageMs: number, size = 10): StoredObject {
  return {
    pathname: `object-${String(ageMs)}.webp`,
    size,
    uploadedAt: new Date(NOW.getTime() - ageMs),
  };
}

/**
 * The bucket edges, and the side each boundary falls on. The ranges are
 * exclusive — under a day, a day to under a week, a week to under a month, a
 * month or more — so the three exact boundaries are the rows worth pinning.
 */
const BOUNDARY_CASES: readonly [label: string, ageMs: number, bucket: InventoryAgeBucket][] = [
  ["under an hour", HOUR_MS, "day"],
  ["a millisecond under a day", DAY_MS - 1, "day"],
  ["exactly a day", DAY_MS, "week"],
  ["a millisecond under a week", 7 * DAY_MS - 1, "week"],
  ["exactly a week", 7 * DAY_MS, "month"],
  ["a millisecond under a month", 30 * DAY_MS - 1, "month"],
  ["exactly a month", 30 * DAY_MS, "older"],
  ["a year", 365 * DAY_MS, "older"],
];

describe("summariseInventory", () => {
  it.each(BOUNDARY_CASES)("puts an object %s old in the %s bucket", (_label, ageMs, bucket) => {
    const summary = summariseInventory([objectAt(ageMs)], NOW);

    expect(summary.buckets).toEqual(
      INVENTORY_AGE_BUCKETS.map((name) => ({
        bucket: name,
        count: name === bucket ? 1 : 0,
        bytes: name === bucket ? 10 : 0,
      })),
    );
  });

  it("counts every object, totals every byte and sums each bucket's share", () => {
    const summary = summariseInventory(
      [
        objectAt(HOUR_MS, 100),
        objectAt(2 * DAY_MS, 200),
        objectAt(10 * DAY_MS, 300),
        objectAt(31 * DAY_MS, 400),
        objectAt(40 * DAY_MS, 500),
      ],
      NOW,
    );

    expect(summary).toEqual({
      count: 5,
      totalBytes: 1500,
      buckets: [
        { bucket: "day", count: 1, bytes: 100 },
        { bucket: "week", count: 1, bytes: 200 },
        { bucket: "month", count: 1, bytes: 300 },
        { bucket: "older", count: 2, bytes: 900 },
      ],
    });
  });

  it("answers zeroes for a store that holds nothing", () => {
    expect(summariseInventory([], NOW)).toEqual({
      count: 0,
      totalBytes: 0,
      buckets: INVENTORY_AGE_BUCKETS.map((bucket) => ({ bucket, count: 0, bytes: 0 })),
    });
  });

  it("treats a future upload time as the youngest bucket, not a negative age", () => {
    const summary = summariseInventory([objectAt(-DAY_MS, 7)], NOW);

    expect(summary.buckets).toEqual([
      { bucket: "day", count: 1, bytes: 7 },
      { bucket: "week", count: 0, bytes: 0 },
      { bucket: "month", count: 0, bytes: 0 },
      { bucket: "older", count: 0, bytes: 0 },
    ]);
  });
});
