/**
 * The block handle's rules (#229, #236): the operations its menu offers, where
 * the rail is drawn, and the arithmetic a pointer drag is decided by.
 *
 * It lives in the pure core for the reason `core/table.ts` and
 * `core/image-panel.ts` do: the block menu is an interface rather than a TipTap
 * chain, so what it offers is data, and the rail's two homes and the drop
 * boundary are arithmetic — the two things a Node test can hold without a DOM.
 * Whether a drag really reorders the document is the browser gate's question, and
 * whether the browser draws the rail clear of the text is the hit-area
 * Instrument's; both stand on the numbers here.
 *
 * Since #235 the menu is also a **row plan**: `blockMenuRows` returns the
 * operations, the hairline, the rows that open a submenu and the rows the named
 * node adds, in the order the menu draws them, computed from the block it names
 * and its position in the document. A submenu's own rows are not here: they are
 * the command table's filters — `convertsBlock` for 转换为, the `align` group for
 * 对齐 — because a construct a block can become and a value one of its attributes
 * can take are commands, not a second list. What *is* here is which submenus the
 * menu opens (#249): 转换为 when a command replaces the block's construct, 对齐
 * when the block carries the alignment attribute at all, and both before the
 * node's own rows.
 *
 * `blockAlignRows` is 对齐's half of that seam (#249). The three rows are the
 * table's `align` group, and which one is in force is the *named block's* value
 * rather than the caret's — the principle 转换为 already follows. The mapping
 * from a command id to the value it writes lives here, once, so a row and a value
 * cannot drift.
 *
 * #236 gave the menu the actions a block's own control needs on a phone — 复制块,
 * 拷贝文字, 清除格式 — and the two rows that only make sense for the node the
 * handle names: 下载图片 for an image, 清空表格内容 for a table. They are block
 * operations rather than command-table rows for the reason the three moves are:
 * they act on the block the handle names, not on a document-wide selection, and
 * the toolbar never renders them. `BLOCK_NODE_ROWS` is the one place the
 * node-specific rows are listed, so #237's 代码语言 is one entry, and its words
 * carry the value in force (`core/code-language.ts`).
 *
 * The block operations are deliberately **not** rows of the command table. They
 * act on the block a handle names rather than on the document-wide selection the
 * toolbar's commands act on, and the toolbar never renders them. `BlockOperationId`
 * is the union `editor/execute.ts`'s second executor map is keyed by — except
 * 代码语言, which opens a one-field form rather than running a transaction and is
 * excluded from that map's key the way 链接, 图片 and 表格 are excluded from the
 * command map's. The shape `TableOperationId` and `TABLE_EXECUTORS` already
 * establish; the conversion rows the menu also carries are the command table's own
 * filter, not a second list of block types.
 */

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

import { type TextAlignment } from "./align";
import { CODE_LANGUAGE_LABEL, codeLanguageRowLabel } from "./code-language";
import { commandsInGroup, conversionCommands, type CommandId } from "./commands";
import { CONVERT_LABEL } from "./copy";

/** The handle's accessible name: a button that names the block it acts on. */
export const BLOCK_HANDLE_LABEL = "块手柄";

/** The menu's accessible name, so a screen reader does not read "a menu". */
export const BLOCK_MENU_LABEL = "块操作";

/**
 * The insert button's accessible name (#236).
 *
 * It says what pressing it does to the block the rail is beside: a construct
 * chosen from the menu it opens is inserted *above* that block. The name is
 * therefore not "插入", which would leave the visitor to guess where.
 */
export const BLOCK_INSERT_LABEL = "在上方插入";

/** The site's control floor, and the size of the handle's own box. */
export const BLOCK_HANDLE_SIZE = 44;

/**
 * The pixels a press may travel and still be a press.
 *
 * Below this the gesture is a click that opens the menu; at or above it the
 * gesture is a drag. Four is small enough that a visitor who means to drag
 * crosses it immediately and large enough that a press on a phone does not
 * become a one-pixel reorder.
 */
export const BLOCK_DRAG_THRESHOLD = 4;

