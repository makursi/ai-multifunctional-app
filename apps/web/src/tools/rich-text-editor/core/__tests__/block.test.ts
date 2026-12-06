import { Schema, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import {
  BLOCK_ALIGN_LABEL,
  BLOCK_DRAG_THRESHOLD,
  BLOCK_HANDLE_INSET,
  BLOCK_HANDLE_LABEL,
  BLOCK_HANDLE_SIZE,
  BLOCK_INSERT_LABEL,
  BLOCK_MENU_LABEL,
  BLOCK_NODE_ROWS,
  BLOCK_OPERATIONS,
  BLOCK_RAIL_GAP,
  BLOCK_RAIL_HEIGHT,
  BLOCK_RAIL_WIDTH,
  blockAlignRows,
  blockAtPointer,
  blockHandleHome,
  blockMenuRows,
  blockPositionAt,
  dropBoundary,
  dropIndicatorTop,
  moveBlockIndex,
  placeBlockHandle,
  type BlockMenuRow,
} from "@/tools/rich-text-editor/core/block";
import { commandsInGroup } from "@/tools/rich-text-editor/core/commands";
import { CONVERT_LABEL } from "@/tools/rich-text-editor/core/copy";

/**
 * The block handle's rules (#229): what its menu offers, where the handle is
 * drawn, and the arithmetic a drop is decided by.
 *
 * Everything here is data or arithmetic that can be held without a DOM. Whether
 * the browser really draws the handle there is the hit-area Instrument's reading
 * (`block-handle-clearance`); whether a drag really reorders the document is the
 * browser gate's. This file is the rule both of them stand on.
 */

/**
 * Three blocks, one above the next, as `getBoundingClientRect` would give them:
 * a block is a vertical band and the pointer decides by its midpoint.
 */
const BLOCKS = [
  { bottom: 140, top: 100 },
  { bottom: 180, top: 140 },
  { bottom: 220, top: 180 },
];

/**
 * A block the handle is drawn beside: tall enough that the top edges align. A
 * block shorter than the pair is a separate case, because #266 centres the pair on
 * it.
 */
const BLOCK = { bottom: 220, top: 120 };

/** A one-line block: shorter than the 44px pair, so the pair is centred on it. */
const ONE_LINE = { bottom: 388, top: 360 };

describe("the block menu's words", () => {
  it("names the handle, the menu it opens and the insert button", () => {
    expect(BLOCK_HANDLE_LABEL).toBe("块手柄");
    expect(BLOCK_MENU_LABEL).toBe("块操作");
    expect(BLOCK_INSERT_LABEL).toBe("在上方插入");
  });

  it("offers the six operations in the order the menu draws them", () => {
    expect(BLOCK_OPERATIONS).toEqual([
      { id: "move-up", label: "上移" },
      { id: "move-down", label: "下移" },
      { id: "delete", label: "删除" },
      { id: "duplicate", label: "复制块" },
      { id: "copy-text", label: "拷贝文字" },
      { id: "reset-format", label: "清除格式" },
    ]);
  });

  it("puts the three node-specific rows on the node they belong to", () => {
    expect(BLOCK_NODE_ROWS).toEqual([
      { id: "download-image", label: "下载图片", node: "image" },
      { id: "clear-table", label: "清空表格内容", node: "table" },
      { id: "code-language", label: "代码语言", node: "codeBlock" },
    ]);
  });

  it("separates a click from a drag at four pixels", () => {
    expect(BLOCK_DRAG_THRESHOLD).toBe(4);
  });

  it("is a 44px control, the size the site's controls are", () => {
    expect(BLOCK_HANDLE_SIZE).toBe(44);
  });

  it("is a rail of two 44px controls in one row, with the rail's gap between them", () => {
    expect(BLOCK_RAIL_GAP).toBe(4);
    expect(BLOCK_RAIL_WIDTH).toBe(BLOCK_HANDLE_SIZE * 2 + BLOCK_RAIL_GAP);
    expect(BLOCK_RAIL_HEIGHT).toBe(BLOCK_HANDLE_SIZE);
    // The canvas's inset is the rail plus the 8px clearance (#266).
    expect(BLOCK_HANDLE_INSET).toBe(BLOCK_RAIL_WIDTH + 8);
  });
});

/**
 * The drop boundary: the index of the gap a block would land in, counted before
 * the dragged block is taken out. A block's own midpoint decides which side of it
 * the pointer is on, so the boundary changes exactly halfway down a block rather
 * than at its edges.
 */
describe("dropBoundary", () => {
  it("answers 0 above the first block, and 0 for an empty document", () => {
    expect(dropBoundary(BLOCKS, 90)).toBe(0);
    expect(dropBoundary([], 100)).toBe(0);
  });

  it("answers the gap between two blocks", () => {
    // Midpoints: 120, 160, 200. The pointer at 150 is past the first and not
    // past the second, so the block would land between them.
    expect(dropBoundary(BLOCKS, 150)).toBe(1);
    expect(dropBoundary(BLOCKS, 190)).toBe(2);
  });

  it("changes side at a block's midpoint", () => {
    expect(dropBoundary(BLOCKS, 119)).toBe(0);
    expect(dropBoundary(BLOCKS, 121)).toBe(1);
  });

  it("answers the document's length below the last block", () => {
    expect(dropBoundary(BLOCKS, 230)).toBe(3);
    expect(dropBoundary(BLOCKS, 220)).toBe(3);
  });
});

/**
 * The index the dragged block ends at once it is taken out.
 *
 * Removing the source shifts every index after it down by one, which is the case
 * this function exists for: a block dropped after the last one lands at
 * `boundary - 1`, not at `boundary`. Dropping a block just above or just below
 * itself is no move at all.
 */
describe("moveBlockIndex", () => {
  it("shifts a boundary after the source down by the removal", () => {
    expect(moveBlockIndex(0, 3)).toBe(2);
    expect(moveBlockIndex(1, 3)).toBe(2);
    expect(moveBlockIndex(0, 2)).toBe(1);
  });

  it("leaves a boundary before the source alone", () => {
    expect(moveBlockIndex(2, 0)).toBe(0);
    expect(moveBlockIndex(1, 0)).toBe(0);
  });

  it("is no move when the block is dropped above or below itself", () => {
    expect(moveBlockIndex(0, 0)).toBe(0);
    expect(moveBlockIndex(0, 1)).toBe(0);
    expect(moveBlockIndex(1, 1)).toBe(1);
    expect(moveBlockIndex(1, 2)).toBe(1);
    expect(moveBlockIndex(2, 2)).toBe(2);
    expect(moveBlockIndex(2, 3)).toBe(2);
  });
});

/** The block a pointer at a y is over, for the handle that follows the pointer. */
describe("blockAtPointer", () => {
  it("names the block whose band the pointer is in", () => {
    expect(blockAtPointer(BLOCKS, 90)).toBe(0);
    expect(blockAtPointer(BLOCKS, 110)).toBe(0);
    expect(blockAtPointer(BLOCKS, 150)).toBe(1);
    expect(blockAtPointer(BLOCKS, 210)).toBe(2);
    expect(blockAtPointer(BLOCKS, 300)).toBe(2);
  });

  it("has no answer for a document with no blocks", () => {
    expect(blockAtPointer([], 100)).toBeNull();
  });
});

/** Where the 2px ink line is drawn for a boundary. */
describe("dropIndicatorTop", () => {
  it("draws at the top edge of the block below the boundary", () => {
    expect(dropIndicatorTop(BLOCKS, 0)).toBe(100);
    expect(dropIndicatorTop(BLOCKS, 1)).toBe(140);
    expect(dropIndicatorTop(BLOCKS, 2)).toBe(180);
  });

  it("draws at the bottom edge of the last block below the whole document", () => {
    expect(dropIndicatorTop(BLOCKS, 3)).toBe(220);
  });

  it("has no line for a document with no blocks", () => {
    expect(dropIndicatorTop([], 0)).toBeNull();
  });
});

/**
 * The position a menu's snapshot starts from, resolved against the document it is
 * about to act on (#268).
 *
 * The rail names a block by a position read from one version of the document, and
 * the document can change under a still pointer. The snapshot therefore re-answers
 * "which block is this": the block whose start is the last at or before the
 * position, the last block when the position is past the document's end, and
 * nothing when the document has no block at all. That last answer is the one the
 * page cannot produce — 清空 writes the two-node `EMPTY_DOCUMENT` — but the
 * function's contract has to give it, so this test's document type allows a
 * document with no block.
 */
describe("blockPositionAt", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "block*" },
      heading: { content: "inline*", group: "block" },
      paragraph: { content: "inline*", group: "block" },
      text: { group: "inline" },
    },
    marks: {},
  });

  const heading = (text: string): ProseMirrorNode =>
    schema.node("heading", { level: 1 }, [schema.text(text)]);
  const paragraph = (text: string): ProseMirrorNode =>
    schema.node("paragraph", null, [schema.text(text)]);
  const documentOf = (...blocks: ProseMirrorNode[]): ProseMirrorNode =>
    schema.node("doc", null, blocks);

  // "标题" is four wide, "第一段" and "第二段" five each, so the three blocks start
  // at 0, 4 and 9 and the document ends at 14.
  const THREE = documentOf(heading("标题"), paragraph("第一段"), paragraph("第二段"));

  it("answers the block that starts on a top-level boundary", () => {
    expect(blockPositionAt(THREE, 0)).toBe(0);
    expect(blockPositionAt(THREE, 4)).toBe(4);
    expect(blockPositionAt(THREE, 9)).toBe(9);
  });

  it("answers the block that contains a position inside one", () => {
    expect(blockPositionAt(THREE, 2)).toBe(0);
    expect(blockPositionAt(THREE, 6)).toBe(4);
    expect(blockPositionAt(THREE, 12)).toBe(9);
  });

  it("answers the last block for a position past the end of the document", () => {
    expect(blockPositionAt(THREE, THREE.content.size)).toBe(9);
    expect(blockPositionAt(THREE, THREE.content.size + 40)).toBe(9);
  });

  it("answers one block for every position in a one-block document", () => {
    const one = documentOf(paragraph("只有一段"));

    expect(blockPositionAt(one, 0)).toBe(0);
    expect(blockPositionAt(one, 2)).toBe(0);
    expect(blockPositionAt(one, one.content.size + 10)).toBe(0);
  });

  it("has no answer for a document with no block, so no menu can be built", () => {
    const empty = documentOf();

    expect(empty.childCount).toBe(0);
    expect(blockPositionAt(empty, 0)).toBeNull();
    expect(blockPositionAt(empty, 12)).toBeNull();
  });
});

