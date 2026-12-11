import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { open } from "./tool-page";

/**
 * The site against axe-core on its five routes, in both colour schemes (#306).
 *
 * The tag set is the WCAG 2.2 AA one, in full and with nothing added: axe's
 * `best-practice` tag is deliberately absent, because a rule nobody has agreed
 * to is a red build with no criterion behind it. `target-size` stays disabled
 * because the site's hit areas are the 44px instrument's claim rather than a
 * 24px one (`docs/adr/0012-playwright-for-the-browser-gate.md`). The route list
 * is declared here rather than imported from the instruments, so a new page is
 * not covered until its route is named (`apps/web/docs/adding-a-tool.md`).
 *
 * The injection that proves this red is a control stripped of its accessible
 * name: delete the `aria-label` from the 文件 button in
 * `apps/web/src/tools/rich-text-editor/file-menu/file-menu.tsx` and the
 * rich-text-editor case turns red with axe's `button-name`, in both schemes.
 * It is stated rather than kept as a failing test, because a deliberately
 * broken page is not part of the build this gate asserts against.
 *
 * The scheme is set through Playwright's emulation before the page loads, which
 * the site follows while no choice is stored (`apps/web/src/lib/color-scheme.ts`),
 * and each case asserts the attribute the stylesheet is defined against: a run
 * whose emulation did not reach the page would analyse light twice and say so
 * about both.
 */
const SCHEMES = ["light", "dark"] as const;

const ROUTES = [
  "/",
  "/tools/image-converter",
  "/tools/cover-generator",
  "/tools/image-to-pdf",
  "/tools/rich-text-editor",
] as const;

/** WCAG 2.2 AA, the whole set and nothing else. */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

for (const scheme of SCHEMES) {
  test.describe(`the ${scheme} scheme`, () => {
    test.use({ colorScheme: scheme });

    for (const route of ROUTES) {
      test(`axe finds no violations on ${route}`, async ({ page }) => {
        await open(page, route);

        // Before the analysis, not after: this is the premise of the case.
        await expect(page.locator("html")).toHaveAttribute("data-color-scheme", scheme);

        /*
         * axe reads a text's colours through the opacity that is painting it, so
         * an analysis taken during the entrance animation fails the home page's
         * tool-card descriptions at a contrast they never show once settled — the
         * first run of this spec found exactly that, while `.reveal` was still
         * moving. Wait for the page's own animations rather than for a sleep: the
         * site declares one finite entrance animation (`globals.css`, 600ms plus
         * its 80ms second step), and a page that never settles is a defect that
         * should time out loudly rather than be analysed mid-flight.
         */
        await page.waitForFunction(() =>
          document.getAnimations().every((animation) => animation.playState !== "running"),
        );

        const results = await new AxeBuilder({ page }).withTags([...TAGS]).analyze();

        /*
         * axe's rule id, its impact and the offending target, one line per
         * violation, so a red run is actionable without opening a report. The
         * target is axe's own selector, which is what `page.locator()` accepts
         * for the repair's starting point.
         */
        const violations = results.violations.map(
          (violation) =>
            `${violation.id} (${violation.impact ?? "no impact"}): ` +
            violation.nodes.map((node) => node.target.join(" ")).join(", "),
        );

        expect(violations, `axe violations on ${route} in ${scheme}`).toEqual([]);
      });
    }
  });
}
