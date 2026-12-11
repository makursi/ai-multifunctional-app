import type { ToolMeta } from "@/tools/types";

/**
 * The Tool Registry entry for this Tool — see `apps/web/src/tools/registry.ts`.
 *
 * The description states the capability only, because the "stays on your device"
 * promise is the footer's and the input region's
 * (`apps/web/docs/adding-a-tool.md`).
 *
 * The cover is the owner's illustration of the site's mark character, cropped to
 * 4:3 here and not re-licensed by being here
 * (`apps/web/docs/design/assets.md`).
 */
export const meta: ToolMeta = {
  slug: "image-to-pdf",
  title: "图片转 PDF",
  cover: "/tools/image-to-pdf/cover.jpg",
  description: "把图片按顺序合成一个 PDF，每页一张。",
};