/**
 * The gap between the rail's two controls: 在上方插入 on the left, 块手柄 on the
 * right.
 *
 * Four is the tightest gap that still reads as two separate 44px targets rather
 * than one 92px block, and it keeps the rail's width at 92px — the room the page's
 * gutter has to hold before the canvas has to inset its own text (#266).
 */
export const BLOCK_RAIL_GAP = 4;

/**
 * The rail's own width: the two controls and the gap between them.
 *
 * It is derived from the control floor rather than measured, because the placement
 * function and the CSS that draws the rail have to agree about it: the crossing and
 * the canvas's inset are this number plus the clearance, and a measured width can be
 * one frame stale (#266).
 */
export const BLOCK_RAIL_WIDTH = BLOCK_HANDLE_SIZE * 2 + BLOCK_RAIL_GAP;

/**
 * The rail's own height: one row of 44px controls.
 *
 * Both controls sit on one line, so the rail is exactly as tall as one of them. It
 * stays a derivation rather than a literal because the placement reads it twice —
 * the viewport clamp moves the whole pair by this height, and a block shorter than
 * it is centred on rather than top-aligned (#266).
 */
export const BLOCK_RAIL_HEIGHT = BLOCK_HANDLE_SIZE;

/**
 * The operations the menu offers before its hairline, and the ones a node adds.
 *
 * The six actions are the keys of `editor/execute.ts`'s block executor map, so a
 * row cannot be added without an action: `Record<ExecutedBlockOperationId, ...>`
 * fails the build. 删除 is last of the moves because it ends the block's existence
 * rather than moving it; the three #236 actions follow in the template's order —
 * 复制块 (duplicate), 拷贝文字 (copy the words) and 清除格式 (reset the
 * formatting) — because they are the block's own actions rather than edits to its
 * position. A node's 代码语言 row is in the union too, but the map leaves it out:
 * that row opens a form (see `ExecutedBlockOperationId`).
 */
export type BlockOperationId =
  | "move-up"
  | "move-down"
  | "delete"
  | "duplicate"
  | "copy-text"
  | "reset-format"
  | BlockNodeOperationId;

/**
 * The per-node operations: the rows that appear only for the node the handle
 * names (#236, #237).
 *
 * `download-image` prints the bytes the document already holds, `clear-table`
 * empties a table's cells, and `code-language` opens the one-field form that sets
 * a code block's language; all three are block operations like the moves, because
 * they act on the named block. Only the first two change the document when the row
 * is pressed; 代码语言's row opens an interface, which is why `ExecutedBlockOperationId`
 * leaves it out of the executor map.
 */
export type BlockNodeOperationId = "download-image" | "clear-table" | "code-language";

/**
 * The block operations whose press runs a transaction in `editor/execute.ts`.
 *
 * Every id but 代码语言: that row opens a one-field form, so pressing it cannot run
 * an executor. The split is the one the command table already makes — 链接, 图片
 * and 表格 are an interface rather than a chain — and `setBlockLanguage` is what the
 * form's 应用 calls.
 */
export type ExecutedBlockOperationId = Exclude<BlockOperationId, "code-language">;

/** The six operations every block's menu offers. */
export type BlockMenuOperationId = Exclude<BlockOperationId, BlockNodeOperationId>;

/**
 * One of the six operations every block's menu offers: its id and its words.
 *
 * The six are the executed operations whose rows every block carries, which is why
 * this list is typed by `BlockMenuOperationId` rather than by the operation union
 * that also includes the per-node rows.
 */
export interface BlockOperationSpec {
  readonly id: BlockMenuOperationId;
  readonly label: string;
}

/**
 * The two operations the menu disables at the ends of the document.
 *
 * 上移 cannot run on the first block and 下移 cannot run on the last, so the copy
 * layer owes exactly these two a sentence saying which end it is. It is derived
 * from the union rather than written twice, so a fourth block operation that is
 * also one-directional is a `tsc` error until it is placed in one of the two.
 */
export type BlockEndOperationId = Extract<BlockOperationId, "move-up" | "move-down">;

