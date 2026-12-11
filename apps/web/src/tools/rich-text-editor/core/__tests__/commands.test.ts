import { describe, expect, it } from "vitest";

import {
  COMMANDS,
  commandById,
  commandsInGroup,
  conversionCommands,
  filterCommands,
  headingCommand,
  headingLevelOf,
  slashCommands,
  type CommandGroup,
} from "@/tools/rich-text-editor/core/commands";

/**
 * The command table: the single list the surfaces render from. These tests hold the table's own contract —
 * ids, labels, keywords, order and filters — while whether a command works is the browser gate's question.
 */
describe("the command table", () => {
  it("names every command exactly once", () => {
    const ids = COMMANDS.map((command) => command.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every command a label and at least one non-empty keyword", () => {
    for (const command of COMMANDS) {
      expect(command.label.trim(), command.id).not.toBe("");
      expect(command.keywords.length, command.id).toBeGreaterThan(0);

      for (const keyword of command.keywords) {
        expect(keyword.trim(), command.id).not.toBe("");
      }
    }
  });

  it("keeps every group's commands in the table's order", () => {
    const groups: readonly CommandGroup[] = ["history", "block", "mark", "list", "align", "insert"];
    let previous = -1;

    for (const group of groups) {
      for (const command of commandsInGroup(group)) {
        const index = COMMANDS.indexOf(command);
        expect(index, command.id).toBeGreaterThan(previous);
        previous = index;
      }
    }
  });

  it("matches a keyword and returns the table's order", () => {
    expect(filterCommands("标题").map((command) => command.id)).toEqual([
      "heading-1",
      "heading-2",
      "heading-3",
      "heading-4",
      "heading-5",
      "heading-6",
    ]);
    expect(filterCommands("列表").map((command) => command.id)).toEqual([
      "bullet-list",
      "ordered-list",
      "task-list",
    ]);
    expect(filterCommands("bold").map((command) => command.id)).toEqual(["bold"]);
    expect(filterCommands("H1").map((command) => command.id)).toEqual(["heading-1"]);
  });

  it("returns the whole table for an empty query and nothing for a miss", () => {
    expect(filterCommands("")).toEqual(COMMANDS);
    expect(filterCommands("   ")).toEqual(COMMANDS);
    expect(filterCommands("没有这个命令")).toEqual([]);
  });

  it("names the block every command applies", () => {
    for (const command of COMMANDS) {
      expect(command.block.trim(), command.id).not.toBe("");
    }
  });

  it("looks a command up by the id the executor map is keyed by", () => {
    expect(commandById("heading-2").label).toBe("标题 2");
    expect(commandById("link").block).toBe("link");
  });

  it("appends the image and the table to the insert group, after the link", () => {
    const insert = commandsInGroup("insert").map((command) => command.id);

    expect(insert).toEqual([
      "blockquote",
      "code-block",
      "horizontal-rule",
      "link",
      "image",
      "table",
    ]);
    expect(commandById("image").label).toBe("图片");
    expect(commandById("image").block).toBe("image");
    expect(commandById("table").label).toBe("表格");
    expect(commandById("table").block).toBe("table");
  });
});

describe("the slash menu's commands", () => {
  /**
   * What the slash menu offers on an empty query: the rows that produce a block, in the table's order, with
   * 图片 and 表格 last because both are interface-shaped.
   */
  it("offers the block commands and nothing that needs a selection or the document", () => {
    expect(slashCommands("").map((command) => command.id)).toEqual([
      "paragraph",
      "heading-1",
      "heading-2",
      "heading-3",
      "heading-4",
      "heading-5",
      "heading-6",
      "bullet-list",
      "ordered-list",
      "task-list",
      "blockquote",
      "code-block",
      "horizontal-rule",
      "image",
      "table",
    ]);
  });

  it("reaches 表格 by its Chinese word and by its English one", () => {
    expect(slashCommands("表格").map((command) => command.id)).toEqual(["table"]);
    expect(slashCommands("table").map((command) => command.id)).toEqual(["table"]);
  });

  /**
   * The two labelled groups: 转换为 then 插入, drawn from `convertsBlock`. The rule is only correct while the
   * twelve conversion rows stay contiguous, which is what this pins.
   */
  it("puts every conversion row before every insert row, so each heading is drawn once", () => {
    const groups = slashCommands("").map((command) =>
      command.convertsBlock ? "convert" : "insert",
    );

    expect(groups).toEqual([
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "convert",
      "insert",
      "insert",
      "insert",
    ]);
  });

  it("filters by the same keywords as the pinned toolbar", () => {
    expect(slashCommands("引用").map((command) => command.id)).toEqual(["blockquote"]);
    expect(slashCommands("H2").map((command) => command.id)).toEqual(["heading-2"]);
    expect(slashCommands("列表").map((command) => command.id)).toEqual([
      "bullet-list",
      "ordered-list",
      "task-list",
    ]);
    expect(slashCommands("图片").map((command) => command.id)).toEqual(["image"]);
  });

  it("cannot reach a mark, a link, an alignment or a whole-document command", () => {
    for (const query of ["加粗", "链接", "撤销", "对齐", "居中", ""]) {
      const ids = slashCommands(query).map((command) => command.id);

      for (const excluded of [
        "bold",
        "italic",
        "highlight",
        "link",
        "undo",
        "redo",
        "align-left",
        "align-center",
        "align-right",
      ]) {
        expect(ids, `${query} reached ${excluded}`).not.toContain(excluded);
      }
    }
  });

  it("keeps the table's order and returns nothing for a miss", () => {
    const ids = slashCommands("标题").map((command) => command.id);
    expect(ids).toEqual([
      "heading-1",
      "heading-2",
      "heading-3",
      "heading-4",
      "heading-5",
      "heading-6",
    ]);

    // The menu keeps the table's order, which is what makes a filtered list read
    // the same way as the whole one.
    const tableOrder = COMMANDS.map((command) => command.id);
    let previous = -1;

    for (const id of slashCommands("").map((command) => command.id)) {
      const index = tableOrder.indexOf(id);
      expect(index, id).toBeGreaterThan(previous);
      previous = index;
    }

    expect(slashCommands("没有这个命令")).toEqual([]);
  });
});

/**
 * The image row: an insert action whose `block` puts it in the slash menu; its executor is interface-shaped,
 * so the contract is the label, group, keywords and construct.
 */
describe("the image command", () => {
  it("is the insert group's 图片, and produces an image block", () => {
    expect(commandById("image")).toMatchObject({
      block: "image",
      group: "insert",
      label: "图片",
    });
  });

  it("is reachable by the Chinese word and the English one", () => {
    expect(filterCommands("图片").map((command) => command.id)).toEqual(["image"]);
    expect(filterCommands("image").map((command) => command.id)).toEqual(["image"]);
    expect(filterCommands("照片").map((command) => command.id)).toEqual(["image"]);
  });

  it("sits between the link and the table in the insert group", () => {
    const insert = commandsInGroup("insert").map((command) => command.id);

    expect(insert.indexOf("link")).toBeLessThan(insert.indexOf("image"));
    expect(insert.indexOf("image")).toBeLessThan(insert.indexOf("table"));
  });

  it("is in the slash menu second to last, without dragging the link in with it", () => {
    const ids = slashCommands("").map((command) => command.id);

    expect(ids.at(-1)).toBe("table");
    expect(ids.at(-2)).toBe("image");
    expect(ids).not.toContain("link");
  });
});

/**
 * The sixth inline mark: 高亮 belongs to the mark group and carries no colour, only the name of the construct it
 * applies.
 */
describe("the highlight command", () => {
  it("is the mark group's sixth row, after 行内代码", () => {
    expect(commandsInGroup("mark").map((command) => command.id)).toEqual([
      "bold",
      "italic",
      "underline",
      "strike",
      "code",
      "highlight",
    ]);
    expect(commandById("highlight")).toMatchObject({
      block: "highlight",
      group: "mark",
      label: "高亮",
    });
  });

  it("is reachable by its Chinese word and its English one", () => {
    expect(filterCommands("高亮").map((command) => command.id)).toEqual(["highlight"]);
    expect(filterCommands("highlight").map((command) => command.id)).toEqual(["highlight"]);
  });
});

/**
 * Alignment: a group of three rows whose `block` is outside `SLASH_BLOCKS`, which keeps it out of the slash
 * menu and the conversion list without either one naming it.
 */
describe("the alignment commands", () => {
  it("is its own group of three, in the order 左 / 居中 / 右", () => {
    expect(commandsInGroup("align").map((command) => command.id)).toEqual([
      "align-left",
      "align-center",
      "align-right",
    ]);
    expect(commandsInGroup("align").map((command) => command.label)).toEqual(["左", "居中", "右"]);
  });

  it("names a construct the slash menu cannot produce, by row or by block", () => {
    const offered = slashCommands("");

    for (const command of commandsInGroup("align")) {
      expect(offered, command.id).not.toContain(command);
      expect(
        offered.map((one) => one.block),
        `${command.id}'s block leaked into the slash menu`,
      ).not.toContain(command.block);
    }
  });

  it("is reachable by its Chinese word and its English one", () => {
    expect(filterCommands("对齐").map((command) => command.id)).toEqual([
      "align-left",
      "align-center",
      "align-right",
    ]);
    expect(filterCommands("align").map((command) => command.id)).toEqual([
      "align-left",
      "align-center",
      "align-right",
    ]);
  });
});

/**
 * The heading levels 4–6: the document always held every level, and what was missing was a row that names one.
 * The counts are spelled out because a table that grew an unrendered row must redden a test.
 */
describe("the heading level commands 4-6", () => {
  it("adds levels 4, 5 and 6 to the block group, in the table's order", () => {
    expect(commandsInGroup("block").map((command) => command.id)).toEqual([
      "paragraph",
      "heading-1",
      "heading-2",
      "heading-3",
      "heading-4",
      "heading-5",
      "heading-6",
    ]);

    for (const level of [4, 5, 6] as const) {
      expect(commandById(`heading-${level}`)).toMatchObject({
        block: "heading",
        group: "block",
        label: `标题 ${level}`,
      });
    }
  });

  it("is reachable by its label, its Chinese keyword and its English one", () => {
    expect(filterCommands("四级标题").map((command) => command.id)).toEqual(["heading-4"]);
    expect(filterCommands("五级标题").map((command) => command.id)).toEqual(["heading-5"]);
    expect(filterCommands("h6").map((command) => command.id)).toEqual(["heading-6"]);
  });

  it("makes the slash menu fifteen rows, six of them headings", () => {
    expect(slashCommands("")).toHaveLength(15);
    expect(slashCommands("标题").map((command) => command.id)).toEqual([
      "heading-1",
      "heading-2",
      "heading-3",
      "heading-4",
      "heading-5",
      "heading-6",
    ]);
  });

  /**
   * The level-to-row mapping the two readers share. It is what lets the 块类型
   * trigger name a heading the visitor typed as `####` and the block menu mark its
   * row, so every level the table has a row for maps to it and nothing else.
   */
  it("maps every level to its own row and answers null outside 1-6", () => {
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      expect(headingCommand(level)).toBe(`heading-${level}`);
    }

    expect(headingCommand(0)).toBeNull();
    expect(headingCommand(7)).toBeNull();
  });
});

