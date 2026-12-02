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
 * The live upload map at rest: no upload, so every block reads 未完成 (#273, #275).
 *
 * It is one module-level value rather than a fresh map per mount because the
 * reducer never mutates its state: an empty map is the same answer for every page,
 * and sharing it keeps the initial render from allocating one it will discard.
 */
const NO_UPLOADS: ReadonlyMap<string, UploadEntry> = new Map();

/**
 * The canvas's typography, and the rule that paints the two placeholders.
 *
 * The placeholders are the Placeholder extension's `::before` on the empty block, so
 * they are decoration rather than content: they cannot be selected, they are not part
 * of the document, and typing in the block takes the sentence away. The colour is the
 * site's placeholder token, which the colour rules measured against the surface it
 * sits on (`apps/web/docs/design/colour.md`).
 *
 * The classes are here rather than in `globals.css` because they are this Tool's
 * styling, and an arbitrary variant (`[&_.is-empty::before]`) is the site's way of
 * writing a descendant rule without a stylesheet: `.is-empty` and `data-placeholder`
 * are the extension's own contract, not this page's invention.
 *
 * The title's 34px on a 1.3 line is the shell's own h1 scale (`ToolPage`), which is
 * the site's title scale rather than a second one invented for the canvas; the
 * margin under it is what keeps an empty title from sitting on the paragraph's line.
 * The levels below it are the document's own hierarchy, so they are set from the
 * same scale rather than from a second one: 24px for an h2, 20px for an h3.
 *
 * The editing surface paints no outline of its own: the canvas's hairline becomes ink
 * while the editor holds the focus (`focus-within` on the card below), which is the
 * site's focus colour and the same "the line changes, nothing moves" state the
 * format cards use. A 2px ring around a 60vh area drew a second rectangle inside the
 * card, and the card's own line is the boundary a visitor already reads.
 *
 * Lists, task items, quotes, code and rules are styled here because the document is
 * ProseMirror's own DOM and the site has no stylesheet for it. A task item is a
 * `label` with a native checkbox and a `div` of content, so the checked state is the
 * node's own `data-checked` attribute; the line through a finished item is the one
 * piece of the canvas that changes without the visitor typing.
 *
 * A table (#217) is the extension's own DOM too: its node view wraps the table in
 * `.tableWrapper`, so that wrapper is what scrolls sideways rather than the canvas
 * widening past its 720px measure — a ten-column table is wider than a reading
 * column, and the measure is a site rule. Cells sit on hairlines with the same
 * padding as the rest of the canvas and the first row is the secondary surface,
 * which is how a header row reads without a cell-styling model the spec excludes.
 * The zero margin on a cell's paragraph is geometry: a cell holds a paragraph, and
 * the canvas's own `my-2` would otherwise double the cell's padding.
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
   * A highlighted run (#230) is a `<mark>` with no attributes: the mark means
   * highlighted, and the fill is the site's measured token pair rather than a
   * colour the document carries. The two properties are the pair the token test
   * walks — `highlight` and `highlightInk` — so the canvas and the exported file
   * cannot disagree about what a highlight looks like in either scheme.
   */
  "[&_mark]:bg-[var(--site-highlight)] [&_mark]:text-[var(--site-highlight-ink)]",
  "[&_.tableWrapper]:my-4 [&_.tableWrapper]:overflow-x-auto",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-sm",
  "[&_th]:border [&_th]:border-border [&_th]:bg-secondary [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold",
  "[&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
  "[&_td_p]:my-0 [&_th_p]:my-0",
  /*
   * The image rules (#216). An image is a block of the document, not a character
   * in a line, so it is drawn as a block centred in the measure and never wider
   * than it: the node writes `width: N%`, and `max-width: 100%` is the second guard
   * for a document that arrives from elsewhere (#220) with a width the node's clamp
   * never saw. `height: auto` keeps a percentage width from squashing the picture.
   *
   * A selected image draws a ring, and it keeps drawing one now that #218's panel
   * exists: the panel is placed away from the picture so it never covers it, and a
   * selected picture with no mark on it would leave the visitor guessing which of
   * several images the bar belongs to. The ring is the site's focus colour, drawn
   * outside the picture rather than as a border inside it.
   */
  "[&_img]:my-4 [&_img]:block [&_img]:mx-auto [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md",
  "[&_img.ProseMirror-selectednode]:ring-2 [&_img.ProseMirror-selectednode]:ring-ring [&_img.ProseMirror-selectednode]:ring-offset-2 [&_img.ProseMirror-selectednode]:ring-offset-background",
  /*
   * The block being dragged is dimmed (#229). The class is added by a ProseMirror
   * decoration (`editor/block-drag.ts`), not by an attribute written onto the
   * block: ProseMirror observes its own subtree and redraws a node carrying a
   * foreign attribute, which is what the gate caught. The rule lives here because
   * this is the canvas's typography; the decoration is the handle's.
   */
  "[&_.block-dragging]:opacity-40",
].join(" ");