/**
 * The operations the menu can disable, and therefore owes a reason sentence.
 *
 * 拷贝文字 joins the two ends (#236): it is the one action in the menu whose
 * success is invisible, so a block with no words is a row that has to say why it
 * cannot be pressed rather than a press that does nothing.
 */
export type BlockDisabledReasonId = BlockEndOperationId | "copy-text";

export const BLOCK_OPERATIONS: readonly BlockOperationSpec[] = [
  { id: "move-up", label: "上移" },
  { id: "move-down", label: "下移" },
  { id: "delete", label: "删除" },
  { id: "duplicate", label: "复制块" },
  { id: "copy-text", label: "拷贝文字" },
  { id: "reset-format", label: "清除格式" },
];

/**
 * The rows that only appear for one node type, in the order they are drawn.
 *
 * One list rather than a condition inside `blockMenuRows`, so the next slice's
 * type-specific row is one entry here: a row names its node, its executor id and
 * its words in the same place. The rows sit *after* 转换为, because a conversion
 * changes what the block is and a node row does something the block's own type
 * already makes possible.
 */
export interface BlockNodeRowSpec {
  readonly id: BlockNodeOperationId;
  readonly label: string;
  /** The ProseMirror node name the row appears for. */
  readonly node: string;
}

export const BLOCK_NODE_ROWS: readonly BlockNodeRowSpec[] = [
  { id: "download-image", label: "下载图片", node: "image" },
  { id: "clear-table", label: "清空表格内容", node: "table" },
  /*
   * 代码语言's row names the value in force, so the plan draws it with
   * `codeLanguageRowLabel` rather than with this label; the label here is the
   * field's own name, which the form's `<label>` shares through the same constant.
   */
  { id: "code-language", label: CODE_LANGUAGE_LABEL, node: "codeBlock" },
];

/**
 * The conversion row's words, and the accessible name of the menu it opens.
 *
 * The word itself is `core/copy.ts`'s `CONVERT_LABEL` (#286): three surfaces draw it
 * now — this submenu, the slash menu's group and the selection row's leading control
 * — and the pure copy layer is where a word a screen reader reads is declared. This
 * export keeps the block menu's own name for it, so the row plan and every reader of
 * this module keep their shape.
 */
export const BLOCK_CONVERT_LABEL = CONVERT_LABEL;

/**
 * The alignment row's words, and the accessible name of the menu it opens (#249).
 *
 * It is the second submenu of 块操作, beside 转换为. Its three rows are the command
 * table's `align` group, and the value in force is the named block's own attribute
 * rather than the caret's: alignment moved here from a trigger of its own, and the
 * handle's rule — act on the block it names — came with it.
 */
export const BLOCK_ALIGN_LABEL = "对齐";

/** The two submenus 块操作 opens, by the row that opens them (#235, #249). */
export type BlockSubmenuId = "align" | "convert";

/**
 * The block node names a conversion can replace in place.
 *
 * Derived from the command table's own `convertsBlock` rows instead of written out
 * again: a construct added to that filter is a construct this menu offers to
 * convert to, and the node name is the row's own `block` field. Image, table and
 * horizontal rule are absent because no command replaces them in place — the
 * template this Tool was written against draws its Turn into row only for its own
 * `CONVERTIBLE_TYPES`, and the row plan keeps that shape.
 */
const CONVERTIBLE_NODES: ReadonlySet<string> = new Set(
  conversionCommands().map((command) => command.block),
);

/** Whether 转换为 has anything to offer for this node. */
function convertible(node: string): boolean {
  return CONVERTIBLE_NODES.has(node);
}

/**
 * One row of 块操作, in the order the menu draws it.
 *
 * The three operations carry their own disabled state because the ends of the
 * document are the plan's fact rather than the component's: the row's `title` and
 * `aria-describedby` sentence come from `core/copy.ts`, keyed by the two ends.
 *
 * 代码语言 is a fourth kind rather than an operation: pressing it changes no
 * document — it opens the one-field form — so calling it an operation would give
 * the executor map an entry with nothing to run. Its label is the current value and
 * its `value` is what the form is prefilled with, both read from the named block.
 */