/**
 * The handle's two homes.
 *
 * The site's geometry decides them: the content column is 960px with 16px of
 * inline padding, the canvas card is 720px wide, so the gutter beside the canvas
 * is `(content − 720) / 2`. It reaches 100px — the 92px rail plus 8px of clearance
 * — at a 952px viewport (#266), and stays under that width below it.
 */
describe("blockHandleHome", () => {
  it("keeps the handle in the page gutter at 952px and wider", () => {
    expect(blockHandleHome({ height: 900, width: 952 })).toBe("gutter");
    expect(blockHandleHome({ height: 900, width: 1024 })).toBe("gutter");
    expect(blockHandleHome({ height: 900, width: 1440 })).toBe("gutter");
  });

  it("puts the handle inside the canvas's inset at 951px and narrower", () => {
    expect(blockHandleHome({ height: 844, width: 390 })).toBe("inset");
    expect(blockHandleHome({ height: 900, width: 768 })).toBe("inset");
    // The old 856px crossing is inset now: 52px holds one control, not the pair.
    expect(blockHandleHome({ height: 900, width: 856 })).toBe("inset");
    // One pixel under the crossing: the gutter is 99.5px, which cannot hold 100.
    expect(blockHandleHome({ height: 900, width: 951 })).toBe("inset");
  });
});

