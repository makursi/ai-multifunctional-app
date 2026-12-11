"use client";

import { usePathname } from "next/navigation";

/**
 * The last line of every page: the promise that is true for the page it is on.
 *
 * The route is read here rather than passed down because a layout does not learn its
 * pathname, and `usePathname` resolves during the static render of a route, so the first
 * paint already says the right sentence
 * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */

/** The promise every other page keeps. */
const SITE_PROMISE = "文件只在这台设备上处理，不上传，也不需要账号。";

/** The editor's page, which is the one page the promise does not cover whole. */
const EDITOR_PROMISE =
  "文档留在这台设备上；插入的图片会上传到本站的存储，导出的文件靠它把图片带走。不需要账号。";

/** The only page whose footer differs, written as the route the visitor is on. */
const EDITOR_PATH = "/tools/rich-text-editor";

export function SiteFooter() {
  const pathname = usePathname();

  return (
    <footer className="mt-8 border-t border-t-border" data-slot="site-footer">
      <div className="mx-auto w-full max-w-[960px] px-4 py-5">
        <p className="text-xs leading-[1.4] text-muted-foreground">
          {pathname === EDITOR_PATH ? EDITOR_PROMISE : SITE_PROMISE}
        </p>
      </div>
    </footer>
  );
}
