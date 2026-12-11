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
 * The pointer gesture that turns a press on 块手柄 into a click or a drag: a press that moves less
 * than `BLOCK_DRAG_THRESHOLD` is a click, one that crosses it is a drag.
 *
 * The line's y is deliberately not stored: a scroll mid-drag moves the document under a still
 * pointer, so the pointer's client y is the stable fact and the line is re-derived from it in a layout
 * pass of its own.
 *
 * On release the move is one transaction, so one 撤销 puts the block back; Escape cancels, and the
 * click after it opens nothing (`apps/web/src/tools/rich-text-editor/rules.md`).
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
 * The pointer's own state during a drag: where it last was, and which block the gesture is moving.
 * `lineTop` is not kept here, for the reason the hook's doc comment gives.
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
   * Every top-level block's vertical band, in document order; the component measures it for its hover
   * as well, so both questions read one answer.
   */
  readonly measureBlocks: () => readonly BlockBand[];
  /**
   * The block the rail names, read when the press begins: a ref, because the rail moves with the
   * pointer and the gesture freezes the answer.
   */
  readonly source: RefObject<number>;
}

/** The gesture the handle's button spreads, and the state the line is drawn from. */
export interface BlockDragGesture {
  /** Whether the press has crossed the threshold and is moving a block. */
  readonly isDragging: () => boolean;
  /** Whether a press is in progress on the handle at all, dragged or not. */
  readonly isPressing: () => boolean;
  readonly onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  /** Start a press on the handle. */
  readonly onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  readonly onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  readonly onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  /** Answer the click the browser reports now, and consume the press's own state. */
  readonly takeClick: () => boolean;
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

  /*
   * The drag's view at a pointer position: measure on every call rather than caching a rectangle,
   * because a scroll changes every block's viewport band while the pointer's client y stays put.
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
   * The line's own layout pass: a scroll's commit re-derives it from the pointer's last client y;
   * `setView` compares before storing, so the extra pass settles instead of looping.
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
   * The drag's two transient marks: the source block dimmed by a decoration, and `user-select: none`
   * on the document; both are restored in the cleanup.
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
   * The two facts the component's hover asks at event time; `isDragging` is also what the Escape
   * listener answers, so a press that crossed the threshold but drew no line still cancels.
   */
  const isDragging = useCallback(() => gesture.current?.dragging === true, []);
  const isPressing = useCallback(() => gesture.current !== null, []);

  /*
   * Escape cancels the drag; the listener is on the document because the pointer has capture, and the
   * click that follows is suppressed.
   */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !isDragging()) return;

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
  }, [isDragging]);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;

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

  const takeClick = (): boolean => {
    const swallowed = suppressClick.current;
    suppressClick.current = false;

    return swallowed;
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
