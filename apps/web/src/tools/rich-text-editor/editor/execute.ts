import { createTable } from "@tiptap/extension-table";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";

import type { ExecutedBlockOperationId } from "../core/block";
import { moveBlockIndex } from "../core/block";
import { CODE_LANGUAGE_ATTRIBUTE } from "../core/code-language";
import {
  conversionCommands,
  headingCommand,
  headingLevelOf,
  type CommandId,
} from "../core/commands";
import type { TableOperationId, TableSize } from "../core/table";
import { downloadImageSource } from "./download";
import { insertionPointAfterSelectedNode } from "./insertion-point";

/**
 * What each command of the table does, as one TipTap chain.
 *
 * The table says what exists; this map says what it does, and it is the only such
 * map: the pinned toolbar, the slash menu, the selection toolbar and the block
 * menu's block-type rows all run a command through `runCommand` (the last of
 * them through `runCommandOnBlock`, which moves the selection into the named block
 * first), so a command cannot behave one way in one menu and another elsewhere.
 * `Record<Exclude<CommandId, "link" | "image" | "table">, ...>`
 * is the exhaustiveness check TipTap's own commands cannot give: adding an id to
 * the table without a line here is a `tsc` error rather than a control that does
 * nothing.
 *
 * 链接, 图片 and 表格 are the three commands that are not a chain: their behaviour
 * is an interface, so `runCommand` answers `false` for each and the caller owns
 * the interface. 链接 is the field the pinned toolbar and the selection toolbar
 * both open; 图片 is the toolbar's file input, which the slash menu reaches
 * through the surface that owns it; 表格 is the grid picker in
 * `table-control/table-control.tsx`, whose chosen size commits through
 * `insertTable` below. The three are excluded from this map by name, so a fourth
 * interface command is a `tsc` error until someone decides which exclusion list
 * it belongs in.
 */

type ExecutedCommandId = Exclude<CommandId, "link" | "image" | "table">;

const EXECUTORS: Record<ExecutedCommandId, (editor: Editor) => void> = {
  undo: (editor) => {
    editor.chain().focus().undo().run();
  },
  redo: (editor) => {
    editor.chain().focus().redo().run();
  },
  paragraph: (editor) => {
    editor.chain().focus().setParagraph().run();
  },
  "heading-1": (editor) => {
    editor.chain().focus().toggleHeading({ level: 1 }).run();
  },
  "heading-2": (editor) => {
    editor.chain().focus().toggleHeading({ level: 2 }).run();
  },
  "heading-3": (editor) => {
    editor.chain().focus().toggleHeading({ level: 3 }).run();
  },
  /*
   * Levels 4–6 (#234). `toggleHeading` is the same chain the first three use: the
   * fix is that the table now has rows a surface can name, not that the schema
   * gained a node. `Heading` keeps StarterKit's default six levels, because its
   * `levels` option is a renderer rather than a validator — a level outside it
   * would paint as `<h1>`, and a JSON path never reaches `parseHTML`.
   */
  "heading-4": (editor) => {
    editor.chain().focus().toggleHeading({ level: 4 }).run();
  },
  "heading-5": (editor) => {
    editor.chain().focus().toggleHeading({ level: 5 }).run();
  },
  "heading-6": (editor) => {
    editor.chain().focus().toggleHeading({ level: 6 }).run();
  },
  bold: (editor) => {
    editor.chain().focus().toggleBold().run();
  },
  italic: (editor) => {
    editor.chain().focus().toggleItalic().run();
  },
  underline: (editor) => {
    editor.chain().focus().toggleUnderline().run();
  },
  strike: (editor) => {
    editor.chain().focus().toggleStrike().run();
  },
  code: (editor) => {
    editor.chain().focus().toggleCode().run();
  },
  highlight: (editor) => {
    editor.chain().focus().toggleHighlight().run();
  },
  "bullet-list": (editor) => {
    editor.chain().focus().toggleBulletList().run();
  },
  "ordered-list": (editor) => {
    editor.chain().focus().toggleOrderedList().run();
  },
  "task-list": (editor) => {
    editor.chain().focus().toggleTaskList().run();
  },
  /*
   * Alignment's three rows (#230). Left is the absence of the attribute rather
   * than a value it carries, so the left row unsets it: `setTextAlign("left")`
   * would write `style="text-align: left"` and make the same document compare
   * unequal to one that was never aligned.
   */
  "align-left": (editor) => {
    editor.chain().focus().unsetTextAlign().run();
  },
  "align-center": (editor) => {
    editor.chain().focus().setTextAlign("center").run();
  },
  "align-right": (editor) => {
    editor.chain().focus().setTextAlign("right").run();
  },
  blockquote: (editor) => {
    editor.chain().focus().toggleBlockquote().run();
  },
  "code-block": (editor) => {
    editor.chain().focus().toggleCodeBlock().run();
  },
  "horizontal-rule": (editor) => {
    editor.chain().focus().setHorizontalRule().run();
  },
};

