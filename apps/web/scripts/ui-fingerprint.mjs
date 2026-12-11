#!/usr/bin/env node

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { openTab } from "./cdp.mjs";

const SHELL_ANCHORS = ["page-shell", "site-main", "site-header", "site-footer"];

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

      "cover-panel-content",
    ],
    name: "cover",
    path: "/tools/cover-generator",
  },
  {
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
    anchors: [...SHELL_ANCHORS, "not-found"],
    name: "not-found",
    path: "/no-such-page",
  },
];

const anchorSelector = (name) => `[data-slot="${name}"]`;

const VIEWPORTS = [360, 390, 768, 1024, 1280];
const SCHEMES = ["light", "dark"];

const CAPTURE_POOL = 2;

const PAGE_VIEW = { scheme: SCHEMES[0], width: 1280 };

const viewKey = (page, width, scheme) => `${page.name} @${width}-${scheme}`;

function report(line) {
  console.log(line);
}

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
  "aspect-ratio",
  "border-top-width",
  "margin-left",
  "padding-top",

  "background-color",
  "border-bottom-color",
  "border-left-color",
  "border-right-color",
  "border-top-color",
  "color",

  "font-family",
  "font-size",
  "font-weight",
  "letter-spacing",
  "line-height",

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
      await client.settle();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("the Batch never produced a download link");
}

async function firstFrame(client, url) {
  const wanted = JSON.stringify(url);
  for (let attempt = 0; attempt < 100; attempt++) {
    let arrived = false;
    try {
      arrived = await client.evaluate(
        `location.href === ${wanted} && document.readyState !== "loading"`,
      );
    } catch {}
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

      await client.send("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await client.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: scheme }],
      });

      await client.navigate(url, {
        beforeHydration: async () => {
          await firstFrame(client, url);
          handOver();
        },
      });

      if (page.fileInput !== undefined) {
        await client.setFile(page.fileInput, FIXTURE);
        await client.settle();
      }
      if (page.convert === true) await convert(client);

      let pageState;
      if (width === PAGE_VIEW.width && scheme === PAGE_VIEW.scheme) {
        const anchors = JSON.parse(await client.evaluate(anchorReading(selectors)));
        for (const entry of anchors.filter((one) => one.matched === 0)) {
          unaddressed++;
          report(unaddressedLine(entry.selector, name, ""));
        }
        pageState = { anchors, outline: await client.evaluate(OUTLINE) };
      }

      await new Promise((resolve) => setTimeout(resolve, 350));

      const styles = JSON.parse(await client.evaluate(stylesReading(selectors)));

      for (const entry of styles.filter((one) => one.values.length === 0)) {
        unaddressed++;
        report(unaddressedLine(entry.selector, name, ` @${width}-${scheme}`));
      }

      const view = {
        text: await client.evaluate("document.body.innerText"),
        styles,
        links: JSON.parse(
          await client.evaluate(
            `JSON.stringify([...document.querySelectorAll('a')].map((a) => {
              const href = a.getAttribute('href') ?? '';
              return [href.startsWith('blob:') ? 'blob:' : href, a.innerText.trim().slice(0, 30)];
            }))`,
          ),
        ),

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

const unaddressedLine = (selector, page, where) =>
  `  FAIL  nothing matches ${selector} on ${page}${where} — a declaration that matches nothing guards nothing`;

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

    const views = [...new Set([...Object.keys(b.views), ...Object.keys(a.views)])].toSorted();
    for (const view of views) {
      const bv = b.views[view];
      const av = a.views[view];
      if (!bv || !av) {
        check(`${page.name} @${view}: captured in both files`, false);
        continue;
      }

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
