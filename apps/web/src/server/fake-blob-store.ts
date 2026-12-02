import "server-only";
import type { Dirent } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";

import type { StoredObject } from "./image-inventory";
import { contentTypeForPathname } from "./image-type";
import type { StoredBlob } from "./stored-blob";

/**
 * The fake store: the same two operations, keeping bytes in a directory under
 * the OS temporary directory.
 *
 * It is a directory rather than a module-level map for a reason the gate would
 * find and a unit test would not: the two route handlers are separate modules,
 * Next may load each in its own chunk, and the gate runs `next start`, so
 * anything one handler writes in memory the other cannot see. A file on disk is
 * shared by every instance of every module in the process — and across
 * processes, which is also what makes a reload in the gate show the picture
 * again.
 *
 * What it deliberately does not do is validate. Admission and the pathname guard
 * live in the one write/read seam (`image-store.ts`), so the fake cannot become
 * a second, laxer door; it is substituted for the store, not for the rules.
 */

/** Where the bytes live. One directory, shared by the App's two route modules. */
const FAKE_ROOT = join(tmpdir(), "toolbox-blob-fake");

/** The file one pathname names, refusing anything that resolves outside the root. */
function objectPath(pathname: string): string {
  const path = resolve(FAKE_ROOT, pathname);

  if (path !== FAKE_ROOT && !path.startsWith(FAKE_ROOT + sep)) {
    throw new Error(`refusing a pathname outside the fake store: ${pathname}`);
  }

  return path;
}

/** Writes one object under the pathname the write route generated. */
export async function putFakeBlob(pathname: string, bytes: Uint8Array): Promise<void> {
  await mkdir(FAKE_ROOT, { recursive: true });
  await writeFile(objectPath(pathname), bytes);
}

/** One chunk is a stream too: the route consumes the same shape from either store. */
function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

/** Whether a caught value is a Node.js filesystem error with a code. */
function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

/** Reads one object, or `null` when the directory does not hold it. */
export async function getFakeBlob(pathname: string): Promise<StoredBlob | null> {
  const contentType = contentTypeForPathname(pathname);
  if (contentType === null) return null;

  let bytes: Uint8Array;

  try {
    bytes = await readFile(objectPath(pathname));
  } catch (error) {
    // A missing object is an answer, not a failure: the read route turns it
    // into the same 404 a real store's `get` returning `null` would.
    if (isErrnoException(error) && error.code === "ENOENT") return null;

    throw error;
  }

  return { contentType, body: streamOf(bytes) };
}

/**
 * Every object in the fake store, as the inventory's minimal facts.
 *
 * It walks the directory rather than remembering writes in a map for the same
 * reason the fake itself is a directory: the route modules may not share memory,
 * and the gate runs a separate process. A write never rewrites a pathname, so a
 * file's modification time is its upload time, and its size is the bytes it was
 * written with.
 *
 * An absent root means no write has happened yet, which is an empty store rather
 * than a failure.
 */
export async function listFakeBlobs(): Promise<readonly StoredObject[]> {
  let entries: Dirent[];

  try {
    entries = await readdir(FAKE_ROOT, { recursive: true, withFileTypes: true });
  } catch (error) {
    if (isErrnoException(error) && error.code === "ENOENT") return [];

    throw error;
  }

  const objects: StoredObject[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;

    const path = join(entry.parentPath, entry.name);
    const stats = await stat(path);

    objects.push({
      // A pathname is slash-separated in the store, whatever the OS separator is.
      pathname: relative(FAKE_ROOT, path).split(sep).join("/"),
      size: stats.size,
      uploadedAt: stats.mtime,
    });
  }

  return objects;
}
