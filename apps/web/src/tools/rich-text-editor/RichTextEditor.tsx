"use client";

import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { type DragEvent, useCallback, useEffect, useReducer, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";

import { BlockHandle } from "./block-handle/block-handle";
import type { ImageRefusal } from "./core/admission";
import { BLOCK_HANDLE_INSET, blockHandleHome } from "./core/block";
import { CLIPBOARD_REFUSAL_TEXT, IMAGE_REFUSAL_TEXT } from "./core/copy";
import { EMPTY_DOCUMENT } from "./core/document";
import { sanitizeHtml } from "./core/html-import";
import type { ImageDestination } from "./core/image";
import type { SaveStatus } from "./core/save";
import { uploadEntries, type UploadEntry } from "./core/upload-entries";
import { Alignment } from "./editor/align-extension";
import { ImageNode } from "./editor/image-extension";
import { ImageUploadNode } from "./editor/image-upload-extension";
import {
  imageFiles,
  insertImageFile,
  replaceImageFile,
  uploadBlockPosition,
  type ImageReplacement,
} from "./editor/insert-image";
import { draftImages, migrateDraftImages } from "./editor/migrate-draft";
import { useDraft } from "./hooks/use-draft/use-draft";
import type { ImageOpenRequest } from "./image-insert/image-insert";
import { ImagePanel } from "./image-panel/image-panel";
import { UploadStateProvider } from "./image-upload/upload-state";
import { PinnedRow } from "./pinned-row/pinned-row";
import { SelectionToolbar, type LinkRequest } from "./selection-toolbar/selection-toolbar";
import { SlashMenuExtension } from "./slash-menu/slash-menu-extension";
import { EditorToolbar } from "./toolbar/toolbar";

/** What an empty document says, in the words a visitor reads. */
const TITLE_PLACEHOLDER = "无标题";
const BODY_PLACEHOLDER = "开始写吧，输入 `/` 插入内容";

/** The accessible name of the editing surface; the gate finds the editor by it. */
const EDITOR_LABEL = "文档内容";

/**
 * The live upload map at rest: no upload, so every block reads 未完成. One
 * module-level value because the reducer never mutates its state, so every page
 * gets the same empty answer without an allocation it would discard.
 */
const NO_UPLOADS: ReadonlyMap<string, UploadEntry> = new Map();

/**
 * The canvas's typography and block rules, written as arbitrary variants because
 * the document is ProseMirror's own DOM and the site has no stylesheet for it
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
const EDITOR_CLASS = [
  "min-h-[60vh] outline-none",
  "[&_.is-empty::before]:pointer-events-none",
  "[&_.is-empty::before]:text-[color:var(--site-placeholder)]",
  "[&_.is-empty::before]:content-[attr(data-placeholder)]",
  "[&_h1]:mt-2 [&_h1]:mb-4 [&_h1]:text-[34px] [&_h1]:leading-[1.3] [&_h1]:font-semibold",
  "[&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-[24px] [&_h2]:leading-[1.35] [&_h2]:font-semibold",
  "[&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-[20px] [&_h3]:leading-[1.4] [&_h3]:font-semibold",
  "[&_p]:my-2",
  "[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6",
  "[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6",
  "[&_li]:my-1",
  "[&_li>p]:my-0",
  "[&_ul_ul]:list-[circle]",
  "[&_ol_ol]:list-[lower-alpha]",
  "[&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0",
  "[&_li[data-checked]]:flex [&_li[data-checked]]:items-start [&_li[data-checked]]:gap-2",
  "[&_li[data-checked]>label]:mt-0.5 [&_li[data-checked]>label]:shrink-0",
  "[&_li[data-checked]>div]:min-w-0 [&_li[data-checked]>div]:flex-1",
  "[&_li[data-checked]_input[type=checkbox]]:size-4 [&_li[data-checked]_input[type=checkbox]]:accent-[var(--site-text)]",
  "[&_li[data-checked=true]>div]:text-muted-foreground [&_li[data-checked=true]>div]:line-through",
  "[&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-secondary [&_pre]:p-4 [&_pre]:text-sm [&_pre]:leading-[1.6] [&_pre]:[font-family:var(--font-geist-mono),ui-monospace,monospace]",
  "[&_code]:rounded [&_code]:bg-secondary [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.9em] [&_code]:[font-family:var(--font-geist-mono),ui-monospace,monospace]",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-inherit",
  "[&_hr]:my-8 [&_hr]:border-t [&_hr]:border-border",
  "[&_a]:underline [&_a]:underline-offset-[3px]",
  /*
   * A highlighted run is a `<mark>` with no colour of its own: the two properties are
   * the token pair the token test walks, so the canvas and the exports cannot
   * disagree (`apps/web/src/tools/rich-text-editor/rules.md`).
   */
  "[&_mark]:bg-[var(--site-highlight)] [&_mark]:text-[var(--site-highlight-ink)]",
  "[&_.tableWrapper]:my-4 [&_.tableWrapper]:overflow-x-auto",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-sm",
  "[&_th]:border [&_th]:border-border [&_th]:bg-secondary [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold",
  "[&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
  "[&_td_p]:my-0 [&_th_p]:my-0",
  /*
   * An image is a block centred in the measure, never wider than it: the node writes
   * `width: N%`, and `max-width: 100%` guards a document that arrives from elsewhere.
   * A selected image keeps its ring because the panel is placed away from the picture
   * (`apps/web/src/tools/rich-text-editor/rules.md`).
   */
  "[&_img]:my-4 [&_img]:block [&_img]:mx-auto [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md",
  "[&_img.ProseMirror-selectednode]:ring-2 [&_img.ProseMirror-selectednode]:ring-ring [&_img.ProseMirror-selectednode]:ring-offset-2 [&_img.ProseMirror-selectednode]:ring-offset-background",
  /*
   * The dragged block is dimmed by a ProseMirror decoration, not by an attribute on
   * the block: ProseMirror redraws a node that carries a foreign attribute, and the
   * class would be lost with it.
   */
  "[&_.block-dragging]:opacity-40",
].join(" ");

