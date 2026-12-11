"use client";

import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState, type Editor } from "@tiptap/react";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";

import { Separator } from "@/components/ui/separator";

import { CommandToggle } from "../command-toggle/command-toggle";
import { ConvertControl } from "../convert-control/convert-control";
import { commandsInGroup } from "../core/commands";
import { LINK_ONLY_TOOLBAR_LABEL, SELECTION_TOOLBAR_LABEL } from "../core/copy";
import { FLOATING_LAYER_Z_INDEX } from "../core/layers";
import { placeSelectionToolbar, type SelectionBox } from "../core/selection-toolbar";
import { runCommand } from "../editor/execute";
import { useEditorCommandState } from "../hooks/use-editor-command-state/use-editor-command-state";
import { useViewportReposition } from "../hooks/use-viewport-reposition/use-viewport-reposition";
import { LinkControl } from "../link-control/link-control";
import { pinnedRowBand } from "../pinned-row/pinned-row";

/**
 * The row that follows a text selection — 转换为, the six inline marks and the link
 * action — drawn only while the selection is text or a `Mod-K` request is open
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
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

/**
 * What one `Mod-K` asked for: whether the selection was empty at the press, and a
 * count that makes every press a new request.
 */
export interface LinkRequest {
  /** Whether the selection was empty when the key was pressed. */
  readonly atCaret: boolean;
  /** Bumped by every press, so the second press is a second request. */
  readonly count: number;
}

export function SelectionToolbar({
  editor,
  linkRequest,
  pinnedRow,
}: {
  editor: Editor;
  /** What `Mod-K` asked for; the writing surface owns the key. */
  linkRequest: LinkRequest;
  /** The pinned row's wrapper: its bottom edge is the usable top of the viewport. */
  pinnedRow: RefObject<HTMLDivElement | null>;
}) {
  const state = useEditorCommandState(editor);
  const selection = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { selection: currentSelection } = current.state;

      return {
        empty: currentSelection.empty,
        from: currentSelection.from,
        /*
         * A `NodeSelection` occupies a range and is never empty, and inline marks
         * need text, so the row is not drawn for it.
         */
        nodeSelected: currentSelection instanceof NodeSelection,
        to: currentSelection.to,
      };
    },
  });
  /*
   * The link-only state is derived: `dismissed` is the count the field was last
   * closed at, so a press opens the row and closing its field dismisses that press.
   */
  const [dismissed, setDismissed] = useState(0);
  const linkOnly = linkRequest.atCaret && linkRequest.count > dismissed && selection.empty;

  const visible = (!selection.empty && !selection.nodeSelected) || linkOnly;

  // The row's own box, measured after it is drawn and before the browser paints it.
  const barRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ height: 0, width: 0 });

  /*
   * The row is fixed, so scrolling and resizing only recompute its place; this is
   * the one-per-frame signal the image panel shares
   * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
      aria-label={selection.empty ? LINK_ONLY_TOOLBAR_LABEL : SELECTION_TOOLBAR_LABEL}
      /*
       * 452px of controls at the 44px floor cannot fit a 360px viewport, so the row
       * scrolls rather than shrinking a control or growing past the viewport
       * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
      {/*
       * The hairline behind 转换为 is what keeps it from reading as a seventh mark.
       */}
      {selection.empty ? null : (
        <>
          <ConvertControl editor={editor} />

          <Separator className="h-6" orientation="vertical" />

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

          <Separator className="h-6" orientation="vertical" />
        </>
      )}

      <LinkControl
        editor={editor}
        initialOpen={linkOnly}
        onClosed={() => {
          setDismissed(linkRequest.count);
        }}
        openRequest={linkRequest.count}
        pressed={state.pressed.link ?? false}
      />
    </div>
  );
}
