import type { JSONContent } from "@tiptap/react";

/**
 * The shape of the one record the draft store holds: the schema that wrote it, the
 * document as ProseMirror JSON, and when it was written. The version is the
 * record's own, not IndexedDB's, and a record that is not this shape or version is
 * ignored rather than repaired (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export const DRAFT_SCHEMA_VERSION = 1;

export interface StoredDraft {
  /** The schema that wrote the document; read before the document is trusted. */
  readonly version: number;
  /** The canonical document, exactly as the editor produced it. */
  readonly document: JSONContent;
  /** When the write happened, in milliseconds since the epoch. */
  readonly savedAt: number;
}

/**
 * Whether a value read from the store is a draft this build can open: a `doc` with
 * a content array, this version, and a numeric `savedAt`.
 */
export function isStoredDraft(value: unknown): value is StoredDraft {
  if (typeof value !== "object" || value === null) return false;

  const record = value as Partial<Record<keyof StoredDraft, unknown>>;

  return (
    record.version === DRAFT_SCHEMA_VERSION &&
    typeof record.savedAt === "number" &&
    isDocument(record.document)
  );
}

function isDocument(value: unknown): value is JSONContent {
  if (typeof value !== "object" || value === null) return false;

  const document = value as { type?: unknown; content?: unknown };

  return document.type === "doc" && Array.isArray(document.content);
}
