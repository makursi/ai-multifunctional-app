"use client";

import type { Node as ProseMirrorNode, ResolvedPos } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";

import { blockAlignment, type TextAlignment } from "../core/align";
import {
  BLOCK_ALIGN_LABEL,
  BLOCK_HANDLE_LABEL,
  BLOCK_INSERT_LABEL,
  BLOCK_MENU_LABEL,
  BLOCK_OPERATIONS,
  BLOCK_RAIL_GAP,
  BLOCK_RAIL_WIDTH,
  blockAlignRows,
  blockAtPointer,
  blockMenuRows,
  blockPositionAt,
  placeBlockHandle,
  type BlockBand,
  type BlockHandlePlacement,
  type BlockOperationId,
  type BlockSubmenuId,
  type ExecutedBlockOperationId,
} from "../core/block";
import {
  CODE_LANGUAGE_APPLY_LABEL,
  CODE_LANGUAGE_LABEL,
  canonicalCodeLanguage,
  codeLanguageOf,
} from "../core/code-language";
import {
  conversionCommands,
  headingCommand,
  slashCommands,
  type CommandId,
  type CommandSpec,
} from "../core/commands";
import { BLOCK_DISABLED_REASON, CONVERT_LABEL } from "../core/copy";
import type { ImageDestination } from "../core/image";
import { FLOATING_LAYER_Z_INDEX } from "../core/layers";
import {
  alignBlock,
  blockText,
  insertParagraphAbove,
  runBlockOperation,
  runCommandOnBlock,
  setBlockLanguage,
  topLevelBlocks,
} from "../editor/execute";
import { useBlockDrag } from "../hooks/use-block-drag/use-block-drag";
import { useViewportReposition } from "../hooks/use-viewport-reposition/use-viewport-reposition";
import { pinnedRowBand } from "../pinned-row/pinned-row";
import { applySlashCommand } from "../slash-menu/apply-slash-command";
import { SlashMenu, type SlashMenuHandle } from "../slash-menu/slash-menu";
import { firstEnabledRow, stepMenuFocus } from "../value-menu/menu-focus";
import { ValueMenuList } from "../value-menu/value-menu";

/**
 * 块手柄 and 在上方插入: the two controls beside the block a visitor is acting on
 * (#229, #236).
 *
 * The handle is a real `<button>` that is always in the document and always in the
 * tab order. It is placed beside the block holding the caret, and beside the block
 * under the pointer, so a block can be moved, deleted, duplicated, copied,
 * reset or converted without first selecting it. Pressing it opens the 块操作
 * menu; dragging it reorders the document.
 *
 * 在上方插入 is the rail's second control: a 44×44 button to the left of the
 * handle, in the same row, that opens the command table's own 插入内容 menu — the
 * same `SlashMenu` component the `/` gesture draws, with the table's fifteen rows
 * (the `/` menu narrows its rows to the caret's block since #299; this surface
 * always offers all of them) and the same arrow/Enter handling. Its menu opens
 * without a suggestion state and never touches the document: applying a row first
 * inserts an empty paragraph above the named block and then runs that row through
 * `applySlashCommand`, while dismissing the menu — Escape or a press outside —
 * changes nothing. There is no stray `/` and no empty paragraph left behind,
 * because neither is written until a row is chosen.
 * Its popover opens `side="bottom"` (#266): `side="right"` meant "toward the text"
 * while the `+` sat at the top of a column, but in a row the same value would put
 * the menu over its own sibling. The handle's menu keeps its own anchoring, below
 * the grip.
 *
 * 图片 is the one row that writes nothing even then (#242). Its construct arrives in
 * two parts — the row, then a file from the picker — and a block-level image can be
 * inserted at a document position directly, so the paragraph was never needed: the
 * row hands the named block's position to the picker, and the file's arrival is what
 * puts the image above that block. Nothing written is nothing to take back, so a
 * picker the visitor dismisses keeps the promise every other row's dismissal keeps.
 * 表格 keeps the paragraph: a table is inserted at the selection and replaces the
 * empty block it lands in.
 *
 * Both homes come from `core/block.ts` — the page gutter when it is at least the
 * rail's 92px plus 8px of clearance, the canvas's own 100px left inset below that —
 * and the headline promise is the one both homes keep: the rail never covers a
 * glyph of the text it acts on. The rail is one 92×44 row (#266): the insert button
 * on the left and the grip on the right, so the control nearest the text is the one
 * that names the block. Vertically it is centred on a block shorter than itself and
 * shares the top edge with a taller one, and the pinned row's band and the viewport
 * both clamp the whole pair. The geometry is the hit-area Instrument's
 * (`block-handle-clearance`); this component only draws what the pure function
 * returned.
 *
 * The menu is the command table's second surface for block types plus the block's
 * own actions (#236, #237): 上移 / 下移 / 删除, 复制块 / 拷贝文字 / 清除格式, then
 * a hairline, then the rows that open a submenu — 转换为 (#235) where the block can
 * become another, 对齐 (#249) where its type carries the alignment attribute — and
 * the rows a node type adds — 下载图片 for an image, 清空表格内容 for a table, and
 * 代码语言 for a code block, which names the value in force and opens the
 * one-field form (#237). The six actions and the two transactional node rows are
 * a second executor map keyed by `ExecutedBlockOperationId` because they act on
 * the block the handle names rather than on a document-wide selection; 代码语言 is
 * excluded from it for the reason 链接, 图片 and 表格 are excluded from the command
 * map's: pressing it opens an interface, so there is no transaction to run until
 * 应用. The rows of both submenus run the table's own commands, with the selection
 * moved into the named block first (`runCommandOnBlock`, and `alignBlock` for 对齐,
 * which opens a history group so one 撤销 takes the alignment back rather than the
 * words typed before it).
 *
 * 转换为's twelve rows and 对齐's three are the shared "current value" list (#238),
 * not a fourth rendering of a menu: `value-menu/value-menu.tsx` draws the rows,
 * marks the one in force with `aria-current` and walks them with the arrow keys.
 * What stays here is what makes them *submenus*: their trigger is a row of this
 * menu, their column is this card's second column, and ArrowLeft (or Escape)
 * closes one back into the parent rather than out of the menu. The value each
 * submenu marks is the named block's own — the block's type for 转换为, its
 * `textAlign` for 对齐 — rather than the caret's, which is what lets a handle that
 * follows the pointer name a block the caret is not in. The focus rule is the
 * popovers' rule — a commit leaves the focus where the command put it, an outside
 * press leaves it where the visitor put it, and Escape returns it to the trigger,
 * which here is the row that opened the submenu.
 *
 * A pointer drag is the same handle: a press that moves less than 4px is a click
 * that opens the menu, and a press that moves further is a drag. During the drag
 * the source block is dimmed and a 2px ink line marks the drop boundary; the move
 * is applied as one transaction on release (`moveBlockToBoundary`), so one 撤销
 * puts the block back, and Escape cancels without touching the document. There is
 * no ghost following the pointer and no auto-scroll, which is why the spec rejects
 * `@tiptap/extension-drag-handle` and its collaboration peers: this is a rectangle
 * and arithmetic the Tool already owns.
 *
 * That gesture is `hooks/use-block-drag/use-block-drag.ts` (#238): the press, the
 * 4px threshold, pointer capture, the move / up / cancel handlers, the Escape
 * listener, the dimmed source's decoration transaction and the drop line's state
 * live there. This file keeps the surface it is gestured on — placement, hover, the
 * menu and its popovers, and the one `div` the line is drawn with — so the pointer
 * half and the menu half can be read and changed one at a time.
 *
 * It is a floating surface, not a fingerprint anchor: its position follows the
 * caret and the pointer, and a region that moves whenever a visitor hovers is not
 * a region a snapshot can diff (`ui-fingerprint.mjs`). The hit-area Instrument
 * still declares both controls by name, because they are controls the page
 * carries on load.
 */
