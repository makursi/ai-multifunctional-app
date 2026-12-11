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
 * What each command of the table does, as one TipTap chain: the only executor map, so a command
 * behaves the same in every surface, and `Record<Exclude<CommandId, "link" | "image" | "table">>`
 * makes a table row with no handler a `tsc` error.
 *
 * 链接, 图片 and 表格 are an interface rather than a chain, so `runCommand` answers `false` for them
 * and the caller owns the interface.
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
   * Levels 4–6: the same `toggleHeading` chain as the first three — the table gained rows, not the
   * schema a node. `Heading` keeps its default six levels, because `levels` is a renderer that would
   * paint an out-of-range level as `<h1>`.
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
   * Alignment's three rows. Left is the attribute's absence, so the left row unsets it rather than
   * writing `style="text-align: left"`.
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
 * Whether each command of the table can act at the caret: the slash menu's second filter, a mirrored
 * executor map so a command cannot gain an executor without a check.
 *
 * TipTap's own `can()` answers, because it runs the transaction without dispatching it. Three
 * exceptions are decisions: the three list rows are withheld on a heading, and 正文 is an `||`
 * because `setParagraph` on a paragraph changes nothing yet the row must stay
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
   * The three list rows are withheld on a heading by decision, not by `can()`: a dispatched
   * `toggleList` would clear the heading first, which is not the conversion the label names.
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
 * Run one command on the editor; `false` means the command needs an interface of its own — 链接,
 * 图片 or 表格 — and the caller owns it.
 */
export function runCommand(editor: Editor, id: CommandId): boolean {
  if (id === "link" || id === "image" || id === "table") return false;

  EXECUTORS[id](editor);
  return true;
}

/**
 * Whether one command-table row can act at the caret. 图片 and 表格 are interface rows that insert
 * everywhere, so they answer `true`; 链接 is interface-shaped and not a slash row, and answers
 * `false`.
 */
export function canRunCommand(editor: Editor, id: CommandId): boolean {
  if (id === "image" || id === "table") return true;
  if (id === "link") return false;

  return CAN_RUN[id](editor);
}

/**
 * Insert a table of the given size, with a header row.
 *
 * Where it goes is `insertionPointAfterSelectedNode`'s question: a selected node gets
 * `insertContentAt` after itself, because `insertTable` would replace it, and a caret keeps the plain
 * command. The selected-node branch has no page entrance, but it stays as the function's contract
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
 * What each contextual table action does: a second map because these act on the table the caret is
 * in, and `Record<TableOperationId, ...>` is the exhaustiveness check the menu relies on.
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
   * 删除表格 leaves a paragraph behind because StarterKit's `TrailingNode` appends one whenever the
   * document's last block is not a paragraph, so the command is the extension's own `deleteTable`.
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
 * A top-level block of the document: what it is, where it starts, and which of the document's blocks
 * it is. `index` is what the move arithmetic and the menu's disabled ends use.
 */
export interface TopLevelBlock {
  readonly index: number;
  readonly node: ProseMirrorNode;
  readonly pos: number;
}

/**
 * Every top-level block of the document, in document order: one walk, so the menu's index of a block
 * is the index the move arithmetic uses.
 */
export function topLevelBlocks(doc: ProseMirrorNode): readonly TopLevelBlock[] {
  const blocks: TopLevelBlock[] = [];

  doc.forEach((node, offset, index) => blocks.push({ index, node, pos: offset }));

  return blocks;
}

/**
 * The top-level block that starts at `pos`, or `null` when no block does: a position inside a block
 * is not one, and answering `null` turns that mistake into nothing rather than a wrong deletion.
 */
function blockAt(doc: ProseMirrorNode, pos: number): TopLevelBlock | null {
  return topLevelBlocks(doc).find((block) => block.pos === pos) ?? null;
}

/**
 * The words a block holds, as 拷贝文字 hands them to the clipboard: the block's own text with a
 * newline between its blocks, and nothing for a leaf.
 */
export function blockText(node: ProseMirrorNode): string {
  return node.textBetween(0, node.content.size, "\n", "");
}

/**
 * Put an empty paragraph above the block at `pos` and leave the caret in it: how 在上方插入 turns a
 * chosen construct into a block above the named one.
 *
 * It runs only when a row is applied, so dismissing the menu leaves no stray `/` and no empty
 * paragraph. 图片 does not ask for it, because a block-level image inserts at a document position.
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
 * Put the selection inside the named block, unless it is already there: a text block takes a caret at
 * its start and a leaf a node selection, and an existing selection inside the block is left alone.
 */