/**
 * A drop only happens where a dragover allowed it, so the canvas card has to allow
 * one (#216): without this a file dropped on the card's padding opens in the browser
 * instead of joining the document. It captures nothing, which is why it is here
 * rather than rebuilt on every render.
 */
function handleCanvasDragOver(event: DragEvent<HTMLDivElement>) {
  if (event.dataTransfer.types.includes("Files")) event.preventDefault();
}

/**
 * The writing surface: the draft, one TipTap editor, the toolbar above it, and the
 * document they both act on.
 *
 * The canonical document is ProseMirror JSON (`apps/web/src/tools/rich-text-editor/rules.md`),
 * and the local draft is that same document plus a schema version and a timestamp
 * in IndexedDB (`core/draft.ts`). The page is the editor's only consumer, so the
 * component takes no configuration: the draft's four operations arrive from
 * `useDraft`, which owns the timer and the store.
 *
 * The editor is created **on the client only** (`immediatelyRender: false`): the
 * server cannot know anything about a document the visitor has not typed yet, and a
 * contenteditable rendered on the server is HTML that a hydrating editor would have
 * to reconcile with the visitor's cursor. The page therefore serves an empty canvas
 * and the editor and toolbar arrive with hydration, which is the same reason the
 * gate waits for React before it types.
 *
 * The draft is read before the editor exists. `initialDocument` is `null` until the
 * store answers, and the surface below is mounted only once it does, so a returning
 * visitor's document is the editor's initial content rather than a late `setContent`
 * over a cursor that is already typing. Restore is silent: there is no prompt, and a
 * missing or broken record is just the empty document.
 *
 * The toolbar's own placeholder is the box the toolbar will have, so the canvas
 * does not jump when the editor arrives: the row is 44px of controls, 3px of the
 * middle region's padding above and below, 4px of the card's padding above and
 * below, and the card's two 1px hairlines — 60px — and it hugs its content, so the
 * placeholder is a centred box of the row's measured resting width, capped at the
 * column's width like the row itself (#255). The width is a reading taken on the
 * built page, not arithmetic on the 60px: the resting state's width is deterministic
 * because the save status's minimum width covers 未保存, 保存中 and 已保存到本机
 * alike, so the three resting sentences produce one width and only the failure
 * state is wider. The number and how it was read are beside the height in
 * `rules.md`.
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
 * The mounted editor: TipTap, the extensions, the toolbar and the canvas.
 *
 * It is a component of its own so `useEditor` is not called on the server and not
 * called conditionally: the outer surface picks between the placeholder and this
 * surface, and `useEditor` only ever runs where there is a document to open.
 */
