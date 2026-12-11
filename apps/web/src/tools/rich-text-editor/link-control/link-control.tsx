"use client";

import type { Editor } from "@tiptap/react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { commandById } from "../core/commands";

/**
 * The link action: a trigger, one field, 应用 and 移除 — the one command whose
 * behaviour is an interface rather than a chain, with its field opened by the
 * selection row's request counter
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
  /** Whether the field is drawn by the mount rather than by a later request. */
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
   * The request is a ProseMirror keydown handler's, so opening the popover here is
   * the synchronisation the effect exists for; an unchanged counter is the render
   * that follows a selection change, not a request.
   */
  useEffect(() => {
    if (openRequest === lastRequest.current) return;

    lastRequest.current = openRequest;
    // The same prefill the trigger's `onOpenChange` does: the field is drawn now, and
    // the mark under the selection is what it should hold.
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