export type BlockMenuRow =
  | {
      readonly disabled: boolean;
      readonly id: ExecutedBlockOperationId;
      readonly kind: "operation";
      readonly label: string;
    }
  | { readonly kind: "separator" }
  | {
      readonly id: BlockSubmenuId;
      readonly kind: "submenu";
      readonly label: string;
    }
  | {
      readonly kind: "language";
      /** `代码语言：<当前>`, or 代码语言：无 when the block carries none. */
      readonly label: string;
      /** The named block's own language, or `null`; the form opens prefilled with it. */
      readonly value: string | null;
    };

/** The block the menu is open for: where it sits in the document, and what it is. */
export interface BlockMenuTarget {
  /**
   * The alignment the block carries, or `null` when its type cannot carry one
   * (#249).
   *
   * `left` is the absence of the attribute rather than a value it stores, so a
   * block that can be aligned always has a value to name; `null` is the plan's
   * "this block has nothing 对齐 could change" — an image, a table, a rule, a code
   * block — and the row is not drawn for it. The row would otherwise be a press
   * that writes nothing: `setTextAlign` applies to paragraphs and headings only.
   */
  readonly alignment: TextAlignment | null;
  /** How many top-level blocks the document has. */
  readonly blockCount: number;
  /** Whether the block holds any words; 拷贝文字 is disabled when it does not. */
  readonly hasText: boolean;
  /** This block's index among them. */
  readonly index: number;
  /**
   * The language the named node carries, for 代码语言's row.
   *
   * `null` for every node that is not a code block and for a code block with no
   * language; the row plan only reads it on the node row that names it.
   */
  readonly language: string | null;
  /** The block's ProseMirror node name, for the rows its type adds or withholds. */
  readonly node: string;
}

/** Whether a row is greyed out because of one of the plan's own facts. */
function disabledOperation(id: BlockOperationId, target: BlockMenuTarget): boolean {
  if (id === "move-up") return target.index === 0;
  if (id === "move-down") return target.index === target.blockCount - 1;
  if (id === "copy-text") return !target.hasText;

  return false;
}

/**
 * The rows 块操作 draws for one block, in order (#235, #236, #237, #249).
 *
 * The six operations come first, each disabled by its own fact; then, when the
 * named block has a tail at all — a submenu it can open or a row its node type
 * adds — a hairline; then 转换为 when a command replaces its construct; then 对齐
 * when its type carries the alignment attribute; then the node's own rows (下载图片
 * on an image, 清空表格内容 on a table, 代码语言 on a code block). The two submenu
 * rows stay together and come before the node's own rows because they are the
 * command table's, while a node row is a block operation the table does not have
 * (#249). The hairline is drawn only when something follows it, because a line
 * with nothing after it is a line drawn for no reason: a horizontal rule ends the
 * menu at the six operations.
 *
 * 代码语言 is the one node row that names a value rather than an action, so it is
 * drawn with the language in force and carries that value for its form to open
 * prefilled. Neither submenu's rows are this function's business: the plan says
 * *that* there is a submenu, and the command table says what is in it —
 * `conversionCommands()` for 转换为 and `commandsInGroup("align")` for 对齐.
 */
export function blockMenuRows(target: BlockMenuTarget): readonly BlockMenuRow[] {
  const rows: BlockMenuRow[] = BLOCK_OPERATIONS.map((operation) => ({
    disabled: disabledOperation(operation.id, target),
    id: operation.id,
    kind: "operation",
    label: operation.label,
  }));
  const submenus: BlockMenuRow[] = [];
  const nodeRows: BlockMenuRow[] = [];

  if (convertible(target.node)) {
    submenus.push({ id: "convert", kind: "submenu", label: BLOCK_CONVERT_LABEL });
  }
  if (target.alignment !== null) {
    submenus.push({ id: "align", kind: "submenu", label: BLOCK_ALIGN_LABEL });
  }

  for (const row of BLOCK_NODE_ROWS) {
    if (row.node !== target.node) continue;

    if (row.id === "code-language") {
      nodeRows.push({
        kind: "language",
        label: codeLanguageRowLabel(target.language),
        value: target.language,
      });
      continue;
    }

    nodeRows.push({ disabled: false, id: row.id, kind: "operation", label: row.label });
  }

  if (submenus.length === 0 && nodeRows.length === 0) return rows;

  return [...rows, { kind: "separator" }, ...submenus, ...nodeRows];
}

