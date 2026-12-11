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
 * 图片操作: the panel an image gets while it is selected — 替换, 替代文本, 删除 and
 * the four width presets — placed from the image's own box
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export interface ImagePanelProps {
  readonly editor: Editor;
  /** Hands the chosen file to the one replacement path, with the image it targets. */
  readonly onReplaceImage: (image: ImageReplacement, file: File) => void;
  /** The pinned row's wrapper: its bottom edge is the usable top of the viewport. */
  readonly pinnedRow: RefObject<HTMLDivElement | null>;
}

export function ImagePanel({ editor, onReplaceImage, pinnedRow }: ImagePanelProps) {
  const image = useSelectedImage(editor);
  const visible = image !== null;

  const panelRef = useRef<HTMLElement | null>(null);
  const [placement, setPlacement] = useState<PanelPlacement>({ left: 0, top: 0 });

  /*
   * The panel is fixed, so scrolling moves the picture out from under it; the signal
   * is the one-per-frame recompute the selection toolbar shares
   * (`apps/web/src/tools/rich-text-editor/rules.md`).
   */
  useViewportReposition(visible);

  /*
   * Two passes after the commit: draw at the last placement, measure the bar, place
   * again before the browser paints. It runs after every commit because the picture
   * moves without a transaction, and `setPlacement` compares before storing so the
   * extra pass settles instead of looping.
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
   * The alt popover's field and its open state. The field is React's, so the commit
   * is a form submission; `useId` keeps a second copy of this panel from pointing its
   * label at the other instance's field.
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
   * `closeHistory` before the delete: ProseMirror merges two close changes into one
   * undo step, and at the gate's pace insert then 删除 is exactly that pair, so one
   * 撤销 would jump from "image deleted" to "no image at all".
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
       * 替换 is the file-menu shape: a real button that opens the `sr-only` input
       * beside it, emptied after every choice
       * (`apps/web/docs/design/components.md`).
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
       * The hairline separates the three actions from the presets, which read as one
       * set only if something separates the two questions.
       */}
      <Separator className="mx-0.5 h-6" orientation="vertical" />

      {/*
       * One single-choice group: the primitive moves focus with the arrows and leaves
       * the value alone, so the arrows are wired below; pressing the chosen preset is
       * ignored, because this picture has no "no width" state.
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
           * A width from a draft or an import need not be one of the four presets, so
           * `indexOf` can answer -1; the walk then starts at the edge it heads for,
           * which is where a radio group with no checked item would put the focus.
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
           * The arrow press must not move the focus into the canvas, or the group
           * could be walked exactly once.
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
       * `remove` above owns the history group; this is its button.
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
 */
function imageBox(editor: Editor, pos: number): PanelAnchor | null {
  const dom = editor.view.nodeDOM(pos);
  if (!(dom instanceof HTMLElement)) return null;

  const rect = dom.getBoundingClientRect();

  return { bottom: rect.bottom, left: rect.left, top: rect.top };
}