/**
 * Whether each command of the table can act at the caret (#299).
 *
 * It is the executor map's counterpart: the same ids, one check each, and the typed
 * record makes a command that gains an executor without a check — or a check
 * without an executor — a `tsc` error. The slash menu reads it when it builds its
 * rows, because a row whose command cannot act at the caret is **absent rather than
 * disabled**: the plugin deletes the typed `/query` before it runs anything, so a
 * visible row that cannot act would only delete the writer's query and write
 * nothing.
 *
 * TipTap's own `can()` is the check, because "can this command change this
 * selection" is exactly its question: it runs the command's transaction without
 * dispatching it, so the schema answers rather than a second list of contexts here.
 * That is what makes 标题 1 absent in a list item's first paragraph (a heading
 * cannot be a list item's first child) while 项目符号列表 stays (it lifts the item
 * out of its list).
 *
 * The three list rows on a heading are the one exception, and it is a decision
 * rather than a `can()` answer (#298): TipTap's `toggleList` clears the heading to
 * a paragraph before it wraps, so a dispatched run would act — but only by
 * replacing the construct the row's label names, which is not the conversion
 * 项目符号列表 / 编号列表 / 任务列表 offers. `can()` answers false only because
 * `clearNodes()` returns early in a dry run, so the three entries below test the
 * heading themselves: the rows stay absent by decision, and a TipTap change cannot
 * silently add them back.
 *
 * 正文 is the other exception, and it is why the entry is an `||` rather than a bare
 * `can()`: `setParagraph` on a block that is already a paragraph changes nothing,
 * so `can()` answers `false` while the row must stay — it names the line's own
 * construct, and a top-level paragraph's fifteen rows are the surface #208 pinned.
 *
 * The rows that are not slash rows are checked too, because this map mirrors the
 * executor map rather than the menu: the menu narrows the table before it asks, so
 * a mark's or a history command's answer is simply never read here.
 */
const CAN_RUN: Record<ExecutedCommandId, (editor: Editor) => boolean> = {
  undo: (editor) => editor.can().undo(),
  redo: (editor) => editor.can().redo(),
  paragraph: (editor) => editor.isActive("paragraph") || editor.can().setParagraph(),
  "heading-1": (editor) => editor.can().toggleHeading({ level: 1 }),
  "heading-2": (editor) => editor.can().toggleHeading({ level: 2 }),
  "heading-3": (editor) => editor.can().toggleHeading({ level: 3 }),
  "heading-4": (editor) => editor.can().toggleHeading({ level: 4 }),
  "heading-5": (editor) => editor.can().toggleHeading({ level: 5 }),
  "heading-6": (editor) => editor.can().toggleHeading({ level: 6 }),
  bold: (editor) => editor.can().toggleBold(),
  italic: (editor) => editor.can().toggleItalic(),
  underline: (editor) => editor.can().toggleUnderline(),
  strike: (editor) => editor.can().toggleStrike(),
  code: (editor) => editor.can().toggleCode(),
  highlight: (editor) => editor.can().toggleHighlight(),
  /*
   * The three list rows are withheld on a heading by decision (#298), not by
   * `can()`: a dispatched `toggleList` would clear the heading to a paragraph
   * first, which is not the conversion the row's label names. `can()` answers
   * false only because `clearNodes()` returns early in a dry run, so the heading
   * test is written out and the rows stay absent by decision rather than by
   * coincidence.
   */
  "bullet-list": (editor) => !editor.isActive("heading") && editor.can().toggleBulletList(),
  "ordered-list": (editor) => !editor.isActive("heading") && editor.can().toggleOrderedList(),
  "task-list": (editor) => !editor.isActive("heading") && editor.can().toggleTaskList(),
  "align-left": (editor) => editor.can().unsetTextAlign(),
  "align-center": (editor) => editor.can().setTextAlign("center"),
  "align-right": (editor) => editor.can().setTextAlign("right"),
  blockquote: (editor) => editor.can().toggleBlockquote(),
  "code-block": (editor) => editor.can().toggleCodeBlock(),
  "horizontal-rule": (editor) => editor.can().setHorizontalRule(),
};

