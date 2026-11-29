"use client";

import type { Editor } from "@tiptap/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

import {
  BLOCK_DRAG_THRESHOLD,
  dropBoundary,
  dropIndicatorTop,
  type BlockBand,
} from "../../core/block";
import { blockDragKey, blockDragPlugin, setBlockDragging } from "../../editor/block-drag";
import { moveBlockToBoundary } from "../../editor/execute";

/**
 * The pointer gesture that turns a press on 块手柄 into a click or a drag (#229, #238).
 *
 * The handle is one control with two jobs, and this is the second of them: a press
 * that moves less than 4px is a click — the component opens 块操作 for it — and a
 * press that crosses `BLOCK_DRAG_THRESHOLD` is a drag. The gesture owns the whole of
 * it: pointer capture on the button, the move / up / cancel handlers, the Escape
 * listener that cancels, the decoration that dims the source block, and the view of
 * the 2px line that marks the drop boundary. It does not own the surface — the rail's
 * placement, the hover, the menu and its popovers stay in
 * `block-handle/block-handle.tsx` — nor the rules: the arithmetic is `core/block.ts`'s
 * (`dropBoundary`, `dropIndicatorTop`, and `moveBlockIndex` through
 * `moveBlockToBoundary`), and the decoration is `editor/block-drag.ts`'s. This hook is
 * React state and pointer events around those two, which is the seam #229's review
 * pass left for #238: the drag was the piece that could move first.
 *
 * **The line's y is deliberately not stored.** It is a viewport coordinate in a page
 * the pointer can move under: a wheel or PageDown mid-drag scrolls the document while
 * the pointer stays still, and a stored top would leave the line at the screen
 * coordinate it was drawn at — over the wrong gap (user story 27). The pointer's
 * client y is the stable fact, so that is what the gesture keeps, and the line is
 * re-derived from it in a layout pass of its own. The caller's scroll signal
 * (`hooks/use-viewport-reposition`, called once for the rail's placement) is what
 * makes a commit happen while the pointer is still, and every commit runs this
 * hook's pass. The caller also hands the blocks in measured (`measureBlocks`) rather
 * than this hook measuring them a second time: the hover that names a block and the
 * drag that measures a gap then read the same measurement and cannot disagree about
 * where a block is.
 *
 * On release the move is one transaction through `moveBlockToBoundary`, so one 撤销
 * puts the block back; Escape marks the gesture cancelled and the release that
 * follows changes nothing. There is no ghost following the pointer and no auto-scroll
 * — a long move is the menu's 上移 / 下移, one block at a time — which is why the spec
 * rejects `@tiptap/extension-drag-handle` and its collaboration peers: this is a
 * rectangle and arithmetic the Tool already owns.
 *
 * The gesture also answers the component's click handler, because a browser reports a
 * click after a pointerup and two of the press's own facts decide what it means:
 * whether the click is the release of a drag (it must open nothing) and whether the
 * menu was already open when the press began (a press that dismisses Radix's layer
 * must not immediately reopen it). Those are facts about the press rather than about
 * the menu, so they are recorded here and handed back once, by `takeClick`.
 */

/** What the drag draws, and what it will do on release. */
export interface BlockDragView {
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
 * The line's `lineTop` is *not* kept here, for the reason the hook's doc comment
 * gives: it is a coordinate in a page the pointer can move underneath.
 */
interface DragPointer {
  readonly pointerY: number;
  readonly pos: number;
}

/** The press in progress, before and after it becomes a drag. */
interface Gesture {
  cancelled: boolean;
  dragging: boolean;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
}

/** Whether two drag views draw the same thing, so a re-measure can settle. */
function sameDragView(one: BlockDragView, other: BlockDragView): boolean {
  return (
    one.boundary === other.boundary &&
    one.canvasLeft === other.canvasLeft &&
    one.canvasWidth === other.canvasWidth &&
    one.lineTop === other.lineTop &&
    one.pos === other.pos
  );
}

/** What the hook needs from the component that owns the surface. */
export interface BlockDragOptions {
  /** The canvas card, whose measured box the drop line spans. */
  readonly canvas: RefObject<HTMLDivElement | null>;
  readonly editor: Editor;
  /**
   * Every top-level block's vertical band, in document order.
   *
   * The component measures this for its hover as well; passing it in is what keeps
   * "which block is under the pointer" and "which gap is under the pointer" one
   * answer rather than two walks of the document.
   */
  readonly measureBlocks: () => readonly BlockBand[];
  /**
   * The block the rail names, read when the press begins.
   *
   * A ref rather than the value, because the press is a callback and the rail moves
   * with the pointer: the gesture freezes the answer at the press so the block it
   * moves cannot change underneath it.
   */
  readonly source: RefObject<number>;
}

/** What the click the browser reports after a press means to the gesture. */
export interface BlockDragClick {
  /** The menu was already open when the press began: a dismissal, not a toggle. */
  readonly openAtPress: boolean;
  /** The click is a drag's release and must open nothing. */
  readonly swallowed: boolean;
}

/** The gesture the handle's button spreads, and the state the line is drawn from. */
export interface BlockDragGesture {
  /** Whether the press has crossed the threshold and is moving a block. */
  readonly isDragging: () => boolean;
  /** Whether a press is in progress on the handle at all, dragged or not. */
  readonly isPressing: () => boolean;
  readonly onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  /**
   * Start a press on the handle.
   *
   * `menuOpen` is the 块操作 menu's state at this instant, which the component owns
   * (it is the surface the click acts on) and the gesture records so the click that
   * follows can tell a toggle from a dismissal.
   */
  readonly onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>, menuOpen: boolean) => void;
  readonly onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  readonly onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  /** Answer the click the browser reports now, and consume the press's own state. */
  readonly takeClick: () => BlockDragClick;
  /** The line's view, or `null` while no drag is in progress. */
  readonly view: BlockDragView | null;
}