/**
 * A drop only happens where a dragover allowed it, so the card has to allow one;
 * without this a file dropped on the card's padding opens in the browser instead of
 * joining the document.
 */
function handleCanvasDragOver(event: DragEvent<HTMLDivElement>) {
  if (event.dataTransfer.types.includes("Files")) event.preventDefault();
}

/**
 * The writing surface: the draft, one TipTap editor, the toolbar above it and the
 * document they both act on. The page is the editor's only consumer, so it takes no
 * configuration, and the editor is created on the client only, after the draft has
 * been read (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export function RichTextEditor() {
  const draft = useDraft();
  const initialDocument = draft.initialDocument;

  if (initialDocument === null) {
    return (
      <div className="mx-auto mt-10 w-full max-w-[960px] sm:mt-12">
        <div
          aria-hidden
          className="mx-auto h-[60px] w-[324px] max-w-full rounded-lg border border-border bg-background"
        />
        <div
          className="mx-auto mt-6 w-full max-w-[720px] rounded-lg border border-border bg-background p-5"
          data-slot="rich-text-canvas"
        />
      </div>
    );
  }

  return (
    <EditorSurface
      initialContent={initialDocument}
      onChange={draft.change}
      onClear={draft.clear}
      onRetry={draft.retry}
      saveStatus={draft.status}
    />
  );
}

interface EditorSurfaceProps {
  readonly initialContent: JSONContent;
  readonly saveStatus: SaveStatus;
  readonly onChange: (document: JSONContent) => void;
  readonly onRetry: () => void;
  readonly onClear: () => void;
}

/**
 * The mounted editor: a component of its own so `useEditor` is never called on the
 * server and never conditionally.
 */
