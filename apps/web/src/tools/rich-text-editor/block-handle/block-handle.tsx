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
 * 块手柄 and 在上方插入: the two controls beside the block a visitor acts on, each a
 * real button whose menu acts on the block it names
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export interface BlockHandleProps {
  readonly editor: Editor;
  /**
   * The canvas card: its measured left edge places the inset home, and its width is
   * what the drop line spans.
   */
  readonly canvas: RefObject<HTMLDivElement | null>;
  /** Asks the toolbar's file input for the named block's position. */
  readonly onImageRequest: (destination: ImageDestination) => void;
  /** The outcome of 拷贝文字's clipboard write. */
  readonly onClipboardResult: (written: boolean) => void;
  /** The pinned row's wrapper; its bottom edge is the usable top of the viewport. */
  readonly pinnedRow: RefObject<HTMLDivElement | null>;
}

/**
 * A 44px control's frame: ghost, like every other 44px control on the page; the
 * glyph is 18px inside the box.
 */
const HANDLE_CLASS = "touch-target size-11 rounded-md";

/** A block the menu was opened for: enough to run its rows without re-reading a moving caret. */
interface MenuBlock {
  /** The named block's own alignment; `null` when its type cannot carry one. */
  readonly alignment: TextAlignment | null;
  /** The top-level block count; the plan disables 下移 on the last. */
  readonly blockCount: number;
  /** Whether the block holds words, which 拷贝文字's disabled state depends on. */
  readonly hasText: boolean;
  readonly index: number;
  /** The code block's language, or `null` for every other node. */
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
  // selection on a top-level node sits on the document's own boundary, so its
  // position is the block's.
  const pos = from.depth > 0 ? from.before(1) : from.pos;

  // A document with no block to answer for resolves to 0, and the press then opens
  // nothing rather than a card with no rows.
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
 * The block under the pointer at a client y it was last seen at. One definition,
 * two readers: the `pointermove` handler and the editor's update handler.
 */
function blockUnderPointer(editor: Editor, pointerY: number): number | null {
  const bands = measuredBlocks(editor);
  const index = blockAtPointer(bands, pointerY);

  return index === null ? null : (bands[index]?.pos ?? null);
}

/**
 * A block node's type as the command table names it, or `null` for a type no row
 * offers. The level-to-command mapping is `core/commands.ts`'s, shared with the
 * state hook.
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
   * The block under the pointer, kept with the pointer's last client y: the hover
   * is a document position, and the update handler needs the y to re-read it after
   * the document changes. The hover is not cleared on the editor's own boundary
   * (the rail sits outside it); only leaving the content column clears it.
   */
  const [hovered, setHovered] = useState<number | null>(null);
  const pointerY = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  const [menuBlock, setMenuBlock] = useState<MenuBlock | null>(null);
  /**
   * Which submenu is open beside the root menu, if any: one slot rather than one
   * boolean per submenu, because the card has one second column.
   */
  const [submenu, setSubmenu] = useState<BlockSubmenuId | null>(null);
  const openRef = useRef(false);
  /** Whether 块操作 was open when the press began: a dismissal, not a toggle. */
  const openAtPress = useRef(false);
  const outsidePress = useRef(false);
  const committed = useRef(false);
  /** The 插入内容 menu and whether its close was a row being applied. */
  const insertMenu = useRef<SlashMenuHandle | null>(null);
  const insertCommitted = useRef(false);
  const insertOutsidePress = useRef(false);
  /** The two submenu rows, the triggers and the places a close-into-parent returns to. */
  const convertRow = useRef<HTMLButtonElement | null>(null);
  const alignRow = useRef<HTMLButtonElement | null>(null);
  /** The submenu a close *into* the parent menu returns the focus to, or `null`. */
  const submenuReturn = useRef<BlockSubmenuId | null>(null);
  /** The 代码语言 form's open state and its field. */
  const [languageOpen, setLanguageOpen] = useState(false);
  const [languageDraft, setLanguageDraft] = useState("");
  const reasonId = useId();
  const languageFieldId = useId();

  /*
   * TipTap's selector re-renders this component when the caret crosses into another
   * block, not on every keystroke.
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
   * A fixed surface has to be recomputed when the page scrolls or the window
   * resizes; the drag's own layout pass rides the same one-per-frame signal.
   */
  useViewportReposition(true);

  /*
   * The pointer gesture — the press, the 4px threshold, pointer capture, the Escape
   * cancel, the dimmed source and the drop line's view — is `hooks/use-block-drag`'s.
   */
  const drag = useBlockDrag({
    canvas,
    editor,
    measureBlocks: () => measuredBlocks(editor),
    source: blockPosRef,
  });

  /*
   * The two stable questions the hook answers from its own refs, so the listener
   * below subscribes once instead of being rebuilt on every hover.
   */
  const { isDragging, isPressing } = drag;

