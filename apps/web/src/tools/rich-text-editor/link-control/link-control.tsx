"use client";

import type { Editor } from "@tiptap/react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { commandById } from "../core/commands";

/**
 * The link action: a trigger, one field, 应用 and 移除.
 *
 * It is one component because the link is the one command whose behaviour is an
 * interface rather than a chain (`editor/execute.ts`). Since #251 its one mounted
 * surface is the toolbar that follows a selection: the pinned row lost its link
 * control with the rest of its formatting commands, and this row draws the same
 * component, so there is still one place for the address to be read from.
 *
 * The field's id comes from `useId` rather than a constant, because a second
 * instance may exist while this one is mounted: a fixed id would make one label
 * point at the other instance's input, and a screen reader would announce the wrong
 * field. The field is prefilled from the mark at the cursor when the popover opens,
 * which is what makes reopening on existing link text an edit rather than a reset.
 *
 * `openOnClick: false` on the Link extension is the other half: inside a
 * contenteditable a click is how a visitor puts the caret into a link, and a link
 * that navigates away from an unsaved document is a trap rather than a feature.
 *
 * `openRequest` is the keyboard path (#207): the editor sees `Mod-K` before TipTap's
 * keymap does, and the caller bumps a counter because the address field is React's.
 * A counter rather than a boolean so opening it twice is two opens. The counter is
 * read as a *change*, not as a value: the control now lives inside the selection
 * toolbar, which mounts and unmounts with the selection, and a control that opened
 * whenever it mounted with a non-zero counter would reopen the field on every new
 * selection after one `Mod-K`. `lastRequest` is the previous value seen by this
 * instance; a request that arrives while no selection exists mounts a fresh instance
 * that records it without opening through the effect — and `initialOpen` is how that
 * instance opens instead (#253's review of #251): the row that exists only for this
 * field is mounted *by* the request, so its first render is already the open field.
 * The two paths cannot double-open, because a request with a selection goes through
 * the effect on an instance that is already mounted.
 *
 * `onClosed` is what lets the caret's row leave with its field: the row exists for
 * one request and has no other reason to be on the page, so it unmounts when the
 * field closes rather than lingering as a toolbar with one button and no subject.
 *
 * The field's value is read when the field is *about* to be drawn, which is three
 * moments and not one: the trigger is pressed, a request arrives at an instance that
 * is already mounted, or — for the caret's row — the instance is mounted by the
 * request itself. The first two prefill in the handler or the effect below; the
 * third is why `href` starts from the mark at the caret rather than from an empty
 * string, since no handler will run for a popover that is open on its first render.
 */
export function LinkControl({
  editor,
  openRequest,
  pressed,
  initialOpen = false,
  onClosed,
}: {
  editor: Editor;
  openRequest: number;
  pressed: boolean;
  /** Whether the field is drawn by the mount rather than by a later request (#253). */
  initialOpen?: boolean;
  /** Told when the field closes, so a row that exists only for it can leave. */
  onClosed?: () => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [href, setHref] = useState(() =>
    initialOpen ? (editor.getAttributes("link").href ?? "") : "",
  );
  const lastRequest = useRef(openRequest);
  const fieldId = useId();
  const command = commandById("link");

  /** The one place the field opens or closes, so `onClosed` cannot be forgotten. */
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) onClosed?.();
  };

  /*
   * The request is a ProseMirror keydown handler's, which is an external system:
   * there is no React event at render time to derive "the field was asked for" from,
   * so opening the popover here is the synchronisation the effect exists for. The
   * counter makes two `Mod-K`s two opens; an unchanged counter is the render that
   * follows a selection change, not a request.
   */
  useEffect(() => {
    if (openRequest === lastRequest.current) return;

    lastRequest.current = openRequest;
    // The same prefill the trigger's `onOpenChange` does, for the same reason: the
    // field is drawn now, and the mark under the selection is what it should hold.
    // oxlint-disable-next-line react/set-state-in-effect -- see the comment above the effect
    setHref(editor.getAttributes("link").href ?? "");
    setOpen(true);
  }, [editor, openRequest]);

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const url = href.trim();
    const chain = editor.chain().focus().extendMarkRange("link");

    if (url === "") chain.unsetLink().run();
    else chain.setLink({ href: url }).run();

    change(false);
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    change(false);
  };

  return (
    <Popover
      onOpenChange={(next) => {
        // Read the mark when the field is about to be drawn, not when it is
        // mounted: the button outlives every selection the caret makes.
        if (next) setHref(editor.getAttributes("link").href ?? "");
        change(next);
      }}
      open={open}
    >
      <PopoverTrigger asChild>
        <Button
          aria-label={command.label}
          className="touch-target size-11"
          size="icon"
          variant="ghost"
        >
          <span aria-hidden className={`icon ${command.icon}`} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <form className="flex flex-col gap-3" onSubmit={apply}>
          <Label htmlFor={fieldId}>链接地址</Label>
          <Input
            id={fieldId}
            onChange={(event) => setHref(event.target.value)}
            placeholder="https://example.com"
            value={href}
          />
          <div className="flex items-center justify-end gap-2">
            {pressed ? (
              <Button className="touch-target h-11" onClick={remove} type="button" variant="ghost">
                移除
              </Button>
            ) : null}
            <Button className="touch-target h-11" type="submit">
              应用
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