function EditorSurface({
  initialContent,
  saveStatus,
  onChange,
  onRetry,
  onClear,
}: EditorSurfaceProps) {
  /*
   * The link action's keyboard request: the address field is React's, so
   * `handleKeyDown` sees `Mod-K` before TipTap's keymap and hands React a counter,
   * which makes a second press a second open rather than a no-op.
   */
  const [linkRequest, setLinkRequest] = useState<LinkRequest>({ atCaret: false, count: 0 });

  /*
   * 插入图片's one path: the picker is the toolbar's, so the menus and the block ask
   * for it through a counter that also carries the destination the entry named, and
   * nothing is written until a file exists.
   */
  const [imageRequest, setImageRequest] = useState<ImageOpenRequest>({
    count: 0,
    destination: { kind: "caret" },
  });
  const [notice, setNotice] = useState<string | null>(null);

  /*
   * The live upload map: page state beside the editor, not document state, so a
   * reload or an undo past a finished upload finds no entry and the block reads
   * 未完成 — the provider below is what the node view reads.
   */
  const [uploads, dispatchUploads] = useReducer(uploadEntries, NO_UPLOADS);

  /*
   * The canvas card, which the block handle measures to choose its home; below a
   * 952px viewport the card carries `BLOCK_HANDLE_INSET` as left padding, the same
   * constant the placement uses, so text and control cannot land in different homes.
   * The inset is state because the answer is what matters, and initialising it from
   * the viewport keeps the first paint from jumping.
   */
  const canvas = useRef<HTMLDivElement | null>(null);
  /*
   * The pinned row's wrapper: the one element the three fixed surfaces read their
   * usable top from, and the one that reserves the caret's scroll padding.
   */
  const pinnedRow = useRef<HTMLDivElement | null>(null);
  const [inset, setInset] = useState(
    () =>
      typeof window !== "undefined" &&
      blockHandleHome({ height: window.innerHeight, width: window.innerWidth }) === "inset",
  );

  useEffect(() => {
    const onResize = () => {
      setInset(
        blockHandleHome({ height: window.innerHeight, width: window.innerWidth }) === "inset",
      );
    };

    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);
  }, []);

  /*
   * The editor's drop and paste handlers are created with the editor, before
   * `insertImage` exists in this render, so they reach it through a ref that is
   * refreshed whenever the editor changes.
   */
  const insertImageRef = useRef<(file: File) => Promise<void>>(async () => {});

  /*
   * The picker's request, with the one thing the two menus add to it: where the file
   * it returns belongs. The counter makes the second ask a second open.
   */
  const requestImagePicker = useCallback(
    (destination: ImageDestination = { kind: "caret" }) =>
      setImageRequest((request) => ({ count: request.count + 1, destination })),
    [],
  );

  /*
   * The one shape all three image paths share: a drop on the editable, a paste and a
   * drop on the card each ask whether the event carried image files, stop the
   * browser's own answer, and hand the files over. The files are awaited one at a
   * time because admission counts the images the document already holds, so two
   * files in one event would both be measured against the state before either landed.
   */
  const takeImageFiles = (data: DataTransfer | null, preventDefault: () => void): boolean => {
    const files = imageFiles(data);
    if (files.length === 0) return false;

    preventDefault();

    void (async () => {
      for (const file of files) await insertImageRef.current(file);
    })();

    return true;
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      /*
       * Link is StarterKit's own extension, configured rather than added twice;
       * `openOnClick: false` keeps a click inside a link as caret placement.
       */
      StarterKit.configure({
        link: {
          autolink: true,
          defaultProtocol: "https",
          linkOnPaste: true,
          openOnClick: false,
        },
      }),
      /*
       * TaskList and TaskItem are not in StarterKit, and nesting is not their
       * default; the checkbox's accessible name is written here because the
       * extension's default is English.
       */
      TaskList,
      TaskItem.configure({
        a11y: {
          checkboxLabel: (node, checked) =>
            `${checked ? "已完成" : "未完成"}：${node.textContent || "空任务"}`,
        },
        nested: true,
      }),
      /*
       * Tables: the kit supplies the schema and commands; `resizable: false` is the
       * spec's line, so a table is a fixed grid whose only widths are its content's.
       */
      TableKit.configure({ table: { resizable: false } }),
      /*
       * The image node accepts a `data:` source and carries a percentage width;
       * `editor/image-extension.ts` explains why both are decisions.
       */
      ImageNode,
      /*
       * The upload block: registering it puts the node type in the schema, and the
       * node view paints the live map the provider below holds. It is registered
       * after the image node because it is the image's waiting room.
       */
      ImageUploadNode,
      /*
       * 高亮: one mark and no attributes, so the document's meaning is "highlighted"
       * and the fill is the site's token rather than a colour the document carries.
       */
      Highlight,
      /*
       * 对齐: a global attribute on paragraph and heading over three values, with
       * `defaultAlignment` null so the absence of the attribute is left alignment.
       */
      Alignment,
      Placeholder.configure({
        /*
         * One placeholder function, two sentences tied to two positions: the first
         * block when it is the empty title heading, and the document's own first body
         * block. An empty line the visitor made with Enter is not a place to say
         * "start writing" again.
         */
        placeholder: ({ editor: current, node, pos }) => {
          if (pos === 0 && node.type.name === "heading") return TITLE_PLACEHOLDER;

          const first = current.state.doc.firstChild;
          return first?.type.name === "heading" && pos === first.nodeSize ? BODY_PLACEHOLDER : "";
        },
        showOnlyCurrent: false,
      }),
      /*
       * The slash menu reads the command table, so it is not a second list of
       * blocks; `onImageRequest` is how its 图片 row reaches the toolbar's picker.
       */
      SlashMenuExtension.configure({ onImageRequest: requestImagePicker }),
      /*
       * No input-rule extension is added here: every input rule the spec names is
       * StarterKit's own, so a second extension would be a second definition of the
       * same rule (`apps/web/src/tools/rich-text-editor/rules.md`).
       */
    ],
    content: initialContent,
    /*
     * The one seam between TipTap and the save machine: it hands over the canonical
     * JSON rather than the editor's mutable state.
     */
    onUpdate: ({ editor: current }) => onChange(current.getJSON()),
    /*
     * `role="textbox"` is TipTap's own default, so this adds only the accessible
     * name; `transformPastedHTML` sanitises pasted markup by the same rule an
     * imported file goes through.
     */
    editorProps: {
      attributes: { "aria-label": EDITOR_LABEL, class: EDITOR_CLASS },
      /*
       * The link action is the only story 9 command with no key; it runs before the
       * keymap so the `k` never reaches the document.
       */
      handleKeyDown: (view, event) => {
        if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
        if (event.key.toLowerCase() !== "k") return false;

        event.preventDefault();
        // The press is the only moment the selection's emptiness is known, so the
        // request carries that fact rather than letting the row guess it later.
        const atCaret = view.state.selection.empty;
        setLinkRequest((current) => ({ atCaret, count: current.count + 1 }));

        return true;
      },
      transformPastedHTML: (html) => sanitizeHtml(html),
      /*
       * The image's other two ways in: a drop and a paste carrying files, both
       * through `takeImageFiles`, which is what keeps two files in one paste from
       * being measured against the same stale document.
       */
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;

        return takeImageFiles(event.dataTransfer, () => event.preventDefault());
      },
      handlePaste: (_view, event) =>
        takeImageFiles(event.clipboardData, () => event.preventDefault()),
    },
  });

  /*
   * Opening a draft written before the image store migrated holds its pictures as
   * `data:` URLs, so each is uploaded once through the insert path; only `src`
   * changes, with `addToHistory: false` because the rewrite is not the visitor's
   * edit. The ref is what makes the pass run once per mounted editor.
   */
  const migrated = useRef<Editor | null>(null);

  useEffect(() => {
    if (editor === null || migrated.current === editor) return;

    migrated.current = editor;
    void migrateDraftImages(draftImages(editor));
  }, [editor]);

  /*
   * The one path every entry reaches: the insert itself belongs to
   * `editor/insert-image.ts`, and this callback owns the wiring. The destination
   * comes from the request rather than from the selection, because a position read
   * after the system dialog would be a second answer to a question the press already
   * answered.
   */
  const insertImage = useCallback(
    async (file: File, destination: ImageDestination = { kind: "caret" }) => {
      if (editor === null) return;

      setNotice(null);

      try {
        await insertImageFile(editor, file, destination, dispatchUploads);
      } catch {
        // A destination the document no longer holds has nowhere to put the block;
        // nothing was written, so there is nothing to take back.
      }
    },
    [editor],
  );

  useEffect(() => {
    insertImageRef.current = insertImage;
  }, [insertImage]);

  /*
   * 换一个文件: the block hands over its identity rather than a position, so the
   * position is read from the document when the picker is asked for.
   */
  const chooseAnotherFile = useCallback(
    (identity: string) => {
      if (editor === null) return;

      const pos = uploadBlockPosition(editor.state.doc, identity);
      if (pos === null) return;

      requestImagePicker({ kind: "replace", pos });
    },
    [editor, requestImagePicker],
  );

  /*
   * 替换 in the image panel: the same admission and upload as an insert, and only
   * the stored path is written back — through `updateAttributes`, so the alt text and
   * width the visitor wrote stay as they are. A refusal paints its sentence on the
   * shared line because a replacement has no block to show it.
   */
  const replaceImage = useCallback(
    (image: ImageReplacement, file: File) => {
      if (editor === null) return;

      void replaceImageFile(editor, image, file).then(
        (refusal) => setNotice(refusal === null ? null : IMAGE_REFUSAL_TEXT[refusal]),
        () => setNotice(null),
      );
    },
    [editor],
  );

  /*
   * The import's refused images are the same sentences, so they arrive as a rule id
   * and are painted on the one line above the canvas.
   */
  const announceImageRefusal = (refusal: ImageRefusal | null) => {
    setNotice(refusal === null ? null : IMAGE_REFUSAL_TEXT[refusal]);
  };

  /*
   * 拷贝文字's answer: a successful write clears its own sentence but not an image's,
   * because the line is shared and a successful copy is not news about a refused file.
   */
  const announceClipboardResult = (written: boolean) => {
    setNotice((current) => {
      if (written) return current === CLIPBOARD_REFUSAL_TEXT ? null : current;

      return CLIPBOARD_REFUSAL_TEXT;
    });
  };

  /*
   * 清空 empties the canvas and the stored draft together; `emitUpdate: false` keeps
   * the clear from scheduling a save of the empty document, because the store's own
   * removal is the write.
   */
  const handleClear = useCallback(() => {
    editor?.commands.setContent(EMPTY_DOCUMENT, { emitUpdate: false });
    onClear();
  }, [editor, onClear]);

  /*
   * The drop target's other half: ProseMirror's `handleDrop` takes a drop on the
   * editable, this takes one on the card around it. `defaultPrevented` is how this
   * half knows the editor already took the event, so a drop on the text is inserted
   * once rather than twice.
   */
  const handleCanvasDrop = (event: DragEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return;

    takeImageFiles(event.dataTransfer, () => event.preventDefault());
  };

  return (
    /*
     * The canvas inside this provider is the site's 720px reading measure: a line
     * of Chinese text longer than roughly 40 characters is hard to follow back
     * (`apps/web/docs/design/layout.md`).
     */
    <UploadStateProvider entries={uploads} onChooseAnotherFile={chooseAnotherFile}>
      <div className="mx-auto mt-10 w-full max-w-[960px] sm:mt-12">
        {editor === null ? (
          <div
            aria-hidden
            className="mx-auto h-[60px] w-[324px] max-w-full rounded-lg border border-border bg-background"
          />
        ) : (
          <>
            <PinnedRow rowRef={pinnedRow}>
              <EditorToolbar
                editor={editor}
                imageRequest={imageRequest}
                onClear={handleClear}
                onImportRefusal={announceImageRefusal}
                onInsertImage={insertImage}
                onRetry={onRetry}
                saveStatus={saveStatus}
              />
            </PinnedRow>
            {notice === null ? null : (
              /*
               * The refusal sentence sits between the toolbar and the canvas, where
               * the action that produced it is, and the next attempt replaces it
               * (`apps/web/src/tools/rich-text-editor/rules.md`).
               */
              <Alert className="mt-3" variant="destructive">
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )}
            {/*
             * Both selection surfaces are fixed and placed from their own anchor, so
             * their place in this tree is only where they are rendered.
             */}
            <SelectionToolbar editor={editor} linkRequest={linkRequest} pinnedRow={pinnedRow} />
            <ImagePanel editor={editor} onReplaceImage={replaceImage} pinnedRow={pinnedRow} />
          </>
        )}

        <div
          className="mx-auto mt-6 w-full max-w-[720px] rounded-lg border border-border bg-background p-5 focus-within:border-ring"
          data-slot="rich-text-canvas"
          onDragOver={handleCanvasDragOver}
          onDrop={handleCanvasDrop}
          ref={canvas}
          style={inset ? { paddingLeft: BLOCK_HANDLE_INSET } : undefined}
        >
          <EditorContent editor={editor} />
        </div>

        {/*
         * 块手柄 is mounted after the card on purpose: it measures the named block's
         * rectangle on its first layout pass, and the editor's DOM is attached to the
         * card in the same commit, so a handle rendered before it would measure a
         * detached block.
         */}
        {editor === null ? null : (
          <BlockHandle
            canvas={canvas}
            editor={editor}
            onClipboardResult={announceClipboardResult}
            onImageRequest={requestImagePicker}
            pinnedRow={pinnedRow}
          />
        )}
      </div>
    </UploadStateProvider>
  );
}