/**
 * The rail's placement at the ticket's five widths (#229, #236, #266).
 *
 * #236's acceptance criterion names 1024, so it joins the original four; the
 * canvas's measured left edge is the one the browser draws — 16px at 390, 24 at
 * 768, 68 at 856, 152 at 1024 and 360 at 1440 — and each case spells out where the
 * rail has to land: flush with the content column in the gutter, and flush with the
 * canvas's inner left edge in the inset. The rail is horizontal: `left` is the
 * pair's own left edge, and the whole pair shares one `top`.
 *
 * #266 moved the crossing from 856 to 952, so 856 is now an inset case, and the
 * pair's 92px width (not one control's 44) is what the gutter has to hold.
 */
describe("placeBlockHandle", () => {
  const VIEWPORTS = [
    { canvasLeft: 16, home: "inset", left: 16, viewport: { height: 844, width: 390 } },
    { canvasLeft: 24, home: "inset", left: 24, viewport: { height: 900, width: 768 } },
    { canvasLeft: 68, home: "inset", left: 68, viewport: { height: 900, width: 856 } },
    { canvasLeft: 152, home: "gutter", left: 52, viewport: { height: 900, width: 1024 } },
    { canvasLeft: 360, home: "gutter", left: 260, viewport: { height: 900, width: 1440 } },
  ] as const;

  it("lands in the home the gutter width decides, with the pair inside it", () => {
    for (const entry of VIEWPORTS) {
      expect(placeBlockHandle(BLOCK, { left: entry.canvasLeft }, entry.viewport, 0)).toEqual({
        home: entry.home,
        left: entry.left,
        top: 120,
      });
    }
  });

  it("never reaches the text measure of the block it names, at any of the five widths", () => {
    // The text left is the canvas's inner edge plus its own padding: 20px when the
    // gutter holds the rail (the card's `p-5`), 100px when the canvas carries the
    // inset (#266). Written out rather than derived from the module, so a changed
    // placement has to be a changed expectation.
    const textLefts = [116, 124, 168, 172, 380];

    VIEWPORTS.forEach((entry, index) => {
      const placement = placeBlockHandle(BLOCK, { left: entry.canvasLeft }, entry.viewport, 0);
      const textLeft = textLefts[index];
      if (textLeft === undefined) throw new Error(`no text left for case ${index}`);

      expect(
        placement.left + BLOCK_RAIL_WIDTH,
        `the rail reaches ${placement.left + BLOCK_RAIL_WIDTH} at ${entry.viewport.width}px, and the text starts at ${textLeft}`,
      ).toBeLessThanOrEqual(textLeft);
      expect(placement.left).toBeGreaterThanOrEqual(0);
    });
  });

  it("clamps the pair as a pair, inside the viewport at either edge", () => {
    const viewport = { height: 900, width: 1024 };
    const canvas = { left: 152 };
    // A block taller than the pair, so the vertical rule under test is the clamp
    // rather than the centring branch below.
    const place = (top: number) =>
      placeBlockHandle({ bottom: top + 120, top }, canvas, viewport, 0);

    // A block at the very top: the pair moves down together rather than leaving a
    // control off screen.
    expect(place(0)).toMatchObject({ top: 8 });
    // A block at the bottom: the pair moves up together.
    expect(place(920)).toMatchObject({ top: 848 });
    // In the middle the rail keeps the block's own top line.
    expect(place(660)).toMatchObject({ top: 660 });

    for (const top of [0, 920, 660]) {
      const placement = place(top);
      expect(placement.top, "the rail's top").toBeGreaterThanOrEqual(8);
      expect(placement.top + BLOCK_RAIL_HEIGHT, "the rail's bottom").toBeLessThanOrEqual(
        viewport.height - 8,
      );
    }
  });

  it("centres the pair on a one-line block and top-aligns it on a tall one", () => {
    // #266: a block shorter than the 44px pair is centred on — 28px above means
    // 8px above and 8px below — while a block as tall as the pair keeps its top.
    const viewport = { height: 900, width: 1024 };
    const canvas = { left: 152 };

    expect(
      placeBlockHandle(ONE_LINE, canvas, viewport, 0).top,
      "a 28px block puts the pair at 360 − (44 − 28) / 2",
    ).toBe(352);
    expect(
      placeBlockHandle({ bottom: 460, top: 360 }, canvas, viewport, 0).top,
      "a block exactly as tall as the pair shares its top edge",
    ).toBe(360);
    expect(
      placeBlockHandle({ bottom: 500, top: 360 }, canvas, viewport, 0).top,
      "a block taller than the pair shares its top edge",
    ).toBe(360);
  });

  it("keeps both controls below the pinned row's bottom edge (#252)", () => {
    const viewport = { height: 900, width: 1024 };
    const canvas = { left: 152 };
    const band = 60;
    const place = (top: number) =>
      placeBlockHandle({ bottom: top + 120, top }, canvas, viewport, band);

    // A block at the very top is above the band, so the whole pair moves down until
    // it starts at the row's bottom edge.
    expect(place(0)).toMatchObject({ top: 60 });
    // A block whose own line is below the band is not moved at all.
    expect(place(300)).toMatchObject({ top: 300 });

    for (const top of [0, 60, 120, 300, 660, 920]) {
      const placement = place(top);
      expect(placement.top, "the rail's top").toBeGreaterThanOrEqual(band);
      expect(placement.top + BLOCK_RAIL_HEIGHT, "the rail's bottom").toBeLessThanOrEqual(
        viewport.height - 8,
      );
    }
  });
});