function selectBlock(editor: Editor, block: TopLevelBlock): void {
  const { from, to } = editor.state.selection;
  const inside = from >= block.pos && to <= block.pos + block.node.nodeSize;

  if (inside) return;

  if (block.node.isTextblock) editor.commands.setTextSelection(block.pos + 1);
  else editor.commands.setNodeSelection(block.pos);
}

/**
 * Run a command-table command on the block at `pos` rather than on wherever the selection happens to
 * be: the block menu's rows name a block the caret may not be in, so the selection moves first.
 */
export function runCommandOnBlock(editor: Editor, id: CommandId, pos: number): void {
  const block = blockAt(editor.state.doc, pos);
  if (block === null) return;

  selectBlock(editor, block);
  runCommand(editor, id);
}

/**
 * The conversion row that names the selection's construct, or `null` when none does: the outermost
 * convertible node the selection starts in, confirmed by TipTap's own active test, which requires
 * the matched range to cover the whole selection.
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
 * 对齐's row: the named block's alignment, in its own history group.
 *
 * `setTextAlign` writes an attribute, and ProseMirror folds a change made inside its 500ms window
 * into the typing's undo step, so without the group one 撤销 would take the paragraph's words with
 * the alignment.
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
 * Where a block of `nodeSize` starts after `count` top-level children of `doc`: the sum of the sizes
 * before it, after the source was removed.
 */
function positionAfter(doc: ProseMirrorNode, count: number): number {
  let pos = 0;

  for (let index = 0; index < count; index++) pos += doc.child(index).nodeSize;

  return pos;
}

/**
 * Move the block at `pos` to a drop boundary, in one transaction: `boundary` is counted before the
 * block is taken out, so the insertion point is `moveBlockIndex(from, boundary)`.
 *
 * `closeHistory` opens a group so one 撤销 puts the block back; the caret follows the block when it
 * was inside it, and a gesture on another block must not move the visitor's caret.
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
 * Delete the block at `pos` in one transaction, leaving the caret where the visitor can write:
 * `Selection.near` because the mapped position after a deletion is not always a text position, and
 * `TrailingNode` puts a paragraph back when the last block was not one.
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
 * The answer a block action hands back to the menu; only 拷贝文字 needs it, because a clipboard write
 * settles asynchronously and can be refused.
 */
export interface BlockOperationHandlers {
  /** The clipboard write settled: `true` written, `false` refused. */
  readonly onClipboardResult: (written: boolean) => void;
}

/**
 * Insert a copy of the block at `pos` directly after itself, in one transaction, in its own history
 * group: the copy is the node's own JSON, so words, marks, type and attributes are identical.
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
 * 清除格式: `clearNodes` plus `unsetAllMarks` across the named block's range, in one chain and one
 * history group, so one 撤销 puts the node type and the marks back together.
 */
function resetBlockFormat(editor: Editor, pos: number): void {
  const source = blockAt(editor.state.doc, pos);
  if (source === null) return;

  const from = source.pos + 1;
  const to = source.pos + source.node.nodeSize - 1;

  /*
   * Close the previous history group before the reset, so one 撤销 puts the marks and the node type
   * back as this action changed them rather than taking the preceding edit with it.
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
 * 清空表格内容: every cell emptied to one empty paragraph, from the last to the first, in one
 * transaction; the table's frame stays, because 删除表格 keeps its own meaning.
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
 * 拷贝文字: the named block's text through the browser's clipboard. A refused write travels to the
 * menu, which paints the copy layer's sentence; a block with no words never reaches here.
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
 * What each block-menu operation does, as one transaction on the block it names: a second map because
 * these act on one block rather than the document-wide selection, and only the block menu reaches
 * them.
 *
 * 代码语言 is excluded: it opens a form rather than running a transaction. The two moves are one
 * arithmetic with a direction, the same boundary the drag computes with a pointer.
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
     * A stored picture's bytes are fetched, so this action settles asynchronously; the row has no line
     * to report a failure on, and the focus move does not wait for the file.
     */
    void downloadImageSource(alt, src).catch(() => {});
    editor.view.focus();
  },
  "clear-table": (editor, pos) => clearTableCells(editor, pos),
};

/**
 * 代码语言's 应用: the named code block's language set to the field's answer, in one transaction with
 * its own history group; `null` clears the attribute rather than storing an empty value.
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
