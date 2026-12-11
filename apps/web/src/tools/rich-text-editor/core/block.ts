/**
 * The block handle's rules that need no browser: the menu's row plan, where the rail
 * is drawn, and the arithmetic a pointer drag is decided by
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 *
 * The plan is data: `blockMenuRows` returns operations, hairline, submenu
 * rows and the node's own rows in drawing order. The submenus' own rows are the
 * command table's filters, not a second list.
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
 * The insert button's accessible name: it says what pressing it does to the block the
 * rail is beside.
 */
export const BLOCK_INSERT_LABEL = "在上方插入";

/** The site's control floor, and the size of the handle's own box. */
export const BLOCK_HANDLE_SIZE = 44;

/**
 * The pixels a press may travel and still be a click; at or above it the gesture is a
 * drag. Four is small enough to cross immediately and large enough that a press on a
 * phone does not become a one-pixel reorder.
 */
export const BLOCK_DRAG_THRESHOLD = 4;

/**
 * The gap between the rail's two controls: four is the tightest gap that still reads
 * as two separate 44px targets.
 */
export const BLOCK_RAIL_GAP = 4;

/**
 * The rail's own width: two controls and the gap. Derived rather than measured, so the
 * placement and the CSS that draws the rail cannot disagree by a frame.
 */
export const BLOCK_RAIL_WIDTH = BLOCK_HANDLE_SIZE * 2 + BLOCK_RAIL_GAP;

/**
 * The rail's own height: one row of 44px controls, read by the placement twice — the
 * viewport clamp moves the pair by it, and a shorter block is centred on it.
 */
export const BLOCK_RAIL_HEIGHT = BLOCK_HANDLE_SIZE;

/**
 * The operations the menu offers before its hairline, and the ones a node adds.
 *
 * The six actions are the keys of `editor/execute.ts`'s block executor map, so a row
 * cannot be added without an action. 删除 is last because it ends the block's
 * existence rather than moving it; the three extra actions follow in the template's
 * order.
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
 * The per-node operations: the rows that appear only for the node the handle names.
 *
 * All three act on the named block; only the first two change the document, because
 * 代码语言 opens a form.
 */
export type BlockNodeOperationId = "download-image" | "clear-table" | "code-language";

/**
 * The block operations whose press runs a transaction in `editor/execute.ts`: every
 * id but 代码语言, whose row opens a one-field form.
 */
export type ExecutedBlockOperationId = Exclude<BlockOperationId, "code-language">;

/** The six operations every block's menu offers. */
export type BlockMenuOperationId = Exclude<BlockOperationId, BlockNodeOperationId>;

/**
 * One of the six operations every block's menu offers: its id and its words.
 */
export interface BlockOperationSpec {
  readonly id: BlockMenuOperationId;
  readonly label: string;
}

/**
 * The two operations the menu disables at the ends of the document: 上移 on the first
 * block, 下移 on the last.
 */
export type BlockEndOperationId = Extract<BlockOperationId, "move-up" | "move-down">;

/**
 * The operations the menu can disable, and therefore owes a reason sentence: the two
 * ends and 拷贝文字 on a block with no words.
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
 * The rows that only appear for one node type, in the order they are drawn: one list
 * rather than a condition inside `blockMenuRows`, so the next type-specific row is one
 * entry here.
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
 * The alignment row's words, and the accessible name of the menu it opens: the second
 * submenu of 块操作, whose value is the named block's own attribute.
 */
export const BLOCK_ALIGN_LABEL = "对齐";

/** The two submenus 块操作 opens, by the row that opens them. */
export type BlockSubmenuId = "align" | "convert";

