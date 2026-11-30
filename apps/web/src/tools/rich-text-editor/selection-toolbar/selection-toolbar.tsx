"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";

import { CommandToggle } from "../command-toggle/command-toggle";
import { commandsInGroup } from "../core/commands";
import { SELECTION_TOOLBAR_LABEL } from "../core/copy";
import { FLOATING_LAYER_Z_INDEX } from "../core/layers";
import { placeSelectionToolbar, type SelectionBox } from "../core/selection-toolbar";
import { runCommand } from "../editor/execute";
import { useEditorCommandState } from "../hooks/use-editor-command-state/use-editor-command-state";
import { useViewportReposition } from "../hooks/use-viewport-reposition/use-viewport-reposition";
import { LinkControl } from "../link-control/link-control";
import { pinnedRowBand } from "../pinned-row/pinned-row";

/**
 * The toolbar that follows a selection: the inline marks and the link action.
 *
 * Since #251 this row is where the link action's keyboard request lands: the pinned
 * row no longer carries a link control, so `Mod-K` — which the editor's own keydown
 * handler turns into a counter, because the address field is React's — is handed to
 * the same `LinkControl` this row draws. A request made while no selection exists
 * therefore has no surface to open into, which is honest: the link action needs
 * selected text, and this row exists exactly when there is some.
 *
 * It is placed from the selection's own rectangle, above it and one gap away, so it is
 * near the words and never on them; a selection near the top of the viewport flips
 * the row below itself rather than off the page or into the pinned command row, and
 * a selection near either side is clamped inside the viewport. The rectangle comes
 * from the editor's positions (`coordsAtPos`), not from `window.getSelection`: after
 * a press on one of these buttons the caret is no longer the browser's selection,
 * while the document's is still what the command acts on.
 *
 * Since #252 the placement is `core/selection-toolbar.ts` and takes the pinned row's
 * bottom edge as the usable top of the viewport. The band is read from the wrapper
 * rather than assumed, because the row is not always pinned: at the top of the page
 * it sits in the flow, and a selection on the first line still has to keep its row
 * off the row above the canvas. The pure function is what a unit test holds; this
 * component only measures and draws.
 *
 * Why not `@tiptap/extension-floating-menu`'s plugin, which the spec listed as a
 * dependency and this Tool does not use: the plugin removes its element from the
 * document when it hides and positions it *before* re-adding it, so a React row
 * would be placed against a detached box with no height — the row would cover the
 * words it is meant to sit above. Its React binding (`@tiptap/react/menus`) is not
 * usable either: that entry statically imports `@tiptap/extension-bubble-menu` for
 * its sibling `BubbleMenu`, a package this Tool does not declare. Two passes are
 * all this needs — draw, measure, place — and the hit-area Instrument holds the
 * "does not cover the selection" claim (`selection-toolbar-clearance`).
 *
 * The row is only in the document while a selection is not empty. That is not a
 * detail: `.touch-target` is the hit-area Instrument's marker, and a row of buttons
 * that always exists but is `visibility: hidden` would be measured as controls that
 * answer nowhere.
 */
/** The selection's viewport rectangle, for a selection that may span lines. */
function selectionBox(editor: Editor, from: number, to: number): SelectionBox {
  const start = editor.view.coordsAtPos(from);
  const end = editor.view.coordsAtPos(to);

  return {
    bottom: Math.max(start.bottom, end.bottom),
    left: Math.min(start.left, end.left),
    top: Math.min(start.top, end.top),
  };
}

export function SelectionToolbar({
  editor,
  linkRequest,
  pinnedRow,
}: {
  editor: Editor;
  /** Bumped by `Mod-K`, which the writing surface owns (#207, moved here by #251). */
  linkRequest: number;
  /** The pinned row's wrapper: its bottom edge is the usable top of the viewport (#252). */
  pinnedRow: RefObject<HTMLDivElement | null>;
}) {
  const state = useEditorCommandState(editor);
  const selection = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      empty: current.state.selection.empty,
      from: current.state.selection.from,
      to: current.state.selection.to,
    }),
  });
  const visible = !selection.empty;

  // The row's own box, measured after it is drawn and before the browser paints it.
  const barRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ height: 0, width: 0 });

  /*
   * The row is `position: fixed`, so the page scrolling moves the words out from under
   * it and the placement has to follow: scrolling and resizing only recompute, they
   * never animate. The listener — a passive document `scroll` with capture, coalesced
   * to one render a frame — is `hooks/use-viewport-reposition`, because the image
   * panel (#218) needs exactly the same signal and a second copy would be a second
   * place for the frame rule to drift.
   */
  useViewportReposition(visible);

  useLayoutEffect(() => {
    if (!visible) return;

    const node = barRef.current;
    if (node === null) return;

    const measured = { height: node.offsetHeight, width: node.offsetWidth };
    setBox((current) =>
      current.height === measured.height && current.width === measured.width ? current : measured,
    );
  }, [visible]);

  if (!visible) return null;

  const anchor = selectionBox(editor, selection.from, selection.to);
  const placement = placeSelectionToolbar(
    anchor,
    box,
    { height: window.innerHeight, width: window.innerWidth },
    pinnedRowBand(pinnedRow.current),
  );

  return (
    <div
      aria-label={SELECTION_TOOLBAR_LABEL}
      /*
       * Six marks and the link are 375px of controls at the 44px floor, and the
       * placement keeps 8px from either edge — 391px, which a 360px or 375px
       * viewport cannot give. A row that cannot fit scrolls rather than shrinking
       * a control below 44px, wrapping into a second line, or growing past the
       * viewport's edge. `max-w` keeps the box inside the viewport, so the
       * placement's own clamp has something true to clamp; the content is
       * reachable by the same swipe the row takes at these widths.
       */
      className="flex max-w-[calc(100vw_-_16px)] [scrollbar-width:thin] items-center gap-2 overflow-x-auto rounded-lg border border-border bg-background p-1 shadow-sm [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border"
      ref={barRef}
      role="toolbar"
      style={{
        left: placement.left,
        position: "fixed",
        top: placement.top,
        zIndex: FLOATING_LAYER_Z_INDEX,
      }}
    >
      {commandsInGroup("mark").map((command) => (
        <CommandToggle
          command={command}
          key={command.id}
          onPressed={() => {
            runCommand(editor, command.id);
          }}
          pressed={state.pressed[command.id]}
        />
      ))}

      <span aria-hidden className="h-6 w-px shrink-0 bg-border" />

      <LinkControl
        editor={editor}
        openRequest={linkRequest}
        pressed={state.pressed.link ?? false}
      />
    </div>
  );
}