/**
 * Run one command on the editor.
 *
 * `true` means this function ran it. `false` means the command needs an interface
 * of its own — 链接, 图片 or 表格 — and the caller is the one that owns that
 * interface.
 */
export function runCommand(editor: Editor, id: CommandId): boolean {
  if (id === "link" || id === "image" || id === "table") return false;

  EXECUTORS[id](editor);
  return true;
}

/**
 * Whether one command-table row can act at the caret (#299).
 *
 * 图片 and 表格 are the two interface rows the slash menu offers (#216, #217).
 * Neither runs a chain, and neither is filtered: their insert lands at every caret
 * the menu opens at, because a block inserted into a text block splits it and every
 * eligible block's container accepts a table or an image. 分隔线 is an insert as
 * well but an executed id, so its own entry above answers for it.
 *
 * 链接 is the third interface-shaped command and is not a slash row at all — the
 * toolbar and the selection row open its field — so it is answered here rather than
 * looked up in the map, which is keyed by the ids that have a chain.
 */
export function canRunCommand(editor: Editor, id: CommandId): boolean {
  if (id === "image" || id === "table") return true;
  if (id === "link") return false;

  return CAN_RUN[id](editor);
}

/**
 * Insert a table of the given size, with a header row.
 *
 * This is the table command's one insert path. Since #250 it has one entrance —
 * the slash menu's 表格 row, which applies the documented default
 * (`TABLE_DEFAULT_SIZE`) — because the grid picker that used to choose a size was
 * deleted with the 10 × 10 choice it offered. The first row is a header because
 * both writers treat the first row as the header row (#219/#220) and the spec gives
 * no cell styling with which to mark one later.
 *
 * Where the table goes is `insertionPointAfterSelectedNode`'s question, and the
 * answer is what #217's own gate case taught: an image insert leaves that image
 * selected (#216's transaction, deliberately, because it is how the next insert
 * appends), and `insertTable` replaces whatever the selection is — so a table
 * inserted while the image was still selected replaced the picture and the export
 * carried a table with no image. A selected node therefore gets `insertContentAt`
 * with the extension's own `createTable`, which inserts *after* it; a caret or a
 * range keeps the plain command, because there the selection is where the visitor
 * wants the grid and replacing it is the ordinary insert.
 *
 * The selected-node branch has no page entrance since #250: both remaining
 * entrances — the slash menu and 在上方插入's 插入内容 menu — arrive with a caret
 * (`apply-slash-command.ts` deletes the `/query` range, and `insertParagraphAbove`
 * sets a text selection in the paragraph it just made). It stays as the function's
 * contract for a caller that inserts without moving the caret, and the gate's case
 * that used to prove it now asserts the reachable outcome instead: an image and a
 * table inserted through the page's own surfaces coexist in the canvas and in both
 * exports.
 *
 * The extension is configured with `resizable: false` in `RichTextEditor.tsx`: the
 * spec excludes column widths and free drag-to-resize, so the grid this inserts is
 * fixed.
 */
export function insertTable(editor: Editor, { columns, rows }: TableSize): void {
  const insertionPoint = insertionPointAfterSelectedNode(editor);
  const insert =
    insertionPoint === null
      ? editor.chain().focus().insertTable({ cols: columns, rows, withHeaderRow: true })
      : editor
          .chain()
          .focus()
          .insertContentAt(insertionPoint, createTable(editor.schema, rows, columns, true));

  insert.run();
}

/**
 * What each contextual table action does.
 *
 * It is a second map because it is a second menu: these seven act on the table the
 * caret is in, not on the document, so they are not rows of the command table and
 * are unreachable from the toolbar at rest. The menu is the one surface that draws
 * them; `Record<TableOperationId, ...>` is the exhaustiveness check it relies on.
 */
const TABLE_EXECUTORS: Record<TableOperationId, (editor: Editor) => void> = {
  "add-row-before": (editor) => {
    editor.chain().focus().addRowBefore().run();
  },
  "add-row-after": (editor) => {
    editor.chain().focus().addRowAfter().run();
  },
  "add-column-before": (editor) => {
    editor.chain().focus().addColumnBefore().run();
  },
  "add-column-after": (editor) => {
    editor.chain().focus().addColumnAfter().run();
  },
  "delete-row": (editor) => {
    editor.chain().focus().deleteRow().run();
  },
  "delete-column": (editor) => {
    editor.chain().focus().deleteColumn().run();
  },
  /*
   * 删除表格 leaves a paragraph behind because StarterKit's `TrailingNode` does:
   * its plugin appends an empty paragraph whenever the document's last block is
   * not one, and the transaction that removes the table is immediately followed by
   * one that puts a paragraph back. The command is therefore the extension's own
   * `deleteTable` and nothing else — the append this entry used to carry could
   * never run, because by the time the state was read there was always a paragraph.
   * The gate proves the outcome rather than the mechanism: one empty paragraph is
   * left, and the caret types in it.
   */
  "delete-table": (editor) => {
    editor.chain().focus().deleteTable().run();
  },
};

