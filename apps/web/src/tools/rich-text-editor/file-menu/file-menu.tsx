"use client";

import type { Editor } from "@tiptap/react";
import { useRef, useState, type ChangeEvent } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { ImageRefusal } from "../core/admission";
import {
  IMPORT_CANCEL_LABEL,
  IMPORT_CONFIRM_LABEL,
  IMPORT_DIALOG_DESCRIPTION,
  IMPORT_DIALOG_TITLE,
} from "../core/copy";
import { EMPTY_DOCUMENT, isEmptyDocument } from "../core/document";
import { htmlFromDocument } from "../core/html";
import { importHtml } from "../core/html-import";
import { IMPORT_ACCEPT, importFormatOf, type ImportFormat } from "../core/import";
import { markdownFromDocument } from "../core/markdown";
import { importMarkdown } from "../core/markdown-import";
import { exportFileName, type ExportFormat } from "../core/naming";
import { downloadBlob } from "../editor/download";

/**
 * The file menu at the toolbar's right end: 导入, the two exports and 清空 — file I/O
 * around the document rather than command-table rows
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
interface PendingImport {
  readonly format: ImportFormat;
  readonly contents: string;
}

/** What each export is called in the menu, and the bytes it writes. */
const EXPORTS: readonly { format: ExportFormat; label: string; icon: string }[] = [
  { format: "markdown", icon: "icon-[ph--markdown-logo-bold]", label: "导出 Markdown" },
  { format: "html", icon: "icon-[ph--file-html-bold]", label: "导出 HTML" },
];

const MENU_ITEM_CLASS = "touch-target h-11 w-full justify-start gap-2 px-3 text-sm font-normal";

export interface FileMenuProps {
  readonly editor: Editor;
  /** 清空, which the writing surface routes through the draft store. */
  readonly onClear: () => void;
  /**
   * An imported file's refused images, or `null` when it kept everything; the sentence
   * belongs beside the canvas because the menu is closed by the time the import lands.
   */
  readonly onImageRefusal: (refusal: ImageRefusal | null) => void;
}

export function FileMenu({ editor, onClear, onImageRefusal }: FileMenuProps) {
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * Apply an imported file to the document: Markdown becomes JSON and HTML is
   * sanitised, but TipTap's own parser produces the final JSON either way, because the
   * editor's schema is the one authority on what a document may hold. Each parser
   * hands back the image rules it broke, and the first is painted on the shared line.
   */
  const applyImport = (format: ImportFormat, contents: string) => {
    if (format === "markdown") {
      const imported = importMarkdown(contents);

      editor.commands.setContent(imported.document);
      onImageRefusal(imported.refusals[0] ?? null);
    } else {
      const imported = importHtml(contents);

      editor.commands.setContent(imported.html === "" ? EMPTY_DOCUMENT : imported.html);
      onImageRefusal(imported.refusals[0] ?? null);
    }

    editor.commands.focus("start");
  };

  /**
   * Read the chosen file, then either import it or ask. The file is read before the
   * dialog opens so the confirm is synchronous and the bytes cannot go stale.
   */
  const chooseImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (file === null) return;

    void file
      .text()
      .then((contents) => {
        const format = importFormatOf(file.name, contents);

        if (isEmptyDocument(editor.getJSON())) {
          applyImport(format, contents);
          return;
        }

        setPendingImport({ contents, format });
        setConfirmOpen(true);
      })
      .catch(() => undefined);
  };

  const closeImportDialog = (open: boolean) => {
    setConfirmOpen(open);
    if (!open) setPendingImport(null);
  };

  const confirmImport = () => {
    if (pendingImport === null) return;

    applyImport(pendingImport.format, pendingImport.contents);
  };

  /**
   * Download the document in one format: the bytes are the pure writer's and the name
   * is the naming rule's, but the blob and the anchor are `editor/download.ts`'s, the
   * one path 下载图片 uses too.
   */
  const download = (format: ExportFormat) => {
    const json = editor.getJSON();
    const contents = format === "markdown" ? markdownFromDocument(json) : htmlFromDocument(json);
    const type = format === "markdown" ? "text/markdown;charset=utf-8" : "text/html;charset=utf-8";

    downloadBlob(exportFileName(json, format, new Date()), new Blob([contents], { type }));
  };

  return (
    <>
      {/*
       * `modal={false}`: the registry's menu locks the page's scroll by default, and a
       * toolbar dropdown has no business freezing the document behind it
       * (`apps/web/src/tools/rich-text-editor/rules.md`).
       */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button aria-label="文件" className="touch-target size-11" size="icon" variant="ghost">
            <span aria-hidden className="icon icon-[ph--folder-simple-bold]" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          aria-label="文件"
          /*
           * The menu keeps the Tool's own name rather than the trigger's: the
           * registry names it from the trigger with `aria-labelledby`, which would
           * also silence this `aria-label`.
           */
          aria-labelledby={undefined}
          className="w-48"
        >
          {/*
           * One 导入 action for both formats: the row is the real control, the hidden
           * input below receives the file, and the input stays outside the menu's
           * portal so the row's press still reaches it
           * (`apps/web/docs/design/components.md`).
           */}
          <DropdownMenuGroup>
            <DropdownMenuItem
              className={MENU_ITEM_CLASS}
              onSelect={() => fileInputRef.current?.click()}
            >
              <span aria-hidden className="icon icon-[ph--upload-simple-bold]" />
              导入
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="my-1" />
          <DropdownMenuGroup>
            {EXPORTS.map((item) => (
              <DropdownMenuItem
                className={MENU_ITEM_CLASS}
                key={item.format}
                onSelect={() => {
                  download(item.format);
                }}
              >
                <span aria-hidden className={`icon ${item.icon}`} />
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="my-1" />
          <DropdownMenuGroup>
            <DropdownMenuItem className={MENU_ITEM_CLASS} onSelect={() => onClear()}>
              <span aria-hidden className="icon icon-[ph--trash-bold]" />
              清空
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {/*
       * The picker: visually hidden but not `display: none`, so it stays a real input
       * the browser and the gate can set; it carries no `.touch-target` because the
       * 导入 row is the control a visitor presses.
       */}
      <input
        accept={IMPORT_ACCEPT}
        aria-label="导入 Markdown 或 HTML 文件"
        className="sr-only"
        onChange={chooseImportFile}
        ref={fileInputRef}
        type="file"
      />

      {/*
       * Replacing a draft is destructive, so it asks; cancelling closes the dialog
       * without touching the document and drops the pending bytes with it.
       */}
      <AlertDialog onOpenChange={closeImportDialog} open={confirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{IMPORT_DIALOG_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>{IMPORT_DIALOG_DESCRIPTION}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="touch-target h-11">
              {IMPORT_CANCEL_LABEL}
            </AlertDialogCancel>
            <AlertDialogAction className="touch-target h-11" onClick={confirmImport}>
              {IMPORT_CONFIRM_LABEL}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