export function useBlockDrag({
  canvas,
  editor,
  measureBlocks,
  source,
}: BlockDragOptions): BlockDragGesture {
  const [view, setView] = useState<BlockDragView | null>(null);
  const viewRef = useRef<BlockDragView | null>(null);
  const pointer = useRef<DragPointer | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const gestureSource = useRef(0);
  const suppressClick = useRef(false);
  const pointerDownOpen = useRef(false);

  /*
   * The drag's view at a pointer position: the gap the block would land in, and where
   * the 2px line is drawn for it.
   *
   * It measures on every call rather than caching a rectangle, because both sides
   * move: a scroll changes every block's viewport band while the pointer's client y
   * stays exactly where it was. That is the whole of user story 27 — the line follows
   * the document, not the screen — so the pointer's y is the only thing a drag keeps
   * and this function turns it into a line again on the pointer's own moves and on
   * the layout pass that follows a scroll.
   */
  const dragViewFor = (pointerY: number, pos: number): BlockDragView | null => {
    const card = canvas.current;
    if (card === null) return null;

    const bands = measureBlocks();
    const boundary = dropBoundary(bands, pointerY);
    const lineTop = dropIndicatorTop(bands, boundary);
    if (lineTop === null) return null;

    const box = card.getBoundingClientRect();

    return { boundary, canvasLeft: box.left, canvasWidth: box.width, lineTop, pos };
  };

  /*
   * The line's own layout pass: the commit a scroll produces (`useViewportReposition`
   * in the component) re-derives the line from the pointer's last client y, so a page
   * that moves under a still pointer takes the 2px line with it. It is a no-op unless
   * a drag is in progress, and `setView` compares before storing so the extra pass
   * settles instead of looping.
   */
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- no list on purpose: the line is re-derived after every commit, and a scroll is what makes one while the pointer is still (see above), and the equality guard is what ends the chain
  useLayoutEffect(() => {
    const current = pointer.current;
    if (current === null) return;

    const next = dragViewFor(current.pointerY, current.pos);
    if (next === null) return;

    viewRef.current = next;
    setView((shown) => (shown !== null && sameDragView(shown, next) ? shown : next));
  });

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
  useEffect(() => {
    editor.registerPlugin(blockDragPlugin);

    return () => {
      if (!editor.isDestroyed) editor.unregisterPlugin(blockDragKey);
    };
  }, [editor]);

  const draggingPos = view?.pos ?? null;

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
   * handle because the pointer has capture and the visitor's hand is elsewhere; the
   * gesture is marked cancelled so the release that follows changes nothing, and the
   * click the browser reports after it is suppressed like a completed drag's.
   */
  const dragging = view !== null;

  useEffect(() => {
    if (!dragging) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      event.preventDefault();
      if (gesture.current !== null) {
        gesture.current.cancelled = true;
        suppressClick.current = true;
      }
      pointer.current = null;
      viewRef.current = null;
      setView(null);
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dragging]);

  /*
   * The two facts the component's hover asks about at event time, rather than reading
   * a copy of them: the pointer's press is this hook's, and the hover must not move
   * the rail while the visitor's hand is on the handle. They are `useCallback`ed so
   * the caller's listener can subscribe once — each reads a ref and nothing else, so
   * the identity is allowed to be stable.
   */
  const isDragging = useCallback(() => gesture.current?.dragging === true, []);
  const isPressing = useCallback(() => gesture.current !== null, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, menuOpen: boolean) => {
    if (event.button !== 0) return;

    pointerDownOpen.current = menuOpen;
    gestureSource.current = source.current;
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

    const next = dragViewFor(event.clientY, gestureSource.current);
    if (next === null) return;

    pointer.current = { pointerY: event.clientY, pos: gestureSource.current };
    viewRef.current = next;
    setView(next);
  };

  const endGesture = (event: ReactPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const current = gesture.current;
    gesture.current = null;

    if (current === null) return;

    if (event.currentTarget.hasPointerCapture(current.pointerId)) {
      event.currentTarget.releasePointerCapture(current.pointerId);
    }

    pointer.current = null;
    const released = viewRef.current;
    viewRef.current = null;
    setView(null);

    if (!current.dragging) return;

    // A drag's click has to be swallowed: without this the menu would open on the
    // release of every reorder.
    suppressClick.current = true;

    if (commit && !current.cancelled && released !== null) {
      moveBlockToBoundary(editor, released.pos, released.boundary);
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => endGesture(event, true);

  const onPointerCancel = (event: ReactPointerEvent<HTMLButtonElement>) => endGesture(event, false);

  const takeClick = (): BlockDragClick => {
    const swallowed = suppressClick.current;
    suppressClick.current = false;

    return { openAtPress: pointerDownOpen.current, swallowed };
  };

  return {
    isDragging,
    isPressing,
    onPointerCancel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    takeClick,
    view,
  };
}