/** Run one contextual table action. */
export function runTableOperation(editor: Editor, id: TableOperationId): void {
  TABLE_EXECUTORS[id](editor);
}

/**
 * A top-level block of the document: what it is, where it starts, and which of the
 * document's blocks it is.
 *
 * `pos` is a document position at a node boundary, which is what a caret's
 * `$from.before(1)` and a pointer's measured block both give. `index` is the same
 * block counted among the document's top-level children, which is what the move
 * arithmetic and the menu's two disabled ends are about.
 */
export interface TopLevelBlock {
  readonly index: number;
  readonly node: ProseMirrorNode;
  readonly pos: number;
}

/**
 * Every top-level block of the document, in document order.
 *
 * The block menu's snapshot, the block arithmetic and the two operations all need
 * the same walk, so it is one function rather than a `doc.forEach` at each call
 * site: a second copy is a second answer to "what is a top-level block", and the
 * menu's index of a block has to be the index the move arithmetic uses.
 */
export function topLevelBlocks(doc: ProseMirrorNode): readonly TopLevelBlock[] {
  const blocks: TopLevelBlock[] = [];

  doc.forEach((node, offset, index) => blocks.push({ index, node, pos: offset }));

  return blocks;
}

/**
 * The top-level block that starts at `pos`, or `null` when no block does.
 *
 * A block operation always arrives with a position a block starts at — the caret's
 * `$from.before(1)` for a menu action, a measured child's offset for a drag — so
 * this is the one place that turns such a position into the node and index the
 * arithmetic needs. A position inside a block is not one: the operations act on
 * whole blocks, and a caller that handed over a text position has already made a
 * mistake that this guard turns into nothing rather than into a wrong deletion.
 */
function blockAt(doc: ProseMirrorNode, pos: number): TopLevelBlock | null {
  return topLevelBlocks(doc).find((block) => block.pos === pos) ?? null;
}

/**
 * The words a block holds, as 拷贝文字 hands them to the clipboard (#236).
 *
 * It is the block's own text with a newline between its blocks — a list's items,
 * a table's cells and a quote's paragraphs each keep a line of their own — and
 * nothing for a leaf such as an image or a rule, because there are no words to
 * copy from those. One definition, because the row's disabled state (does this
 * block have words?) and the executor's payload have to be the same answer.
 */
export function blockText(node: ProseMirrorNode): string {
  return node.textBetween(0, node.content.size, "\n", "");
}

/**
 * Put an empty paragraph above the block at `pos` and leave the caret in it
 * (#236).
 *
 * It is how 在上方插入 turns a construct chosen from the slash menu into a block
 * *above* the named one: the menu's rows are commands that produce a block at the
 * selection, so the selection is a fresh paragraph one place higher before the
 * command runs. The insertion is one transaction with the selection move, so the
 * paragraph arrives already focused.
 *
 * It runs only when a row is applied. The menu itself never touches the document,
 * which is what makes dismissing it — Escape or a press outside — leave the
 * document exactly as it was: no stray `/`, no empty paragraph.
 *
 * 图片 is the one row that does not ask for it (#242): a block-level image is
 * `insertContentAt`'s ordinary insert at a document position, so that row names the
 * block to the picker instead and the paragraph would only have been a leftover on
 * a dismissed dialog. 表格 still lands in this paragraph, which the table replaces.
 */
export function insertParagraphAbove(editor: Editor, pos: number): boolean {
  const target = blockAt(editor.state.doc, pos);
  if (target === null) return false;

  editor
    .chain()
    .focus()
    .insertContentAt(target.pos, { type: "paragraph" })
    .setTextSelection(target.pos + 1)
    .run();

  return true;
}
/**
 * Put the selection inside the named block, unless it is already there (#229, #249).
 *
 * The step every action that names a block shares: a handle can name a block the
 * caret is not in — it follows the pointer — so the command that follows has to act
 * on that block rather than on wherever the visitor last clicked. A text block takes
 * a caret at its start and a leaf node takes a node selection, which is the only
 * selection a picture or a rule can carry.
 *
 * An existing selection that is already inside the block is left alone, because then
 * the command means what the caret says rather than what the menu says. That is why
 * this answers nothing: the caller does not need to know which of the two happened,
 * only that the selection is now where the block is.
 *
 * It was written twice — once in `runCommandOnBlock` and once in `alignBlock`, which
 * is the same first half plus a history group — until #253's review. The two are one
 * shape, so the shape is here.
 */
