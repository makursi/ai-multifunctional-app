#!/usr/bin/env node
// The rules this script implements — what it reads, how a Reading is taken, what it does not read, and what makes it exit 1 — are in apps/web/docs/design/instruments.md#ui-fingerprint.
/**
 * The UI fingerprint: a structural snapshot of the pages, and a comparison of
 * two of them.
 *
 * Usage — the browser has to be running already, and one command starts it (#303):
 *
 *   pnpm build && pnpm --filter @toolbox/web start -p 3111
 *   pnpm --filter @toolbox/web instrument-browser
 *   node scripts/ui-fingerprint.mjs capture http://127.0.0.1:3111 before.json
 *   node scripts/ui-fingerprint.mjs compare before.json after.json
 *
 * `CDP_PORT` overrides the debugging port, for the browser and the instrument alike.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { openTab } from "./cdp.mjs";

/**
 * The anchors every page carries, whatever it shows: the shell the layout draws
 * around the page, and the header and footer it puts on either end of it.
 */
const SHELL_ANCHORS = ["page-shell", "site-main", "site-header", "site-footer"];

/**
 * The pages the fingerprint covers, and the anchors each one must carry. A third
 * Tool is one more entry here.
 *
 * The declaration is per page because a page is what can be missing an anchor: an
 * anchor that belongs to the homepage's card is not a gap on the cover
 * generator's page, and a single global list would have to be either too short to
 * notice a gap or wrong on every page that does not render the thing. Each name is
 * the value of a `data-slot` attribute in `apps/web/src`; `anchorSelector` below
 * is the one place a name becomes a selector.
 *
 * `format-card` is the Image Converter's, and it is here because the fingerprint
 * used to read that element through `.mantine-Paper-root` — the first Paper on
 * that page happens to be one — so dropping the library's selector without
 * anchoring the element would have quietly stopped measuring it (#114).
 *
 * Four names go beyond #114's own list, and each is one of that list's regions
 * rather than a new one: `site-main` and `tool-page` are the page shell (the
 * landmark every route renders into, and the container a Tool page shares),
 * `cover-tabs` is the row's own container — without it the row and the three
 * panels have no anchored parent and their nesting is not in the reading — and
 * `cover-tab` is the row's three parts. An anchor is a name for a region, and a
 * region the ticket names is the whole of it, not only its outermost element.
 *
 * Not every page here is a Tool's: the 404 page is the frame's own, and it was
 * added by #161 for the same reason every other page is declared — it is about to
 * change, and an Instrument that cannot address a page cannot say the page did not
 * move. A page is one more entry, whether a Tool or the frame draws it.
 */