/**
 * The command that writes each alignment, so a row and the value in force cannot
 * disagree about which of the three they are (#249).
 *
 * It is the `align` group's `block` value made concrete: the three commands are
 * one attribute's three values, and the table names them `align-left` and so on.
 * `Record<TextAlignment, CommandId>` is the exhaustiveness check — an alignment
 * the model accepts with no command behind it is a `tsc` error.
 */
const ALIGN_COMMANDS: Readonly<Record<TextAlignment, CommandId>> = {
  center: "align-center",
  left: "align-left",
  right: "align-right",
};

/** One row of 对齐, with the value in force marked the way the list draws it. */
export interface BlockAlignRow {
  /** Whether this row is the named block's alignment; it carries `aria-current`. */
  readonly active: boolean;
  /** The row's glyph, from the command table. */
  readonly icon: string;
  /** What `editor/execute.ts`'s `alignBlock` receives. */
  readonly id: CommandId;
  /** The words a visitor reads. */
  readonly label: string;
}

/**
 * 对齐's three rows, in the command table's order, with `alignment` marked (#249).
 *
 * `alignment` is the value the *named block* carries — `left` for the attribute's
 * absence, which is why the left row is always the one in force by default. The
 * rows come from `commandsInGroup("align")` rather than a list here, so the table
 * stays the one place the three values are named.
 */
export function blockAlignRows(alignment: TextAlignment): readonly BlockAlignRow[] {
  return commandsInGroup("align").map((command) => ({
    active: command.id === ALIGN_COMMANDS[alignment],
    icon: command.icon,
    id: command.id,
    label: command.label,
  }));
}

/** A block's vertical band in viewport coordinates, as the DOM gives it. */
export interface BlockBand {
  readonly bottom: number;
  readonly top: number;
}

/**
 * The canvas card's box, in viewport coordinates.
 *
 * Only the left edge is here, because it is the one the placement reads: the gutter
 * home measures leftwards from it and the inset home starts on it. The card's top
 * and width were declared here and never read by anything, so they are gone rather
 * than kept as a description of a box the function does not use — the drop line's
 * span is the card's own width, measured where the line's view is built
 * (`hooks/use-block-drag/use-block-drag.ts`), not by this arithmetic.
 */
export interface CanvasBox {
  /** The card's outer left edge; the inset home starts the handle here. */
  readonly left: number;
}

/** The viewport the control has to stay inside. */
export interface Viewport {
  readonly height: number;
  readonly width: number;
}

/** Which of the handle's two homes placed it. */
export type BlockHandleHome = "gutter" | "inset";

/** Where the rail goes, in viewport coordinates, and which home it took. */
export interface BlockHandlePlacement {
  readonly home: BlockHandleHome;
  /** 在上方插入's left edge, and the rail's own left edge. */
  readonly left: number;
  /**
   * The rail's top edge: the top of both controls, which share one line (#266).
   *
   * The component draws one fixed box at `left`/`top` and the two buttons inside
   * it, so one number places both.
   */
  readonly top: number;
}

/**
 * The site geometry the two homes are derived from.
 *
 * These are the shell's numbers, not inventions for this control: the ToolPage
 * container is a 960px column with `px-4`, and the canvas card is 720px with
 * `p-5`. The gutter beside the canvas is therefore `(content − 720) / 2`, and it
 * reaches 100px — the 92px rail plus the 8px clearance — at a viewport of 952px.
 * Above that width the rail sits in the page's own margin; below it the canvas
 * carries a 100px left inset so the text measure narrows instead of the rail
 * covering a glyph.
 */
const CONTENT_COLUMN = 960;
const PAGE_PADDING = 16;
const CANVAS_WIDTH = 720;