function selectBlock(editor: Editor, block: TopLevelBlock): void {
  const { from, to } = editor.state.selection;
  const inside = from >= block.pos && to <= block.pos + block.node.nodeSize;

  if (inside) return;

  if (block.node.isTextblock) editor.commands.setTextSelection(block.pos + 1);
  else editor.commands.setNodeSelection(block.pos);
}

/**
 * Run a command-table command on the block at `pos` rather than on wherever the
 * selection happens to be (#229).
 *
 * The block menu's block-type rows are the table's own `block` rows, so they run
 * through `runCommand` like every other surface's commands; what differs is which
 * block they apply to. A handle can name a block the caret is not in — it follows
 * the pointer — so the selection is moved into the named block first.
 */
export function runCommandOnBlock(editor: Editor, id: CommandId, pos: number): void {
  const block = blockAt(editor.state.doc, pos);
  if (block === null) return;

  selectBlock(editor, block);
  runCommand(editor, id);
}

/**
 * The conversion row that names the selection's construct, or `null` when none does
 * (#286).
 *
 * The set of constructs is the command table's own `convertsBlock` rows, so there is
 * no second list: the six non-heading rows name their node in `block`, and the six
 * heading rows need their level as well — `core/commands.ts`'s `headingLevelOf` is
 * the inverse of the mapping `headingCommand` already reads, so the level↔row fact
 * stays in one place.
 *
 * The candidate is the **outermost** convertible node the selection starts in, not its
 * immediate parent: a paragraph inside a list item or a quote is that construct's
 * content, so the row that names the block is the list's or the quote's, and a
 * paragraph in a table cell (a table is no conversion construct) is its own. The row
 * is only returned when TipTap's own active test agrees, and that test requires the
 * matched node ranges to cover the whole selection: a selection spanning a heading and
 * a paragraph therefore marks nothing, and the mixed case needs no rule of ours.
 */
export function activeConversionCommand(editor: Editor): CommandId | null {
  const { selection } = editor.state;
  const convertible = new Set<string>(conversionCommands().map((command) => command.block));

  let found: ProseMirrorNode | null = null;
  for (let depth = 1; depth <= selection.$from.depth; depth += 1) {
    const node = selection.$from.node(depth);
    if (convertible.has(node.type.name)) {
      found = node;
      break;
    }
  }
  if (found === null) return null;

  const node: ProseMirrorNode = found;
  const command =
    node.type.name === "heading"
      ? conversionCommands().find((one) => one.id === headingCommand(Number(node.attrs.level ?? 1)))
      : conversionCommands().find((one) => one.block === node.type.name);
  if (command === undefined) return null;

  if (command.block === "heading") {
    const level = headingLevelOf(command.id);
    return level !== null && editor.isActive("heading", { level }) ? command.id : null;
  }

  return editor.isActive(command.block) ? command.id : null;
}

/**
 * 对齐's row: the named block's alignment, in its own history group (#249).
 *
 * It is `runCommandOnBlock`'s selection move, then the group the block operations
 * open, then the command table's own executor for the value, so `left` still clears
 * the attribute rather than storing it.
 *
 * The group is the whole point of the separate function: `setTextAlign` writes an
 * attribute, and ProseMirror folds a change made inside its 500ms window into the
 * typing's undo step, so the menu's row pressed right after typing would make "one
 * 撤销 puts the alignment back" take the paragraph's words as well — which the
 * ticket's acceptance criterion says has to mean the alignment. The moves,
 * 清除格式, 复制块, 清空表格内容 and 代码语言 all open one for the same reason; a
 * conversion does not, because 转换为's subject is the block's construct and the
 * ticket that moved alignment left its transaction alone.
 */
export function alignBlock(editor: Editor, id: CommandId, pos: number): void {
  const block = blockAt(editor.state.doc, pos);
  if (block === null) return;

  selectBlock(editor, block);

  const close = editor.state.tr;
  closeHistory(close);
  editor.view.dispatch(close);

  runCommand(editor, id);
}