const PAGES = [
  {
    anchors: [
      ...SHELL_ANCHORS,
      "tool-card",
      "tool-card-cover",
      "tool-card-title",
      "tool-card-description",
    ],
    name: "home",
    path: "/",
  },
  {
    /*
     * The second Tool's page. `format-card` is its own region and was declared by
     * #114 — the fingerprint used to read that element through `.mantine-Paper-root`,
     * so dropping the library's selector without anchoring the element would have
     * quietly stopped measuring it.
     *
     * `converter-add` and `converter-formats` are #164's: the two regions that batch
     * moved, anchored so that their geometry and their own computed styles are read
     * before and after the move rather than inferred from the page still being the
     * same height. They are regions rather than the whole page on purpose — the file
     * list and the outputs under them are later batches, and an anchor the page
     * carries but this list does not name still shows up in the outline as a
     * difference.
     *
     * `converter-files` and `file-row` are #165's, and they are the reason this page
     * declares a `fileInput`: the file list exists only after a file has been
     * dropped, so a capture that navigated and stopped there would fail on two
     * anchors that cannot be present — which is the rule working, not a gap to paper
     * over. The file is the same one the hit-area Instrument drops (the Tool's own
     * cover, a real JPEG); it goes in after the navigation has settled, the page is
     * settled again before anything is read, and it stays in place for all ten view
     * states of this page. What it is *not* is a second reading of "ready to
     * measure": both halves are the connection layer's (`cdp.mjs`).
     *
     * `output-row` is #166's, and it is why this page also declares `convert`: the
     * results — the row per output, the progress line, the failures — only exist
     * after a Batch has run. One conversion is run per capture (the page is navigated
     * once), and its state holds for all ten view states after it.
     */
    anchors: [
      ...SHELL_ANCHORS,
      "tool-page",
      "format-card",
      "converter-add",
      "converter-formats",
      "converter-files",
      "file-row",
      "output-row",
    ],
    convert: true,
    fileInput: "input[type=file]",
    name: "tool",
    path: "/tools/image-converter",
  },
  {
    /*
     * The third Tool's page, and the five regions the spec names (#200): the
     * input region, the page-size row, the page list, one page row and the
     * pinned result row. They are anchors rather than the whole page so that a
     * later move can be proved to be a move, and so the outline keeps the shape
     * of the regions the page is made of.
     *
     * `pdf-page-miniature` is the page row's own region, declared because the
     * page carries it and this file's rule is that a `data-slot` a page carries
     * is declared per page: it is a genuine region, the miniature whose
     * proportions the page's preview promise rests on, so a later change to it
     * has to show up as a difference rather than only in the outline.
     *
     * `fileInput` is why this page has to be driven before it is measured:
     * `pdf-pages` and `pdf-page-row` only exist after a file has been added, so
     * a capture that navigated and stopped there would fail on two anchors that
     * cannot be present — the rule working, not a gap to paper over. `convert`
     * drives it further because the result row's content only exists once a
     * conversion has run: the download link and the file's name are what the
     * converted state puts inside `pdf-result`, and that row is the region this
     * page's threshold is about. One file is enough — this Instrument reads the
     * regions, not a list long enough to scroll.
     *
     * `pdf-progress` is deliberately not declared: it exists only during a run,
     * and a run is over by the time a capture reads (the conversion is awaited
     * and the page is settled again). An anchor declared for a state the capture
     * is never in would fail every run on something that cannot be present.
     */
    anchors: [
      ...SHELL_ANCHORS,
      "tool-page",
      "pdf-add",
      "pdf-paper",
      "pdf-pages",
      "pdf-page-row",
      "pdf-page-miniature",
      "pdf-result",
    ],
    convert: true,
    fileInput: "input[type=file]",
    name: "image-to-pdf",
    path: "/tools/image-to-pdf",
  },
  {
    anchors: [
      ...SHELL_ANCHORS,
      "tool-page",
      "cover-editor-column",
      "cover-canvas-column",
      "cover-preview-pane",
      "cover-tabs",
      "cover-tab-row",
      "cover-tab",
      // One panel, not three. The three sections are mutually exclusive by design —
      // the row shows exactly one at a time — so only the default one exists in the
      // state this captures, and since #117 the other two are **unmounted** rather
      // than hidden: `cover-panel-style` at 1280 in a light scheme is not a panel
      // that is hidden, it is a panel that is not there. Declaring all three was
      // right while the outgoing library kept every panel element in the DOM, and
      // it would now fail the run on two anchors that cannot be present — which is
      // the rule working, not a hole to fill: an anchor that matches nothing
      // guards nothing, and the two missing ones are covered where they can be,
      // by the Instrument opening each section and asserting its panel is the
      // showing one (`touch-targets.mjs`).
      "cover-panel-content",
    ],
    name: "cover",
    path: "/tools/cover-generator",
  },
  {
    /*
     * The fourth Tool's page (#206, its toolbar in #207, its two transient
     * surfaces in #208 and its local draft in #209): the shared shell, the Tool's
     * frame, the command row above the canvas, the canvas an empty document is
     * edited in, and the save status at the row's right end. The canvas is one
     * region rather than the whole page so that a later move of it is proved to be
     * a move, and the blocks inside it are ProseMirror's own children — they cannot
     * carry an anchor, so the card that holds them is the anchored thing. The toolbar
     * is a region of its own because it is page chrome above the reading measure: a
     * move of the bar must read as a move of the bar, not as the canvas changing
     * shape. The save status is its own anchor because its sentence changes width as
     * it moves between the states, and a change that pushes the file menu must read as
     * a move of the status rather than as the toolbar changing shape. The file menu's
     * own contents are a later slice and add their anchors there.
     *
     * Neither #208 surface adds an anchor, and that is deliberate: the slash menu is
     * drawn by the suggestion plugin into the body, and the selection toolbar exists
     * only while text is selected (a node selection draws its own surface, or none,
     * since #284). This Instrument captures the page in its
     * resting state — a document with no selection and no menu open — so anchoring
     * either one would be a declaration that matches nothing, which this file treats
     * as a failure rather than as silence. Their geometry is the gate's claim, and
     * the browser gate holds it.
     */
    anchors: [
      ...SHELL_ANCHORS,
      "tool-page",
      "rich-text-toolbar",
      "rich-text-canvas",
      "rich-text-save-status",
    ],
    name: "rich-text-editor",
    path: "/tools/rich-text-editor",
  },
  {
    /*
     * The 404 page, which is part of the frame rather than a page of its own: it is
     * what a visitor gets for a URL this site does not serve, and it carries the
     * shell and one thing of its own (#161). It entered this Instrument before the
     * frame moved, which is the ordering rule the round inherits — an Instrument
     * reads what is about to change, and is proved able to fail on it, before the
     * change lands. The path is a URL nothing serves on purpose: the page is the
     * one route Next renders for a miss, so any unrouted path is it.
     *
     * `not-found` is the page's own container, the one anchor it owns; the way home
     * is a control rather than a region and belongs to `touch-targets.mjs`.
     */
    anchors: [...SHELL_ANCHORS, "not-found"],
    name: "not-found",
    path: "/no-such-page",
  },
];