  /*
   * Two passes: draw at the last placement, then measure and place again before the
   * browser paints. It runs after every commit because the block moves without a
   * transaction, and `setPlacement` compares before storing so it settles.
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
   * The listener is on the editing surface, and a press in progress or an open menu
   * excludes it; the hover is cleared only when the pointer leaves the content
   * column, because the rail sits outside the editing surface.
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
     * The y is dropped when the pointer leaves the editor for the rail or a menu,
     * because there it no longer says where the pointer is; the hover stays.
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
   * The document can change while the pointer stands still, so every update
   * re-reads the hover at the pointer's last y through the same
   * `measuredBlocks` + `blockAtPointer` pair the `pointermove` handler uses.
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
   * Opening either menu re-resolves the named position against the document; a
   * position that names no block opens nothing, because there is no block the rows
   * could act on.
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
   * 在上方插入's popover. The two entries share `menuBlock` because only one of them
   * can be open at a time, and both mean "the block the rail names".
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
   * A close **into** the parent puts the keyboard back on the row that opened the
   * submenu — 转换为 or 对齐; every other close leaves the focus where the operation
   * or the visitor put it (`apps/web/src/tools/rich-text-editor/rules.md`).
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

    // Right opens a submenu from its own row and does nothing on any other row; the
    // submenu's own keys are the list's.
    if (event.key !== "ArrowRight") return;

    const active = document.activeElement;
    const id: BlockSubmenuId | null =
      active === convertRow.current ? "convert" : active === alignRow.current ? "align" : null;
    if (id === null) return;

    event.preventDefault();
    setSubmenu(id);
  };

  /*
   * A pointer's press opens the menu only when the menu was closed when the press
   * began, because a press on an open menu is how Radix's layer dismisses it; a
   * keyboard's click has no pointerdown and toggles.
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
   * One block operation through the block executor map, on the block the menu was
   * opened for; the flag tells the close that this was a commit, so the focus stays
   * where the command put it.
   */
  const applyBlockOperation = (id: ExecutedBlockOperationId) => {
    if (menuBlock === null) return;

    committed.current = true;
    runBlockOperation(editor, id, menuBlock.pos, { onClipboardResult });
    showMenu(false);
  };

  /*
   * 代码语言's 应用: the value written is `canonicalCodeLanguage`'s answer — trimmed,
   * first word, `null` for an empty field — so the row, the node and both writers
   * cannot drift.
   */
  const applyLanguage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (menuBlock === null) return;

    committed.current = true;
    setBlockLanguage(editor, menuBlock.pos, canonicalCodeLanguage(languageDraft));
    showMenu(false);
  };

  /*
   * Applying a row first inserts an empty paragraph above the named block, so the
   * construct lands above it; 图片 skips that step because a block-level image
   * inserts at a position without a paragraph to land in.
   */
  const applyInsertAbove = (command: CommandSpec) => {
    if (menuBlock === null) return;

    insertCommitted.current = true;

    if (command.id === "image") {
      onImageRequest({ kind: "above", pos: menuBlock.pos });
      /*
       * The row's answer arrives in the canvas, so the canvas is where the focus
       * goes; the press is a commit and changes no document.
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
   * A row of either submenu: the command table applied to the block the menu was
   * opened for, with the selection moved into it first; the commit leaves the focus
   * where the command put it.
   */
  const applyCommandToBlock = (id: CommandId) => {
    if (menuBlock === null) return;

    committed.current = true;
    runCommandOnBlock(editor, id, menuBlock.pos);
    showMenu(false);
  };

  /*
   * 对齐's row: the alignment opens a history group in the executor, so one 撤销
   * takes the alignment back rather than the words typed before it.
   */
  const applyAlignment = (id: CommandId) => {
    if (menuBlock === null) return;

    committed.current = true;
    alignBlock(editor, id, menuBlock.pos);
    showMenu(false);
  };

  /*
   * The pure row plan's answer for the block the handle named when the menu opened,
   * so the disabled ends and the presence of 转换为 are decided once.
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
       * The rail: two 44px controls in one fixed row — 在上方插入 on the left, 块手柄
       * on the right — placed as one 92×44 box, so the viewport's clamp moves both
       * together and the CSS and the arithmetic share the same numbers.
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
         * A real `<button>` in the tab order with `.touch-target` on itself, and the
         * popover's anchor rather than its trigger so `aria-haspopup`/`expanded` are
         * ours to state.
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
              // The button is the popover's anchor, so the three closes are stated
              // here: a commit, Escape, and an outside press.
              event.preventDefault();

              const back = !insertCommitted.current && !insertOutsidePress.current;
              insertCommitted.current = false;
              insertOutsidePress.current = false;

              if (back) plusButton.current?.focus();
            }}
            onOpenAutoFocus={(event) => {
              // Focus the menu's first row, not the popover's container, which would
              // be a nameless stop before it.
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
           * The handle is the popover's anchor rather than its trigger, because the
           * trigger's own click toggle would fight the pointer gesture.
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
           * Radix's `size` puts the room below the handle in
           * `--radix-popper-available-height`, so the card scrolls inside itself
           * rather than past the viewport's edge.
           */}
          <PopoverContent
            align="start"
            className="max-h-[var(--radix-popper-available-height)] w-auto overflow-y-auto overscroll-contain p-1"
            collisionPadding={8}
            onCloseAutoFocus={(event) => {
              // A commit leaves the focus where the command put it; Escape returns it
              // to the handle, and an outside press leaves it where the visitor put it.
              event.preventDefault();

              const back = !committed.current && !outsidePress.current;
              committed.current = false;
              outsidePress.current = false;

              if (back) button.current?.focus();
            }}
            onEscapeKeyDown={(event) => {
              // Escape closes the submenu first and leaves 块操作 open; the second
              // Escape is the root's own close.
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
                   * The disabled reasons are descriptions kept out of the menu's own
                   * list, so the region holds nothing but its items.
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
                       * 代码语言: the node row that names a value; its form is a
                       * second popover anchored to the row, with the accessible name
                       * shared through `useId` as 替代文本's is.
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
                       * A submenu's trigger row: a menu item that opens the card's
                       * second column, and it carries its own `aria-label` because two
                       * rows open one.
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
                   * The shared value list drawn as this card's second column: the rows,
                   * `aria-current`, the arrow walk and ArrowLeft are the list's; the
                   * placement and the layer stay here.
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
         * The drop boundary: a 2px ink line at the gap the block will land in, and
         * the whole of the drag's feedback besides the dimmed source.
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
 * What the menu was opened for: the named block resolved against the current
 * document, or `null` when no block answers for the position.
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
