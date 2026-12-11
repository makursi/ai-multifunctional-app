import type { ToolMeta } from "@/tools/types";

/**
 * The Tool Registry entry for this Tool — see `apps/web/src/tools/registry.ts`. The
 * description states the capability only; the cover's provenance is
 * `apps/web/docs/design/assets.md`'s.
 */
export const meta: ToolMeta = {
  slug: "rich-text-editor",
  title: "富文本编辑器",
  description: "写一份带标题与段落的文档，排版后导出带走。",
  cover: "/tools/rich-text-editor/cover.jpg",
};