/**
 * How an anchor name becomes a selector — one place, because three readings use
 * it: the outline's walk, the presence check, and the computed-style read. Written
 * here rather than in each of them so a name cannot mean two things.
 */
const anchorSelector = (name) => `[data-slot="${name}"]`;

/** Tailwind's `sm` and Mantine's `sm` are different widths, so both are covered. */
const VIEWPORTS = [360, 390, 768, 1024, 1280];
const SCHEMES = ["light", "dark"];

/**
 * How many captures may be in flight at once. Two is enough to overlap the 350 ms
 * waits and the Tools' own work without keeping sixty tabs alive; memory stays
 * flat however many pages the declaration grows to (#305).
 */
const CAPTURE_POOL = 2;

/**
 * The view state a page's own anchors and outline are read in: 1280×900, light.
 * It is one of the declared view states, so the page-level reading shares that
 * state's tab instead of navigating a second time.
 */
const PAGE_VIEW = { scheme: SCHEMES[0], width: 1280 };

/**
 * One view state's name in the file and in the pool: the page is a part of it,
 * because the same width and scheme exist on every page.
 */
const viewKey = (page, width, scheme) => `${page.name} @${width}-${scheme}`;

/** A check's whole output is its result, which is the one place a console is right. */
function report(line) {
  // oxlint-disable-next-line no-console -- see above.
  console.log(line);
}

/**
 * Run `capture` over `jobs` with at most `limit` in flight. A failed capture stops
 * the pool from handing out new work, but the captures already running close
 * their tabs before the failure is thrown: the run fails as one thing, with no
 * half-open tab left behind.
 */
async function runPool(jobs, limit, run) {
  let next = 0;
  let failure;
  const worker = async () => {
    while (failure === undefined && next < jobs.length) {
      const job = jobs[next++];
      try {
        await run(job);
      } catch (error) {
        failure ??= error;
      }
    }
  };
  await Promise.all(Array.from({ length: limit }, () => worker()));
  if (failure !== undefined) throw failure;
}

/**
 * One foreground turn at a time.
 *
 * Chrome renders one tab of a headless browser. A tab hidden before its first
 * frame never starts its entrance animation and cannot settle; a tab that has
 * shown one frame keeps animating when another tab takes the foreground. So the
 * pool serializes only the prologue — opening a tab, setting its emulation and
 * holding it until its first frame — and runs every reading after that in
 * parallel (#305).
 */
function foregroundTurns() {
  let tail = Promise.resolve();
  return async () => {
    let release;
    const turn = new Promise((resolve) => {
      release = resolve;
    });
    const previous = tail;
    tail = turn;
    await previous;
    return release;
  };
}

