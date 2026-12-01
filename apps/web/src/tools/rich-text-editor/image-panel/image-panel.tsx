"use client";

import { closeHistory } from "@tiptap/pm/history";
import type { Editor } from "@tiptap/react";
import { useLayoutEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { IMAGE_ACCEPT } from "../core/admission";
import {
  IMAGE_ALT_APPLY_LABEL,
  IMAGE_ALT_LABEL,
  IMAGE_ALT_PLACEHOLDER,
  IMAGE_DELETE_LABEL,
  IMAGE_PANEL_LABEL,
  IMAGE_REPLACE_LABEL,
  IMAGE_WIDTH_GROUP_LABEL,
  IMAGE_WIDTH_PRESETS,
  placeImagePanel,
  widthPresetLabel,
  type PanelAnchor,
  type PanelPlacement,
} from "../core/image-panel";
import { FLOATING_LAYER_Z_INDEX } from "../core/layers";
import type { ImageReplacement } from "../editor/insert-image";
import { useSelectedImage } from "../hooks/use-selected-image/use-selected-image";
import { useViewportReposition } from "../hooks/use-viewport-reposition/use-viewport-reposition";
import { pinnedRowBand } from "../pinned-row/pinned-row";

/**
 * 图片操作: the panel an image gets while it is selected (#218).
 *
 * It exists only while the selection *is* an image — the component returns nothing at
 * all otherwise, which is the same rule the selection toolbar follows and for the same
 * reason: a row of `visibility: hidden` controls is a row the hit-area Instrument
 * measures as targets that answer nowhere.
 *
 * It is placed from the image's own box by `core/image-panel.ts`: above the picture,
 * one gap away, flipping below when there is no room above, and clamped inside the
 * viewport either way. Since #252 the pinned command row's bottom edge is the usable
 * top of the viewport, so "room above" is measured from it and the panel cannot be
 * drawn behind the row; the band is read from the wrapper rather than assumed, for
 * the selection toolbar's reason. A floating bar rather than a row in the page's
 * flow, because a row that appears when an image is selected pushes every word
 * under it down by its own height (the rejected alternative: a pinned row above the
 * canvas — the document would move under the visitor's caret every time they
 * clicked a picture). Two passes, as the selection toolbar does: draw at the
 * anchor, measure the real height before the browser paints, place again, so
 * nothing is drawn on top of the picture for a frame.
 *
 * The four things it does are the ticket's four: 替换 reads a file through the same
 * admission the insert uses (a refused one leaves the picture exactly as it was, and
 * shows the copy layer's sentence where the insert's refusals appear), 替代文本 opens
 * one field and sets the alt, 删除 removes the node, and the four presets set the
 * node's `width`. Alt and width are document content: they are the node's attributes,
 * so the draft stores them, a reload keeps them, and undo covers them like any other
 * change.
 *
 * Every control is a real `<button>` with the name a screen reader reads, and
 * `.touch-target` sits on the button itself — the element that owns the click — never
 * on the row. The row is a named `<section>`, and it is transient, so it is not
 * declared to the hit-area Instrument: the gate selects an image and presses these at
 * their coordinates (`apps/web/scripts/touch-targets.mjs`, `core/image-panel.ts`).
 */
export interface ImagePanelProps {
  readonly editor: Editor;
  /** Hands the chosen file to the one replacement path, with the image it targets. */
  readonly onReplaceImage: (image: ImageReplacement, file: File) => void;
  /** The pinned row's wrapper: its bottom edge is the usable top of the viewport (#252). */
  readonly pinnedRow: RefObject<HTMLDivElement | null>;
}

export function ImagePanel({ editor, onReplaceImage, pinnedRow }: ImagePanelProps) {
  const image = useSelectedImage(editor);
  const visible = image !== null;

  const panelRef = useRef<HTMLElement | null>(null);
  const [placement, setPlacement] = useState<PanelPlacement>({ left: 0, top: 0 });

  /*
   * The panel is fixed, so scrolling the page moves the picture out from under it and
   * the placement has to follow. Recomputing only, never animating
   * (`apps/web/docs/design/motion.md`); the listener is
   * `hooks/use-viewport-reposition`, shared with the selection toolbar.
   */
  useViewportReposition(visible);

  /*
   * Two passes, and both of them after the commit rather than during the render.
   *
   * The first pass draws the bar at the placement the last commit left; this effect
   * then reads the picture's real box from the DOM, measures the bar's real height
   * (a wrapped row is two rows on a phone), and places it again — before the browser
   * paints, so no frame shows it in the wrong place. It runs after *every* commit,
   * not only when the selection changes, because the picture moves without a
   * transaction: the refusal sentence above the canvas pushes it down when it
   * appears and lets it back up when a kept file clears it, and a bar placed from
   * the render's stale box would be left sitting on the picture. The render-time
   * reading is the one thing this deliberately does not do.
   *
   * `setPlacement` compares before storing, so the extra pass is one render and the
   * effect settles instead of looping.
   */
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- no list on purpose: the picture moves without any of these values changing (see above), and the equality guard is what ends the chain the rule warns about
  useLayoutEffect(() => {
    const node = panelRef.current;
    if (image === null || node === null) return;

    const anchor = imageBox(editor, image.pos);
    if (anchor === null) return;

    const next = placeImagePanel(
      anchor,
      { height: node.offsetHeight, width: node.offsetWidth },
      { height: window.innerHeight, width: window.innerWidth },
      pinnedRowBand(pinnedRow.current),
    );

    setPlacement((current) =>
      current.left === next.left && current.top === next.top ? current : next,
    );
  });

  /*
   * The alt popover's field and its open state.
   *
   * The field is React's, like the link action's, so the popover's commit is a form
   * submission rather than a chain: the value has to be read from an input before it
   * becomes a document attribute. `useId` rather than a constant, for the link
   * control's reason — a second copy of this panel would otherwise point its label at
   * the other instance's field.
   */
  const [altOpen, setAltOpen] = useState(false);
  const [altDraft, setAltDraft] = useState("");
  const altFieldId = useId();

  const fileInput = useRef<HTMLInputElement | null>(null);

  // Nothing selected: no surface, and no hooks below this point — the state above is
  // declared before the early return so the hook order never changes.
  if (image === null) return null;

  const applyAlt = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    editor
      .chain()
      .focus()
      .setNodeSelection(image.pos)
      .updateAttributes("image", { alt: altDraft.trim() })
      .run();
    setAltOpen(false);
  };

  const setWidth = (width: number, focusEditor = true) => {
    const chain = editor.chain();
    if (focusEditor) chain.focus();
    chain.setNodeSelection(image.pos).updateAttributes("image", { width }).run();
  };

  /*
   * 删除 is the node's own deletion, not the draft's: one transaction that removes
   * the node, so undo brings the picture back with its bytes, its alt and its width
   * intact. What it is not is *merged* with the insert that put the picture there:
   * ProseMirror's history joins two changes into one undo step when they happen
   * close together and touch adjacent content, and at the gate's pace insert then
   * 删除 is exactly that pair — one 撤销 went from "image deleted" straight to "no
   * image at all". `closeHistory` is the expression that was proved to split them:
   * it resets the history group on this transaction, so the delete is its own event
   * and one 撤销 stops at the state the visitor sees. Widening `newGroupDelay` was
   * rejected: it moves the window rather than opening a group and changes every
   * other control's undo granularity with it.
   */
  const remove = () => {
    editor
      .chain()
      .focus()
      .setNodeSelection(image.pos)
      .command(({ tr }) => {
        closeHistory(tr);
        return true;
      })
      .deleteSelection()
      .run();
  };

  return (
    <section
      aria-label={IMAGE_PANEL_LABEL}
      className="flex max-w-[calc(100vw-1rem)] flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background p-1.5 shadow-sm"
      ref={panelRef}
      style={{
        left: placement.left,
        position: "fixed",
        top: placement.top,
        zIndex: FLOATING_LAYER_Z_INDEX,
      }}
    >
      {/*
       * 替换 is the file-menu shape (`apps/web/docs/design/components.md`): a real
       * button whose only job is to open the `sr-only` input beside it, because a
       * file input is a replaced element that cannot be drawn as this row's action.
       * The input is emptied after every choice, so picking the same file twice is
       * two changes rather than one and a silence.
       */}
      <Button
        className="touch-target h-11 shrink-0 px-3"
        onClick={() => fileInput.current?.click()}
        variant="ghost"
      >
        {IMAGE_REPLACE_LABEL}
      </Button>
      <input
        accept={IMAGE_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";

          if (file !== undefined) onReplaceImage(image, file);
        }}
        ref={fileInput}
        type="file"
      />

      <Popover
        onOpenChange={(next) => {
          // Read the alt when the field is about to be drawn, not when the panel is:
          // the panel outlives every press, and reopening must be an edit of what the
          // document says now rather than of what it said at mount.
          if (next) setAltDraft(image.alt);
          setAltOpen(next);
        }}
        open={altOpen}
      >
        <PopoverTrigger asChild>
          <Button className="touch-target h-11 shrink-0 px-3" variant="ghost">
            {IMAGE_ALT_LABEL}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-3">
          <form className="flex flex-col gap-3" onSubmit={applyAlt}>
            <Label htmlFor={altFieldId}>{IMAGE_ALT_LABEL}</Label>
            <Input
              id={altFieldId}
              onChange={(event) => setAltDraft(event.target.value)}
              placeholder={IMAGE_ALT_PLACEHOLDER}
              value={altDraft}
            />
            <div className="flex items-center justify-end">
              <Button className="touch-target h-11" type="submit">
                {IMAGE_ALT_APPLY_LABEL}
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>

      {/*
       * The rule between the actions and the width presets is a hairline rather than a
       * second row's gap: the two groups answer different questions, and the presets
       * read as one set only if something separates them from the three actions.
       */}
      <Separator className="mx-0.5 h-6" orientation="vertical" />

      {/*
       * One single-choice group since #263. The registry renders it as a `radiogroup`
       * with one `radio` per preset, so the mark the visitor reads is `aria-checked`
       * — the same fact the hand-managed `aria-pressed` buttons carried, in the pattern
       * a set of four shares. Two duties the primitive does not take: it moves focus
       * with the arrow keys and leaves the value alone, while a radio group changes
       * the choice, so the arrows are wired below (the paper row of Image to PDF
       * carries the same pair); and pressing the chosen preset asks the group to clear
       * its value, which is not a width this picture can have.
       */}
      <ToggleGroup
        aria-label={IMAGE_WIDTH_GROUP_LABEL}
        className="shrink-0"
        onKeyDown={(event) => {
          const step =
            event.key === "ArrowRight" || event.key === "ArrowDown"
              ? 1
              : event.key === "ArrowLeft" || event.key === "ArrowUp"
                ? -1
                : 0;
          if (step === 0) return;

          /*
           * A width carried in by a draft or an import need not be one of the four
           * presets — the node's own clamp allows 1 to 100 — so `indexOf` can answer
           * -1. That is not a reason for the keys to go dead: from an unlisted width
           * the walk starts at the edge it is heading towards (the first preset going
           * up, the last going down), which is also where a radio group with no checked
           * item would put the focus.
           */
          const index = IMAGE_WIDTH_PRESETS.indexOf(image.width);
          const from = index === -1 ? (step > 0 ? -1 : 0) : index;
          const next =
            IMAGE_WIDTH_PRESETS[
              (((from + step) % IMAGE_WIDTH_PRESETS.length) + IMAGE_WIDTH_PRESETS.length) %
                IMAGE_WIDTH_PRESETS.length
            ];
          if (next === undefined) return;

          /*
           * The change does not take the focus: a radio group whose arrow press sends
           * the caret into the canvas can be walked exactly once. The editor is still
           * the one that applies the width — the node's selection lives in its state,
           * not in the DOM focus.
           */
          event.preventDefault();
          if (next !== image.width) setWidth(next, false);
        }}
        onValueChange={(value) => {
          const choice = IMAGE_WIDTH_PRESETS.find((width) => String(width) === value);
          if (choice === undefined || choice === image.width) return;

          setWidth(choice);
        }}
        spacing={1}
        type="single"
        value={String(image.width)}
      >
        {IMAGE_WIDTH_PRESETS.map((width) => (
          <ToggleGroupItem
            aria-label={widthPresetLabel(width)}
            className="touch-target h-11 min-w-11 px-2 text-sm data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground"
            key={width}
            value={String(width)}
          >
            {width}%
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <Separator className="mx-0.5 h-6" orientation="vertical" />

      {/*
       * 删除 is the node's own deletion, not the draft's, and its own history group:
       * `remove` above carries the reasoning and the expression that opens the group,
       * so one 撤销 lands on the image rather than before the insert that made it.
       */}
      <Button className="touch-target h-11 shrink-0 px-3" onClick={remove} variant="ghost">
        {IMAGE_DELETE_LABEL}
      </Button>
    </section>
  );
}

/**
 * The selected image's box in viewport coordinates, or `null` when the node has no
 * DOM of its own to measure.
 *
 * The node's own element rather than the caret's coordinates: an image at 50% is
 * centred in the measure, so the bar belongs over the picture rather than over the
 * column it sits in. `nodeDOM` answers the `<img>` the extension rendered, and a
 * `null` there means the position no longer names a node in the view — nothing to
 * draw a panel for.
 */
function imageBox(editor: Editor, pos: number): PanelAnchor | null {
  const dom = editor.view.nodeDOM(pos);
  if (!(dom instanceof HTMLElement)) return null;

  const rect = dom.getBoundingClientRect();

  return { bottom: rect.bottom, left: rect.left, top: rect.top };
}