/**
 * Where a block of `nodeSize` starts after `count` top-level children of `doc`.
 *
 * A document position is the sum of the sizes before it; the move needs the
 * position a block lands at in the document left after the source was removed,
 * and this is that sum written once instead of at each call site.
 */
function positionAfter(doc: ProseMirrorNode, count: number): number {
  let pos = 0;

  for (let index = 0; index < count; index++) pos += doc.child(index).nodeSize;

  return pos;
}

/**
 * Move the block at `pos` to a drop boundary, in one transaction.
 *
 * `boundary` is the index of the gap the block was dropped in, counted **before**
 * the block is taken out (`core/block.ts`'s `dropBoundary`). The deletion shifts
 * every index after the source down by one, so the insertion point is
 * `moveBlockIndex(from, boundary)`, not `boundary` — the case the pure module
 * exists for.
 *
 * Both steps are in one transaction, which is the ticket's requirement: one 撤销
 * puts the block back. `closeHistory` opens a history group first, for the reason
 * 删除 in the image panel does: ProseMirror merges a change into the previous undo
 * step when it happens soon after and touches adjacent content, so without the
 * group a drag right after typing could be undone together with the typing.
 *
 * The caret follows the block when it was inside it. A drag that names a block the
 * caret is not in leaves the caret where it was, mapped through the moved text —
 * a pointer gesture on one block must not move the visitor's caret in another.
 */
export function moveBlockToBoundary(editor: Editor, pos: number, boundary: number): void {
  const { state, view } = editor;
  const source = blockAt(state.doc, pos);
  if (source === null) return;

  const target = moveBlockIndex(
    source.index,
    Math.max(0, Math.min(boundary, state.doc.childCount)),
  );
  if (target === source.index) return;

  const { selection } = state;
  const blockEnd = source.pos + source.node.nodeSize;
  const contentStart = source.pos + 1;
  const caretInside = selection.from >= source.pos && selection.to <= blockEnd;
  const nodeSelected = selection instanceof NodeSelection && selection.from === source.pos;
  const anchorOffset = Math.max(
    0,
    Math.min(selection.anchor - contentStart, source.node.content.size),
  );
  const headOffset = Math.max(0, Math.min(selection.head - contentStart, source.node.content.size));

  const tr = state.tr;
  closeHistory(tr);
  tr.delete(source.pos, blockEnd);
  const insertPos = positionAfter(tr.doc, target);
  tr.insert(insertPos, source.node);

  if (nodeSelected) {
    tr.setSelection(NodeSelection.create(tr.doc, insertPos));
  } else if (caretInside) {
    tr.setSelection(
      TextSelection.create(tr.doc, insertPos + 1 + anchorOffset, insertPos + 1 + headOffset),
    );
  }

  view.dispatch(tr);
  view.focus();
}

/**
 * Delete the block at `pos` in one transaction, leaving the caret in a block that
 * can be typed in.
 *
 * The group is opened for the reason the move opens one. When the caret was in the
 * deleted block the selection is placed with `Selection.near`, because the mapped
 * position after a deletion is the boundary itself and that is not always a text
 * position — the editor has to end up somewhere the visitor can write. A document
 * whose last block was not a paragraph gets one back from StarterKit's own
 * `TrailingNode`, the way 删除表格 does, so "delete the only paragraph" leaves a
 * paragraph rather than a heading with nowhere to type below it.
 */
function deleteBlock(editor: Editor, pos: number): void {
  const { state, view } = editor;
  const source = blockAt(state.doc, pos);
  if (source === null) return;

  const blockEnd = source.pos + source.node.nodeSize;
  const caretInside = state.selection.from >= source.pos && state.selection.to <= blockEnd;

  const tr = state.tr;
  closeHistory(tr);
  tr.delete(source.pos, blockEnd);

  if (caretInside) {
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(source.pos, tr.doc.content.size)), 1));
  }

  view.dispatch(tr);
  view.focus();
}

/**
 * The answer a block action has to hand back to the menu (#236).
 *
 * Only 拷贝文字 needs it: every other action's outcome is visible in the document,
 * while a clipboard write settles asynchronously and can be refused. The menu owns
 * the sentence and this module owns the write, so the result travels through one
 * callback rather than through a second copy of the copy layer's wording.
 */
export interface BlockOperationHandlers {
  /** The clipboard write settled: `true` written, `false` refused. */
  readonly onClipboardResult: (written: boolean) => void;
}