const OUTLINE = `(() => {
  const skip = new Set(['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT']);
  const lines = [];
  const walk = (el, depth) => {
    if (skip.has(el.tagName)) return;
    const slot = el.getAttribute('data-slot');
    if (slot !== null) {
      const own = [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.trim())
        .join(' ')
        .trim();
      const attrs = ['href', 'download', 'type', 'value', 'aria-checked', 'aria-disabled', 'data-checked']
        .filter((a) => el.hasAttribute(a))
        .map((a) => a + '=' + el.getAttribute(a))
        .join(',');
      const r = el.getBoundingClientRect();
      lines.push(
        '  '.repeat(depth) +
          slot +
          (attrs ? '[' + attrs + ']' : '') +
          ' @' + Math.round(r.width) + 'x' + Math.round(r.height) +
          '+' + Math.round(r.x) + '+' + Math.round(r.y) +
          (own ? ' "' + own.slice(0, 40) + '"' : ''),
      );
    }
    for (const child of el.children) walk(child, slot === null ? depth : depth + 1);
  };
  walk(document.body, 0);
  return lines.join('\\n');
})()`;

const COMPARED_PROPERTIES = [
  // Layout.
  "aspect-ratio",
  "border-top-width",
  "margin-left",
  "padding-top",
  // Colour.
  "background-color",
  "border-bottom-color",
  "border-left-color",
  "border-right-color",
  "border-top-color",
  "color",
  // Typography.
  "font-family",
  "font-size",
  "font-weight",
  "letter-spacing",
  "line-height",
  // Radius.
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "border-top-left-radius",
  "border-top-right-radius",
];

const stylesReading = (selectors) => `(() => {
  const props = ${JSON.stringify(COMPARED_PROPERTIES)};
  return JSON.stringify(${JSON.stringify(selectors)}.map((selector) => ({
    selector,
    values: [...document.querySelectorAll(selector)].map((el) => {
      const style = getComputedStyle(el);
      return Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]));
    }),
  })));
})()`;

const anchorReading = (
  selectors,
) => `JSON.stringify(${JSON.stringify(selectors)}.map((selector) => ({
  selector,
  matched: document.querySelectorAll(selector).length,
})))`;

const FIXTURE = fileURLToPath(
  new URL("../public/tools/image-converter/cover.jpg", import.meta.url),
);