/** The gap between the rail and the text measure it never covers. */
const CLEARANCE = 8;

/**
 * The left inset the canvas card carries in the inset home: the rail plus its
 * clearance.
 *
 * `placeBlockHandle` starts the rail on the card's own left edge in that home, so
 * the text has to start this far in; the card reads this number rather than
 * spelling 100 a second time, because two copies of it are two ways for the text and
 * the control to end up in different homes.
 */
export const BLOCK_HANDLE_INSET = BLOCK_RAIL_WIDTH + CLEARANCE;

/** The room the handle keeps from the viewport's edges when it is clamped. */
const EDGE = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(max, min));
}

/**
 * The width of the page gutter beside the canvas, at this viewport.
 *
 * The content column is the viewport minus its 16px inline paddings, capped at
 * 960px; the canvas fills 720px of it and is centred, so half of what is left is
 * the gutter on either side. At 952px this is exactly 100; at 951 it is 99.5, and
 * 99.5 cannot hold a 92px rail plus 8px of clearance.
 */
function gutterWidth(viewport: Viewport): number {
  const content = Math.min(viewport.width, CONTENT_COLUMN) - 2 * PAGE_PADDING;

  return (content - Math.min(CANVAS_WIDTH, content)) / 2;
}

/**
 * Which home the rail takes at this viewport width.
 *
 * One predicate with two readers: `placeBlockHandle` (where the rail is drawn) and
 * the canvas card (whether it carries the 100px inset). They have to agree, or the
 * text and the rail would move to different homes, so the class on the card and the
 * placement both come from here. The number is the rail's *width* — both controls
 * and their gap — because the pair now costs horizontal room (#266).
 */
export function blockHandleHome(viewport: Viewport): BlockHandleHome {
  return gutterWidth(viewport) >= BLOCK_RAIL_WIDTH + CLEARANCE ? "gutter" : "inset";
}

/**
 * Where the rail sits beside a block.
 *
 * Horizontally the two homes are the whole rule and the rail's height does not move
 * them: in the gutter the rail ends 8px left of the canvas, and in the inset it
 * starts at the canvas's own left edge, where the card's 100px of padding leaves
 * 92px for the pair and 8px before the text. The rail is horizontal, so "two
 * controls" costs width, and the grip is its right-hand control — the one nearest
 * the text (#266).
 *
 * Vertically the pair copies the reference: a block shorter than the rail is
 * centred on, a block as tall or taller keeps its top edge. The hinge is
 * `BLOCK_RAIL_HEIGHT` — it is both how tall the rail is and what "shorter than the
 * pair" is measured against — so a one-line block of about 28px puts the pair 8px
 * above its top and 8px below its bottom rather than hanging over the line below.
 * The recorded sentence "the handle's top edge aligns with the block's top edge" is
 * amended by this, not deleted: it is still true of every block taller than 44px.
 *
 * The pair is clamped *as a pair*: `BLOCK_RAIL_HEIGHT` is how tall it is, so a
 * block near the top of the viewport moves both down together rather than leaving a
 * control off screen, and a block near the bottom moves both up. Without this the
 * clamp would cut off one control of the pair.
 *
 * `band` is the usable top of the viewport (#252): the pinned command row's bottom
 * edge, which the component measures and hands in. The pair is clamped below it as
 * it is clamped below the viewport's own top. No extra margin is added on top of the
 * band: the band is where the row ends, so a rail whose own line is already below it
 * keeps the block's top line exactly, and a block above the band moves the whole
 * pair down until 在上方插入 starts at the row's bottom edge rather than half under
 * it. (With no band the viewport's own eight-pixel margin still applies: the usable
 * top is never above it.) Both controls stay a pair — both below the band and both
 * inside the viewport.
 *
 * The height is derived from `BLOCK_RAIL_HEIGHT` rather than taken as an input: the
 * two controls sit on one line, so the rail is exactly one 44px control tall — the
 * same control size the rail's width is derived from — and no caller has a
 * measurement to own.
 */