/**
 * Insert a copy of the block at `pos` directly after itself, in one transaction
 * (#236).
 *
 * The copy is the node's own JSON — no id, no second store — so its words, marks,
 * type and attributes are identical by construction, and it lands immediately
 * after the original where a visitor expects a duplicate. The history group is
 * opened first for the reason the moves open one: a duplicate right after typing
 * would otherwise be merged into the typing's undo step, and "one 撤销 removes the
 * copy" is the ticket's claim about the action.
 */
function duplicateBlock(editor: Editor, pos: number): void {
  const { state, view } = editor;
  const source = blockAt(state.doc, pos);
  if (source === null) return;

  const tr = state.tr;
  closeHistory(tr);
  tr.insert(source.pos + source.node.nodeSize, source.node.copy(source.node.content));
  view.dispatch(tr);
  view.focus();
}

/**
 * 清除格式: `clearNodes` plus `unsetAllMarks` across the named block's range
 * (#236).
 *
 * The selection is moved to cover the block's content first, because the two
 * commands act on the selection: `clearNodes` turns the block itself — a heading,
 * a quote, a list — back into plain paragraphs, and `unsetAllMarks` strips the
 * inline marks from the words. One chain is one transaction, so one 撤销 puts the
 * node type and the marks back together; a mark-only reset would leave a heading
 * behind and a node-only reset would leave bold text in a paragraph.
 *
 * An empty block still goes through `clearNodes`, because a block with no range
 * to select can still be a heading with nothing in it.
 */
function resetBlockFormat(editor: Editor, pos: number): void {
  const source = blockAt(editor.state.doc, pos);
  if (source === null) return;

  const from = source.pos + 1;
  const to = source.pos + source.node.nodeSize - 1;

  /*
   * Close the previous history group before the reset, the way the moves open
   * theirs: a reset pressed soon after a heading change touches the same block, and
   * ProseMirror would fold the two transactions into one undo step. One 撤销 has to
   * put the marks and the node type back *as this action changed them*, not take
   * the preceding edit with it. The empty transaction carries only the
   * close-history mark, so it changes no document.
   */
  const close = editor.state.tr;
  closeHistory(close);
  editor.view.dispatch(close);

  const chain = editor.chain().focus();

  if (from < to) chain.setTextSelection({ from, to });
  else chain.setTextSelection(from);

  chain.clearNodes().unsetAllMarks().run();
}

/**
 * 清空表格内容: every cell of the named table emptied in one transaction (#236).
 *
 * The table's frame is untouched — the rows, the columns and the header row stay,
 * and 删除表格 keeps its own meaning. Each cell's content becomes one empty
 * paragraph, because that is what the schema requires a cell to hold, and the
 * cells are replaced from the last to the first: a replacement can change the
 * size of a cell's content, and earlier coordinates are the ones that stay valid
 * when the later ones are written first.
 *
 * One transaction, so one 撤销 restores every cell's contents together.
 */
function clearTableCells(editor: Editor, pos: number): void {
  const { state, view } = editor;
  const source = blockAt(state.doc, pos);
  if (source === null || source.node.type.name !== "table") return;

  const paragraph = state.schema.nodes.paragraph;
  if (paragraph === undefined) return;

  const cells: { readonly node: ProseMirrorNode; readonly pos: number }[] = [];
  source.node.descendants((node, offset) => {
    if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") return true;

    cells.push({ node, pos: source.pos + 1 + offset });

    // A nested table's cells are its own content, and this action empties the
    // table the handle names rather than everything that happens to be inside it.
    return false;
  });

  const tr = state.tr;
  closeHistory(tr);

  for (let index = cells.length - 1; index >= 0; index -= 1) {
    const cell = cells[index];
    if (cell === undefined || cell.node.childCount === 0) continue;

    tr.replaceWith(cell.pos + 1, cell.pos + cell.node.nodeSize - 1, paragraph.create());
  }

  view.dispatch(tr);
  view.focus();
}

/**
 * 拷贝文字: the named block's text through the browser's clipboard (#236).
 *
 * The write is asynchronous and can be refused — a permission the visitor
 * dismissed, an insecure context where the API does not exist — so the answer
 * travels to the menu, which paints the copy layer's sentence on the line an
 * image refusal already uses. A block with no words never reaches this function:
 * the row is disabled and says why, because a copy that silently copies nothing
 * is the one failure in this menu a visitor cannot see.
 */
