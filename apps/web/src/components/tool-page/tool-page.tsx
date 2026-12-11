import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { shareMetadata } from "@/lib/site";
import type { ToolMeta } from "@/tools/types";

/**
 * The shell every Tool page shares: the way back, the title, the one-line description,
 * and the page's metadata.
 *
 * A component rather than a route layout, so each Tool keeps
 * `app/tools/<slug>/page.tsx` of its own and the Tool Registry stays data: `ToolMeta`
 * grows no component field, so importing the registry cannot pull a Tool's client code
 * into the module graph (`apps/web/docs/adding-a-tool.md`).
 */

/**
 * A Tool page's metadata, with the site identity spread back in: a page's `metadata`
 * replaces the fields it inherits whole (`apps/web/docs/adding-a-tool.md`).
 */
export function toolMetadata(meta: ToolMeta): Metadata {
  return {
    title: meta.title,
    description: meta.description,
    ...shareMetadata(meta.title, meta.description),
  };
}

export function ToolPage({ meta, children }: { meta: ToolMeta; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[960px] px-4 py-10 sm:py-16" data-slot="tool-page">
      <div className="reveal flex flex-col gap-2.5">
        {/* The wordmark in the header goes home too, on purpose: one is contextual,
            the other is global (`apps/web/docs/design/components.md`). */}
        {/* `self-start` matters: the shell is a flex column, which would stretch the
            anchor's hit box across the row. The arrow repeats the word 返回, so it is
            hidden from screen readers; `.touch-target` sits on the anchor, which is the
            element that owns the click (`apps/web/docs/design/components.md`). */}
        <Link className="touch-target self-start no-underline" href="/">
          <span className="quiet-link block text-sm leading-[1.45]">
            <span aria-hidden className="icon mr-1 icon-[ph--arrow-left-bold]" />
            返回首页
          </span>
        </Link>
        <h1 className="text-[34px] leading-[1.3] font-semibold">{meta.title}</h1>
        <p className="max-w-[560px] text-base leading-[1.55] text-muted-foreground">
          {meta.description}
        </p>
      </div>

      {children}
    </div>
  );
}