/**
 * The block node names a conversion can replace in place, derived from the command
 * table's own `convertsBlock` rows; a construct added to that filter becomes a
 * construct this menu offers.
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
 * The operations carry their own disabled state, because the ends of the document are
 * the plan's fact. 代码语言 is a fourth kind rather than an operation: pressing it
 * changes no document.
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
   * The alignment the block carries, or `null` when its type cannot carry one; `left`
   * is the attribute's absence, so the row is always nameable.
   */
  readonly alignment: TextAlignment | null;
  /** How many top-level blocks the document has. */
  readonly blockCount: number;
  /** Whether the block holds any words; 拷贝文字 is disabled when it does not. */
  readonly hasText: boolean;
  /** This block's index among them. */
  readonly index: number;
  /**
   * The language the named node carries, for 代码语言's row; `null` for every node that
   * is not a code block.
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
 * The rows 块操作 draws for one block, in order: the six operations, a hairline when
 * something follows it, 转换为 when a command replaces the construct, 对齐 when the
 * type carries the attribute, then the node's own rows.
 *
 * It is the pure list the component renders; the submenus' rows are the command
 * table's filters.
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
    submenus.push({ id: "convert", kind: "submenu", label: CONVERT_LABEL });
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
 * disagree; `Record<TextAlignment, CommandId>` is the exhaustiveness check.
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
 * 对齐's three rows, in the command table's order, with `alignment` marked: the value
 * is the named block's own, `left` for the attribute's absence.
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
 * The canvas card's box, in viewport coordinates: only the left edge, which is the one
 * the placement reads.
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
   * The rail's top edge: the top of both controls, which share one line.
   */
  readonly top: number;
}

/**
 * The site geometry the two homes are derived from: the 960px column with `px-4`, the
 * 720px canvas card with `p-5`, and the 92px rail plus its 8px clearance, which the
 * gutter reaches at a 952px viewport.
 */
const CONTENT_COLUMN = 960;
const PAGE_PADDING = 16;
const CANVAS_WIDTH = 720;

/** The gap between the rail and the text measure it never covers. */
const CLEARANCE = 8;

/**
 * The left inset the canvas card carries in the inset home: the rail plus its
 * clearance, read by the card rather than spelled a second time.
 */
export const BLOCK_HANDLE_INSET = BLOCK_RAIL_WIDTH + CLEARANCE;

/** The room the handle keeps from the viewport's edges when it is clamped. */
const EDGE = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(max, min));
}

/**
 * The width of the page gutter beside the canvas at this viewport: at 952px it is
 * exactly 100; at 951 it is 99.5, which cannot hold a 92px rail plus 8px.
 */
function gutterWidth(viewport: Viewport): number {
  const content = Math.min(viewport.width, CONTENT_COLUMN) - 2 * PAGE_PADDING;

  return (content - Math.min(CANVAS_WIDTH, content)) / 2;
}

/**
 * Which home the rail takes at this viewport width: one predicate with two readers,
 * the placement and the canvas card, so the text and the rail cannot move to
 * different homes.
 */
export function blockHandleHome(viewport: Viewport): BlockHandleHome {
  return gutterWidth(viewport) >= BLOCK_RAIL_WIDTH + CLEARANCE ? "gutter" : "inset";
}

/**
 * Where the rail sits beside a block: in the gutter it ends 8px left of the canvas, in
 * the inset it starts on the canvas's own left edge, and vertically the pair is
 * centred on a block shorter than 44px and top-aligned otherwise.
 *
 * The pair is clamped as a pair, below the viewport's top and below `band` — the
 * pinned row's bottom edge — so neither control is lost off screen and a block above
 * the band moves both down together.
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
 * The gap a block dropped at `pointerY` would land in: an insertion index counted
 * before the dragged block is taken out, with each block's midpoint deciding the
 * boundary.
 */
export function dropBoundary(blocks: readonly BlockBand[], pointerY: number): number {
  return blocks.filter((block) => (block.top + block.bottom) / 2 < pointerY).length;
}

/**
 * The index a block dragged from `from` ends at after the removal shifts it: a block
 * dropped after the last one lands at `boundary - 1`, and dropping it above or below
 * itself is no move.
 */
export function moveBlockIndex(from: number, boundary: number): number {
  if (boundary === from || boundary === from + 1) return from;

  return boundary > from ? boundary - 1 : boundary;
}

/**
 * The block a pointer at `pointerY` names: the drop boundary read as a block, so the
 * margin between two blocks still names one.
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
 * The last top-level block that starts at or before `pos`, or `null` when the document
 * has no block: a position the rail names is re-resolved against the document a menu is
 * about to act on, because the document can change under a still pointer.
 *
 * `null` opens nothing rather than an empty card; the page cannot produce a document
 * with no block, but the function's contract has to give that answer.
 */
export function blockPositionAt(doc: ProseMirrorNode, pos: number): number | null {
  let found: number | null = null;

  doc.forEach((_node, offset) => {
    if (offset <= pos) found = offset;
  });

  return found;
}
