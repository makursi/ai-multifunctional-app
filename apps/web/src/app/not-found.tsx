import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * The page for a URL this site does not serve: what happened, why it probably happened,
 * and one way out. Next renders it inside the root layout, so the header, the theme and
 * both colour schemes come along for free
 * (`apps/web/docs/design/components.md`).
 */
export const metadata: Metadata = { title: "没有这个页面" };

export default function NotFound() {
  return (
    /*
     * `data-slot` is an anchor, not a style and not behaviour: this page is part of the
     * frame and both Instruments have to address it
     * (`apps/web/docs/design/components.md`).
     */
    <div className="mx-auto w-full max-w-[960px] px-4 py-10 sm:py-16" data-slot="not-found">
      <div className="reveal flex flex-col items-start gap-2.5">
        <h1 className="text-[34px] leading-[1.3] font-semibold">没有这个页面</h1>
        <p className="max-w-[560px] text-base leading-[1.55] text-muted-foreground">
          你打开的地址不在这里。可能是链接写错了，也可能是这个页面已经不存在了。
        </p>
        <Button
          asChild
          className="touch-target mt-4 h-[42px] border border-transparent px-[22px] text-base font-semibold"
        >
          <Link href="/">回到首页</Link>
        </Button>
      </div>
    </div>
  );
}
