import Image from "next/image";
import Link from "next/link";

import { toolPath } from "@/tools/registry";
import type { ToolMeta } from "@/tools/types";

/**
 * The homepage's card for one Tool: a cover it may not have, a title, one line of
 * description, and the whole card as one link.
 *
 * The card's shape is the design doc set's — the 4:3 frame, the cover moving under the
 * text on a narrow screen, the hairline border, the hover shadow
 * (`apps/web/docs/design/components.md`), with the border's measured greys in
 * `apps/web/docs/design/log.md`.
 */
export function ToolCard({ tool }: { tool: ToolMeta }) {
  /*
   * The frame exists only when there is a cover: a reserved frame held nothing, and its
   * inline `width` squeezed the text; a rendered frame keeps its aspect ratio
   * (`apps/web/docs/design/assets.md`).
   */
  const text = (
    <div className="flex flex-col gap-2.5">
      <p
        className="text-[20px] leading-[1.55] font-medium md:text-[18px]"
        data-slot="tool-card-title"
      >
        {tool.title}
      </p>
      <p
        className="text-base leading-[1.55] text-muted-foreground"
        data-slot="tool-card-description"
      >
        {tool.description}
      </p>
      <p className="mt-2.5 text-sm leading-[1.45]">
        打开
        <span aria-hidden className="icon ml-1 icon-[ph--arrow-right-bold]" />
      </p>
    </div>
  );

  return (
    <Link className="text-foreground no-underline" href={toolPath(tool.slug)}>
      <div className="lift rounded-lg border border-border bg-background p-5" data-slot="tool-card">
        {tool.cover ? (
          <div className="flex flex-col-reverse gap-5 md:flex-row">
            <div className="cover-frame w-full rounded-md md:w-[220px]" data-slot="tool-card-cover">
              {/* Decorative: the card's text already names the Tool. */}
              <Image
                alt=""
                fill
                sizes="(min-width: 768px) 220px, 100vw"
                src={tool.cover}
                style={{ objectFit: "cover" }}
              />
            </div>

            {text}
          </div>
        ) : (
          text
        )}
      </div>
    </Link>
  );
}