function EditorSurface({
  initialContent,
  saveStatus,
  onChange,
  onRetry,
  onClear,
}: EditorSurfaceProps) {
  /*
   * The link action's keyboard request (#207, re-wired by #251).
   *
   * The address field is React's (`link-control/link-control.tsx`), so TipTap's
   * keymap cannot open it: a shortcut that only ran a chain would have nowhere to put
   * the address. `handleKeyDown` is the seam that sees the key before the keymap and
   * can hand the request to React; the counter is what makes a second `Mod-K` a
   * second open rather than a no-op.
   *
   * The counter is consumed by the selection toolbar, which is where the link
   * control now lives: #251 removed the row's formatting commands, and the floating
   * toolbar draws the same control, so the writing surface keeps the counter and the
   * row receives it. The counter is bumped whether or not a selection exists, because
   * `Mod-K` at a caret is a request too (#253's review of #251): the row mounts in its
   * link-only state anchored at the caret's rectangle, so a caret inside a link can
   * edit that address without selecting its words first.
   */
  const [linkRequest, setLinkRequest] = useState<LinkRequest>({ atCaret: false, count: 0 });

  /*
   * 插入图片 (#216, #242, #275).
   *
   * Every way in reaches one path: the toolbar's button and its file input, the
   * slash menu's 图片 row, 在上方插入, a drop on the canvas, a paste carrying image
   * files, and the upload block's 换一个文件. The picker is the toolbar's, so the
   * menus and the block cannot open it themselves — they run no chain, and they ask
   * for it through `imageRequest`, a counter for the same reason the link's `Mod-K`
   * request is one: the second application must open it again.
   *
   * The request also carries the destination the entry named: 在上方插入's block
   * (#242), the caret the three caret paths insert at, or the upload block 换一个文件
   * wants filled (#275). Nothing is written when a row or the block's button is
   * pressed: the file is what lands, and a picker the visitor dismisses therefore
   * leaves the document exactly as it was.
   *
   * `notice` is the sentence a refused action shows, and `null` means the last
   * attempt was kept. It is state rather than a callback because the sentence
   * belongs between the toolbar and the canvas, where the import and the clipboard
   * can reach it: an imported file's refused images are the same rule and therefore
   * the same sentence, handed down from the file menu rather than painted in a menu
   * that is already closed, and #236's 拷贝文字 joins them because a clipboard the
   * browser refused is the same kind of answer. A chosen file's refusal is not here
   * since #275: the upload block shows its own rule's sentence where the picture was
   * going to be. A replacement's refusal has no block to show it, so it keeps this
   * line.
   */
  const [imageRequest, setImageRequest] = useState<ImageOpenRequest>({
    count: 0,
    destination: { kind: "caret" },
  });
  const [notice, setNotice] = useState<string | null>(null);

  /*
   * The live upload map (#275): what each block in the document is doing, keyed by
   * the identity the block carries. It is page state, not document state (#270's
   * fifth decision), so it is a reducer beside the editor rather than a node
   * attribute: a reload, or an undo past a finished upload, finds no entry and the
   * block reads 未完成. `uploadEntries` is the pure transition table — inserted,
   * staged, stored, refused, unfinished, cancelled — and the provider below is what
   * the node view reads, because TipTap renders that view outside this tree.
   */
  const [uploads, dispatchUploads] = useReducer(uploadEntries, NO_UPLOADS);

  /*
   * The canvas card, which the block handle measures to choose its home (#229),
   * and the one decision that changes the card: below a 952px viewport the page
   * gutter is narrower than the rail's 92px plus 8px of clearance, so the card
   * carries a 100px left padding and the text measure narrows instead of the rail
   * covering a glyph. `blockHandleHome` makes that decision for the handle's
   * placement too, and the padding is `BLOCK_HANDLE_INSET` — the same two constants
   * the placement uses — so the text and the control cannot land in different homes
   * or disagree about where the gap is.
   *
   * The state is the answer, not the width: a resize recomputes it and React's
   * own equality check turns the same answer into no render. It is initialised
   * from the viewport rather than defaulted to `false`, because the wrong home
   * for the first paint is a visible jump of the whole text measure when the
   * effect catches up.
   */
  const canvas = useRef<HTMLDivElement | null>(null);
  /*
   * The pinned row's wrapper (#252), which is the one element the three fixed
   * surfaces read their usable top from, and which reserves the caret's own scroll
   * padding while it is mounted. It is a ref rather than a `data-slot`: the
   * fingerprint's anchor is the card inside, and a second anchor would be a name the
   * instrument does not declare.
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
   * `insertImage` exists in this render, so they reach it through a ref. The ref is
   * refreshed whenever the editor changes, so a handler can never hold a stale one.
   *
   * The function it holds is asynchronous because a drop or a paste can carry more
   * than one file, and the files have to be admitted and inserted one at a time
   * (see the handlers below).
   */
  const insertImageRef = useRef<(file: File) => Promise<void>>(async () => {});

  /*
   * The picker's request, and the one thing the two menus add to it: where the file
   * it returns belongs (#242). 在上方插入 names a block, so its row asks for the
   * picker with that block's own position as the destination; the slash menu's 图片
   * row inserts at the caret the `/` was typed in, and asks for the caret. The
   * counter is what makes the second ask a second open.
   */
  const requestImagePicker = useCallback(
    (destination: ImageDestination = { kind: "caret" }) =>
      setImageRequest((request) => ({ count: request.count + 1, destination })),
    [],
  );

  /*
   * The one shape all three image paths share (#216): a drop on the editable, a
   * paste, and a drop on the card around it each ask "did this event carry image
   * files", stop the browser's own answer to it, and hand the files to the insert.
   *
   * Answers whether the event carried any, which is what the callers' guards mean:
   * `false` leaves the event to ProseMirror's own handling of moved nodes and
   * pasted markup. `preventDefault` runs only once a file is taken, so a drop of
   * text or a moved node is not swallowed.
   *
   * The files are awaited one at a time, not fired together: admission counts the
   * images the document already holds, and two files in one event are two
   * candidates against one state. Inserting both before either landed would compute
   * both admissions from the state before the first node exists, so a drop of two
   * could put the document over the ten-image limit while each file alone
   * passed it. Awaiting an insert is what makes the next admission see its node.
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
       * Link is StarterKit's own extension, configured rather than added twice.
       * `openOnClick: false` is the important option: inside a contenteditable a
       * click is how the visitor puts the caret into a link, and a link that
       * navigates away from an unsaved document is a trap rather than a feature.
       * The URL bar is the link action's job (#207); the export is #210's.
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
       * default. The checkbox's accessible name is written here because the
       * extension's default is English, and this page's interface is Chinese.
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
       * Tables (#217). The grid picker and the contextual menu are this Tool's own
       * React interfaces (`table-control/`); the kit supplies the schema and the
       * commands those two call. `resizable: false` is the spec's line rather than
       * a default left alone: no column widths and no free drag-to-resize, so a
       * table is a fixed grid and the only widths it has are its content's.
       */
      TableKit.configure({ table: { resizable: false } }),
      /*
       * The image node (#216). `ImageNode` is `@tiptap/extension-image` configured
       * to accept a `data:` source and to carry a percentage width; `editor/`
       * `image-extension.ts` explains why both are decisions rather than defaults.
       */
      ImageNode,
      /*
       * The upload block (#273, #275). Registering it is what puts the node type in
       * the schema; nothing writes one until `insertImageFile` does, and the node
       * view paints the live map the provider below holds. It is registered after
       * the image node because it is the image's waiting room: a stored file leaves
       * this node and becomes that one, in one transaction.
       */
      ImageUploadNode,
      /*
       * 高亮 (#230). One mark and no attributes: `multicolor` stays off, so the
       * mark carries no `color` and renders as a plain `<mark>`. The fill is the
       * site's token, which is what makes the document's meaning "highlighted"
       * rather than "yellow", and what lets the two exports and the canvas agree.
       */
      Highlight,
      /*
       * 对齐 (#230). A global attribute on a paragraph and a heading, over the
       * three values the toolbar offers; `defaultAlignment` stays null so the
       * absence of the attribute is left-alignment, which is the model's statement
       * that left is not something the document says. `editor/align-extension.ts`
       * holds the configuration and the one thing it overrides: the extension's
       * own four key bindings, which this Tool's keyboard surface does not have.
       */
      Alignment,
      Placeholder.configure({
        /*
         * One placeholder function, two sentences: the document's first block says
         * 无标题 when it is the empty title heading, and the document's own first
         * body block says where to start. The body sentence is tied to that one
         * position rather than to every empty paragraph, because it is a sentence
         * about the empty *document*: an empty line the visitor made with Enter is
         * not a place to say "start writing" again, and the sentence would
         * otherwise repeat down the page.
         *
         * The title sentence is tied to the first position as well. A heading the
         * visitor makes further down the document is not the title, and an empty
         * one must not say 无标题 as if it were.
         *
         * `showOnlyCurrent` is off on purpose: the title is a block of its own, so
         * the paragraph the visitor is writing in must not hide the title's
         * sentence, and the title keeps its own until the title itself is typed.
         */
        placeholder: ({ editor: current, node, pos }) => {
          if (pos === 0 && node.type.name === "heading") return TITLE_PLACEHOLDER;

          const first = current.state.doc.firstChild;
          return first?.type.name === "heading" && pos === first.nodeSize ? BODY_PLACEHOLDER : "";
        },
        showOnlyCurrent: false,
      }),
      /*
       * The slash menu. It reads the command table, so it is not a second list of
       * blocks (#208). `onImageRequest` is how its 图片 row reaches the picker that
       * lives in the toolbar (#216): the row is interface-shaped, so running it
       * answers `false` and the surface that owns the input opens it.
       */
      SlashMenuExtension.configure({ onImageRequest: requestImagePicker }),
      /*
       * No input-rule extension is added here, and that is a finding rather than an
       * omission. Every rule #208 names is StarterKit's own: the heading rule
       * (`# `, `## `, `### `) comes with Heading, the list rules (`- `, `1. `) with
       * the list nodes, `> ` with Blockquote, ` ``` ` with CodeBlock, `---` with
       * HorizontalRule, and the inline pairs (`**`, `*`, `~~`, a backtick pair) with
       * the four mark extensions. The browser gate proves each one and proves that a
       * paragraph beginning with the same characters but making no rule stays text,
       * because a rule nobody exercised is a rule nobody has.
       */
    ],
    content: initialContent,
    /*
     * Every document change is the draft's business, but the editor does not know
     * that: this is the one seam between TipTap and the save machine, and it hands
     * over the canonical JSON rather than the editor's mutable state.
     */
    onUpdate: ({ editor: current }) => onChange(current.getJSON()),
    /*
     * `role="textbox"` is TipTap's own default on the contenteditable, so the only
     * thing this adds is the name a screen reader reads: an editable region with no
     * name is announced as an anonymous textbox.
     *
     * `transformPastedHTML` is the editor's own paste path (#211): pasted markup is
     * sanitised by the same rule an imported file is, before ProseMirror parses it.
     * A `<script>` in a copied page is therefore dropped before it can become part
     * of the document, rather than relied on to be rejected by the schema.
     */
    editorProps: {
      attributes: { "aria-label": EDITOR_LABEL, class: EDITOR_CLASS },
      /*
       * The story 9 shortcut list is TipTap's own for undo/redo, the marks, the
       * headings (`Mod-Alt-1`–`3`) and the lists (`Mod-Shift-7`/`8`/`9`); the link
       * action is the one that had no key, because its interface is the popover
       * above. This is that key. It runs before the keymap so the `k` never reaches
       * the document.
       */
      handleKeyDown: (view, event) => {
        if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
        if (event.key.toLowerCase() !== "k") return false;

        event.preventDefault();
        // The press is the only moment the selection's emptiness is the request's
        // own fact (#253): the row reads it from here rather than guessing later
        // whether the caret it is drawn at is the one the key was pressed in.
        const atCaret = view.state.selection.empty;
        setLinkRequest((current) => ({ atCaret, count: current.count + 1 }));

        return true;
      },
      transformPastedHTML: (html) => sanitizeHtml(html),
      /*
       * The image's other two ways in (#216): a drop and a paste carrying image
       * files. Both go through the same `insertImage` the toolbar's button uses,
       * so the admission rules and the insert exist once, and both take the file
       * list from `takeImageFiles` above — including its one-at-a-time admission,
       * which is what keeps two files in one paste from being measured against the
       * same stale document.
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
   * A draft written before #270 holds its pictures as `data:` URLs, and opening
   * it migrates them once (#280): each picture is uploaded through the same path
   * an insert uses, and its node's `src` is rewritten to the same-origin path the
   * route answered. Only `src` changes, so the alt text and the width survive. A
   * picture whose upload does not finish keeps its own bytes and the pictures
   * after it still run; a document with none costs nothing.
   *
   * The pass runs here rather than in `useDraft` because each rewrite is a
   * document change: it schedules the draft's own debounced save, so a page
   * closed mid-migration leaves whatever the last save held — possibly a document
   * with both kinds of source, which still opens and still draws. The rewrite
   * carries `addToHistory: false`: it is not the visitor's edit, and an undo of it
   * would restore base64 into a document that has already stored the bytes.
   *
   * The ref is what makes the pass once per mounted editor: `useEditor` hands back
   * the same instance on every render, and a picture whose upload failed must not
   * be retried by a later re-render. `draftImages` reads the document's `data:`
   * sources at this moment — the draft the store restored.
   */
  const migrated = useRef<Editor | null>(null);

  useEffect(() => {
    if (editor === null || migrated.current === editor) return;

    migrated.current = editor;
    void migrateDraftImages(draftImages(editor));
  }, [editor]);

  /*
   * The one path every entry reaches (#216, #242, #275).
   *
   * The rules, the block and the upload are `editor/insert-image.ts`'s; what this
   * callback owns is the wiring: the live map's dispatch, and the sentence line. A
   * chosen file's refusal is the block's own now — the block paints the rule's
   * sentence where the picture was going to be — so this line is cleared rather than
   * repainted: the attempt is the visitor's answer to whatever sentence was there.
   *
   * `destination` is the block's position when the picker was opened for 在上方插入
   * or for the block's own 换一个文件, and the caret for every path that inserts at
   * the visitor's selection. It comes from the request rather than from the
   * selection: the picker is what the visitor answers after the dialog, and a
   * position read then would be a second answer to a question the press already
   * answered.
   *
   * It returns a promise because its callers have to be able to wait for the upload:
   * a drop of several files admits the second one against a document the first one
   * has already changed (see the drop and paste handlers above).
   */
  const insertImage = useCallback(
    async (file: File, destination: ImageDestination = { kind: "caret" }) => {
      if (editor === null) return;

      setNotice(null);

      try {
        await insertImageFile(editor, file, destination, dispatchUploads);
      } catch {
        // A position that no longer exists — the block 在上方插入 named was deleted
        // while the picker was open, say — has nowhere to put the block. Nothing was
        // written, so there is nothing to paint and nothing to take back.
      }
    },
    [editor],
  );

  useEffect(() => {
    insertImageRef.current = insertImage;
  }, [insertImage]);

  /*
   * 换一个文件 (#275): the block wants another file, and the picker belongs to the
   * toolbar. The block hands over its identity rather than a position — the map is
   * keyed by identity, and the block may have moved since it was rendered — so the
   * position is read from the document here, when the picker is asked for, and
   * travels with the request the way 在上方插入's does.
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
   * 替换 in the image panel (#218, #275).
   *
   * The panel's own control and the one replacement path: the file is admitted and
   * uploaded through the same pipeline as an insert, and only the stored path is
   * written back — through `updateAttributes`, which merges, so the alt text and the
   * width the visitor wrote stay as they are. A refusal paints its rule's sentence
   * between the toolbar and the canvas, because a replacement has no block to show
   * it; an upload that did not finish leaves the old picture untouched and says
   * nothing, which is the same answer a file the browser would not read gives.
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
   * The import's refused images are the same three sentences, so they arrive as a
   * rule id and are painted as text: the one line above is the import's, the
   * clipboard's and a replacement's home, because a replacement has no block to
   * carry the sentence and the other two never had a picture to place.
   */
  const announceImageRefusal = (refusal: ImageRefusal | null) => {
    setNotice(refusal === null ? null : IMAGE_REFUSAL_TEXT[refusal]);
  };

  /*
   * 拷贝文字's answer (#236).
   *
   * A refused write paints the copy layer's sentence on the same line, and a write
   * that succeeds clears that sentence — but only that one. The line is shared with
   * the image refusals, and a successful copy is not news about a file that was
   * refused, so an image's sentence stays until the next image attempt replaces it.
   */
  const announceClipboardResult = (written: boolean) => {
    setNotice((current) => {
      if (written) return current === CLIPBOARD_REFUSAL_TEXT ? null : current;

      return CLIPBOARD_REFUSAL_TEXT;
    });
  };

  /*
   * 清空 empties the canvas and the stored draft together.
   *
   * `emitUpdate: false` is what keeps the clear from scheduling a save of the empty
   * document: the draft store's own removal is the write, and a save racing it
   * would leave a record behind. The hook bumps the revision, so a write already in
   * flight is ignored if it lands late.
   */
  const handleClear = useCallback(() => {
    editor?.commands.setContent(EMPTY_DOCUMENT, { emitUpdate: false });
    onClear();
  }, [editor, onClear]);

  /*
   * The drop target's other half (#216). ProseMirror's `handleDrop` takes a drop on
   * the editable; this takes one on the card around it, because the card's padding
   * is part of the canvas a visitor aims at, and a browser's default for a file
   * dropped outside an editable is to navigate to it and leave the document.
   * `defaultPrevented` is how this half knows the editor already took the event, so
   * a drop on the text is inserted once rather than twice; the files themselves
   * are `takeImageFiles`'s, the same call the editor's own handler makes.
   */
  const handleCanvasDrop = (event: DragEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return;

    takeImageFiles(event.dataTransfer, () => event.preventDefault());
  };

  return (
    /*
     * The toolbar hugs its content and is centred over the canvas, capped at the
     * column's width (#255); the canvas is the reading measure inside that column: a
     * line of Chinese text longer than roughly 40 characters is hard to follow back,
     * and the measure is a site rule for prose (`apps/web/docs/design/layout.md`).
     * The row was the column's width while it carried sixteen controls at the 44px
     * floor; with four it read as page frame rather than as the document's status
     * bar, so its width is now its content's.
     *
     * The canvas's `data-slot` is the fingerprint's anchor for the region: the
     * blocks inside it are ProseMirror's own children, so the card is the thing a
     * change moves. The toolbar carries its own anchor, so a move of the bar is a
     * move of the bar rather than of the canvas under it.
     *
     * The toolbar sits in `PinnedRow` (#252): the wrapper pins the card to the
     * viewport's top once the page has scrolled past it, paints the page's own
     * background behind its corners, and keeps it under the floating layer. The
     * wrapper stays the column's width even though the card is narrower: it is the
     * shield that hides the canvas scrolling under a pinned row, and at wide widths
     * the canvas is wider than the card, so a wrapper that shrank with the card
     * would let content show beside it — and the three floating surfaces clamp to
     * the wrapper's bottom edge, which is the card's own bottom because the wrapper
     * adds no box. The placeholder above is the card's measured width and height, so
     * the canvas does not move when the editor arrives.
     *
     * The upload map's provider wraps the whole surface (#275). It has to be above
     * `EditorContent`, not beside it: TipTap renders a block's node view through a
     * portal under that component, so a provider over the editor is the only place
     * the block can read what its upload is doing. The provider is mounted whether
     * or not the editor exists, so the tree's shape does not change when it arrives.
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
               * the action that produced it is, and it is an `Alert` because the site
               * already presents what a file was refused for that way
               * (image-converter's lists). One line, not a toast: a sentence the
               * visitor has to dismiss is a modal chore for an action that did not
               * happen, and the next attempt — which is the visitor's next move —
               * replaces this one. Since #236 a clipboard refusal is the second
               * sentence painted here, because it is the same kind of answer.
               */
              <Alert className="mt-3" variant="destructive">
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )}
            {/*
             * The selection toolbar is a fixed-position row placed from the
             * selection's own rectangle, so its place in this tree is only where it
             * is rendered: nothing about it is drawn between the toolbar and the
             * canvas. The image panel (#218) is the other selection surface: it is
             * drawn only while the selection is an image, and it is placed from the
             * picture's own box, so it sits here for the same reason.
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
         * 块手柄 (#229) is mounted after the card on purpose. It measures the named
         * block's rectangle on its first layout pass, and the editor's DOM is
         * attached to the card by `EditorContent`'s own mount, which happens in the
         * same commit: a handle rendered before the card would measure a detached
         * block and be drawn in the wrong place until the next render. Its place in
         * the tree has no visual meaning — it is `position: fixed` and placed from
         * the block it names.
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