async function convert(client) {
  const pressed = await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((el) =>
      (el.innerText || '').trim().startsWith('转换'),
    );
    if (button === undefined) return false;
    const at = { bubbles: true, button: 0, cancelable: true };
    button.dispatchEvent(new MouseEvent('mousedown', at));
    button.dispatchEvent(new MouseEvent('mouseup', at));
    button.click();
    return true;
  })()`);
  if (pressed !== true) throw new Error("the page has no 转换 button to press");

  for (let attempt = 0; attempt < 80; attempt++) {
    const links = await client.evaluate(`document.querySelectorAll('a[download]').length`);
    if (links > 0) {
      // The results arrive over several frames (one per Conversion), so the page is
      // settled once more before anything is read: "a reading is taken on a page
      // that has stopped changing" is the rule this file was taught in #135.
      await client.settle();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("the Batch never produced a download link");
}

/**
 * Wait for the new document to arrive and draw a frame. That frame ends the
 * tab's turn in the foreground: it starts the entrance animation, which keeps
 * running when the next tab takes over. A navigation that never arrives is
 * `navigate`'s failure to report, so this only holds the foreground for a
 * bounded moment rather than becoming a second navigation check.
 */
async function firstFrame(client, url) {
  const wanted = JSON.stringify(url);
  for (let attempt = 0; attempt < 100; attempt++) {
    let arrived = false;
    try {
      arrived = await client.evaluate(
        `location.href === ${wanted} && document.readyState !== "loading"`,
      );
    } catch {
      // A commit replaces the document while it is being asked; ask the new one.
    }
    if (arrived) break;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  await Promise.race([
    client
      .evaluate(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      )
      .catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
}

async function capture(baseUrl, outFile) {
  const port = Number(process.env.CDP_PORT ?? 9333);
  const fingerprint = {};
  let unaddressed = 0;

  const turn = foregroundTurns();

  /**
   * One (page, width, scheme) capture, in a tab of its own.
   *
   * The tab is the emulation's owner: both halves are set once, before the
   * navigation, so the page is loaded in the state it is read in and no width or
   * colour scheme can leak in from another capture. Everything the serial loop
   * did after its navigation happens in the tab's own copy of the page — the
   * file, the Batch, the 350 ms, the same readings — and the tab is closed
   * whether the reading succeeded or not: a failed capture is the run's failure,
   * never a blank view to compare later.
   *
   * The turn in the foreground lasts only until this tab's first frame; from the
   * navigation on, the captures run at the same time.
   */
  const captureView = async (page, width, scheme) => {
    const { name, path } = page;
    const selectors = page.anchors.map(anchorSelector);
    const url = `${baseUrl}${path}`;
    const release = await turn();
    let handedOver = false;
    const handOver = () => {
      if (handedOver) return;
      handedOver = true;
      release();
    };
    let client;

    try {
      client = await openTab(port);
      await client.send("Page.bringToFront");
      /*
       * The emulation is this tab's, set once and before the navigation: the page
       * loads in the view state it is read in, rather than being resized and
       * recoloured after it has loaded. Both halves used to be inherited from the
       * previous state — the viewport read as a difference in the first comparison
       * that ran after a mobile-width pass, and the scheme stayed on the page before
       * because the loop set its media after the page had loaded (#105) — and one
       * more tab sharing that state would put both back (#305).
       */
      await client.send("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await client.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: scheme }],
      });
      // Navigating through the shared connection layer is what refuses a page that
      // never arrived, what waits for React to claim it, and what waits for it to
      // stop changing — the three halves of "the navigation succeeded", all of them
      // there rather than here (ADR-0015, and its update for #135). It also replaces
      // the 1800 ms sleep that used to be the only thing between a dead server and a
      // fingerprint of its error page.
      await client.navigate(url, {
        beforeHydration: async () => {
          await firstFrame(client, url);
          handOver();
        },
      });

      /*
       * A page whose anchors only exist after a file has been dropped gets one, and
       * then waits for the page to stop changing *again*: the file is a change that
       * arrives after the navigation settled, and a reading taken while the row is
       * still arriving is not a reading (#135's rule, applied to the one change this
       * Instrument makes itself).
       */
      if (page.fileInput !== undefined) {
        await client.setFile(page.fileInput, FIXTURE);
        await client.settle();
      }
      if (page.convert === true) await convert(client);

      // The page-level anchors and outline come from the 1280×900 light tab, which
      // is also that view state's own capture — the page's region is not a second
      // navigation. Both readings are taken where the serial capture took them:
      // once the page has reached its state, before the 350 ms wait.
      let pageState;
      if (width === PAGE_VIEW.width && scheme === PAGE_VIEW.scheme) {
        // Before anything else is read: a page this run cannot address is a page it
        // must not report on. The failures are printed here, where the reason is
        // still in front of the reader, and the file is still written — a capture
        // that failed is worth diffing against the one that did not.
        const anchors = JSON.parse(await client.evaluate(anchorReading(selectors)));
        for (const entry of anchors.filter((one) => one.matched === 0)) {
          unaddressed++;
          report(unaddressedLine(entry.selector, name, ""));
        }
        pageState = { anchors, outline: await client.evaluate(OUTLINE) };
      }

      await new Promise((resolve) => setTimeout(resolve, 350));

      const styles = JSON.parse(await client.evaluate(stylesReading(selectors)));
      // The same rule as the page-level reading above, asked again in this view
      // state: an anchor can be there at 1280 and gone at 360, and a state where
      // it is gone measured nothing about it.
      for (const entry of styles.filter((one) => one.values.length === 0)) {
        unaddressed++;
        report(unaddressedLine(entry.selector, name, ` @${width}-${scheme}`));
      }

      const view = {
        text: await client.evaluate("document.body.innerText"),
        styles,
        links: JSON.parse(
          await client.evaluate(
            /*
             * A `blob:` target is printed as its scheme and nothing else, and that
             * is a reading rather than a truncation (#166): the Tool mints one per
             * page load from the bytes it just encoded, so the URL carries a fresh
             * UUID every time — comparing it would compare two random strings and
             * make every capture of a page with a download link differ from every
             * other, including two captures of the same build. What the reading
             * can honestly say is that there is a link, what it says, and that its
             * target is a blob of this page's own making. Where it points is the
             * gate's business, and the gate reads it.
             */
            `JSON.stringify([...document.querySelectorAll('a')].map((a) => {
              const href = a.getAttribute('href') ?? '';
              return [href.startsWith('blob:') ? 'blob:' : href, a.innerText.trim().slice(0, 30)];
            }))`,
          ),
        ),
        // The page rather than a box: a nested scroller legitimately scrolls,
        // and `touch-targets.mjs` reads overflow from the same element for the
        // same reason. It is here because a widened row changes what the page
        // does without moving anything the outline anchors.
        overflow: await client.evaluate(
          "document.documentElement.scrollWidth - document.documentElement.clientWidth",
        ),
        outline: await client.evaluate(OUTLINE),
      };
      return { line: `  captured ${name} @${width}-${scheme}`, page: pageState, view };
    } finally {
      handOver();
      if (client !== undefined) await client.close();
    }
  };

  /*
   * The declared page → width → scheme order is the file's order, and it is the
   * one thing the pool may not write in: captures finish when they finish, so
   * they are looked up here instead of appended as they arrive. That is what
   * makes the file byte-identical to a serial capture (#305). The progress
   * lines wait for the same order: they are buffered on each result and printed
   * after the file's views are assembled, rather than in completion order.
   */
  const jobs = PAGES.flatMap((page) =>
    VIEWPORTS.flatMap((width) => SCHEMES.map((scheme) => ({ page, scheme, width }))),
  );
  const results = new Map();
  const progress = [];
  await runPool(jobs, CAPTURE_POOL, async (job) => {
    results.set(
      viewKey(job.page, job.width, job.scheme),
      await captureView(job.page, job.width, job.scheme),
    );
  });

  for (const page of PAGES) {
    const views = {};
    let pageState;
    for (const width of VIEWPORTS) {
      for (const scheme of SCHEMES) {
        const result = results.get(viewKey(page, width, scheme));
        if (result === undefined) {
          throw new Error(`the pool captured no ${viewKey(page, width, scheme)}`);
        }
        views[`${width}-${scheme}`] = result.view;
        progress.push(result.line);
        if (width === PAGE_VIEW.width && scheme === PAGE_VIEW.scheme) pageState = result.page;
      }
    }
    if (pageState === undefined) {
      throw new Error(`the pool captured no page-level reading of ${page.name}`);
    }
    fingerprint[page.name] = {
      anchors: pageState.anchors,
      path: page.path,
      views,
      outline: pageState.outline,
    };
  }

  for (const line of progress) report(line);

  writeFileSync(outFile, JSON.stringify(fingerprint, null, 2));
  report(`wrote ${outFile}`);

  if (unaddressed > 0) {
    report(
      `\n${unaddressed} declared anchor(s) matched nothing, on a page or in one of its view states: this file holds a measurement of nothing, and comparing it would print "nothing moved"`,
    );
    process.exitCode = 1;
  }
}

/** The first line the two differ on, which is the only part worth printing. */
function firstDifference(before, after) {
  const beforeLines = before.split("\n");
  const afterLines = after.split("\n");
  for (let i = 0; i < Math.max(beforeLines.length, afterLines.length); i++) {
    if (beforeLines[i] !== afterLines[i]) {
      return `\n    line ${i + 1}\n      before: ${beforeLines[i] ?? "(nothing)"}\n      after:  ${afterLines[i] ?? "(nothing)"}`;
    }
  }
  return "";
}

/**
 * The one sentence a declared anchor that matched nothing gets, wherever it is
 * noticed: the capture prints it as it takes the reading, and the comparison prints
 * it for either file. One function because the rule is one rule — a failure written
 * two ways is two rules that will drift, and the reader of a red run has to be able
 * to grep for it.
 *
 * `where` names the view state when the miss is a state rather than the page.
 */
const unaddressedLine = (selector, page, where) =>
  `  FAIL  nothing matches ${selector} on ${page}${where} — a declaration that matches nothing guards nothing`;

/** What a page's anchor reading says, in the words a failure needs. */
function anchorProblems(pageName, side, record) {
  if (!Array.isArray(record.anchors) || record.anchors.length === 0) {
    return [
      `  FAIL  the ${side} file records no anchor reading for ${pageName}: an address nothing checked is an address nothing measured`,
    ];
  }
  return record.anchors
    .filter((entry) => entry.matched === 0)
    .map((entry) => unaddressedLine(entry.selector, pageName, ` (${side})`));
}

function compare(beforeFile, afterFile) {
  const before = JSON.parse(readFileSync(beforeFile, "utf8"));
  const after = JSON.parse(readFileSync(afterFile, "utf8"));
  let differences = 0;

  const check = (name, ok, detail = "") => {
    if (!ok) differences++;
    report(`${ok ? "PASS" : "FAIL"}  ${name}${detail}`);
  };

  for (const page of PAGES) {
    const b = before[page.name];
    const a = after[page.name];
    if (!b || !a) {
      check(`${page.name}: captured in both files`, false);
      continue;
    }

    // The addresses first, in both files: everything below is a comparison of what
    // those addresses found, and a comparison of two nothings is not a comparison.
    const problems = [
      ...anchorProblems(page.name, "before", b),
      ...anchorProblems(page.name, "after", a),
    ];
    check(
      `${page.name}: every anchor it declares matched something`,
      problems.length === 0,
      problems.length === 0
        ? ` — ${b.anchors.length} anchors, in both files`
        : `\n${problems.join("\n")}`,
    );

    check(
      `${page.name}: full-page outline is identical`,
      b.outline === a.outline,
      firstDifference(b.outline, a.outline),
    );

    // Both files' view states, not only the "before" file's: a state that exists in
    // "after" alone used to be skipped in silence (#105).
    const views = [...new Set([...Object.keys(b.views), ...Object.keys(a.views)])].toSorted();
    for (const view of views) {
      const bv = b.views[view];
      const av = a.views[view];
      if (!bv || !av) {
        check(`${page.name} @${view}: captured in both files`, false);
        continue;
      }

      // The page-level rule, asked again per state: the style read records an empty
      // `values` for a declared anchor that matched nothing here, so a state where an
      // anchor is missing fails the run instead of comparing two empty readings.
      const missing = [
        ...(bv.styles ?? [])
          .filter((entry) => entry.values.length === 0)
          .map((entry) => `${unaddressedLine(entry.selector, page.name, ` @${view}`)} (before)`),
        ...(av.styles ?? [])
          .filter((entry) => entry.values.length === 0)
          .map((entry) => `${unaddressedLine(entry.selector, page.name, ` @${view}`)} (after)`),
      ];
      check(
        `${page.name} @${view}: every anchor matched something in this state`,
        missing.length === 0,
        missing.length === 0 ? "" : `\n${missing.join("\n")}`,
      );

      check(`${page.name} @${view}: text is identical`, bv.text === av.text);
      check(
        `${page.name} @${view}: links are identical`,
        JSON.stringify(bv.links) === JSON.stringify(av.links),
      );
      check(
        `${page.name} @${view}: horizontal overflow is identical`,
        bv.overflow === av.overflow,
        bv.overflow === av.overflow ? "" : ` — before ${bv.overflow}px, after ${av.overflow}px`,
      );
      check(
        `${page.name} @${view}: outline is identical`,
        bv.outline === av.outline,
        firstDifference(bv.outline, av.outline),
      );
      check(
        // Named for what it now reads. It was "layout properties" from #124 to #133,
        // when the four layout properties were the whole of it; the name is the line
        // a reader greps for, so it moved with the reading rather than staying a word
        // that describes a third of it.
        `${page.name} @${view}: computed styles are identical`,
        JSON.stringify(bv.styles) === JSON.stringify(av.styles),
        bv.styles && av.styles && JSON.stringify(bv.styles) !== JSON.stringify(av.styles)
          ? `\n      before: ${JSON.stringify(bv.styles)}\n      after:  ${JSON.stringify(av.styles)}`
          : "",
      );
    }
  }

  report(differences === 0 ? "\nALL IDENTICAL" : `\n${differences} difference(s)`);
  process.exitCode = differences === 0 ? 0 : 1;
}

const [command, ...args] = process.argv.slice(2);

if (command === "capture" && args.length === 2) {
  await capture(args[0], args[1]);
} else if (command === "compare" && args.length === 2) {
  compare(args[0], args[1]);
} else {
  report("usage: ui-fingerprint.mjs capture <baseUrl> <outFile>");
  report("       ui-fingerprint.mjs compare <beforeFile> <afterFile>");
  process.exitCode = 2;
}