export interface BlockHandleProps {
  readonly editor: Editor;
  /**
   * The canvas card. Its measured left edge is where the inset home puts the
   * rail, and its width is what the drop line spans; the 100px inset itself is the
   * card's own left padding, from `core/block.ts`'s `BLOCK_HANDLE_INSET` — the same
   * two constants this placement is made of, so the card and the rail cannot land
   * in different homes.
   */
  readonly canvas: RefObject<HTMLDivElement | null>;
  /**
   * 图片's interface, which the insert menu reaches the same way the slash menu
   * does: the file input belongs to the toolbar, so the row asks the surface that
   * owns it. The argument is `core/image.ts`'s destination — 在上方插入 names the
   * block its image goes above, so the picker's at-the-caret shape is not it (#242).
   */
  readonly onImageRequest: (destination: ImageDestination) => void;
  /**
   * The answer to a clipboard write (#236).
   *
   * 拷贝文字's refusal has nowhere else to go: the menu is closed by the time the
   * browser answers the write, and a toast would be a second channel for the same
   * kind of answer. The surface owns the sentence and whether one is already
   * showing, so this hands back the outcome rather than the words.
   */
  readonly onClipboardResult: (written: boolean) => void;
  /**
   * The pinned row's wrapper (#252).
   *
   * Its bottom edge is the usable top of the viewport, so the rail is clamped below
   * it as it is clamped below the viewport's own edge. The band is read here rather
   * than assumed because the row is only pinned once the page has scrolled past it:
   * at the top of the page its bottom is lower, and a block at the canvas's first
   * line must still not put the rail inside the row.
   */
  readonly pinnedRow: RefObject<HTMLDivElement | null>;
}

/**
 * A 44px control's frame: ghost, like every other 44px control on the page (#266).
 *
 * No border and no background at rest; the Button's own ghost variant is the hover
 * surface. The glyph is 18px inside the 44px box. The bordered slab this used to
 * draw was the whole of "too large": the glyph itself rendered at the Button's own
 * 14px font size, so the box looked big because it was the only 44px control on the
 * page with a frame around it.
 */
const HANDLE_CLASS = "touch-target size-11 rounded-md";

/** A block the menu was opened for: enough to run its rows without re-reading a moving caret. */
interface MenuBlock {
  /**
   * The alignment the named block carries, or `null` when its type cannot carry
   * one (#249).
   *
   * It is the *block's* own attribute, not the caret's: the handle may name a block
   * the caret is not in, and 对齐's `aria-current` has to be that block's value.
   * `left` is the absence of the attribute, so a block that can carry one always has
   * a value to name; `null` withholds the row.
   */
  readonly alignment: TextAlignment | null;
  /** How many top-level blocks the document has; the plan disables 下移 on the last. */
  readonly blockCount: number;
  /** Whether the block holds words; 拷贝文字's disabled state depends on it. */
  readonly hasText: boolean;
  readonly index: number;
  /** The code block's language for 代码语言's row, or `null`; every other node answers null. */
  readonly language: string | null;
  /** The ProseMirror node name, which decides whether the plan draws 转换为. */
  readonly node: string;
  readonly pos: number;
  /** The command id of the block's own type, when it is one of the block type rows. */
  readonly type: CommandId | null;
}

