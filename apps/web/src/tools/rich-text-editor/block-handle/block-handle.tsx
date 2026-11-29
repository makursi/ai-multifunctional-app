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
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import {
  BLOCK_CONVERT_LABEL,
  BLOCK_DRAG_THRESHOLD,
  BLOCK_HANDLE_LABEL,
  BLOCK_INSERT_LABEL,
  BLOCK_MENU_LABEL,
  BLOCK_OPERATIONS,
  BLOCK_RAIL_GAP,
  BLOCK_RAIL_HEIGHT,
  blockAtPointer,
  blockMenuRows,
  dropBoundary,
  dropIndicatorTop,
  placeBlockHandle,
  type BlockBand,
  type BlockHandlePlacement,
  type BlockOperationId,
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
import { BLOCK_DISABLED_REASON } from "../core/copy";
import { FLOATING_LAYER_Z_INDEX } from "../core/layers";
import { blockDragKey, blockDragPlugin, setBlockDragging } from "../editor/block-drag";
import {
  blockText,
  insertParagraphAbove,
  moveBlockToBoundary,
  runBlockOperation,
  runCommandOnBlock,
  setBlockLanguage,
  topLevelBlocks,
} from "../editor/execute";
import { useViewportReposition } from "../hooks/use-viewport-reposition/use-viewport-reposition";
import { applySlashCommand } from "../slash-menu/apply-slash-command";
import { SlashMenu, type SlashMenuHandle } from "../slash-menu/slash-menu";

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
 * 在上方插入 is the rail's second control: a 44×44 button directly above the
 * handle, in the same gutter column, that opens the command table's own 插入内容
 * menu — the same `SlashMenu` component the `/` gesture draws, with the same rows
 * and the same arrow/Enter handling. Its menu opens without a suggestion state and
 * never touches the document: applying a row first inserts an empty paragraph
 * above the named block and then runs that row through
 * `applySlashCommand`, while dismissing the menu — Escape or a press outside —
 * changes nothing. There is no stray `/` and no empty paragraph left behind,
 * because neither is written until a row is chosen.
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
 * control plus 8px of clearance, the canvas's own 52px left inset below that —
 * and the headline promise is the one both homes keep: the rail never covers a
 * glyph of the text it acts on. The geometry is the hit-area Instrument's
 * (`block-handle-clearance`); this component only draws what the pure function
 * returned.
 *
 * The menu is the command table's second surface for block types plus the block's
 * own actions (#236, #237): 上移 / 下移 / 删除, 复制块 / 拷贝文字 / 清除格式, then
 * a hairline, then one 转换为 row (#235) where the block can become another, and
 * the rows a node type adds — 下载图片 for an image, 清空表格内容 for a table, and
 * 代码语言 for a code block, which names the value in force and opens the
 * one-field form (#237). The six actions and the two transactional node rows are
 * a second executor map keyed by `ExecutedBlockOperationId` because they act on
 * the block the handle names rather than on a document-wide selection; 代码语言 is
 * excluded from it for the reason 链接, 图片 and 表格 are excluded from the command
 * map's: pressing it opens an interface, so there is no transaction to run until
 * 应用. The conversion rows run the table's own commands, moved into the named
 * block first (`runCommandOnBlock`).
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
   * rail, and its width is what the drop line spans; the 52px inset itself is the
   * card's own left padding, from `core/block.ts`'s `BLOCK_HANDLE_INSET` — the same
   * two constants this placement is made of, so the card and the rail cannot land
   * in different homes.
   */
  readonly canvas: RefObject<HTMLDivElement | null>;
  /**
   * 图片's interface, which the insert menu reaches the same way the slash menu
   * does: the file input belongs to the toolbar, so the row asks the surface that
   * owns it. The argument is the named block's position — 在上方插入 inserts the
   * image above *that* block, so the picker's `null` slot is not it (#242).
   */
  readonly onImageRequest: (above: number | null) => void;
  /**
   * The answer to a clipboard write (#236).
   *
   * 拷贝文字's refusal has nowhere else to go: the menu is closed by the time the
   * browser answers the write, and a toast would be a second channel for the same
   * kind of answer. The surface owns the sentence and whether one is already
   * showing, so this hands back the outcome rather than the words.
   */
  readonly onClipboardResult: (written: boolean) => void;
}

/** The 44px control's own frame: ink-coloured, on the page's surface. */
const HANDLE_CLASS =
  "touch-target size-11 rounded-md border border-border bg-background hover:bg-secondary";

/** A block the menu was opened for: enough to run its rows without re-reading a moving caret. */
interface MenuBlock {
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

/** What the drag draws, and what it will do on release. */
interface DragView {
  readonly boundary: number;
  readonly canvasLeft: number;
  readonly canvasWidth: number;
  readonly lineTop: number;
  readonly pos: number;
}

/**
 * The pointer's own state during a drag: where it last was, and which block the
 * gesture is moving.
 *
 * The line's `lineTop` is *not* kept here, because it is a coordinate in a page the
 * pointer can move underneath: a wheel or PageDown mid-drag scrolls the document
 * while the pointer stays still, and a stored top would leave the 2px line at the
 * screen coordinate it was drawn at — over the wrong gap (user story 27). The
 * pointer's client y is the stable fact, so it is what the drag keeps; the line is
 * re-derived from it on the same `useViewportReposition` signal the handle's own
 * placement uses.
 */
interface DragPointer {
  readonly pointerY: number;
  readonly pos: number;
}

/** Whether two drag views draw the same thing, so a re-measure can settle. */
function sameDragView(one: DragView, other: DragView): boolean {
  return (
    one.boundary === other.boundary &&
    one.canvasLeft === other.canvasLeft &&
    one.canvasWidth === other.canvasWidth &&
    one.lineTop === other.lineTop &&
    one.pos === other.pos
  );
}

/** The press in progress, before and after it becomes a drag. */
interface Gesture {
  cancelled: boolean;
  dragging: boolean;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
}

/** The top-level block a document position belongs to: the last block at or before it. */
function blockPositionAt(doc: ProseMirrorNode, pos: number): number {
  let found = 0;

  doc.forEach((_node, offset) => {
    if (offset <= pos) found = offset;
  });

  return found;
}

/** The top-level block holding the caret. */
function caretBlockPosition(doc: ProseMirrorNode, from: ResolvedPos): number {
  // A text caret is inside a block, so `before(1)` is its top-level start; a node
  // selection on a top-level node (an image, a rule) sits on the document's own
  // boundary and `before(1)` has no depth to reach, so its position is the block's.
  const pos = from.depth > 0 ? from.before(1) : from.pos;

  return blockPositionAt(doc, pos);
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
}: BlockHandleProps) {
  const button = useRef<HTMLButtonElement | null>(null);
  const plusButton = useRef<HTMLButtonElement | null>(null);
  const [placement, setPlacement] = useState<BlockHandlePlacement>({
    handleTop: 0,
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
   */
  const [hovered, setHovered] = useState<number | null>(null);

  const [open, setOpen] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  const [menuBlock, setMenuBlock] = useState<MenuBlock | null>(null);
  const [convertOpen, setConvertOpen] = useState(false);
  const [drag, setDrag] = useState<DragView | null>(null);
  const dragRef = useRef<DragView | null>(null);
  const dragPointer = useRef<DragPointer | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const gestureSource = useRef(0);
  const suppressClick = useRef(false);
  const openRef = useRef(false);
  const pointerDownOpen = useRef(false);
  const outsidePress = useRef(false);
  const committed = useRef(false);
  /** The 插入内容 menu and whether its close was a row being applied (#236). */
  const insertMenu = useRef<SlashMenuHandle | null>(null);
  const insertCommitted = useRef(false);
  const insertOutsidePress = useRef(false);
  /** The 转换为 row, the submenu's trigger and the place a close-into-parent returns to. */
  const convertRow = useRef<HTMLButtonElement | null>(null);
  const convertMenu = useRef<HTMLDivElement | null>(null);
  /** Whether the next submenu close is a close *into* the parent menu. */
  const convertReturn = useRef(false);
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
   */
  useViewportReposition(true);

  /*
   * The drag's view at a pointer position: the gap the block would land in, and
   * where the 2px line is drawn for it.
   *
   * It measures on every call rather than caching a rectangle, because both sides
   * move: a scroll changes every block's viewport band while the pointer's client
   * y stays exactly where it was. That is the whole of user story 27 — the line
   * follows the document, not the screen — so the pointer's y is the only thing a
   * drag keeps and this function turns it into a line again on the pointer's own
   * moves and on the layout pass that follows a scroll.
   */
  const dragViewFor = (pointerY: number, pos: number): DragView | null => {
    const card = canvas.current;
    if (card === null) return null;

    const bands = measuredBlocks(editor);
    const boundary = dropBoundary(bands, pointerY);
    const lineTop = dropIndicatorTop(bands, boundary);
    if (lineTop === null) return null;

    const box = card.getBoundingClientRect();

    return { boundary, canvasLeft: box.left, canvasWidth: box.width, lineTop, pos };
  };

  /*
   * Two passes: draw at the last placement, then measure the block and the canvas
   * before the browser paints and place again, so no frame shows the handle beside
   * the wrong block. It runs after *every* commit rather than on a dependency list
   * because the block moves without a transaction of its own — a wrapped line, the
   * refusal sentence above the canvas, a heading that grew — which is the image
   * panel's reasoning, and `setPlacement` compares before storing so the extra pass
   * settles instead of looping.
   *
   * The drag's line is re-derived in the same pass for the same reason: this is the
   * commit a scroll produces (`useViewportReposition`), and the line's y is a
   * viewport coordinate that has to be measured again whenever the page moves under
   * the pointer. It is a no-op unless a drag is in progress.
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
        BLOCK_RAIL_HEIGHT,
      );

      setPlacement((current) =>
        current.handleTop === next.handleTop &&
        current.home === next.home &&
        current.left === next.left &&
        current.top === next.top
          ? current
          : next,
      );
    }

    const pointer = dragPointer.current;
    if (pointer === null) return;

    const view = dragViewFor(pointer.pointerY, pointer.pos);
    if (view === null) return;

    dragRef.current = view;
    setDrag((current) => (current !== null && sameDragView(current, view) ? current : view));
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
      if (gesture.current?.dragging === true || openRef.current) return;

      const bands = measuredBlocks(editor);
      const index = blockAtPointer(bands, event.clientY);
      const pos = index === null ? null : (bands[index]?.pos ?? null);

      setHovered((current) => (current === pos ? current : pos));
    };

    const onPointerLeave = () => {
      if (gesture.current !== null || openRef.current) return;

      setHovered(null);
    };

    dom.addEventListener("pointermove", onPointerMove);
    column?.addEventListener("pointerleave", onPointerLeave);

    return () => {
      dom.removeEventListener("pointermove", onPointerMove);
      column?.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [canvas, editor]);

  /*
   * The drag's two transient marks on the page: the source block dimmed by a
   * decoration (the `block-dragging` class, painted by the canvas's own typography)
   * and a `user-select: none` on the document, because a press that crosses text
   * would otherwise extend a text selection into the document the drag is about to
   * reorder. For an attribute on the block's element instead of a decoration, see
   * `editor/block-drag.ts`: ProseMirror discards foreign attributes, which the gate
   * caught. Both marks are restored in the cleanup, so an unmount mid-drag leaves
   * nothing behind.
   */
  const draggingPos = drag?.pos ?? null;

  useEffect(() => {
    editor.registerPlugin(blockDragPlugin);

    return () => {
      if (!editor.isDestroyed) editor.unregisterPlugin(blockDragKey);
    };
  }, [editor]);

  useEffect(() => {
    if (draggingPos === null) return undefined;

    const node = editor.state.doc.nodeAt(draggingPos);
    if (node === null) return undefined;

    const previous = document.body.style.userSelect;

    setBlockDragging(editor.view, { from: draggingPos, to: draggingPos + node.nodeSize });
    document.body.style.userSelect = "none";

    return () => {
      if (!editor.isDestroyed) setBlockDragging(editor.view, null);
      document.body.style.userSelect = previous;
    };
  }, [draggingPos, editor]);

  /*
   * Escape cancels the drag. The listener is on the document rather than on the
   * handle because the pointer has capture and the visitor's hand is elsewhere;
   * the gesture is marked cancelled so the release that follows changes nothing,
   * and the click the browser reports after it is suppressed like a completed
   * drag's.
   */
  const dragging = drag !== null;

  useEffect(() => {
    if (!dragging) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      event.preventDefault();
      if (gesture.current !== null) {
        gesture.current.cancelled = true;
        suppressClick.current = true;
      }
      dragPointer.current = null;
      dragRef.current = null;
      setDrag(null);
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dragging]);

  const showMenu = (next: boolean) => {
    openRef.current = next;
    convertReturn.current = false;
    setConvertOpen(false);
    setLanguageOpen(false);
    if (next) setMenuBlock(snapshotMenuBlock(editor, blockPosRef.current));
    setOpen(next);
  };

  /*
   * 在上方插入's popover (#236). Opening it snapshots the block the rail is beside,
   * exactly as the handle's menu does; the two entries share `menuBlock` because
   * only one of them can be open at a time, and both mean "the block the rail
   * names".
   */
  const showInsert = (next: boolean) => {
    if (next) {
      insertCommitted.current = false;
      setMenuBlock(snapshotMenuBlock(editor, blockPosRef.current));
    }
    setInsertOpen(next);
  };

  /*
   * The submenu's focus has one departure and one arrival (#235): opening it puts
   * the keyboard in its first row, and closing it **into** the parent puts the
   * keyboard back on 转换为. A close that is not into the parent — applying a row,
   * pressing outside, or the root closing under it — leaves the focus where the
   * operation or the visitor put it. That is the fourth path the three-way root
   * rule did not have; `rules.md` records the answer.
   */
  useEffect(() => {
    if (!convertOpen) return;

    if (convertMenu.current !== null) firstEnabledRow(convertMenu.current);
  }, [convertOpen]);

  useEffect(() => {
    if (convertOpen || !convertReturn.current) return;

    convertReturn.current = false;
    convertRow.current?.focus();
  }, [convertOpen]);

  const closeConvert = (returnFocus: boolean): void => {
    convertReturn.current = returnFocus;
    setConvertOpen(false);
  };

  const onRootMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      stepMenuFocus(event.currentTarget, event.key === "ArrowDown" ? 1 : -1);
      return;
    }

    // Right opens the submenu from 转换为; on any other row it does nothing, so a
    // visitor cannot fall out of the root menu by pressing it.
    if (event.key === "ArrowRight" && document.activeElement === convertRow.current) {
      event.preventDefault();
      setConvertOpen(true);
    }
  };

  const onConvertMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      stepMenuFocus(event.currentTarget, event.key === "ArrowDown" ? 1 : -1);
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      closeConvert(true);
    }
  };

  /*
   * A press that moved is not a click, and the browser reports one anyway after a
   * pointerup; `suppressClick` is what keeps a drag from also opening the menu.
   * A keyboard's click has no pointerdown before it (`detail` is 0), so it toggles
   * like a button should; a pointer's press opens the menu only when the menu was
   * closed when the press began, because a press on an open menu is how Radix's
   * layer dismisses it and must not immediately reopen it.
   */
  const onClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }

    if (event.detail === 0) {
      showMenu(!openRef.current);
      return;
    }

    if (!pointerDownOpen.current) showMenu(true);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;

    pointerDownOpen.current = openRef.current;
    gestureSource.current = blockPosRef.current;
    gesture.current = {
      cancelled: false,
      dragging: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = gesture.current;
    if (current === null || current.cancelled) return;

    if (!current.dragging) {
      const travelled = Math.hypot(event.clientX - current.startX, event.clientY - current.startY);
      if (travelled < BLOCK_DRAG_THRESHOLD) return;

      current.dragging = true;
    }

    const view = dragViewFor(event.clientY, gestureSource.current);
    if (view === null) return;

    dragPointer.current = { pointerY: event.clientY, pos: gestureSource.current };
    dragRef.current = view;
    setDrag(view);
  };

  const endGesture = (event: ReactPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const current = gesture.current;
    gesture.current = null;

    if (current === null) return;

    if (event.currentTarget.hasPointerCapture(current.pointerId)) {
      event.currentTarget.releasePointerCapture(current.pointerId);
    }

    dragPointer.current = null;
    const view = dragRef.current;
    dragRef.current = null;
    setDrag(null);

    if (!current.dragging) return;

    // A drag's click has to be swallowed: without this the menu would open on the
    // release of every reorder.
    suppressClick.current = true;

    if (commit && !current.cancelled && view !== null) {
      moveBlockToBoundary(editor, view.pos, view.boundary);
    }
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
      onImageRequest(menuBlock.pos);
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

  const convertBlockType = (id: CommandId) => {
    if (menuBlock === null) return;

    committed.current = true;
    runCommandOnBlock(editor, id, menuBlock.pos);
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
       * The rail (#236): the two 44px controls in one fixed column, 在上方插入
       * above 块手柄. `core/block.ts` places the pair as one box, so the viewport's
       * clamp moves both controls together and `gap` is the same number the
       * placement subtracts — the CSS and the arithmetic cannot disagree about how
       * tall the rail is.
       */}
      <div
        className="fixed flex w-11 flex-col items-center"
        style={{
          gap: BLOCK_RAIL_GAP,
          left: placement.left,
          top: placement.top,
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
              <span aria-hidden className="icon icon-[ph--plus-bold]" />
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
            side="right"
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
              onPointerCancel={(event) => endGesture(event, false)}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={(event) => endGesture(event, true)}
              ref={button}
              type="button"
              variant="ghost"
            >
              <span aria-hidden className="icon icon-[ph--dots-six-vertical-bold]" />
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
              // Escape closes the inner menu first and leaves 块操作 open (#235); the
              // second Escape is the existing close of the root, which returns the
              // focus to the handle. The submenu is not a second way out of the menu.
              if (!convertOpen) return;

              event.preventDefault();
              closeConvert(true);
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
                        return (
                          <span
                            aria-hidden
                            className="my-1 h-px w-full shrink-0 bg-border"
                            key="separator"
                          />
                        );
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
                       * 转换为 is a menu item that opens the second menu, not a
                       * heading for the rows below it: the root keeps its six actions
                       * at every width, and the twelve conversion rows live in their
                       * own named menu so the root does not become a scroll.
                       */
                      return (
                        <Button
                          aria-expanded={convertOpen}
                          aria-haspopup="menu"
                          className="touch-target h-11 w-full justify-start px-3 text-sm font-normal"
                          key="convert"
                          onClick={() => (convertOpen ? closeConvert(false) : setConvertOpen(true))}
                          ref={convertRow}
                          role="menuitem"
                          variant="ghost"
                        >
                          {row.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {convertOpen ? (
                  <div
                    aria-label={BLOCK_CONVERT_LABEL}
                    className="ml-1 flex w-40 flex-col border-l border-border pl-1"
                    onKeyDown={onConvertMenuKeyDown}
                    ref={convertMenu}
                    role="menu"
                    tabIndex={-1}
                  >
                    {conversionCommands().map((command) => (
                      <Button
                        aria-current={menuBlock.type === command.id ? "true" : undefined}
                        className="touch-target h-11 w-full justify-start gap-2 px-3 text-sm font-normal"
                        key={command.id}
                        onClick={() => convertBlockType(command.id)}
                        role="menuitem"
                        variant="ghost"
                      >
                        <span
                          aria-hidden
                          className={`icon ${command.icon} ${
                            menuBlock.type === command.id ? "" : "invisible"
                          }`}
                        />
                        {command.label}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>

      {drag === null ? null : (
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
            left: drag.canvasLeft,
            top: drag.lineTop,
            width: drag.canvasWidth,
            zIndex: FLOATING_LAYER_Z_INDEX,
          }}
        />
      )}
    </>
  );
}

/** What the menu was opened for: the named block, its index and its own type. */
function snapshotMenuBlock(editor: Editor, pos: number): MenuBlock | null {
  const blocks = topLevelBlocks(editor.state.doc);
  const index = blocks.findIndex((block) => block.pos === pos);
  const found = blocks[index];
  if (found === undefined) return null;

  return {
    blockCount: blocks.length,
    hasText: blockText(found.node).trim() !== "",
    index,
    language: codeLanguageOf(found.node),
    node: found.node.type.name,
    pos,
    type: blockTypeCommand(found.node),
  };
}

/** Focus the menu's first row that can be pressed, for the keyboard that opened it. */
function firstEnabledRow(content: HTMLElement): void {
  content.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
}

/** The enabled rows of one menu, in the order they are drawn. */
function enabledMenuItems(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')];
}

/**
 * Move the focus one row through a menu, wrapping at the ends.
 *
 * The two menus in 块操作 keep no Tab trap (every row is a real button), so the
 * arrows are the pointerless way through the list; the wrap is the slash menu's
 * own behaviour, so the two menus move the same way. A row that is disabled is
 * not in the list at all, which is what makes the skips right at the two ends of
 * the document.
 */
function stepMenuFocus(menu: HTMLElement, direction: 1 | -1): void {
  const items = enabledMenuItems(menu);
  if (items.length === 0) return;

  const active = document.activeElement;
  const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
  const next =
    index < 0
      ? direction === 1
        ? 0
        : items.length - 1
      : (index + direction + items.length) % items.length;

  items[next]?.focus();
}
