"use client";

import { usePathname } from "next/navigation";

/**
 * The last line of every page.
 *
 * One sentence, small and dimmed: what the site promises about the files is the
 * only thing worth repeating down here. A footer is also where a visitor looks
 * to see whether a page is finished, so it is a hairline and a line of text
 * rather than nothing at all.
 *
 * The sentence tells the truth for the page it is on. Every Tool but one keeps
 * the site's promise exactly as it was; the rich-text editor uploads the
 * pictures it inserts, so its page says what happens to them instead. The
 * exception is named on that page and nowhere else: a shared footer that said
 * "some pictures are uploaded" would claim it site-wide, and a shared footer
 * that kept the old sentence would be false on the one page where it matters.
 * The route is read here rather than passed down because a layout does not
 * learn its pathname, and `usePathname` resolves during the static render of a
 * route, so the first paint already says the right sentence. The reasoning is
 * in `docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`.
 *
 * Drawn by the incoming layer since #163, with the outgoing layer's own numbers:
 * 20px of padding above and below the line inside the same 960px measure the header
 * uses, a 32px gap above the hairline, and 12px of dimmed text on a 1.4 line. The
 * hairline is `--site-hairline`, which is the value the outgoing layer's variable
 * already resolved to.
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