/** The top-level block holding the caret. */
function caretBlockPosition(doc: ProseMirrorNode, from: ResolvedPos): number {
  // A text caret is inside a block, so `before(1)` is its top-level start; a node
  // selection on a top-level node (an image, a rule) sits on the document's own
  // boundary and `before(1)` has no depth to reach, so its position is the block's.
  const pos = from.depth > 0 ? from.before(1) : from.pos;

  // The editor's own document always has a block to fall back to; a document that
  // has none answers null from the clamp, and 0 is the position every snapshot
  // resolves to nothing from — the press then opens nothing rather than a card with
  // no rows (#268).
  return blockPositionAt(doc, pos) ?? 0;
}

/** A top-level block's vertical band and the document position it starts at. */
interface MeasuredBlock extends BlockBand {
  readonly pos: number;
}

/** Every top-level block's vertical band and position, in document order. */
function measuredBlocks(editor: Editor): readonly MeasuredBlock[] {
  const blocks: MeasuredBlock[] = [];

  editor.state.doc.forEach((_node, offset) => {
    const dom = editor.view.nodeDOM(offset);
    if (!(dom instanceof HTMLElement)) return;

    const rect = dom.getBoundingClientRect();
    blocks.push({ bottom: rect.bottom, pos: offset, top: rect.top });
  });

  return blocks;
}

/**
 * The block under the pointer at a client y it was last seen at (#268).
 *
 * One definition, two readers: the `pointermove` handler and the editor's own
 * update handler both call this, so a document that changes under a still pointer
 * re-reads the same `measuredBlocks` + `blockAtPointer` pair rather than growing a
 * second rule for what "the block under the pointer" means. `null` is the answer of
 * a document with no block for the rail to name.
 */
function blockUnderPointer(editor: Editor, pointerY: number): number | null {
  const bands = measuredBlocks(editor);
  const index = blockAtPointer(bands, pointerY);

  return index === null ? null : (bands[index]?.pos ?? null);
}

/**
 * A block node's type as the command table names it, or `null` for a type no row
 * offers.
 *
 * The level-to-command mapping is `core/commands.ts`'s, shared with the toolbar's
 * state hook: a heading names its own level's row, including 4–6, so the menu's
 * current-type marker and 转换为's `aria-current` agree with the toolbar rather
 * than inventing an id.
 */
function blockTypeCommand(node: ProseMirrorNode): CommandId | null {
  if (node.type.name === "paragraph") return "paragraph";
  if (node.type.name !== "heading") return null;

  return headingCommand(Number(node.attrs.level ?? 1));
}