/**
 * The menu's row plan (#235, #236).
 *
 * 块操作 is no longer a fixed tail of seven block-type rows: it draws the six
 * operations, a hairline, one 转换为 row where the block can become another, and
 * the rows the named node adds. The plan is the pure list the component renders,
 * so what the menu offers for a given block is a value a Node test can hold —
 * which rows exist and in what order.
 *
 * The image and table cases are not decoration. The template this Tool was
 * written against renders a node-specific row on the node it belongs to; a
 * picture and a table are not constructs a conversion command replaces in place
 * (the conversion commands are block-type commands, and an image or a table has
 * no block type to replace), so their plan carries the operations, the hairline
 * and their own row. A paragraph carries neither.
 */
describe("blockMenuRows", () => {
  const TARGET = {
    alignment: "left",
    blockCount: 3,
    hasText: true,
    index: 1,
    language: null,
    node: "paragraph",
  } as const;

  /** A node whose type carries no alignment: the data `null` stands for. */
  const UNALIGNED = { alignment: null } as const;

  const OPERATIONS: readonly BlockMenuRow[] = [
    { disabled: false, id: "move-up", kind: "operation", label: "上移" },
    { disabled: false, id: "move-down", kind: "operation", label: "下移" },
    { disabled: false, id: "delete", kind: "operation", label: "删除" },
    { disabled: false, id: "duplicate", kind: "operation", label: "复制块" },
    { disabled: false, id: "copy-text", kind: "operation", label: "拷贝文字" },
    { disabled: false, id: "reset-format", kind: "operation", label: "清除格式" },
  ];

  it("draws the operations, a hairline, 转换为 and 对齐 for a paragraph", () => {
    expect(blockMenuRows(TARGET)).toEqual([
      ...OPERATIONS,
      { kind: "separator" },
      { id: "convert", kind: "submenu", label: "转换为" },
      { id: "align", kind: "submenu", label: "对齐" },
    ]);
    expect(CONVERT_LABEL).toBe("转换为");
    expect(BLOCK_ALIGN_LABEL).toBe("对齐");
  });

  it("puts 对齐 beside 转换为, after it, as the second submenu of the menu", () => {
    // The ticket's word is "beside": the two rows that open a menu are adjacent,
    // 转换为 first because a conversion changes what the block is and alignment
    // changes one of its attributes (#249).
    const rows = blockMenuRows(TARGET);
    const submenus = rows.filter((row) => row.kind === "submenu");

    expect(submenus.map((row) => row.id)).toEqual(["convert", "align"]);
    expect(rows.at(-2)).toEqual({ id: "convert", kind: "submenu", label: "转换为" });
    expect(rows.at(-1)).toEqual({ id: "align", kind: "submenu", label: "对齐" });
  });

  it("has no 转换为 for an image or a table, but the row its own node adds", () => {
    expect(blockMenuRows({ ...TARGET, ...UNALIGNED, node: "image" })).toEqual([
      ...OPERATIONS,
      { kind: "separator" },
      { disabled: false, id: "download-image", kind: "operation", label: "下载图片" },
    ]);
    expect(blockMenuRows({ ...TARGET, ...UNALIGNED, node: "table" })).toEqual([
      ...OPERATIONS,
      { kind: "separator" },
      { disabled: false, id: "clear-table", kind: "operation", label: "清空表格内容" },
    ]);
  });

  it("ends at the operations for a rule, which neither converts nor adds a row", () => {
    expect(blockMenuRows({ ...TARGET, ...UNALIGNED, node: "horizontalRule" })).toEqual([
      ...OPERATIONS,
    ]);
  });

  it("offers 转换为 for every construct the conversion list can produce", () => {
    for (const node of [
      "paragraph",
      "heading",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
    ]) {
      expect(blockMenuRows({ ...TARGET, ...UNALIGNED, node }).at(-1), node).toEqual({
        id: "convert",
        kind: "submenu",
        label: CONVERT_LABEL,
      });
    }
  });

  it("draws 对齐 only for the types that carry the attribute, and not for a list or a code block", () => {
    // #249: `TEXT_ALIGN_NODE_TYPES` is the scope. A list, a quote, a table and a
    // code block are not among them — the attribute never lands on their own node —
    // and the row's command would write nothing, so the plan does not draw it. The
    // two types that do carry it always have a value to name, `left` for the
    // attribute's absence.
    for (const node of [
      "paragraph",
      "heading",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
      "codeBlock",
      "image",
      "table",
      "horizontalRule",
    ]) {
      const carries = node === "paragraph" || node === "heading";
      const rows = blockMenuRows({
        ...TARGET,
        alignment: carries ? "left" : null,
        node,
      });
      const align = rows.some((row) => row.kind === "submenu" && row.id === "align");

      expect(align, node).toBe(carries);
    }
  });

  it("adds the language row to a code block, after 转换为", () => {
    // #237: the code block was already in the conversion list, so its own row is a
    // fourth row after the one 转换为 draws — not a replacement for it.
    expect(blockMenuRows({ ...TARGET, ...UNALIGNED, node: "codeBlock" })).toEqual([
      ...OPERATIONS,
      { kind: "separator" },
      { id: "convert", kind: "submenu", label: CONVERT_LABEL },
      { kind: "language", label: "代码语言：无", value: null },
    ]);
  });

  it("keeps the submenu rows together, ahead of the rows a node adds", () => {
    // The target is data rather than a document, which is how this pins the plan's
    // ordering rule: both submenus first, then the node's own rows. A code block
    // that could carry an alignment is the only shape with all three, so it is the
    // one this asserts with.
    const rows = blockMenuRows({ ...TARGET, node: "codeBlock" });

    expect(rows.slice(-3)).toEqual([
      { id: "convert", kind: "submenu", label: CONVERT_LABEL },
      { id: "align", kind: "submenu", label: BLOCK_ALIGN_LABEL },
      { kind: "language", label: "代码语言：无", value: null },
    ]);
  });

  it("names the language in force on that row", () => {
    expect(blockMenuRows({ ...TARGET, language: "ts", node: "codeBlock" }).at(-1)).toEqual({
      kind: "language",
      label: "代码语言：ts",
      value: "ts",
    });
  });

  it("draws no language row for any node that is not a code block", () => {
    for (const node of [
      "paragraph",
      "heading",
      "image",
      "table",
      "horizontalRule",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
    ]) {
      const rows = blockMenuRows({ ...TARGET, language: "ts", node });

      expect(
        rows.some((row) => row.kind === "language"),
        node,
      ).toBe(false);
    }
  });

  it("adds no node row to a paragraph or a heading", () => {
    for (const node of ["paragraph", "heading"]) {
      const ids: string[] = [];
      for (const row of blockMenuRows({ ...TARGET, node })) {
        if (row.kind === "operation") ids.push(row.id);
        if (row.kind === "language") ids.push("code-language");
      }

      expect(ids, node).not.toContain("download-image");
      expect(ids, node).not.toContain("clear-table");
      expect(ids, node).not.toContain("code-language");
    }
  });

  it("disables 上移 on the first block and 下移 on the last", () => {
    const first = blockMenuRows({ ...TARGET, index: 0 });
    const last = blockMenuRows({ ...TARGET, index: 2 });

    expect(first[0]).toMatchObject({ disabled: true, id: "move-up" });
    expect(first[1]).toMatchObject({ disabled: false, id: "move-down" });
    expect(last[0]).toMatchObject({ disabled: false, id: "move-up" });
    expect(last[1]).toMatchObject({ disabled: true, id: "move-down" });
    expect(last[2]).toMatchObject({ disabled: false, id: "delete" });
  });

  it("disables 拷贝文字 on a block with no words, and only that row", () => {
    const empty = blockMenuRows({ ...TARGET, hasText: false });

    expect(empty[4]).toMatchObject({ disabled: true, id: "copy-text" });
    for (const row of empty) {
      if (row.kind !== "operation") continue;
      if (row.id !== "copy-text") expect(row.disabled, row.id).toBe(false);
    }
  });
});