export function placeBlockHandle(
  block: BlockBand,
  canvas: CanvasBox,
  viewport: Viewport,
  band: number,
): BlockHandlePlacement {
  const home = blockHandleHome(viewport);
  const left = home === "gutter" ? canvas.left - BLOCK_RAIL_WIDTH - CLEARANCE : canvas.left;
  const topLimit = Math.max(EDGE, band);
  const centring = Math.max(0, (BLOCK_RAIL_HEIGHT - (block.bottom - block.top)) / 2);
  const top = clamp(block.top - centring, topLimit, viewport.height - BLOCK_RAIL_HEIGHT - EDGE);

  return { home, left, top };
}

/**
 * The gap a block dropped at `pointerY` would land in.
 *
 * The answer is an insertion index counted **before** the dragged block is taken
 * out, so it ranges from 0 to `blocks.length`: each block's midpoint decides
 * whether the pointer has passed it, which makes the boundary change halfway down
 * a block rather than at its edges. An empty document has one gap, at 0.
 */
export function dropBoundary(blocks: readonly BlockBand[], pointerY: number): number {
  return blocks.filter((block) => (block.top + block.bottom) / 2 < pointerY).length;
}

/**
 * The index a block dragged from `from` ends at, after the removal shifts it.
 *
 * `boundary` counts the blocks the pointer has passed, so it is an index into the
 * list *including* the dragged block. Taking the source out first moves every
 * later index down by one, which is the case this function exists for: a block
 * dropped after the last one lands at `boundary - 1`. Dropping a block above or
 * below itself is no move at all, and answers its current index.
 */
export function moveBlockIndex(from: number, boundary: number): number {
  if (boundary === from || boundary === from + 1) return from;

  return boundary > from ? boundary - 1 : boundary;
}

/**
 * The block a pointer at `pointerY` names, for the handle that follows it.
 *
 * It is the drop boundary read as a block rather than as a gap: above the first
 * block (or between none of them) answers the first, below the last answers the
 * last. That keeps the handle on a block while the pointer crosses the margin
 * between two, where neither block's own box contains it. `null` only for a
 * document with no blocks, which the editor cannot produce.
 */
export function blockAtPointer(blocks: readonly BlockBand[], pointerY: number): number | null {
  if (blocks.length === 0) return null;

  return Math.min(dropBoundary(blocks, pointerY), blocks.length - 1);
}

/**
 * The y a drop line is drawn at for `boundary`: the top edge of the block the
 * dragged block would land above, or the bottom of the last block when it lands
 * below the whole document. `null` when there is no block to draw against.
 */
export function dropIndicatorTop(blocks: readonly BlockBand[], boundary: number): number | null {
  const last = blocks[blocks.length - 1];
  if (last === undefined) return null;

  const below = boundary >= blocks.length ? last : blocks[boundary];
  if (below === undefined) return null;

  return boundary >= blocks.length ? last.bottom : below.top;
}

/**
 * The last top-level block that starts at or before `pos`, or `null` when the
 * document has no block at all (#268).
 *
 * A position the rail names — the hover's block or the caret's — is taken from one
 * version of the document, and the document can change underneath it: an undo, a
 * menu row, a selection emptied from the keyboard. Resolving the position against
 * the document a menu is about to act on is what makes the snapshot honest again:
 * a position past the last block belongs to the last block (the answer the caret
 * path already relied on), a position inside a block belongs to the block that
 * contains it, and a position on a top-level boundary belongs to the block that
 * starts there.
 *
 * `null` is the case that must not become a row plan: a document with no block has
 * no node for the menu to act on, so the caller opens nothing rather than an empty
 * card. The empty document is unreachable through the page's own file menu — 清空
 * writes the two-node `EMPTY_DOCUMENT` — but a ProseMirror document is allowed to
 * have none, and the guard is the function's contract rather than a call site's
 * assumption.
 */
export function blockPositionAt(doc: ProseMirrorNode, pos: number): number | null {
  let found: number | null = null;

  doc.forEach((_node, offset) => {
    if (offset <= pos) found = offset;
  });

  return found;
}