export function BlockHandle({
  editor,
  canvas,
  onImageRequest,
  onClipboardResult,
  pinnedRow,
}: BlockHandleProps) {
  const button = useRef<HTMLButtonElement | null>(null);
  const plusButton = useRef<HTMLButtonElement | null>(null);
  const [placement, setPlacement] = useState<BlockHandlePlacement>({
    home: "gutter",
    left: 0,
    top: 0,
  });

  /*
   * The block under the pointer, when it is over the editor.
   *
   * It is deliberately not cleared when the pointer leaves the editor: the handle
   * sits outside the editing surface, and clearing it on the way out would move
   * the control away from the block the visitor is reaching for. The caret's block
   * is the fallback, which is the other half of the ticket's sentence.
   *
   * The pointer's last client y is kept beside it (#268). A hover is a position in
   * one version of the document, and the document can change while the pointer
   * stands still; without the y there is nothing for the update to re-read the
   * hover at. It is the last y *over the editing surface*: the y is dropped when
   * the pointer leaves the editor for the rail or a menu, because there it no
   * longer says where the pointer is, and it is dropped when the pointer leaves the
   * content column. The hover itself is not dropped on the editor's own boundary —
   * that is the rule above, and the two facts are deliberately separate.
   */
  const [hovered, setHovered] = useState<number | null>(null);
  const pointerY = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  const [menuBlock, setMenuBlock] = useState<MenuBlock | null>(null);
  /**
   * Which submenu is open beside the root menu, if any (#235, #249).
   *
   * One slot rather than one boolean per submenu: the card has one second column, so
   * opening 对齐 while 转换为 is open is not a state the menu can be in. It also makes
   * "which row returns the focus" a single value rather than a flag per submenu.
   */
  const [submenu, setSubmenu] = useState<BlockSubmenuId | null>(null);
  const openRef = useRef(false);
  /** Whether 块操作 was open when the press began: a dismissal, not a toggle. */
  const openAtPress = useRef(false);
  const outsidePress = useRef(false);
  const committed = useRef(false);
  /** The 插入内容 menu and whether its close was a row being applied (#236). */
  const insertMenu = useRef<SlashMenuHandle | null>(null);
  const insertCommitted = useRef(false);
  const insertOutsidePress = useRef(false);
  /** The two submenu rows, the triggers and the places a close-into-parent returns to. */
  const convertRow = useRef<HTMLButtonElement | null>(null);
  const alignRow = useRef<HTMLButtonElement | null>(null);
  /** The submenu a close *into* the parent menu returns the focus to, or `null`. */
  const submenuReturn = useRef<BlockSubmenuId | null>(null);
  /** The 代码语言 form's open state and its field (#237). */
  const [languageOpen, setLanguageOpen] = useState(false);
  const [languageDraft, setLanguageDraft] = useState("");
  const reasonId = useId();
  const languageFieldId = useId();

  /*
   * The caret's block, through TipTap's selector: the component re-renders when
   * the caret moves to another block and not on every keystroke, because a
   * keystroke inside the same block leaves the block's start where it was.
   */
  const caret = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      pos: caretBlockPosition(current.state.doc, current.state.selection.$from),
    }),
  });

  const blockPos = hovered ?? caret.pos;
  const blockPosRef = useRef(blockPos);
  blockPosRef.current = blockPos;

  /*
   * A fixed surface placed from the document's own coordinates has to be recomputed
   * when the page scrolls or the window resizes; `hooks/use-viewport-reposition`
   * is the one-per-frame, non-animating signal the other two floating rows use.
   * The drag's own layout pass rides the same commit: its line is a viewport
   * coordinate too, and `hooks/use-block-drag` re-derives it whenever this signal
   * re-renders the component, even though the pointer has not moved.
   */
  useViewportReposition(true);

  /*
   * The pointer gesture (#238): the press, the 4px threshold, pointer capture, the
   * Escape cancel, the dimmed source and the drop line's view. The component owns
   * the surface around it — this is where the one button the gesture is attached to
   * is drawn, and the line's div at the end of the page.
   */
  const drag = useBlockDrag({
    canvas,
    editor,
    measureBlocks: () => measuredBlocks(editor),
    source: blockPosRef,
  });

  /*
   * The hover stays this component's, but the press it must not move the rail under
   * is the gesture's. These are the two stable questions the hook answers from its
   * own refs (`useCallback`ed there), so the listener below can subscribe once
   * instead of being torn down and rebuilt on every hover.
   */
  const { isDragging, isPressing } = drag;

  /*
   * Two passes: draw at the last placement, then measure the block and the canvas
   * before the browser paints and place again, so no frame shows the handle beside
   * the wrong block. It runs after *every* commit rather than on a dependency list
   * because the block moves without a transaction of its own — a wrapped line, the
   * refusal sentence above the canvas, a heading that grew — which is the image
   * panel's reasoning, and `setPlacement` compares before storing so the extra pass
   * settles instead of looping.
   */
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- no list on purpose: the block moves without these values changing (see above), and the equality guard is what ends the chain
  useLayoutEffect(() => {
    const card = canvas.current;
    const dom = editor.view.nodeDOM(blockPos);

    if (card === null) return;

    if (dom instanceof HTMLElement) {
      const block = dom.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const next = placeBlockHandle(
        { bottom: block.bottom, top: block.top },
        { left: box.left },
        { height: window.innerHeight, width: window.innerWidth },
        pinnedRowBand(pinnedRow.current),
      );

      setPlacement((current) =>
        current.home === next.home && current.left === next.left && current.top === next.top
          ? current
          : next,
      );
    }
  });

  /*
   * The block under the pointer.
   *
   * The listener is on the editing surface rather than on the page, because that is
   * where "a block under the pointer" is a thing at all; the handle's own presses
   * and an open menu are excluded so a gesture or a click inside the menu cannot
   * move the surface it is acting through.
   *
   * The hover is cleared when the pointer leaves the page's content column — the
   * shell's 960px column the canvas and its gutter both live in — and only then:
   * the handle is drawn outside the editing surface, so clearing on the editor's own
   * boundary would move the control away before the visitor could reach it. A press
   * in progress and an open menu are not cleared either, for the same reason.
   */
  useEffect(() => {
    const dom = editor.view.dom;
    const column = canvas.current?.parentElement ?? null;

    const onPointerMove = (event: PointerEvent) => {
      if (isDragging() || openRef.current) return;

      pointerY.current = event.clientY;
      const pos = blockUnderPointer(editor, event.clientY);

      setHovered((current) => (current === pos ? current : pos));
    };

    const onPointerLeave = () => {
      if (isPressing() || openRef.current) return;

      pointerY.current = null;
      setHovered(null);
    };

    /*
     * The pointer left the editing surface for the rail or a menu. The hover stays
     * (that is the rule above), but the y it was measured at no longer says where
     * the pointer is, so a document change from here — a row of the menu, most of
     * all — must not re-read the hover and move the rail off the block the visitor
     * is acting on. The next move over the editor puts both facts back.
     */
    const onEditorLeave = () => {
      pointerY.current = null;
    };

    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerleave", onEditorLeave);
    column?.addEventListener("pointerleave", onPointerLeave);

    return () => {
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerleave", onEditorLeave);
      column?.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [canvas, editor, isDragging, isPressing]);

  /*
   * The hover follows the document (#268).
   *
   * `hovered` is a position measured over one version of the document, and the
   * document can change while the pointer does not move: a menu row, an undo, or a
   * selection emptied from the keyboard all rewrite it. Re-measuring at the pointer's
   * last client y is the layer that keeps the rail on the block the visitor is still
   * pointing at — `measuredBlocks` and `blockAtPointer` are the same pair the
   * `pointermove` handler uses, so this does not define "the block under the pointer"
   * a second time. No block under that y clears the hover, which is exactly the rule
   * the caret's block already backs up. Clearing on every change instead would move
   * the rail off the block the pointer is still on, which is the failure this
   * deliberately avoids.
   *
   * The guard on the y is the other half of "still pointing at": the y is only kept
   * while the pointer is over the editing surface, so a menu row that changes the
   * document does not move the rail — the visitor's hand is on the menu, and the
   * block it acts on is the hover that opened it.
   */
  useEffect(() => {
    const onUpdate = () => {
      const y = pointerY.current;
      if (y === null) return;

      const pos = blockUnderPointer(editor, y);

      setHovered((current) => (current === pos ? current : pos));
    };

    editor.on("update", onUpdate);

    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor]);

  /*
   * Opening either menu resolves the block against the document first (#268).
   *
   * The snapshot is the named block's own data, and the position it is built from
   * was read from an older version of the document. `snapshotMenuBlock` re-resolves
   * it, and a position that names no block now is not a menu with no rows: nothing
   * opens, because there is no block the rows could act on. Both entries go through
   * that one answer rather than clamping at their own call sites.
   */
  const showMenu = (next: boolean) => {
    const snapshot = next ? snapshotMenuBlock(editor, blockPosRef.current) : null;
    const opening = next && snapshot !== null;

    openRef.current = opening;
    submenuReturn.current = null;
    setSubmenu(null);
    setLanguageOpen(false);
    if (snapshot !== null) setMenuBlock(snapshot);
    setOpen(opening);
  };

  /*
   * 在上方插入's popover (#236). Opening it snapshots the block the rail is beside,
   * exactly as the handle's menu does; the two entries share `menuBlock` because
   * only one of them can be open at a time, and both mean "the block the rail
   * names". Its own answer to a position that resolves to nothing is the same one:
   * the menu does not open (#268).
   */
  const showInsert = (next: boolean) => {
    if (next) {
      insertCommitted.current = false;

      const snapshot = snapshotMenuBlock(editor, blockPosRef.current);
      if (snapshot === null) {
        setInsertOpen(false);
        return;
      }

      setMenuBlock(snapshot);
    }
    setInsertOpen(next);
  };

  /*
   * The submenu's focus has one departure and one arrival (#235, #249). The arrival
   * is the list's own (`value-menu/value-menu.tsx` focuses its first enabled row when
   * it mounts, the same event the popover's content mounts on); the departure that
   * comes back here is a close **into** the parent, which puts the keyboard back on
   * the row that opened it — 转换为 or 对齐. A close that is not into the parent —
   * applying a row, pressing outside, or the root closing under it — leaves the focus
   * where the operation or the visitor put it. That is the fourth path the three-way
   * root rule did not have; `rules.md` records the answer, and it is the same answer
   * for both submenus rather than a second one for the new one.
   */
  useEffect(() => {
    const back = submenuReturn.current;
    if (submenu !== null || back === null) return;

    submenuReturn.current = null;
    (back === "convert" ? convertRow : alignRow).current?.focus();
  }, [submenu]);

  const closeSubmenu = (id: BlockSubmenuId, returnFocus: boolean): void => {
    submenuReturn.current = returnFocus ? id : null;
    setSubmenu(null);
  };

  const onRootMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      stepMenuFocus(event.currentTarget, event.key === "ArrowDown" ? 1 : -1);
      return;
    }

    // Right opens a submenu from its own row; on any other row it does nothing, so a
    // visitor cannot fall out of the root menu by pressing it. The submenu's own keys
    // — the arrows, ArrowLeft and Escape, the way back into this menu — are the list's.
    if (event.key !== "ArrowRight") return;

    const active = document.activeElement;
    const id: BlockSubmenuId | null =
      active === convertRow.current ? "convert" : active === alignRow.current ? "align" : null;
    if (id === null) return;

    event.preventDefault();
    setSubmenu(id);
  };

  /*
   * A press that moved is not a click, and the browser reports one anyway after a
   * pointerup; the gesture answers that one question — whether this click is a
   * drag's release — and keeps the answer until it is asked. A keyboard's click has
   * no pointerdown before it (`detail` is 0), so it toggles like a button should; a
   * pointer's press opens the menu only when the menu was closed when the press
   * began, because a press on an open menu is how Radix's layer dismisses it and
   * must not immediately reopen it. That press-time fact is this component's,
   * recorded from `openRef` in the same handler that starts the gesture: the hook
   * has no copy of the menu's state.
   */
  const onClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (drag.takeClick()) return;

    if (event.detail === 0) {
      showMenu(!openRef.current);
      return;
    }

    if (!openAtPress.current) showMenu(true);
  };

  /*
   * A row that changes the document, named for what it does rather than for the
   * type of control it is: one runs a block operation (上移 / 下移 / 删除, or a
   * node's 下载图片 / 清空表格内容) through the block executor map, the other
   * converts the block's type through the command table's own executor. Both act on
   * the block the menu was opened for, and both close the menu — the submenu
   * included, because a conversion applies to the same named block the parent was
   * opened for; the flag tells the close that this was a commit, so the focus is
   * left where the command put it rather than pulled back to the handle.
   *
   * 代码语言 is the third kind and does not come through here: its row opens the
   * form whose 应用 is `applyLanguage` below.
   */
  const applyBlockOperation = (id: ExecutedBlockOperationId) => {
    if (menuBlock === null) return;

    committed.current = true;
    runBlockOperation(editor, id, menuBlock.pos, { onClipboardResult });
    showMenu(false);
  };

  /*
   * 代码语言's 应用 (#237).
   *
   * The value written is `core/code-language.ts`'s `canonicalCodeLanguage` answer,
   * not the raw field: trimmed, first word, and `null` for an empty field — which is
   * what clears the attribute, so the fence has no info string and the `code` no
   * class. `setBlockLanguage` writes that answer, so the row, the node and both
   * writers cannot drift.
   *
   * The commit closes both menus. The form has no close handler of its own: it is
   * unmounted with the root menu that contains it, and `setBlockLanguage` has
   * already put the focus in the canvas before that happens, so there is no second
   * hand-back to suppress. The root's `committed` is what keeps its own
   * `onCloseAutoFocus` from pulling the focus back to the handle. A close that is
   * not a commit — Escape, or a press outside — leaves Radix's own hand-back alone
   * (the form's Escape returns the focus to its row).
   */
  const applyLanguage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (menuBlock === null) return;

    committed.current = true;
    setBlockLanguage(editor, menuBlock.pos, canonicalCodeLanguage(languageDraft));
    showMenu(false);
  };

  /*
   * Applying a row of 插入内容 (#236).
   *
   * The same `applySlashCommand` the `/` gesture runs, with one step in front of
   * it: an empty paragraph is inserted above the block the rail names and the
   * caret is put in it, so the construct the row produces is the block *above*
   * rather than a change to the block itself. That step happens here, when a row
   * is chosen, rather than when the menu opens — which is why dismissing the menu
   * never leaves an empty paragraph or a stray `/` behind.
   *
   * 图片 is the row that does not take that step (#242). Its construct arrives in
   * two parts — the press, then a file from the picker — and a block-level image
   * can be inserted at a document position without a paragraph to land in, so the
   * row names the block to the picker and writes nothing. Nothing written is
   * nothing to take back, so a picker the visitor dismisses leaves the document
   * exactly as it was, which is the rule every other row's dismissal keeps.
   * 表格 keeps the paragraph: its table replaces the empty block it is inserted
   * into, so that block is the table's landing point rather than a leftover.
   */
  const applyInsertAbove = (command: CommandSpec) => {
    if (menuBlock === null) return;

    insertCommitted.current = true;

    if (command.id === "image") {
      onImageRequest({ kind: "above", pos: menuBlock.pos });
      /*
       * The row's answer arrives in the canvas, so the canvas is where the focus
       * goes: the press is a commit — Radix must not hand the focus back to the
       * button — and the row that was pressed unmounts with the menu. Nothing here
       * changes the document, and the picker's own close does not move the caret.
       */
      editor.commands.focus();
      setInsertOpen(false);
      return;
    }

    if (insertParagraphAbove(editor, menuBlock.pos)) {
      applySlashCommand(editor, command);
    }
    setInsertOpen(false);
  };

  const onInsertMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (insertMenu.current?.onKeyDown({ event: event.nativeEvent }) === true)
      event.preventDefault();
  };

  /*
   * A row of either submenu: 转换为's twelve or 对齐's three (#235, #249).
   *
   * Both are the command table applied to the block the menu was opened for, so both
   * go through `runCommandOnBlock` — the selection is moved into that block first, and
   * the table's own executor runs the command. A conversion changes what the block is;
   * an alignment changes one of its attributes and writes `left` by clearing it. Both
   * close the menu — the submenu included, because the row applies to the same named
   * block the parent was opened for; the flag tells the close that this was a commit,
   * so the focus is left where the command put it rather than pulled back to the handle.
   */
  const applyCommandToBlock = (id: CommandId) => {
    if (menuBlock === null) return;

    committed.current = true;
    runCommandOnBlock(editor, id, menuBlock.pos);
    showMenu(false);
  };

  /*
   * 对齐's row (#249): the same principle — the command table applied to the block
   * the handle names — with one difference the executor owns: an alignment opens a
   * history group, so `撤销` after a row takes the alignment back rather than the
   * words typed before it. The value in force is the block's own attribute, read
   * when the menu opened, so a handle that follows the pointer names the block the
   * visitor is pointing at rather than where the caret sits.
   */
  const applyAlignment = (id: CommandId) => {
    if (menuBlock === null) return;

    committed.current = true;
    alignBlock(editor, id, menuBlock.pos);
    showMenu(false);
  };

  /*
   * The plan the menu renders. It is the pure row plan's answer for the block the
   * handle named when the menu opened, so the two ends' disabled state and the
   * presence of 转换为 are decided once, in `core/block.ts`, rather than recomputed
   * here from a second copy of the same rules.
   */
  const plan =
    menuBlock === null
      ? []
      : blockMenuRows({
          alignment: menuBlock.alignment,
          blockCount: menuBlock.blockCount,
          hasText: menuBlock.hasText,
          index: menuBlock.index,
          language: menuBlock.language,
          node: menuBlock.node,
        });

  const reasonOf = (id: BlockOperationId): string | null => {
    if (id !== "move-up" && id !== "move-down" && id !== "copy-text") return null;

    const disabled = plan.some((row) => row.kind === "operation" && row.id === id && row.disabled);

    return disabled ? BLOCK_DISABLED_REASON[id] : null;
  };

  return (
    <>
      {/*
       * The rail (#236, #266): the two 44px controls in one fixed row — 在上方插入
       * on the left, 块手柄 on the right, so the grip is the one nearest the text.
       * `core/block.ts` places the pair as one 92×44 box, so the viewport's clamp
       * moves both controls together, and `gap` and `width` are the same numbers the
       * placement works with — the CSS and the arithmetic cannot disagree about how
       * wide the rail is.
       */}
      <div
        className="fixed flex h-11 items-center"
        style={{
          gap: BLOCK_RAIL_GAP,
          left: placement.left,
          top: placement.top,
          width: BLOCK_RAIL_WIDTH,
          zIndex: FLOATING_LAYER_Z_INDEX,
        }}
      >
        {/*
         * 在上方插入 (#236). It is a real `<button>` in the tab order, with its own
         * 44px box and `.touch-target` on itself, not a wrapper. It is the popover's
         * anchor rather than its trigger for the reason the handle is: the
         * anchor's `aria-haspopup`/`expanded` are ours to state, and Radix still
         * owns Escape and the outside press.
         */}
        <Popover onOpenChange={showInsert} open={insertOpen}>
          <PopoverAnchor asChild>
            <Button
              aria-expanded={insertOpen}
              aria-haspopup="menu"
              aria-label={BLOCK_INSERT_LABEL}
              className={HANDLE_CLASS}
              onClick={() => showInsert(!insertOpen)}
              ref={plusButton}
              type="button"
              variant="ghost"
            >
              <span aria-hidden className="icon icon-[ph--plus-bold] text-[18px]" />
            </Button>
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="max-h-[var(--radix-popper-available-height)] w-auto overflow-y-auto overscroll-contain border-0 bg-transparent p-0 shadow-none"
            collisionPadding={8}
            onCloseAutoFocus={(event) => {
              // The rail's insert menu has no Radix trigger — the button is its
              // anchor, so Radix has no control to hand the focus back to. The
              // three closes are the root menu's rule: a row's command focuses the
              // editor, so a commit must not pull it back; Escape was entered from
              // the button and returns there; a press outside leaves the focus
              // where the visitor put it.
              event.preventDefault();

              const back = !insertCommitted.current && !insertOutsidePress.current;
              insertCommitted.current = false;
              insertOutsidePress.current = false;

              if (back) plusButton.current?.focus();
            }}
            onOpenAutoFocus={(event) => {
              // The menu is a list of rows; the first one is what a keyboard acts
              // on. It is drawn by the same `SlashMenu` the `/` gesture uses, and
              // its rows keep `tabIndex={-1}` so the focus Enter starts from is the
              // row's own, not a second stop the visitor has to Tab past.
              event.preventDefault();

              const content = event.currentTarget;
              if (content instanceof HTMLElement) firstEnabledRow(content);
            }}
            onKeyDown={onInsertMenuKeyDown}
            onPointerDownOutside={() => {
              insertOutsidePress.current = true;
            }}
            side="bottom"
          >
            <SlashMenu command={applyInsertAbove} items={slashCommands("")} ref={insertMenu} />
          </PopoverContent>
        </Popover>

        <Popover onOpenChange={showMenu} open={open}>
          {/*
           * The handle is the popover's anchor rather than its trigger: the trigger's
           * own click toggle would fight the pointer gesture (a drag whose release
           * the browser still reports as a click would open the menu), and the
           * anchor's `aria-haspopup`/`expanded` are ours to state. Radix still owns
           * Escape, the outside press and the layer the menu is drawn on.
           */}
          <PopoverAnchor asChild>
            <Button
              aria-expanded={open}
              aria-haspopup="menu"
              aria-label={BLOCK_HANDLE_LABEL}
              className={HANDLE_CLASS}
              onClick={onClick}
              onPointerCancel={drag.onPointerCancel}
              onPointerDown={(event) => {
                openAtPress.current = openRef.current;
                drag.onPointerDown(event);
              }}
              onPointerMove={drag.onPointerMove}
              onPointerUp={drag.onPointerUp}
              ref={button}
              type="button"
              variant="ghost"
            >
              <span aria-hidden className="icon icon-[ph--dots-six-vertical-bold] text-[18px]" />
            </Button>
          </PopoverAnchor>

          {/*
           * The menu grows to two columns when 转换为 opens (#235), and 536px of
           * rows cannot always sit beside the handle: at 390×844 with the handle
           * halfway down the page, the space below is about 410px. Radix's `size`
           * middleware puts that space in `--radix-popper-available-height`, and
           * the card scrolls inside itself rather than being drawn past the
           * viewport's edge; at the gate's sizes only the last rows need the scroll.
           */}
          <PopoverContent
            align="start"
            className="max-h-[var(--radix-popper-available-height)] w-auto overflow-y-auto overscroll-contain p-1"
            collisionPadding={8}
            onCloseAutoFocus={(event) => {
              // The command a row runs focuses the editor itself, so the focus must
              // not be pulled back here; Escape and a press on the page both hand it
              // back to the handle, which is where the visitor was. An outside press
              // is the one close that must leave the focus where the visitor put it.
              event.preventDefault();

              const back = !committed.current && !outsidePress.current;
              committed.current = false;
              outsidePress.current = false;

              if (back) button.current?.focus();
            }}
            onEscapeKeyDown={(event) => {
              // Escape closes the inner menu first and leaves 块操作 open (#235), for
              // either submenu (#249); the second Escape is the existing close of the
              // root, which returns the focus to the handle. A submenu is not a second
              // way out of the menu.
              if (submenu === null) return;

              event.preventDefault();
              closeSubmenu(submenu, true);
            }}
            onOpenAutoFocus={(event) => {
              // Focus the menu's first row rather than the popover's own container:
              // the row is what a keyboard acts on, and the container would be a
              // nameless stop before it.
              event.preventDefault();

              const content = event.currentTarget;
              if (content instanceof HTMLElement) firstEnabledRow(content);
            }}
            onPointerDownOutside={() => {
              outsidePress.current = true;
            }}
          >
            {menuBlock === null ? null : (
              <div className="flex items-start">
                <div className="flex flex-col">
                  {/*
                   * The disabled reasons are descriptions of the two rows, kept out of
                   * the menu's own list so the region contains nothing but its items.
                   */}
                  <div className="sr-only">
                    {BLOCK_OPERATIONS.map((operation) => {
                      const reason = reasonOf(operation.id);

                      return reason === null ? null : (
                        <span id={`${reasonId}-${operation.id}`} key={operation.id}>
                          {reason}
                        </span>
                      );
                    })}
                  </div>
                  <div
                    aria-label={BLOCK_MENU_LABEL}
                    className="flex w-44 flex-col"
                    onKeyDown={onRootMenuKeyDown}
                    role="menu"
                    tabIndex={-1}
                  >
                    {plan.map((row) => {
                      if (row.kind === "separator") {
                        return <Separator className="my-1" key="separator" />;
                      }

                      if (row.kind === "operation") {
                        const reason = reasonOf(row.id);
                        const describedBy = reason === null ? undefined : `${reasonId}-${row.id}`;

                        return (
                          <Button
                            aria-describedby={describedBy}
                            className="touch-target h-11 w-full justify-start px-3 text-sm font-normal"
                            disabled={row.disabled}
                            key={row.id}
                            onClick={() => applyBlockOperation(row.id)}
                            role="menuitem"
                            title={reason ?? undefined}
                            variant="ghost"
                          >
                            {row.label}
                          </Button>
                        );
                      }

                      /*
                       * 代码语言 (#237): the node row that names a value. Its words are
                       * `代码语言：<当前>`, and pressing it opens one label, one input
                       * prefilled from that same value, and 应用 — the shape 替代文本
                       * already has. The form is a second popover anchored to the row,
                       * not a second row of the root menu: the row is what the plan
                       * draws, and the field needs a surface of its own.
                       *
                       * The form's label and input share an accessible name through
                       * `useId`, as 替代文本's do.
                       */
                      if (row.kind === "language") {
                        return (
                          <Popover
                            key="code-language"
                            onOpenChange={(next) => {
                              if (next) setLanguageDraft(row.value ?? "");
                              setLanguageOpen(next);
                            }}
                            open={languageOpen}
                          >
                            <PopoverTrigger asChild>
                              <Button
                                className="touch-target h-11 w-full justify-start px-3 text-sm font-normal"
                                role="menuitem"
                                variant="ghost"
                              >
                                {row.label}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent align="start" className="w-72 p-3">
                              <form className="flex flex-col gap-3" onSubmit={applyLanguage}>
                                <Label htmlFor={languageFieldId}>{CODE_LANGUAGE_LABEL}</Label>
                                <Input
                                  id={languageFieldId}
                                  onChange={(event) => setLanguageDraft(event.target.value)}
                                  value={languageDraft}
                                />
                                <div className="flex items-center justify-end">
                                  <Button className="touch-target h-11" type="submit">
                                    {CODE_LANGUAGE_APPLY_LABEL}
                                  </Button>
                                </div>
                              </form>
                            </PopoverContent>
                          </Popover>
                        );
                      }

                      /*
                       * A submenu's trigger row — 转换为 (#235) or 对齐 (#249): a menu
                       * item that opens the second column of this card, not a heading
                       * for the rows below it. The root keeps its six actions at every
                       * width, and the rows the table filters live in their own named
                       * menu so the root does not become a scroll.
                       *
                       * The row carries its own `aria-label` because the menu now has
                       * two items that open one: `aria-haspopup` alone no longer names
                       * which, and the instrument that presses these rows (it cannot
                       * declare them — they do not exist on load) reads the page by
                       * name, the way every other selector here does.
                       */
                      return (
                        <Button
                          aria-expanded={submenu === row.id}
                          aria-haspopup="menu"
                          aria-label={row.label}
                          className="touch-target h-11 w-full justify-start px-3 text-sm font-normal"
                          key={row.id}
                          onClick={() =>
                            submenu === row.id ? closeSubmenu(row.id, false) : setSubmenu(row.id)
                          }
                          ref={row.id === "convert" ? convertRow : alignRow}
                          role="menuitem"
                          variant="ghost"
                        >
                          {row.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {submenu === null ? null : (
                  /*
                   * The rows are the shared value list (`value-menu/value-menu.tsx`,
                   * #238), drawn as this card's second column: a submenu's trigger is a
                   * row of 块操作 and its list is a column of 块操作's own card, so the
                   * placement and the layer stay here while the rows, the
                   * `aria-current` marker, the arrow walk and ArrowLeft — the one key a
                   * popover does not have, closing this list back into the parent menu
                   * — are the list's (#235, #249). Both submenus are the same column and
                   * the same rule, one at a time.
                   */
                  <div className="ml-1 w-40 border-l border-border pl-1">
                    {submenu === "convert" ? (
                      <ValueMenuList
                        label={CONVERT_LABEL}
                        onExit={() => closeSubmenu("convert", true)}
                        onSelect={applyCommandToBlock}
                        rows={conversionCommands().map((command) => ({
                          active: menuBlock.type === command.id,
                          icon: command.icon,
                          id: command.id,
                          label: command.label,
                        }))}
                      />
                    ) : (
                      <ValueMenuList
                        label={BLOCK_ALIGN_LABEL}
                        onExit={() => closeSubmenu("align", true)}
                        onSelect={applyAlignment}
                        rows={blockAlignRows(menuBlock.alignment ?? "left")}
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>

      {drag.view === null ? null : (
        /*
         * The drop boundary: a 2px ink line across the canvas at the gap the block
         * will land in. It is the whole of the drag's feedback besides the dimmed
         * source block — no ghost follows the pointer, which is why the spec needs
         * no reduced-motion path for the gesture.
         */
        <div
          aria-hidden
          className="pointer-events-none fixed h-0.5 bg-foreground"
          data-slot="block-drop-line"
          style={{
            left: drag.view.canvasLeft,
            top: drag.view.lineTop,
            width: drag.view.canvasWidth,
            zIndex: FLOATING_LAYER_Z_INDEX,
          }}
        />
      )}
    </>
  );
}

/**
 * What the menu was opened for: the named block, its index and its own type.
 *
 * The position is resolved against the document the menu is about to act on before
 * anything is read from it (#268): `blockPositionAt` answers the last top-level
 * block at or before it, which is the block a position inside one belongs to and
 * the last block when the position is past the document's end. Both entries —
 * `showMenu` and `showInsert` — come through here, so the clamp exists once.
 *
 * `null` is the answer for a position no block answers for: the caller opens
 * nothing rather than a card with no rows, because a row plan needs a block and an
 * empty menu would be a control that looks pressed and does nothing.
 */
function snapshotMenuBlock(editor: Editor, pos: number): MenuBlock | null {
  const doc = editor.state.doc;
  const resolved = blockPositionAt(doc, pos);
  if (resolved === null) return null;

  const blocks = topLevelBlocks(doc);
  const index = blocks.findIndex((block) => block.pos === resolved);
  const found = blocks[index];
  if (found === undefined) return null;

  return {
    alignment: blockAlignment(found.node),
    blockCount: blocks.length,
    hasText: blockText(found.node).trim() !== "",
    index,
    language: codeLanguageOf(found.node),
    node: found.node.type.name,
    pos: resolved,
    type: blockTypeCommand(found.node),
  };
}
