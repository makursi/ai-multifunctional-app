import type { ToolMeta } from "@/tools/types";

/**
 * The Tool Registry entry for this Tool — see `apps/web/src/tools/registry.ts`.
 *
 * The cover is the owner's own frame; it keeps its own colours and is not
 * re-licensed by being here (`apps/web/docs/design/assets.md`).
 */
export const meta: ToolMeta = {
  slug: "image-converter",
  title: "图片格式转换",
  cover: "/tools/image-converter/cover.jpg",
  description: "在 PNG、JPEG、WebP、AVIF 与 BMP 之间批量互转。",
};