/**
 * The inverse lookup: `headingLevelOf` is `headingCommand` read backwards — the six heading rows answer their
 * level and every other row answers `null`.
 */
describe("the heading level lookup", () => {
  it("maps 标题 1-6 to their levels and answers null for every other command", () => {
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      expect(headingLevelOf(`heading-${level}`)).toBe(level);
    }

    // The six heading ids, spelled out, are the only rows the loop skips. Every
    // other id in the table is walked, so a row added later is covered without a
    // second edit and a row that started answering a level is a red test.
    const headingIds = new Set([
      "heading-1",
      "heading-2",
      "heading-3",
      "heading-4",
      "heading-5",
      "heading-6",
    ]);
    const others = COMMANDS.map((command) => command.id).filter((id) => !headingIds.has(id));

    expect(others.length).toBeGreaterThan(0);
    for (const id of others) {
      expect(headingLevelOf(id), id).toBeNull();
    }
  });
});

/**
 * The conversion list: the table's `convertsBlock` boolean and `conversionCommands()` as its one filter, whose
 * set is twelve constructs — 分隔线 is an insert, not a replacement.
 */
describe("the conversion commands", () => {
  /**
   * The set spelled out in the table's order. Written
   * out rather than derived from the table, so a row that starts converting
   * without a decision here is a red test rather than a quiet widening.
   */
  const CONVERTING_IDS = [
    "paragraph",
    "heading-1",
    "heading-2",
    "heading-3",
    "heading-4",
    "heading-5",
    "heading-6",
    "bullet-list",
    "ordered-list",
    "task-list",
    "blockquote",
    "code-block",
  ] as const;

  it("pins the boolean on exactly the constructs a block can become", () => {
    const converting = COMMANDS.filter((command) => command.convertsBlock);

    expect(converting.map((command) => command.id)).toEqual([...CONVERTING_IDS]);
    expect(conversionCommands()).toEqual(converting);
  });

  it("keeps the table's order in both the boolean and the filter", () => {
    const tableOrder = COMMANDS.map((command) => command.id);
    let previous = -1;

    for (const id of conversionCommands().map((command) => command.id)) {
      const index = tableOrder.indexOf(id);
      expect(index, id).toBeGreaterThan(previous);
      previous = index;
    }
  });

  it("never returns a mark, a link, an interface command, an alignment or a history command", () => {
    const offered = conversionCommands().map((command) => command.id);

    for (const excluded of [
      "bold",
      "italic",
      "underline",
      "strike",
      "code",
      "highlight",
      "link",
      "image",
      "table",
      "horizontal-rule",
      "align-left",
      "align-center",
      "align-right",
      "undo",
      "redo",
    ]) {
      expect(offered, `${excluded} leaked into 转换为`).not.toContain(excluded);
    }
  });

  it("adds no row to the 块类型 popover or to the slash menu", () => {
    expect(commandsInGroup("block")).toHaveLength(7);
    expect(slashCommands("")).toHaveLength(15);
    expect(conversionCommands()).toHaveLength(12);
  });
});