/**
 * 对齐's three rows (#249), read off the named block's value rather than the
 * caret's.
 *
 * The rows are the command table's `align` group, so this asserts the pointer
 * between a row and the value it writes in both directions: the order and words
 * come from the table, and the row in force is the one whose command writes the
 * value the block carries. `active` is what the list turns into `aria-current`.
 */
describe("blockAlignRows", () => {
  it("draws the command table's align group, in the table's order", () => {
    const table = commandsInGroup("align");

    expect(blockAlignRows("left")).toEqual(
      table.map((command) => ({
        active: command.id === "align-left",
        icon: command.icon,
        id: command.id,
        label: command.label,
      })),
    );
    expect(blockAlignRows("left").map((row) => row.label)).toEqual(["左", "居中", "右"]);
  });

  it("marks the value in force, and only that row", () => {
    for (const alignment of ["left", "center", "right"] as const) {
      const active = blockAlignRows(alignment).filter((row) => row.active);

      expect(active, alignment).toHaveLength(1);
      expect(active[0]?.id, alignment).toBe(`align-${alignment}`);
    }
  });

  it("marks 左 for a block that carries no attribute, which is what left means", () => {
    // Left is the absence of the attribute, so the row in force by default is the
    // one whose command clears it rather than writes `left`.
    expect(blockAlignRows("left").find((row) => row.active)?.id).toBe("align-left");
  });
});
