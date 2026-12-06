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
 * The toolbar that follows a selection: 转换为, the inline marks and the link action.
 *
 * Since #286 the row leads with the block's conversion — the same twelve rows 块操作's
 * submenu and the slash menu's group draw — so the widest-scope action is the first
 * thing a writer reads, and changing what a line is does not cost a trip to the
 * margin. Its menu is `convert-control/convert-control.tsx`; the row's own placement
 * is unchanged, and the content simply grows by the control and its hairline (the
 * phone widths already rely on the row's own sideways scroll).
 *
 * Since #251 this row is where the link action's keyboard request lands: the pinned
 * row no longer carries a link control, so `Mod-K` — which the editor's own keydown
 * handler turns into a counter, because the address field is React's — is handed to
 * the same `LinkControl` this row draws.
 *
 * A request made while no selection exists used to have no surface to open into,
 * which read as `Mod-K` doing nothing at a caret — including a caret inside a link,
 * whose address the field would have prefilled (#253's review of #251). The row
 * therefore has a second state: mounted by that request, anchored at the caret's own
 * rectangle by the placement below, and drawing the link action alone. Its name says
 * what it is (`core/copy.ts`), and it leaves when the field closes, because the
 * request is the only reason it exists. The alternative — a page-owned popover at
 * the caret — was the more expensive shape: it would need a second anchor mechanism
 * beside the one this row already uses, and either a second address field or a
 * control rendered outside the row that owns it.
 *
 * It is placed from the selection's own rectangle, above it and one gap away, so it is
 * near the words and never on them; a selection near the top of the viewport flips
 * the row below itself rather than off the page or into the pinned command row, and
 * a selection near either side is clamped inside the viewport. The rectangle comes
 * from the editor's positions (`coordsAtPos`), not from `window.getSelection`: after
 * a press on one of these buttons the caret is no longer the browser's selection,
 * while the document's is still what the command acts on. A collapsed caret gives
 * the same rectangle from one position rather than two, which is what anchors the
 * link-only state.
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
 * The row is only in the document while *text* is selected — a non-empty selection
 * that is not a node selection — or while the link request's field is open at a
 * caret. "Text" is the load-bearing word since #284: a selected node is a
 * `NodeSelection`, which is never empty, and it is the state that had this row draw
 * six marks with nothing to act on beside the picture's own panel. The panel is that
 * selection's surface; the marks belong to words. The exclusion is the node
 * selection's rather than the picture's, because an upload block selected is the
 * same state — it draws its own 换一个文件 so a refusal can be answered — and the
 * block handle's commands make the same selection on a rule or a table for one
 * transaction.
 *
 * That is not a detail: `.touch-target` is the hit-area Instrument's marker, and a
 * row of buttons that always exists but is `visibility: hidden` would be measured as
 * controls that answer nowhere.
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
 * What one `Mod-K` asked for (#253).
 *
 * The writing surface owns the key, so it is the only place that knows whether a
 * selection existed at the moment of the press: a request made at a caret is the
 * one the row has to answer in its link-only state. `count` is bumped by every
 * press, so a second `Mod-K` is a second request rather than a no-op — the same
 * counter the field has always been opened by, now carrying the one fact the row
 * cannot derive later.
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
  /** What `Mod-K` asked for, which the writing surface owns (#207, #251, #253). */
  linkRequest: LinkRequest;
  /** The pinned row's wrapper: its bottom edge is the usable top of the viewport (#252). */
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
         * A `NodeSelection` names one node — a picture, an upload block — and it is
         * never empty, because the node occupies a range. It is the state the row has
         * no subject for (#284): inline marks live on text, so the row is not drawn at
         * all, and the picture's own panel is that selection's surface.
         */
        nodeSelected: currentSelection instanceof NodeSelection,
        to: currentSelection.to,
      };
    },
  });
  /*
   * The link-only state (#253) is derived, not stored: the request says whether the
   * selection was empty when the key was pressed, and `dismissed` is the count the
   * field was last closed at. A press therefore opens the row, closing its field
   * dismisses that press, and the next press is a new count — no effect, and no
   * state that a second request has to remember to clear.
   *
   * A press with a node selected is recorded and mounts nothing (#284): `atCaret` is
   * false, so there is no link-only row, and the row itself is not drawn for a node
   * selection. A link is a mark on text, so the field this press used to open could
   * not have written anything to an atom — a control with no subject, in the row this
   * change takes off the picture.
   */
  const [dismissed, setDismissed] = useState(0);
  const linkOnly = linkRequest.atCaret && linkRequest.count > dismissed && selection.empty;

  const visible = (!selection.empty && !selection.nodeSelected) || linkOnly;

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
      aria-label={selection.empty ? LINK_ONLY_TOOLBAR_LABEL : SELECTION_TOOLBAR_LABEL}
      /*
       * 转换为, six marks and the link are about 436px of controls at the 44px
       * floor, and the placement keeps 8px from either edge — 452px, which a 360px
       * or 375px viewport cannot give. A row that cannot fit scrolls rather than
       * shrinking a control below 44px, wrapping into a second line, or growing
       * past the viewport's edge. `max-w` keeps the box inside the viewport, so the
       * placement's own clamp has something true to clamp; the content is reachable
       * by the same swipe the row took before #286, when it was already at or past
       * the cap at these widths.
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
       * 转换为 leads the row (#286): the row's widest-scope action is the first thing
       * a writer reads, and the hairline behind it keeps it from reading as a seventh
       * mark. The row's content grows by 61px — the 44px control, two 8px gaps and a
       * hairline — which is accepted: above 768 the row still fits its column, and at
       * 360/375/390 the link was already behind the row's own swipe.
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
