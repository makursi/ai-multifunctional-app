import { describe, expect, it } from "vitest";

import {
  TABLE_DEFAULT_SIZE,
  TABLE_MENU_LABEL,
  TABLE_OPERATIONS,
} from "@/tools/rich-text-editor/core/table";

/**
 * The table's rules, held where a table does not need a browser.
 *
 * What a unit test can own is the data behind the table's surfaces: the one size an
 * insert uses and the words each contextual action carries. Whether an action
 * really adds a row is the gate's question, because only ProseMirror can answer it.
 * The 10 × 10 grid's extent and its cell names left this file with the picker
 * (#250); the size it offered is recorded as a degradation in `rules.md` instead.
 */
describe("the table's rules", () => {
  it("defaults to the 3 × 3 the slash menu inserts", () => {
    expect(TABLE_DEFAULT_SIZE).toEqual({ columns: 3, rows: 3 });
  });
});

/**
 * The transient surface's words.
 *
 * They live in this layer for the reason every sentence in the Tool does: they are
 * in no pre-rendered HTML (the menu exists only while open), so holding them here
 * is what lets the punctuation rule be read without a browser
 * (`apps/web/docs/design/copy.md`).
 */
describe("the table's copy", () => {
  const sentences = [TABLE_MENU_LABEL];

  it("names the contextual menu", () => {
    expect(TABLE_MENU_LABEL).toBe("表格操作");
  });

  it("carries no em dash, en dash or Chinese dash", () => {
    for (const sentence of sentences) {
      expect(sentence).not.toMatch(/[—–]/);
      expect(sentence).not.toContain("——");
    }
  });
});

/**
 * The contextual menu's seven actions.
 *
 * The labels are spelled out and the order is asserted because both are the
 * ticket's contract: seven rows, in the order a writer reads them (rows above and
 * below, columns left and right, then the three deletions). The ids are what the
 * executor map is keyed by, so a missing one is a `tsc` error in that map rather
 * than a menu row that does nothing.
 */
describe("the table menu", () => {
  it("lists exactly the seven actions, in the order the menu draws them", () => {
    expect(TABLE_OPERATIONS.map((operation) => operation.label)).toEqual([
      "上方插入行",
      "下方插入行",
      "左侧插入列",
      "右侧插入列",
      "删除行",
      "删除列",
      "删除表格",
    ]);
  });

  it("names each action once", () => {
    const ids = TABLE_OPERATIONS.map((operation) => operation.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(7);
  });

  it("keeps the labels free of the banned punctuation", () => {
    for (const operation of TABLE_OPERATIONS) {
      expect(operation.label, operation.id).not.toMatch(/[—–]/);
      expect(operation.label, operation.id).not.toContain("——");
    }
  });
});