function copyBlockText(editor: Editor, pos: number, handlers: BlockOperationHandlers): void {
  const source = blockAt(editor.state.doc, pos);
  if (source === null) return;

  const text = blockText(source.node);
  if (text.trim() === "") return;

  editor.view.focus();

  const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
  if (clipboard === undefined || typeof clipboard.writeText !== "function") {
    handlers.onClipboardResult(false);
    return;
  }

  void clipboard.writeText(text).then(
    () => handlers.onClipboardResult(true),
    () => handlers.onClipboardResult(false),
  );
}

/**
 * What each block-menu operation does, as one transaction on the block it names.
 *
 * It is a second executor map for the reason the table's seven are: these act on
 * one block rather than on the document-wide selection the command table's
 * commands act on, they are reachable from the block menu alone, and the toolbar
 * never renders them. `Record<ExecutedBlockOperationId, ...>` is the
 * exhaustiveness check the menu relies on: a row can never be drawn with no action
 * behind it. 代码语言 is the one block row that is an interface rather than a
 * transaction — pressing it opens the one-field form whose 应用 calls
 * `setBlockLanguage` below — so it is excluded from this map's key the way 链接,
 * 图片 and 表格 are excluded from the command map's, rather than entered here with
 * nothing to run.
 *
 * The two moves are one arithmetic with a direction — 上移 drops the block at its
 * own index (before the previous block) and 下移 at its index plus two (after the
 * next one), which is the same boundary the drag computes with a pointer. The six
 * actions #236 adds are block operations in the same sense: each one reads the
 * named block's own node and changes that node or its contents, never wherever a
 * caret happens to be.
 */
const BLOCK_EXECUTORS: Record<
  ExecutedBlockOperationId,
  (editor: Editor, pos: number, handlers: BlockOperationHandlers) => void
> = {
  "move-up": (editor, pos) => {
    const source = blockAt(editor.state.doc, pos);
    if (source === null) return;

    moveBlockToBoundary(editor, pos, Math.max(source.index - 1, 0));
  },
  "move-down": (editor, pos) => {
    const source = blockAt(editor.state.doc, pos);
    if (source === null) return;

    moveBlockToBoundary(editor, pos, Math.min(source.index + 2, editor.state.doc.childCount));
  },
  delete: (editor, pos) => deleteBlock(editor, pos),
  duplicate: (editor, pos) => duplicateBlock(editor, pos),
  "copy-text": (editor, pos, handlers) => copyBlockText(editor, pos, handlers),
  "reset-format": (editor, pos) => resetBlockFormat(editor, pos),
  "download-image": (editor, pos) => {
    const source = blockAt(editor.state.doc, pos);
    if (source === null || source.node.type.name !== "image") return;

    const alt = typeof source.node.attrs.alt === "string" ? source.node.attrs.alt : "";
    const src = typeof source.node.attrs.src === "string" ? source.node.attrs.src : "";

    /*
     * A stored picture's bytes are fetched through the read route, so this is the
     * one block action that settles asynchronously. The row has no line to report
     * a failure on — 下载图片 writes nothing when it cannot — so the rejection
     * handler is the whole answer, and the focus move does not wait for the file.
     */
    void downloadImageSource(alt, src).catch(() => {});
    editor.view.focus();
  },
  "clear-table": (editor, pos) => clearTableCells(editor, pos),
};

/**
 * 代码语言's 应用: the named code block's language set to the field's answer, in
 * one transaction (#237).
 *
 * `language` is `core/code-language.ts`'s `canonicalCodeLanguage` answer, not the
 * raw field: its `null` for an empty or blank field is what **clears** the
 * attribute, so the Markdown fence carries no info string and the HTML `code` no
 * class rather than an empty one. The row only exists on a code block, but a
 * position that has stopped naming one is guarded here too — the same second-line
 * check the other block operations make.
 *
 * The history group is opened first for the reason the moves open one: a language
 * set right after the code was typed would otherwise fold into the typing's undo
 * step, and one 撤销 would take the code with it.
 */
export function setBlockLanguage(editor: Editor, pos: number, language: string | null): void {
  const source = blockAt(editor.state.doc, pos);
  if (source === null || source.node.type.name !== "codeBlock") return;

  const { state, view } = editor;
  const tr = state.tr;
  closeHistory(tr);
  tr.setNodeAttribute(pos, CODE_LANGUAGE_ATTRIBUTE, language);
  view.dispatch(tr);
  view.focus();
}

/** Run one block-menu operation on the block at `pos`. */
export function runBlockOperation(
  editor: Editor,
  id: ExecutedBlockOperationId,
  pos: number,
  handlers: BlockOperationHandlers,
): void {
  BLOCK_EXECUTORS[id](editor, pos, handlers);
}
