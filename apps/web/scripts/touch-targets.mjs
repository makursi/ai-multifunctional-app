#!/usr/bin/env node

import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { connect } from "./cdp.mjs";
import {
  CLAIMS,
  FALSIFY,
  FALSIFY_PAGE,
  coverageProblems,
  falsificationRoster,
} from "./touch-target-claims.mjs";

const CASES = [
  { height: 900, width: 360 },
  { height: 667, width: 375 },
  { height: 900, width: 390 },
  { height: 900, width: 768 },
  { height: 900, width: 1024 },
];

const NARROW_BELOW = 768;

const POINTERS = [
  { label: "", touch: false },
  { label: " (touch)", narrowOnly: true, touch: true },
];

const SCHEMES = ["light", "dark"];

const SPAN_RESOLUTION = 43;

const SEARCH_LIMIT = 120;

const WHOLE_PIXEL = "Math.round";

const PREVIEW_MAX_SHARE = 0.45;

const SLASH_MENU_CAP = 352;
const SLASH_MENU_VIEWPORT_GUARD = 112;

const CONVERT_MENU_ROWS = 12;
const CONVERT_MENU_ROW_HEIGHT = 44;
const CONVERT_MENU_NATURAL = CONVERT_MENU_ROWS * CONVERT_MENU_ROW_HEIGHT;

const PAGES = [
  {
    controls: ["切换到"],
    name: "home",

    outgoing: ["body"],
    path: "/",
  },
  {
    controls: ["切换到", "回到首页"],
    name: "not-found",

    outgoing: ["body"],
    path: "/no-such-page",
  },
  {
    controls: [
      "切换到",
      "返回首页",
      "选择文件",
      "PNG (.png)",
      "JPEG (.jpg)",
      "WebP (.webp)",
      "AVIF (.avif)",
      "BMP (.bmp)",
      "转换",
      "清空",
      "移除",
      "打包成 ZIP 下载",
    ],

    carriers: ["a[download]"],
    convert: true,
    fileInput: "input[type=file]",
    name: "tool",

    outgoing: ["body"],
    path: "/tools/image-converter",
  },
  {
    controls: [
      "切换到",
      "返回首页",
      "选择图片",
      "转换",
      "清空",
      "移除",
      "拖动排序",
      "A4",
      "Letter",
      "原始尺寸",
    ],
    carriers: ["a[download]"],
    convert: true,
    fileCount: 8,
    fileInput: "input[type=file]",
    name: "image-to-pdf",
    outgoing: ["body"],
    path: "/tools/image-to-pdf",
    pinned: true,
  },
  {
    controls: ["切换到", "返回首页", "内容", "样式", "导出"],

    fileInput: ".cover-background-input",
    layout: true,
    name: "cover",

    outgoing: ["body"],
    path: "/tools/cover-generator",
    sections: [
      {
        carriers: [".cover-field", ".cover-icon-option"],
        controls: ["获取系统字体", "清除"],
        presence: {
          absent: [".cover-panel-style", ".cover-panel-export"],
          present: [".cover-panel-content"],
        },
        tab: "内容",
      },

      {
        carriers: [".cover-field"],
        controls: ["全部", "文字", "图标", "无"],
        presence: {
          absent: [".cover-panel-content", ".cover-panel-export"],
          present: [".cover-panel-style"],
        },
        tab: "样式",
      },
      {
        carriers: ["#cover-filename", "#cover-transparent"],
        controls: ["1:1", "4:3", "16:9", "21:9", "1x", "2x", "3x", "4x", "下载 16:9"],
        presence: {
          absent: [".cover-panel-content", ".cover-panel-style"],
          present: [".cover-panel-export"],
        },
        tab: "导出",
      },
    ],
  },
  {
    controls: [
      "切换到",
      "返回首页",

      "撤销",
      "重做",
      "插入图片",
      "文件",

      "在上方插入",
      "块手柄",
    ],
    name: "rich-text-editor",
    outgoing: ["body"],
    path: "/tools/rich-text-editor",

    row: '[data-slot="rich-text-toolbar"]',
    block: {
      align: '[aria-label="块操作"] [aria-label="对齐"]',
      alignMenu: '[role="menu"][aria-label="对齐"]',
      canvas: '[data-slot="rich-text-canvas"]',
      convert: '[aria-label="块操作"] [aria-label="转换为"]',
      handle: '[aria-label="块手柄"]',
      menu: '[aria-label="块操作"]',
      plus: '[aria-label="在上方插入"]',
      row: '[data-slot="rich-text-toolbar"]',
      submenu: '[role="menu"][aria-label="转换为"]',
    },
    files: {
      menu: '[role="menu"][aria-label="文件"]',
      rows: ["导入", "导出 Markdown", "导出 HTML", "清空"],
      trigger: '[aria-label="文件"]',
    },
    image: {
      input: '[aria-label="插入图片"] + input[type=file]',
      panel: '[aria-label="图片操作"]',
      picture: '[data-slot="rich-text-canvas"] img',
      row: '[data-slot="rich-text-toolbar"]',
    },
    upload: {
      button: '[data-slot="rich-text-canvas"] .touch-target',
      input: '[aria-label="插入图片"] + input[type=file]',
      undo: '[aria-label="撤销"]',
    },
    reading: {
      card: '[data-slot="rich-text-canvas"]',
      column: '[data-slot="tool-page"]',
      editable: '[aria-label="文档内容"]',
    },
    selection: {
      block: '[data-slot="rich-text-canvas"] h1',
      row: '[data-slot="rich-text-toolbar"]',
      toolbar: '[aria-label="选中文本的格式"]',
    },
    convertMenu: {
      editable: '[aria-label="文档内容"]',
      menu: '[role="menu"][aria-label="转换为"]',
      trigger: '[aria-label="选中文本的格式"] [aria-label="转换为"]',
    },
    slash: {
      menu: '[role="menu"][aria-label="插入内容"]',
    },
    table: {
      canvasTable: '[data-slot="rich-text-canvas"] table',
      menu: '[role="menu"][aria-label="表格操作"]',
      rows: [
        "上方插入行",
        "下方插入行",
        "左侧插入列",
        "右侧插入列",
        "删除行",
        "删除列",
        "删除表格",
      ],
      slashMenu: '[role="menu"][aria-label="插入内容"]',
      trigger: '[aria-label="表格"]',
    },
  },
];

const FIXTURE = fileURLToPath(
  new URL("../public/tools/image-converter/cover.jpg", import.meta.url),
);

const REFUSED_FILE = join(tmpdir(), "toolbox-touch-targets-refused.png");
writeFileSync(REFUSED_FILE, "这不是一张图片。");

const LABEL = `(el) => (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim()`;

const WALK = `
  const hits = (el, x, y) => {
    const hit = document.elementFromPoint(x, y);
    return Boolean(hit) && (hit === el || el.contains(hit));
  };
  const span = (el, cx, cy, axis) => {







    const px = ${WHOLE_PIXEL}(cx);
    const py = ${WHOLE_PIXEL}(cy);
    let offset = 0;
    while (
      offset < ${SEARCH_LIMIT} &&
      (axis === 'x'
        ? hits(el, ${WHOLE_PIXEL}(cx - offset - 1), py) && hits(el, ${WHOLE_PIXEL}(cx + offset + 1), py)
        : hits(el, px, ${WHOLE_PIXEL}(cy - offset - 1)) && hits(el, px, ${WHOLE_PIXEL}(cy + offset + 1)))
    ) {
      offset += 1;
    }
    return 2 * offset + 1;
  };
  const read = (el) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const after = getComputedStyle(el, '::after');
    const name = label(el);







    const disabled = el.disabled === true;
    return {
      control: el.tagName.toLowerCase() + (name ? ' "' + name.slice(0, 24) + '"' : ''),
      disabled,
      label: name,
      drawn: ${WHOLE_PIXEL}(rect.width) + 'x' + ${WHOLE_PIXEL}(rect.height),
      declared: after.width + ' x ' + after.height,
      x: disabled ? 0 : span(el, cx, cy, 'x'),
      y: disabled ? 0 : span(el, cx, cy, 'y'),
    };
  };
`;

const MEASURE = `(() => {
  const label = ${LABEL};
${WALK}
  const controls = [...document.querySelectorAll('.touch-target')].map((el) => {
    el.scrollIntoView({ block: 'center' });






    const before = el.getBoundingClientRect();
    window.scrollBy(0, before.top - ${WHOLE_PIXEL}(before.top));
    return read(el);
  });
  return JSON.stringify({
    controls,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  });
})()`;

const FILE_MENU = (files) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const trigger = document.querySelector(${JSON.stringify(files.trigger)});
  if (trigger === null) return JSON.stringify({ missing: '文件' });
  if (trigger.getAttribute('aria-expanded') !== 'true') return JSON.stringify({ open: false });
  const id = trigger.getAttribute('aria-controls');
  const menu = id === null ? null : document.getElementById(id);
  if (menu === null) return JSON.stringify({ open: false });
  return JSON.stringify({
    controls: [...menu.querySelectorAll('.touch-target')].map(read),
    open: true,
  });
})()`;
  assertNoDanglingInterpolation("FILE_MENU", expression);
  return expression;
};

const TABLE_CONTROL = (table) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const trigger = document.querySelector(${JSON.stringify(table.trigger)});
  if (trigger === null) return JSON.stringify({ missing: '表格' });
  trigger.scrollIntoView({ block: 'center', inline: 'center' });
  const before = trigger.getBoundingClientRect();
  window.scrollBy(0, before.top - Math.round(before.top));
  const control = read(trigger);



  trigger.focus();
  return JSON.stringify({ control });
})()`;
  assertNoDanglingInterpolation("TABLE_CONTROL", expression);
  return expression;
};

const TABLE_MENU = (table) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const menu = document.querySelector(${JSON.stringify(table.menu)});
  if (menu === null) return JSON.stringify({ open: false });
  const card = menu.closest('[data-slot="dropdown-menu-content"]');
  if (card !== null) card.scrollTop = 0;
  const rows = [...menu.querySelectorAll('[role="menuitem"]')].map((row) => {
    row.scrollIntoView({ block: 'center' });
    return read(row);
  });
  return JSON.stringify({ open: true, rows });
})()`;
  assertNoDanglingInterpolation("TABLE_MENU", expression);
  return expression;
};

const SLASH_MENU = (slash, row) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const menu = document.querySelector(${JSON.stringify(slash.menu)});
  if (menu === null) return JSON.stringify({ open: false });


  const context = (() => {
    const selection = window.getSelection();
    const range = selection === null || selection.rangeCount === 0 ? null : selection.getRangeAt(0);
    const caretRect = range === null ? null : range.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    const pinned = document.querySelector(${JSON.stringify(row)});
    return {
      band: pinned === null ? null : Math.round(pinned.getBoundingClientRect().bottom),
      box: {
        bottom: Math.round(box.bottom),
        height: Math.round(box.height),
        top: Math.round(box.top),
      },
      caret: caretRect === null ? null : { left: Math.round(caretRect.left), top: Math.round(caretRect.top) },
      menuTop: Math.round(box.top + window.scrollY),
      overflow: getComputedStyle(document.body).overflow,
      page: document.documentElement.scrollHeight,
      scrollY: Math.round(window.scrollY),
      viewport: window.innerHeight,
    };
  })();
  const rows = [...menu.querySelectorAll('[role="menuitem"]')].map((row) => {
    row.scrollIntoView({ block: 'center' });







    menu.scrollTop = Math.round(menu.scrollTop);
    const before = row.getBoundingClientRect();
    window.scrollBy(0, before.top - Math.round(before.top));
    return read(row);
  });
  return JSON.stringify({
    ...context,
    open: true,
    rows,
  });
})()`;
  assertNoDanglingInterpolation("SLASH_MENU", expression);
  return expression;
};

const readCarriers = (selectors) => {
  const expression = `(() => {
  const label = ${LABEL};
  return JSON.stringify(${JSON.stringify(selectors)}.map((selector) => {
    const matches = [...document.querySelectorAll(selector)];
    return {
      selector,
      matched: matches.length,
      missing: matches
        .filter((el) => !el.classList.contains('touch-target'))
        .map((el) => el.tagName.toLowerCase() + (label(el) ? ' "' + label(el).slice(0, 24) + '"' : '')),
    };
  }));
})()`;
  assertNoDanglingInterpolation("readCarriers", expression);
  return expression;
};

const readPresence = (presence) => {
  const expression = `(() => {
  const count = (selectors) => selectors.map((selector) => {
    const elements = [...document.querySelectorAll(selector)];
    const showing = elements.filter((el) => {
      const style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
    });
    return { selector, matched: elements.length, showing: showing.length };
  });
  return JSON.stringify({
    absent: count(${JSON.stringify(presence.absent ?? [])}),
    present: count(${JSON.stringify(presence.present ?? [])}),
  });
})()`;
  assertNoDanglingInterpolation("readPresence", expression);
  return expression;
};

function assertNoDanglingInterpolation(name, source) {
  if (source.includes("${")) {
    throw new Error(
      `${name} still carries a \${...} after interpolation: the page would receive it as text`,
    );
  }
}

const LAYOUT = `(() => {
  const editor = document.querySelector('.cover-editor-column');
  const canvas = document.querySelector('.cover-canvas-column');
  if (!editor || !canvas) return JSON.stringify({ missing: true });


  const flex = editor.parentElement;
  if (!flex || flex !== canvas.parentElement) return JSON.stringify({ missing: true });
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width) };
  };
  const pane = document.querySelector('.cover-preview-pane');
  const paneBox =
    pane === null
      ? null
      : { height: Math.round(pane.getBoundingClientRect().height), width: Math.round(pane.getBoundingClientRect().width) };
  return JSON.stringify({
    canvas: box(canvas),
    direction: getComputedStyle(flex).flexDirection,
    editor: box(editor),
    preview: paneBox,


    viewport: window.innerHeight,
  });
})()`;

const DROPZONE = `(() => {
  const box = document.querySelector('.cover-dropzone');
  if (box === null) return JSON.stringify({ missing: true });
  const hint = box.querySelector('.drag-hint');
  const input = box.querySelector('.cover-background-input');
  const style = getComputedStyle(box);
  return JSON.stringify({
    borderStyle: style.borderTopStyle,
    borderWidth: style.borderTopWidth,
    hintDisplay: hint === null ? null : getComputedStyle(hint).display,
    hoverNone: matchMedia('(hover: none)').matches,
    inputHeight: input === null ? null : Math.round(input.getBoundingClientRect().height),
  });
})()`;

const readOutgoing = (selectors) => {
  const expression = `(() => {
  return JSON.stringify(${JSON.stringify(selectors)}.map((selector) => {
    const scopes = [...document.querySelectorAll(selector)];
    const names = scopes
      .flatMap((scope) => [...scope.querySelectorAll('*')])
      .flatMap((el) => String(el.className ?? '').split(/\\s+/))
      .filter((name) => name.startsWith('mantine-'));
    return {
      selector,
      matched: scopes.length,
      count: names.length,
      found: [...new Set(names)].slice(0, 6),
    };
  }));
})()`;
  assertNoDanglingInterpolation("readOutgoing", expression);
  return expression;
};

const STICKY = `(() => {




  const list = document.querySelector('[data-slot="cover-tab-row"]');
  if (list === null) return JSON.stringify({ missing: true });
  const pane = document.querySelector('.cover-preview-pane');
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return { bottom: Math.round(rect.bottom), top: Math.round(rect.top) };
  };
  const read = () => ({
    pane: pane === null ? null : box(pane),
    row: box(list),
    scrollY: Math.round(window.scrollY),
    viewport: window.innerHeight,
  });



  window.scrollTo(0, 0);
  const paneStaticTop = pane === null ? null : Math.round(pane.getBoundingClientRect().top);
  const reach = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo(0, Math.round(reach / 2));
  const middle = read();
  window.scrollTo(0, document.documentElement.scrollHeight);
  return JSON.stringify({
    end: read(),
    middle,
    paneStaticTop,
    scrollable: reach > 40,
  });
})()`;

const RESULT_ROW = `(() => {
  const row = document.querySelector('[data-slot="pdf-result"]');
  if (row === null) return JSON.stringify({ missing: true });
  const rows = [...document.querySelectorAll('[data-slot="pdf-page-row"]')];
  const last = rows.length === 0 ? null : rows[rows.length - 1];
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return { bottom: Math.round(rect.bottom), top: Math.round(rect.top) };
  };
  const read = () => ({
    last: last === null ? null : box(last),
    row: box(row),
    scrollY: Math.round(window.scrollY),
    viewport: window.innerHeight,
  });
  window.scrollTo(0, 0);
  const top = read();
  const reach = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo(0, Math.round(reach / 2));
  const middle = read();
  window.scrollTo(0, document.documentElement.scrollHeight);
  const end = read();


  const flowTop = end.row.top + end.scrollY;
  return JSON.stringify({
    end,
    flowTop,
    middle,
    reach,
    scrollable: reach > 40,
    top,
  });
})()`;

const SELECTION_CLEARANCE = (selection) =>
  `(() => {
  const label = ${LABEL};
  const bar = document.querySelector(${JSON.stringify(selection.toolbar)});
  const block = document.querySelector(${JSON.stringify(selection.block)});
  const row = document.querySelector(${JSON.stringify(selection.row)});
  if (bar === null) return JSON.stringify({ missing: "toolbar" });
  if (block === null) return JSON.stringify({ missing: "block" });
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const dom = window.getSelection();
  if (dom === null || dom.rangeCount === 0 || dom.isCollapsed) {
    return JSON.stringify({ missing: "selection" });
  }
  const barBox = bar.getBoundingClientRect();
  const words = dom.getRangeAt(0).getBoundingClientRect();
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });




  const barControls = [...bar.querySelectorAll('.touch-target')].map((control) => ({
    label: label(control),
    right: Math.round(control.getBoundingClientRect().right),
  }));
  return JSON.stringify({
    bar: box(barBox),
    barControls,
    row: box(row.getBoundingClientRect()),
    viewport: { height: window.innerHeight, width: window.innerWidth },
    words: box(words),
  });
})()`;

assertNoDanglingInterpolation(
  "SELECTION_CLEARANCE",
  SELECTION_CLEARANCE({ block: "", row: "", toolbar: "" }),
);

const CONVERT_MENU_BOX = (convert) => `(() => {
  const menu = document.querySelector(${JSON.stringify(convert.menu)});
  if (menu === null) return JSON.stringify({ missing: "转换为" });
  const box = menu.getBoundingClientRect();
  return JSON.stringify({
    box: {
      bottom: Math.round(box.bottom),
      height: Math.round(box.height),
      left: Math.round(box.left),
      right: Math.round(box.right),
      top: Math.round(box.top),
    },
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation("CONVERT_MENU_BOX", CONVERT_MENU_BOX({ menu: "" }));

const IMAGE_PANEL = (image) => `(() => {
  const panel = document.querySelector(${JSON.stringify(image.panel)});
  const picture = document.querySelector(${JSON.stringify(image.picture)});
  const row = document.querySelector(${JSON.stringify(image.row)});
  if (panel === null) return JSON.stringify({ missing: "panel" });
  if (picture === null) return JSON.stringify({ missing: "picture" });
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });
  return JSON.stringify({
    panel: box(panel.getBoundingClientRect()),
    picture: box(picture.getBoundingClientRect()),
    row: box(row.getBoundingClientRect()),
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation("IMAGE_PANEL", IMAGE_PANEL({ panel: "", picture: "", row: "" }));

const UPLOAD_CONTROL = (upload) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const button = document.querySelector(${JSON.stringify(upload.button)});
  if (button === null) return JSON.stringify({ missing: '换一个文件' });
  button.scrollIntoView({ block: 'center' });
  const before = button.getBoundingClientRect();
  window.scrollBy(0, before.top - Math.round(before.top));
  const block = button.closest('.node-imageUpload');
  const rect = button.getBoundingClientRect();
  const hit = document.elementFromPoint(
    Math.round(rect.left + rect.width / 2),
    Math.round(rect.top + rect.height / 2),
  );
  return JSON.stringify({
    at: { left: Math.round(rect.left), top: Math.round(rect.top) },
    blocks: document.querySelectorAll('[data-slot="rich-text-canvas"] .node-imageUpload').length,
    control: read(button),
    hit:
      hit === null
        ? null
        : hit.tagName +
          (hit.getAttribute('aria-label') ? '/' + hit.getAttribute('aria-label') : '') +
          (hit === button ? ' (the button)' : ' (not the button)'),
    scrollY: Math.round(window.scrollY),
    sentence: block === null ? '' : (block.textContent || '').replace(/\\s+/g, ' ').trim(),
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;
  assertNoDanglingInterpolation("UPLOAD_CONTROL", expression);
  return expression;
};

const BLOCK_HANDLE = (block) => `(() => {
  const handle = document.querySelector(${JSON.stringify(block.handle)});
  const plus = document.querySelector(${JSON.stringify(block.plus)});
  const canvas = document.querySelector(${JSON.stringify(block.canvas)});
  const row = document.querySelector(${JSON.stringify(block.row)});
  if (handle === null) return JSON.stringify({ missing: "handle" });
  if (plus === null) return JSON.stringify({ missing: "plus" });
  if (canvas === null) return JSON.stringify({ missing: "canvas" });
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const editable = canvas.querySelector('[contenteditable="true"]');
  if (editable === null) return JSON.stringify({ missing: "editor" });
  const blocks = [...editable.children];
  if (blocks.length === 0) return JSON.stringify({ missing: "block" });
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });
  const handleBox = box(handle.getBoundingClientRect());
  const plusBox = box(plus.getBoundingClientRect());


  const selection = window.getSelection();
  let tagged = selection === null || selection.anchorNode === null ? null : selection.anchorNode;
  if (tagged !== null && tagged.nodeType !== Node.ELEMENT_NODE) tagged = tagged.parentElement;
  while (tagged !== null && tagged.parentElement !== editable) tagged = tagged.parentElement;
  if (tagged !== null && tagged.parentElement !== editable) tagged = null;
  let active = tagged;
  if (active === null) {


    const middle = (handleBox.top + handleBox.bottom) / 2;
    active =
      blocks.find((candidate) => {
        const rect = candidate.getBoundingClientRect();
        return Math.round(rect.top) <= middle && Math.round(rect.bottom) >= middle;
      }) ?? null;
    if (active === null) {
      let distance = Infinity;
      for (const candidate of blocks) {
        const gap = Math.abs(Math.round(candidate.getBoundingClientRect().top) - handleBox.top);
        if (gap < distance) {
          distance = gap;
          active = candidate;
        }
      }
    }
  }
  return JSON.stringify({
    block: box(active.getBoundingClientRect()),
    handle: handleBox,
    plus: plusBox,
    row: box(row.getBoundingClientRect()),
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation(
  "BLOCK_HANDLE",
  BLOCK_HANDLE({ canvas: "", handle: "", plus: "", row: "" }),
);

const PINNED_ROW = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  const editable = document.querySelector(${JSON.stringify(page.reading.editable)});
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  if (editable === null) return JSON.stringify({ missing: "the editable area" });
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });
  const read = () => ({
    editable: { left: Math.round(editable.getBoundingClientRect().left), width: Math.round(editable.getBoundingClientRect().width) },
    row: box(row.getBoundingClientRect()),
    scrollY: Math.round(window.scrollY),
  });
  const height = document.documentElement.scrollHeight;
  window.scrollTo(0, 0);
  const top = read();
  window.scrollTo(0, Math.round((height - window.innerHeight) / 2));
  const middle = read();
  window.scrollTo(0, height);
  const bottom = read();
  return JSON.stringify({
    bottom,
    middle,
    padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
    scrollHeight: height,
    top,
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation("PINNED_ROW", PINNED_ROW({ reading: { editable: "" }, row: "" }));

const CARET_LINE = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const selection = window.getSelection();
  if (selection === null || selection.rangeCount === 0) {
    return JSON.stringify({ missing: "the caret" });
  }
  const caret = selection.getRangeAt(0).getBoundingClientRect();
  return JSON.stringify({
    caret: {
      bottom: Math.round(caret.bottom),
      height: Math.round(caret.height),
      top: Math.round(caret.top),
    },
    padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
    row: {
      bottom: Math.round(row.getBoundingClientRect().bottom),
      top: Math.round(row.getBoundingClientRect().top),
    },
    scrollY: Math.round(window.scrollY),
  });
})()`;

assertNoDanglingInterpolation("CARET_LINE", CARET_LINE({ row: "" }));

const ROW_FIT = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  if (row === null) return JSON.stringify({ missing: "the row" });
  const style = getComputedStyle(row);
  const box = row.getBoundingClientRect();
  const content = {
    bottom: box.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom),
    left: box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
    right: box.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight),
    top: box.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
  };
  const children = [...row.children].map((child) => {
    const rect = child.getBoundingClientRect();
    const own = getComputedStyle(child);
    return {
      box: { bottom: rect.bottom, left: rect.left, right: rect.right, top: rect.top },
      clientWidth: child.clientWidth,
      kind: child === row.firstElementChild ? "middle" : "end",
      overflowX: own.overflowX,
      scrollWidth: child.scrollWidth,
    };
  });
  const trigger = document.querySelector(${JSON.stringify(page.files.trigger)});
  const triggerRect = trigger === null ? null : trigger.getBoundingClientRect();
  return JSON.stringify({
    children,
    content,
    height: box.height,
    trigger: triggerRect === null ? null : {
      height: triggerRect.height,
      left: triggerRect.left,
      right: triggerRect.right,
      top: triggerRect.top,
      width: triggerRect.width,
    },
  });
})()`;

assertNoDanglingInterpolation("ROW_FIT", ROW_FIT({ files: { trigger: "" }, row: "" }));

const ROW_BOX = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  if (row === null) return JSON.stringify({ missing: "the row" });
  const canvas = document.querySelector(${JSON.stringify(page.reading.card)});
  if (canvas === null) return JSON.stringify({ missing: "the canvas" });
  const column = document.querySelector(${JSON.stringify(page.reading.column)});
  if (column === null) return JSON.stringify({ missing: "the content column" });
  const round = (value) => Math.round(value * 100) / 100;
  const box = (rect) => ({
    bottom: round(rect.bottom),
    left: round(rect.left),
    right: round(rect.right),
    top: round(rect.top),
    width: round(rect.width),
  });
  const style = getComputedStyle(column);
  const columnBox = column.getBoundingClientRect();
  const insetLeft = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
  const insetRight = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
  return JSON.stringify({
    canvas: box(canvas.getBoundingClientRect()),
    column: {
      contentLeft: round(columnBox.left + insetLeft),
      contentRight: round(columnBox.right - insetRight),
      contentWidth: round(columnBox.width - insetLeft - insetRight),
    },
    row: box(row.getBoundingClientRect()),
  });
})()`;

assertNoDanglingInterpolation("ROW_BOX", ROW_BOX({ reading: { card: "", column: "" }, row: "" }));

const READING_MEASURE = (reading) => {
  const expression = `(() => {
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const insetLeft = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const insetRight = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
    const round = (value) => Math.round(value * 100) / 100;
    return {
      contentLeft: round(rect.left + insetLeft),
      contentWidth: round(rect.width - insetLeft - insetRight),
      hairlineLeft: parseFloat(style.borderLeftWidth),
      hairlineRight: parseFloat(style.borderRightWidth),
      insetLeft: parseFloat(style.paddingLeft),
      insetRight: parseFloat(style.paddingRight),
      left: round(rect.left),
      width: round(rect.width),
    };
  };
  const column = document.querySelector(${JSON.stringify(reading.column)});
  if (column === null) return JSON.stringify({ missing: "the content column" });
  const card = document.querySelector(${JSON.stringify(reading.card)});
  if (card === null) return JSON.stringify({ missing: "the canvas card" });
  const editable = card.querySelector(${JSON.stringify(reading.editable)});
  if (editable === null) return JSON.stringify({ missing: "the editable area" });
  return JSON.stringify({
    card: box(card),
    column: box(column),
    editable: { width: Math.round(editable.getBoundingClientRect().width * 100) / 100 },
    layout: document.documentElement.clientWidth,
  });
})()`;
  assertNoDanglingInterpolation("READING_MEASURE", expression);
  return expression;
};

const IMAGE_MEASURE = (page) => {
  const expression = `(() => {
  const picture = document.querySelector(${JSON.stringify(page.image.picture)});
  const editable = document.querySelector(${JSON.stringify(page.reading.editable)});
  const card = document.querySelector(${JSON.stringify(page.reading.card)});
  if (picture === null) return JSON.stringify({ missing: 'picture' });
  if (editable === null) return JSON.stringify({ missing: 'editor' });
  if (card === null) return JSON.stringify({ missing: 'canvas' });
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return {
      bottom: Math.round(rect.bottom),
      height: Math.round(rect.height),
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
    };
  };
  return JSON.stringify({
    card: box(card),
    editable: box(editable),
    picture: box(picture),
  });
})()`;
  assertNoDanglingInterpolation("IMAGE_MEASURE", expression);
  return expression;
};

function report(line) {
  console.log(line);
}

async function convertOnce(client) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const ready = await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find((el) =>
        (el.innerText || '').trim().startsWith('转换'),
      );
      return button !== undefined && button.disabled === false;
    })()`);
    if (ready === true) break;
    if (attempt === 39) throw new Error("the 转换 button never became pressable");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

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
    if (links > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("the Batch never produced a download link");
}

async function waitForControls(client, names) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const texts = JSON.parse(
      await client.evaluate(`JSON.stringify(
        [...document.querySelectorAll('.touch-target')].map(${LABEL}),
      )`),
    );
    if (names.every((name) => texts.some((text) => text.includes(name)))) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function clickByText(client, selector, text) {
  return client.evaluate(`(() => {
    const target = [...document.querySelectorAll(${JSON.stringify(selector)})].find(
      (el) => el.textContent.trim() === ${JSON.stringify(text)},
    );
    if (!target) return false;
    const at = { bubbles: true, button: 0, cancelable: true, ctrlKey: false };
    target.dispatchEvent(new MouseEvent("mousedown", at));
    target.dispatchEvent(new MouseEvent("mouseup", at));
    target.click();
    return true;
  })()`);
}

async function selectTab(client, name) {
  if ((await clickByText(client, "[role=tab]", name)) !== true) {
    throw new Error(`no tab labelled ${name} on the page`);
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    const selected = await client.evaluate(`(() => {
      const tab = [...document.querySelectorAll('[role=tab]')].find(
        (el) => el.textContent.trim() === ${JSON.stringify(name)},
      );
      return tab !== undefined && tab.getAttribute('aria-selected') === 'true';
    })()`);
    if (selected === true) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the ${name} tab never came to be selected`);
}

async function selectRatio(client, ratioKey) {
  if ((await clickByText(client, "[role=radio]", ratioKey)) !== true) {
    throw new Error(`no ratio preset labelled ${ratioKey} on the page`);
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    const labels = JSON.parse(
      await client.evaluate(`JSON.stringify(
        [...document.querySelectorAll('.touch-target')].map(${LABEL}),
      )`),
    );
    if (labels.some((label) => label.includes(`下载 ${ratioKey}`))) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the download button never came to say 下载 ${ratioKey}`);
}

async function selectTextOnce(client, selection) {
  const inserted = await client.evaluate(`(() => {
    const block = document.querySelector(${JSON.stringify(selection.block)});
    if (block === null) return "missing";
    const editable = block.closest('[contenteditable="true"]');
    if (editable === null) return "missing";





    block.scrollIntoView({ block: "center" });
    editable.focus();
    return (block.textContent ?? "").trim() === "" ? "empty" : "text";
  })()`);

  if (inserted === "missing") {
    throw new Error(`the page has no editable block matching ${selection.block}`);
  }

  if (inserted === "empty") {
    const point = await client.evaluate(`(() => {
      const block = document.querySelector(${JSON.stringify(selection.block)});
      if (block === null) return "block";
      block.scrollIntoView({ block: "center" });
      const rect = block.getBoundingClientRect();
      return JSON.stringify({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    })()`);
    if (point === "block") throw new Error("the probe's block is not on the page");
    const { x, y } = JSON.parse(point);

    await client.send("Input.dispatchMouseEvent", {
      button: "left",
      clickCount: 1,
      type: "mousePressed",
      x,
      y,
    });
    await client.send("Input.dispatchMouseEvent", {
      button: "left",
      clickCount: 1,
      type: "mouseReleased",
      x,
      y,
    });
    await client.send("Input.insertText", { text: "选中一段话。" });

    let arrived = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      arrived = await client.evaluate(`(() => {
        const block = document.querySelector(${JSON.stringify(selection.block)});
        return block !== null && (block.textContent ?? "").trim() !== "";
      })()`);
      if (arrived) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!arrived) {
      const state = await client.evaluate(`(() => {
        const block = document.querySelector(${JSON.stringify(selection.block)});
        const anchor = window.getSelection() === null ? null : window.getSelection().anchorNode;
        const holder = anchor === null ? null : (anchor instanceof Element ? anchor : anchor.parentElement);
        return JSON.stringify({
          active: document.activeElement === null ? null : document.activeElement.tagName + '/' + (document.activeElement.getAttribute('aria-label') || ''),
          block: block === null ? null : block.tagName + ':' + (block.textContent || ''),
          caret: holder === null ? null : holder.tagName + ':' + (holder.textContent || '').slice(0, 40),
          scrollY: Math.round(window.scrollY),
        });
      })()`);
      throw new Error(`the probe text never reached the selection's block — ${state}`);
    }
  }

  const selected = await client.evaluate(`(() => {
    const block = document.querySelector(${JSON.stringify(selection.block)});
    if (block === null) return false;
    const range = document.createRange();
    range.selectNodeContents(block);
    const dom = window.getSelection();
    if (dom === null) return false;
    dom.removeAllRanges();
    dom.addRange(range);



    document.dispatchEvent(new Event("selectionchange"));
    return true;
  })()`);

  if (selected !== true) throw new Error("the block could not be selected");
}

async function selectImageOnce(client, image) {
  const picture = JSON.stringify(image.picture);

  const already = await client.evaluate(`document.querySelector(${picture}) !== null`);

  if (already !== true) {
    await placeCaretInBody(client);
    await client.setFile(image.input, [FIXTURE]);
  }

  for (let attempt = 0; attempt < 40; attempt++) {
    const state = JSON.parse(
      await client.evaluate(`(() => {
        const panel = document.querySelector(${JSON.stringify(image.panel)});
        const picture = document.querySelector(${picture});
        return JSON.stringify({ panel: panel !== null, picture: picture !== null });
      })()`),
    );

    if (state.panel === true) return;

    if (state.picture === true) {
      await client.evaluate(`(() => {
        const picture = document.querySelector(${picture});
        if (picture === null) return false;
        picture.scrollIntoView({ block: 'center' });
        const box = picture.getBoundingClientRect();
        const at = {
          bubbles: true,
          button: 0,
          cancelable: true,
          clientX: box.left + box.width / 2,
          clientY: box.top + box.height / 2,
        };
        picture.dispatchEvent(new MouseEvent('mousedown', at));
        picture.dispatchEvent(new MouseEvent('mouseup', at));
        picture.dispatchEvent(new MouseEvent('click', at));
        return true;
      })()`);
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error("the image panel never came to be drawn for a selected image");
}

async function placeCaretInBody(client) {
  const placed = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return false;
    const block = editable.querySelector('p');
    if (block === null) return false;
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(block);
    range.collapse(false);
    const selection = window.getSelection();
    if (selection === null) return false;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    return true;
  })()`);

  if (placed !== true) throw new Error("the page has no body paragraph to put a caret in");
}

async function measureUploadBlock(client, page) {
  const upload = page.upload;
  const scrollY = Math.round(await client.evaluate("window.scrollY"));

  await placeCaretInBody(client);
  await client.setFile(upload.input, [REFUSED_FILE]);
  await waitForElement(client, upload.button);

  const reading = JSON.parse(await client.evaluate(UPLOAD_CONTROL(upload)));

  await clickOnce(client, upload.undo);
  await waitForGone(client, upload.button);

  const gone =
    (await client.evaluate(`document.querySelector(${JSON.stringify(upload.button)}) === null`)) ===
    true;

  if (!gone) return { missing: "the undo that should have taken the refused block back out" };

  await waitForSaveStatus(client, "未保存");
  await waitForSaveStatus(client, "已保存到本机");

  await client.evaluate(`window.scrollTo(0, ${scrollY})`);

  return reading;
}

async function waitForElement(client, selector) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (
      (await client.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`)) ===
      true
    ) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function waitForGone(client, selector) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (
      (await client.evaluate(`document.querySelector(${JSON.stringify(selector)}) === null`)) ===
      true
    ) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function clickOnce(client, selector) {
  return client.evaluate(`(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    if (target === null) return false;
    target.click();
    return true;
  })()`);
}

async function caretInFirstBlock(client, block) {
  const placed = await client.evaluate(`(() => {
    const canvas = document.querySelector(${JSON.stringify(block.canvas)});
    if (canvas === null) return "canvas";
    const editable = canvas.querySelector('[contenteditable="true"]');
    if (editable === null) return "editor";
    const first = editable.firstElementChild;
    if (first === null) return "block";
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(first);
    range.collapse(true);
    const selection = window.getSelection();
    if (selection === null) return "selection";
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return "placed";
  })()`);

  if (placed !== "placed") {
    throw new Error(`the block-handle claim has no ${placed} to put the caret in`);
  }
}

const BLOCK_SUBMENU = (block, menu) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const el = document.querySelector(${JSON.stringify(menu)});
  if (el === null) return JSON.stringify({ missing: ${JSON.stringify(menu)} });
  const root = document.querySelector(${JSON.stringify(block.menu)});
  const box = (element) => {
    const rect = element.getBoundingClientRect();
    return {
      bottom: Math.round(rect.bottom),
      height: Math.round(rect.height),
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
    };
  };






  const card = el.closest('[data-slot="popover-content"]');
  if (card !== null) card.scrollTop = 0;
  const column = el.parentElement;
  const boxes = {
    column: column === null ? null : box(column),
    menu: box(el),
    root: root === null ? null : box(root),
  };
  const rows = [...el.querySelectorAll('[role="menuitem"]')].map((row) => {
    row.scrollIntoView({ block: 'center' });
    return read(row);
  });
  return JSON.stringify({ ...boxes, rows });
})()`;
  assertNoDanglingInterpolation("BLOCK_SUBMENU", expression);
  return expression;
};

async function measureBlockMenus(client, block) {
  const scroll = await client.evaluate("window.scrollY");
  await client.evaluate("window.scrollTo(0, 0)");

  const landed = await client.evaluate(`(() => {
    const handle = document.querySelector(${JSON.stringify(block.handle)});
    if (handle === null) return "块手柄";
    const top = handle.getBoundingClientRect().top;
    window.scrollBy(0, top - Math.round(top));
    return "landed";
  })()`);
  if (landed !== "landed") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: landed };
  }
  await client.settle();

  const restore = async () => {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
  };

  if ((await clickOnce(client, block.handle)) !== true) {
    await restore();
    return { missing: "块手柄" };
  }

  await waitForElement(client, block.menu);
  const menuOpen = await client.evaluate(
    `document.querySelector(${JSON.stringify(block.menu)}) !== null`,
  );
  if (menuOpen !== true) {
    await restore();
    return { missing: "块操作" };
  }

  const submenus = {};
  let overflow = null;

  for (const surface of [
    { key: "convert", menu: block.submenu, name: "转换为", row: block.convert },
    { key: "align", menu: block.alignMenu, name: "对齐", row: block.align },
  ]) {
    if (surface.menu === undefined || surface.row === undefined) {
      continue;
    }

    if ((await clickOnce(client, surface.row)) !== true) {
      await clickOnce(client, block.handle);
      await restore();
      return { missing: surface.name };
    }
    await waitForElement(client, surface.menu);

    await client.settle();

    const open = await client.evaluate(
      `document.querySelector(${JSON.stringify(surface.menu)}) !== null`,
    );
    if (open !== true) {
      await clickOnce(client, block.handle);
      await restore();
      return { missing: surface.name };
    }

    submenus[surface.key] = JSON.parse(await client.evaluate(BLOCK_SUBMENU(block, surface.menu)));

    if (surface.key === "convert") {
      overflow = await client.evaluate(
        "document.documentElement.scrollWidth - document.documentElement.clientWidth",
      );
    }

    await clickOnce(client, surface.row);
    await waitForGone(client, surface.menu);
  }

  await clickOnce(client, block.handle);
  await waitForGone(client, block.menu);
  await restore();

  return { overflow, submenus };
}

async function measureFileMenu(client, files) {
  const scroll = await client.evaluate("window.scrollY");
  await client.evaluate("window.scrollTo(0, 0)");

  const opened = await client.evaluate(`(() => {
    const trigger = document.querySelector(${JSON.stringify(files.trigger)});
    if (trigger === null) return '';


    const top = trigger.getBoundingClientRect().top;
    window.scrollBy(0, top - Math.round(top));
    const landed = trigger.getBoundingClientRect();
    return JSON.stringify({ x: landed.left + landed.width / 2, y: landed.top + landed.height / 2 });
  })()`);

  if (!opened.startsWith("{")) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "文件" };
  }

  await pressPoint(client, JSON.parse(opened));

  await client.settle();

  let read = null;
  for (let attempt = 0; attempt < 20; attempt++) {
    read = JSON.parse(await client.evaluate(FILE_MENU(files)));
    if (read.missing !== undefined || read.open === true) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const open = `document.querySelector(${JSON.stringify(files.menu)}) !== null`;
  if ((await client.evaluate(open)) === true) {
    const again = await centreOf(client, files.trigger);
    if (again !== null) await pressPoint(client, again);
    for (let attempt = 0; attempt < 20; attempt++) {
      if ((await client.evaluate(open)) !== true) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  await client.evaluate(`window.scrollTo(0, ${scroll})`);
  return read.open === true ? read : { missing: read.missing ?? "文件菜单" };
}

async function waitForFocus(client, selector, attempts = 20) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const focused =
      (await client.evaluate(
        `document.activeElement === document.querySelector(${JSON.stringify(selector)})`,
      )) === true;
    if (focused) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

async function pressPoint(client, point) {
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: point.x,
    y: point.y,
  });
  await client.send("Input.dispatchMouseEvent", {
    button: "left",
    clickCount: 1,
    type: "mousePressed",
    x: point.x,
    y: point.y,
  });
  await client.send("Input.dispatchMouseEvent", {
    button: "left",
    clickCount: 1,
    type: "mouseReleased",
    x: point.x,
    y: point.y,
  });
}

async function pressEnter(client) {
  await client.send("Input.dispatchKeyEvent", {
    code: "Enter",
    key: "Enter",
    nativeVirtualKeyCode: 13,
    type: "keyDown",
    windowsVirtualKeyCode: 13,
  });
  await client.send("Input.dispatchKeyEvent", {
    code: "Enter",
    key: "Enter",
    nativeVirtualKeyCode: 13,
    type: "keyUp",
    windowsVirtualKeyCode: 13,
  });
}

async function centreOf(client, selector) {
  const answer = await client.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (element === null) return '';
    const rect = element.getBoundingClientRect();
    return JSON.stringify({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  })()`);

  return answer.startsWith("{") ? JSON.parse(answer) : null;
}

async function clearRichTextDocument(client) {
  let pressed = false;

  for (let attempt = 0; attempt < 2 && !pressed; attempt++) {
    const focused = await client.evaluate(`(() => {
      const trigger = document.querySelector('[aria-label="文件"]');
      if (trigger === null) return false;
      trigger.focus();
      return true;
    })()`);
    if (focused !== true) return "文件";

    await pressEnter(client);

    for (let poll = 0; poll < 20; poll++) {
      const waiting =
        (await client.evaluate(`(() => {
          const row = [...document.querySelectorAll('[role="menuitem"]')].find(
            (candidate) => (candidate.textContent || '').trim() === '清空',
          );
          if (row === undefined) return false;
          row.focus();
          return true;
        })()`)) === true;
      if (waiting) {
        await pressEnter(client);
        pressed = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!pressed) return "清空";

  for (let attempt = 0; attempt < 20; attempt++) {
    const cleared = await client.evaluate(`(() => {
      const title = document.querySelector('[data-slot="rich-text-canvas"] h1');
      const editable = document.querySelector('[contenteditable="true"]');
      const menu = document.querySelector('[role="menu"][aria-label="文件"]');
      return (
        title !== null &&
        (title.textContent || '').trim() === '' &&
        editable !== null &&
        (editable.children.length === 2) &&
        menu === null
      );
    })()`);
    if (cleared === true) {
      await waitForFocus(client, '[aria-label="文件"]');
      return "cleared";
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return "清空";
}

const PINNED_ROW_PROBE = "这是一段用来验证光标滚动的话。".repeat(120);

async function typeLongDocument(client) {
  const cleared = await clearRichTextDocument(client);
  if (cleared !== "cleared") {
    throw new Error(`the pinned row's claim could not clear the document: ${cleared}`);
  }

  const pressKey = async (key, code, keyCode, modifiers = 0) => {
    await client.send("Input.dispatchKeyEvent", {
      code,
      key,
      modifiers,
      nativeVirtualKeyCode: keyCode,
      type: "keyDown",
      windowsVirtualKeyCode: keyCode,
    });
    await client.send("Input.dispatchKeyEvent", {
      code,
      key,
      modifiers,
      nativeVirtualKeyCode: keyCode,
      type: "keyUp",
      windowsVirtualKeyCode: keyCode,
    });
  };

  let inParagraph = false;

  for (let attempt = 0; attempt < 2 && !inParagraph; attempt++) {
    const focused = await client.evaluate(`(() => {
      const editable = document.querySelector('[contenteditable="true"]');
      if (editable === null) return 'the editor';
      editable.focus();
      return document.activeElement === editable ? '' : 'focus';
    })()`);
    if (focused !== "") throw new Error(`the pinned row's claim could not focus ${focused}`);

    await pressKey("Home", "Home", 36, 2);
    await pressKey("ArrowDown", "ArrowDown", 40);

    inParagraph = await client.evaluate(`(() => {
      const selection = getSelection();
      let node = selection === null ? null : selection.anchorNode;
      if (node === null) return false;
      let block = node.nodeType === 3 ? node.parentElement : node;
      while (block !== null && block.parentElement !== null && block.parentElement.getAttribute('contenteditable') !== 'true') {
        block = block.parentElement;
      }
      return block !== null && block.tagName === 'P';
    })()`);

    if (!inParagraph) await new Promise((resolve) => setTimeout(resolve, 250));
  }

  if (!inParagraph) {
    const state = await client.evaluate(`(() => {
      const selection = getSelection();
      const anchor = selection === null ? null : selection.anchorNode;
      const editable = document.querySelector('[contenteditable="true"]');
      return JSON.stringify({
        anchor: anchor === null ? null : (anchor.nodeType === 3 ? anchor.parentElement.tagName : anchor.nodeName),
        anchorHtml: anchor === null ? null : (anchor.parentElement?.outerHTML ?? "").slice(0, 120),
        blocks: editable === null ? null : [...editable.children].map((child) => child.tagName),
        focused: document.activeElement === null ? null : (document.activeElement.getAttribute('contenteditable') ?? document.activeElement.tagName),
        hasFocus: document.hasFocus(),
        scrollX: Math.round(window.scrollX),
        scrollY: Math.round(window.scrollY),
      });
    })()`);
    throw new Error(
      `the pinned row's claim could not put the caret in the body paragraph: ${state}`,
    );
  }

  await client.send("Input.insertText", { text: PINNED_ROW_PROBE });

  let arrived = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    const length = await client.evaluate(`(() => {
      const editable = document.querySelector('[contenteditable="true"]');
      const paragraph = editable === null ? null : [...editable.children].find((child) => child.tagName === 'P');
      return paragraph === null ? 0 : (paragraph.textContent || '').length;
    })()`);
    if (length >= PINNED_ROW_PROBE.length) {
      arrived = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!arrived) throw new Error("the long document never reached the body paragraph");

  await pressKey("Home", "Home", 36, 2);
  await pressKey("ArrowDown", "ArrowDown", 40);

  const backOnFirstLine = await client.evaluate(`(() => {
    const selection = getSelection();
    let node = selection === null ? null : selection.anchorNode;
    if (node === null) return false;
    let block = node.nodeType === 3 ? node.parentElement : node;
    while (block !== null && block.parentElement !== null && block.parentElement.getAttribute('contenteditable') !== 'true') {
      block = block.parentElement;
    }
    return block !== null && block.tagName === 'P';
  })()`);
  if (backOnFirstLine !== true) {
    throw new Error("the pinned row's claim could not put the caret back on the first line");
  }

  await client.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)");
  await new Promise((resolve) => setTimeout(resolve, 150));
}

async function measureSlashMenu(client, slash, row) {
  const scroll = await client.evaluate("window.scrollY");

  const cleared = await clearRichTextDocument(client);
  if (cleared !== "cleared") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: cleared };
  }

  const pressKey = async (key, code, keyCode, modifiers = 0) => {
    for (const type of ["keyDown", "keyUp"]) {
      await client.send("Input.dispatchKeyEvent", {
        code,
        key,
        modifiers,
        nativeVirtualKeyCode: keyCode,
        type,
        windowsVirtualKeyCode: keyCode,
      });
    }
  };

  const focused = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return '编辑器';
    editable.focus();
    return document.activeElement === editable ? '' : '焦点';
  })()`);
  if (focused !== "") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: focused };
  }

  await pressKey("Home", "Home", 36, 2);
  await pressKey("ArrowDown", "ArrowDown", 40);

  const landed = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return JSON.stringify({ missing: '编辑器' });
    const block = [...editable.children].find((child) => child.tagName === 'P');
    if (block === undefined) return JSON.stringify({ missing: '正文段' });
    const selection = window.getSelection();
    const anchor = selection === null ? null : selection.anchorNode;
    if (anchor === null || !(anchor === block || block.contains(anchor))) {
      return JSON.stringify({ missing: '正文段开头的光标' });
    }














    window.scrollTo(0, 0);
    const documentTop = block.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.max(0, documentTop - 120));

    return JSON.stringify({ ok: true });
  })()`);
  const placement = JSON.parse(landed);
  if (placement.ok !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: placement.missing };
  }

  await client.send("Input.insertText", { text: "/" });

  const triggered = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    const block = editable === null ? null : [...editable.children].find((child) => child.tagName === 'P');
    return block !== null && (block.textContent || '').startsWith('/');
  })()`);
  if (triggered !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "正文段开头的 /" };
  }

  await waitForElement(client, slash.menu);

  const open = await client.evaluate(
    `document.querySelector(${JSON.stringify(slash.menu)}) !== null`,
  );
  if (open !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "插入内容" };
  }

  await client.settle();
  const reading = JSON.parse(await client.evaluate(SLASH_MENU(slash, row)));

  if (reading.open !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "插入内容（读数前关闭了）" };
  }

  await client.send("Input.dispatchKeyEvent", {
    code: "Escape",
    key: "Escape",
    nativeVirtualKeyCode: 27,
    type: "keyDown",
    windowsVirtualKeyCode: 27,
  });
  await client.send("Input.dispatchKeyEvent", {
    code: "Escape",
    key: "Escape",
    nativeVirtualKeyCode: 27,
    type: "keyUp",
    windowsVirtualKeyCode: 27,
  });
  await waitForGone(client, slash.menu);

  await client.send("Input.dispatchKeyEvent", {
    code: "KeyZ",
    key: "z",
    modifiers: 2,
    nativeVirtualKeyCode: 90,
    type: "keyDown",
    windowsVirtualKeyCode: 90,
  });
  await client.send("Input.dispatchKeyEvent", {
    code: "KeyZ",
    key: "z",
    modifiers: 2,
    nativeVirtualKeyCode: 90,
    type: "keyUp",
    windowsVirtualKeyCode: 90,
  });

  await client.evaluate(`window.scrollTo(0, ${scroll})`);
  return reading.open === true ? reading : { missing: "插入内容" };
}

async function measureConvertMenu(client, convert) {
  const scroll = await client.evaluate("window.scrollY");

  await selectTextOnce(client, { block: `${convert.editable} > :first-child` });
  await waitForElement(client, convert.trigger);

  const pressed = await clickOnce(client, convert.trigger);
  if (pressed !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "转换为（选择行里没有那个触发器）" };
  }

  await waitForElement(client, convert.menu);

  const opened = await client.evaluate(
    `document.querySelector(${JSON.stringify(convert.menu)}) !== null`,
  );
  if (opened !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "转换为" };
  }

  await client.settle();
  const reading = JSON.parse(await client.evaluate(CONVERT_MENU_BOX(convert)));

  for (const type of ["keyDown", "keyUp"]) {
    await client.send("Input.dispatchKeyEvent", {
      code: "Escape",
      key: "Escape",
      nativeVirtualKeyCode: 27,
      type,
      windowsVirtualKeyCode: 27,
    });
  }
  await waitForGone(client, convert.menu);

  await client.evaluate(`window.scrollTo(0, ${scroll})`);
  return reading;
}

async function measureTableControl(client, table) {
  const scroll = await client.evaluate("window.scrollY");

  const reached = await reachTableState(client, table);
  if (reached !== "inserted" && reached !== "existing") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: reached };
  }

  await waitForElement(client, table.trigger);
  const read = JSON.parse(await client.evaluate(TABLE_CONTROL(table)));
  if (read.missing !== undefined) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: read.missing };
  }

  await pressEnter(client);

  await waitForElement(client, table.menu);
  await client.settle();
  const menu = JSON.parse(await client.evaluate(TABLE_MENU(table)));

  if (menu.open === true) await leaveTableState(client, table, reached);

  await client.evaluate(`window.scrollTo(0, ${scroll})`);

  return menu.open === true ? { control: read.control, rows: menu.rows } : { missing: "表格操作" };
}

async function leaveTableState(client, table, reached) {
  if (reached !== "inserted") return;

  const focused =
    (await client.evaluate(`(() => {
      const menu = document.querySelector(${JSON.stringify(table.menu)});
      if (menu === null) return false;
      const row = [...menu.querySelectorAll('[role="menuitem"]')].find(
        (item) => (item.textContent || '').trim() === '删除表格',
      );
      if (row === undefined) return false;
      row.focus();
      return true;
    })()`)) === true;

  if (focused) {
    await pressEnter(client);
  } else {
    await client.send("Input.dispatchKeyEvent", {
      code: "Escape",
      key: "Escape",
      nativeVirtualKeyCode: 27,
      type: "keyDown",
      windowsVirtualKeyCode: 27,
    });
    await client.send("Input.dispatchKeyEvent", {
      code: "Escape",
      key: "Escape",
      nativeVirtualKeyCode: 27,
      type: "keyUp",
      windowsVirtualKeyCode: 27,
    });
  }
  await waitForGone(client, table.menu);

  await waitForFocus(client, table.trigger);
}

async function measureRowFit(client, page) {
  const resting = JSON.parse(await client.evaluate(ROW_FIT(page)));
  if (resting.missing !== undefined) return { missing: resting.missing, resting };

  const installed = await client.evaluate(`(() => {
    if (typeof IDBObjectStore === 'undefined') return 'IDBObjectStore';
    const original = IDBObjectStore.prototype.put;
    let refused = false;
    IDBObjectStore.prototype.put = function (value, key) {
      if (!refused) {
        refused = true;
        throw new DOMException('the Instrument refused this write', 'QuotaExceededError');
      }
      return original.call(this, value, key);
    };
    return 'installed';
  })()`);

  let failed = { missing: installed };
  if (installed === "installed") {
    await client.send("Input.insertText", { text: "X" });
    const arrived = await waitForSaveStatus(client, "保存失败");

    failed = arrived ? JSON.parse(await client.evaluate(ROW_FIT(page))) : { missing: "保存失败" };

    if (arrived) {
      await clickOnce(client, `${page.row} [data-slot="rich-text-save-status"] button`);
      await waitForSaveStatus(client, "已保存到本机");
    }
  }

  let table = { missing: page.table === undefined ? "the 表格 declaration" : "the 表格 control" };
  if (page.table !== undefined) {
    const reached = await reachTableState(client, page.table);

    if (reached === "inserted" || reached === "existing") {
      await waitForElement(client, page.table.trigger);
      table = JSON.parse(await client.evaluate(ROW_FIT(page)));
      await leaveTableState(client, page.table, reached);
    } else {
      table = { missing: reached };
    }
  }

  return { failed, resting, table };
}

async function waitForSaveStatus(client, text) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const shown = await client.evaluate(`(() => {
      const status = document.querySelector('[data-slot="rich-text-save-status"]');
      return status !== null && (status.textContent || '').includes(${JSON.stringify(text)});
    })()`);
    if (shown === true) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

async function reachTableState(client, table) {
  const existing = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return 'editor';
    const cell = editable.querySelector('table th, table td');
    if (cell === null) return 'none';
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(true);
    const selection = window.getSelection();
    if (selection === null) return 'selection';
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    return 'existing';
  })()`);
  if (existing !== "none") return existing;

  const placed = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return 'editor';
    const block = editable.querySelector('p');
    if (block === null) return 'paragraph';
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(block);
    range.collapse(true);
    const selection = window.getSelection();
    if (selection === null) return 'selection';
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    return 'placed';
  })()`);
  if (placed !== "placed") return placed;

  await client.send("Input.insertText", { text: "/" });
  await waitForElement(client, table.slashMenu);

  const applied = await client.evaluate(`(() => {
    const menu = document.querySelector(${JSON.stringify(table.slashMenu)});
    if (menu === null) return '插入内容';
    const row = [...menu.querySelectorAll('[role="menuitem"]')].find(
      (item) => (item.textContent || '').trim() === '表格',
    );
    if (row === undefined) return '表格';
    row.click();
    return 'applied';
  })()`);
  if (applied !== "applied") return applied;

  await waitForElement(client, table.canvasTable);
  const arrived =
    (await client.evaluate(
      `document.querySelector(${JSON.stringify(table.canvasTable)}) !== null`,
    )) === true;

  return arrived ? "inserted" : "表格";
}

function hitAreaLine(control) {
  if (control.disabled === true) {
    return {
      ok: true,
      line: `  SKIP  ${control.control} — disabled, so no pointer can reach it; drawn ${control.drawn}`,
    };
  }
  const ok = control.x >= SPAN_RESOLUTION && control.y >= SPAN_RESOLUTION;
  return {
    ok,
    line: `  ${ok ? "PASS" : "FAIL"}  ${control.control} — drawn ${control.drawn}, declared ::after ${control.declared}, hit-testable ${control.x}x${control.y}`,
  };
}

function boxInside(box, content) {
  return (
    box.left >= content.left - 1 &&
    box.right <= content.right + 1 &&
    box.top >= content.top - 1 &&
    box.bottom <= content.bottom + 1
  );
}

function rowRegions(state) {
  return {
    end: state.children.find((child) => child.kind === "end"),
    middle: state.children.find((child) => child.kind === "middle"),
  };
}

function rowEndProblem(state, label) {
  if (state.trigger === null) return `${label}: 文件 could not be read`;
  if (
    state.trigger.left < state.content.left - 1 ||
    state.trigger.right > state.content.right + 1
  ) {
    return `${label}: 文件 is drawn outside the row's content box (${Math.round(state.trigger.left)}..${Math.round(state.trigger.right)} in ${Math.round(state.content.left)}..${Math.round(state.content.right)})`;
  }
  if (Math.abs(state.trigger.right - state.content.right) > 1) {
    return `${label}: 文件's right edge is ${Math.round(state.content.right - state.trigger.right)}px from the row's right content edge`;
  }

  return null;
}

function triggerDeformationProblem(read, resting, label) {
  if (read.trigger === null) return null;
  if (resting.trigger === null) return `${label}: the resting row has no 文件 to compare against`;

  const moved = ["width", "height", "top"]
    .filter((axis) => Math.abs(read.trigger[axis] - resting.trigger[axis]) > 1)
    .map(
      (axis) => `${axis} ${Math.round(resting.trigger[axis])} → ${Math.round(read.trigger[axis])}`,
    );

  return moved.length === 0
    ? null
    : `${label}: 文件 changed its ${moved.join(", ")} from the resting state`;
}

function judgeRowFit(fit) {
  const problems = [];

  if (fit === undefined || fit.resting === undefined || fit.resting.missing !== undefined) {
    return {
      ok: false,
      line: `  FAIL  the row's fit has no ${fit?.resting?.missing ?? "row"} to read — the page never drew the row this reading is about`,
    };
  }

  const resting = fit.resting;
  const restingRegions = rowRegions(resting);

  if (restingRegions.middle === undefined || restingRegions.end === undefined) {
    problems.push("the row does not have its two regions");
  } else {
    if (restingRegions.middle.scrollWidth > restingRegions.middle.clientWidth + 1) {
      problems.push(
        `the resting row scrolls (${restingRegions.middle.scrollWidth}px of content in ${restingRegions.middle.clientWidth}px)`,
      );
    }
    for (const child of resting.children) {
      if (!boxInside(child.box, resting.content)) {
        problems.push(`at rest the ${child.kind} region is drawn outside the row's content box`);
      }
    }
  }

  const states = [
    { key: "table", label: "with 表格 present" },
    { key: "failed", label: "with the failure sentence showing" },
  ];
  const summaries = [];

  for (const state of states) {
    const read = fit[state.key];
    if (read === undefined || read.missing !== undefined) {
      problems.push(`${state.label}: ${read?.missing ?? "nothing"} did not arrive`);
      continue;
    }

    for (const child of read.children) {
      if (!boxInside(child.box, read.content)) {
        problems.push(
          `${state.label}: the ${child.kind} region is drawn outside the row's content box (${Math.round(child.box.left)}..${Math.round(child.box.right)} in ${Math.round(read.content.left)}..${Math.round(read.content.right)})`,
        );
      }
      if (
        child.kind === "middle" &&
        child.scrollWidth > child.clientWidth + 1 &&
        child.overflowX === "visible"
      ) {
        problems.push(`${state.label}: the middle region overflows and does not clip it`);
      }
    }

    if (Math.abs(read.height - resting.height) > 1) {
      problems.push(
        `${state.label}: the row is ${Math.round(read.height)}px tall instead of ${Math.round(resting.height)}px`,
      );
    }

    const end = rowEndProblem(read, state.label);
    if (end !== null) problems.push(end);

    const deformed = triggerDeformationProblem(read, resting, state.label);
    if (deformed !== null) problems.push(deformed);

    const readRegions = rowRegions(read);
    summaries.push(
      `${state.label}: row ${Math.round(read.height)}px, middle ${
        readRegions.middle === undefined
          ? "absent"
          : `${Math.round(readRegions.middle.box.left)}..${Math.round(readRegions.middle.box.right)} (${readRegions.middle.scrollWidth}px of content in ${readRegions.middle.clientWidth}px, overflow-x ${readRegions.middle.overflowX})`
      } inside the row's ${Math.round(read.content.left)}..${Math.round(read.content.right)}`,
    );
  }

  const ok = problems.length === 0;

  return {
    ok,
    line: `  ${ok ? "PASS" : "FAIL"}  the row's children stay inside its content box, and 文件 keeps its width, height and top and stays at the row's right edge in its two wider states — ${summaries.join("; ")}${ok ? "" : ` — ${problems.join("; ")}`}`,
  };
}

function judgeRowBox(box) {
  if (box === undefined || box.missing !== undefined) {
    return {
      ok: false,
      line: `  FAIL  the row's box has no ${box?.missing ?? "row"} to read — the page never drew the row this reading is about`,
    };
  }

  const rowCentre = (box.row.left + box.row.right) / 2;
  const canvasCentre = (box.canvas.left + box.canvas.right) / 2;
  const offCentre = Math.abs(rowCentre - canvasCentre);
  const overflow = box.row.width - box.column.contentWidth;
  const problems = [];

  if (offCentre > 1) {
    problems.push(
      `the row's centre is ${Math.round(offCentre)}px off the canvas's (${Math.round(rowCentre)} against ${Math.round(canvasCentre)})`,
    );
  }
  if (overflow > 1) {
    problems.push(
      `the row is ${Math.round(overflow)}px wider than the column's content box (${Math.round(box.row.width)}px in ${Math.round(box.column.contentWidth)}px)`,
    );
  }

  const ok = problems.length === 0;

  return {
    ok,
    line: `  ${ok ? "PASS" : "FAIL"}  the row is centred over the canvas and no wider than the column — row ${Math.round(box.row.left)}..${Math.round(box.row.right)} (${Math.round(box.row.width)}px), centre ${Math.round(rowCentre)} against the canvas's ${Math.round(canvasCentre)}, column content ${Math.round(box.column.contentLeft)}..${Math.round(box.column.contentRight)} (${Math.round(box.column.contentWidth)}px)${ok ? "" : ` — ${problems.join("; ")}`}`,
  };
}

function context({ client, page, pointer, scheme, section, shape }) {
  const readings = new Map();
  return {
    carriers: [...(page.carriers ?? []), ...(section?.carriers ?? [])],
    client,
    narrow: shape.width < NARROW_BELOW,
    names: [...page.controls, ...(section?.controls ?? [])],

    outgoing: page.outgoing ?? ["body"],
    page,
    pointer,
    presence: section?.presence,
    read: async (key, expression) => {
      if (!readings.has(key)) readings.set(key, JSON.parse(await client.evaluate(expression)));
      return readings.get(key);
    },
    reset: () => readings.clear(),
    scheme,
    section,
  };
}

async function runClaims(scope, ctx) {
  let failures = 0;
  for (const claim of CLAIMS) {
    if (claim.per !== scope) continue;
    if (claim.only !== undefined && !claim.only(ctx)) continue;
    failures += reportResults(await runClaim(claim, ctx));
  }
  return failures;
}

async function runClaim(claim, ctx) {
  if (claim.prepare !== undefined) await claim.prepare(ctx);
  return claim.judge(await claim.read(ctx), ctx);
}

function reportResults(results) {
  let failures = 0;
  for (const result of results) {
    if (!result.ok) failures++;
    report(result.line);
  }
  return failures;
}

async function applyCase(client, shape, pointer, scheme) {
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: shape.width,
    height: shape.height,
    deviceScaleFactor: 1,
    mobile: shape.width < NARROW_BELOW,
  });

  await client.send("Emulation.setTouchEmulationEnabled", {
    enabled: pointer.touch,
    ...(pointer.touch ? { maxTouchPoints: 5 } : {}),
  });
  await client.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: scheme }],
  });
}

async function openPage(client, baseUrl, page) {
  await client.navigate(`${baseUrl}${page.path}`);
  if (page.fileInput !== undefined) {
    const count = page.fileCount ?? 1;
    await client.setFile(
      page.fileInput,
      Array.from({ length: count }, () => FIXTURE),
    );
  }
  if (page.convert === true) await convertOnce(client);
}

async function openSection(client, page, section) {
  if (section.tab !== null) await selectTab(client, section.tab);
  await waitForControls(client, [...page.controls, ...section.controls]);
}

async function sweep(baseUrl) {
  const port = Number(process.env.CDP_PORT ?? 9333);
  const client = await connect(port);
  let failures = 0;

  try {
    for (const shape of CASES) {
      for (const pointer of POINTERS) {
        if (pointer.narrowOnly === true && shape.width >= NARROW_BELOW) continue;

        for (const scheme of SCHEMES) {
          await applyCase(client, shape, pointer, scheme);

          for (const page of PAGES) {
            await openPage(client, baseUrl, page);

            const sections = page.sections ?? [{ controls: [], tab: null }];

            for (const [index, section] of sections.entries()) {
              await openSection(client, page, section);

              if (index === 0) {
                report(`\n${shape.width}×${shape.height} ${scheme}${pointer.label} — ${page.path}`);
              }
              if (section.tab !== null) report(`  [${section.tab}]`);

              failures += await runClaims(
                "section",
                context({ client, page, pointer, scheme, section, shape }),
              );
            }

            failures += await runClaims(
              "page",
              context({ client, page, pointer, scheme, section: null, shape }),
            );
          }
        }
      }
    }
  } finally {
    client.close();
  }

  report(
    failures === 0
      ? `\nALL PASS — every control answers at ${SPAN_RESOLUTION}+ on both axes (44 within the probe's resolution)`
      : `\n${failures} FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

async function inject(client, entry) {
  const id = `falsify-${entry.claim}`;
  const css = `${entry.selector} { ${entry.property}: ${entry.value} }`;
  await client.evaluate(`(() => {
    const style = document.createElement('style');
    style.id = ${JSON.stringify(id)};
    style.textContent = ${JSON.stringify(css)};
    document.head.append(style);
    return true;
  })()`);
  return () => client.evaluate(`document.getElementById(${JSON.stringify(id)})?.remove()`);
}

const tally = (results) =>
  `${results.length} line(s), ${results.filter((result) => !result.ok).length} red`;
const red = (results) => results.filter((result) => !result.ok);

async function falsify(baseUrl) {
  const port = Number(process.env.CDP_PORT ?? 9333);
  const problems = coverageProblems();
  let failures = 0;

  report("Falsification run — the Instrument's own guards, injected one at a time");
  report(falsificationRoster());

  if (problems.length > 0) {
    for (const problem of problems) report(`  FAIL  ${problem}`);
    report(`\n${problems.length} COVERAGE FAILURE(S) — nothing was injected`);
    process.exitCode = 1;
    return;
  }

  const client = await connect(port);
  const [scheme] = SCHEMES;

  try {
    for (const entry of FALSIFY) {
      const claim = CLAIMS.find((candidate) => candidate.name === entry.claim);

      const pageName = entry.page ?? FALSIFY_PAGE;
      const page = PAGES.find((candidate) => candidate.name === pageName);
      if (page === undefined) {
        throw new Error(
          `the falsification list names a page that is not in the registry: ${pageName}`,
        );
      }
      if (
        !CASES.some(
          (shape) => shape.width === entry.case.width && shape.height === entry.case.height,
        )
      ) {
        throw new Error(
          `the falsification list names a viewport the sweep does not measure: ${entry.case.width}×${entry.case.height}`,
        );
      }

      const pointer = entry.touch ? POINTERS.find((candidate) => candidate.touch) : POINTERS[0];
      if (pointer === undefined) {
        throw new Error(
          "a falsification entry asks for the touch pointer, and POINTERS declares none",
        );
      }

      await applyCase(client, entry.case, pointer, scheme);
      await openPage(client, baseUrl, page);
      const section = page.sections?.[0] ?? { controls: [], tab: null };
      await openSection(client, page, section);
      const ctx = context({ client, page, pointer, scheme, section, shape: entry.case });

      const measure = async () => {
        ctx.reset();
        return runClaim(claim, ctx);
      };

      report(`\n${claim.name} @${entry.case.width}×${entry.case.height} — ${claim.about}`);
      report(
        `  inject \`${entry.selector} { ${entry.property}: ${entry.value} }\` — ${entry.note}`,
      );

      const before = await measure();
      const undo = await inject(client, entry);
      const after = await measure();
      await undo();
      const restored = await measure();

      const beforeRed = red(before);
      const afterRed = red(after);
      const restoredRed = red(restored);

      report(`  before:   ${beforeRed.length === 0 ? "PASS" : "RED"} — ${tally(before)}`);
      if (beforeRed.length > 0) {
        failures++;
        report("            (already failing before the injection, so this entry proves nothing)");
        for (const result of beforeRed) report(`  ${result.line}`);
      }
      report(`  after:    ${afterRed.length === 0 ? "STILL GREEN" : "RED"} — ${tally(after)}`);
      for (const result of afterRed) report(`  ${result.line}`);
      if (beforeRed.length === 0 && afterRed.length === 0) failures++;
      report(`  restored: ${restoredRed.length === 0 ? "PASS" : "RED"} — ${tally(restored)}`);
      for (const result of restoredRed) report(`  ${result.line}`);
      if (restoredRed.length > 0) failures++;
    }
  } finally {
    client.close();
  }

  report(
    failures === 0
      ? `\nALL FALSIFIED — every injection turned its claim red, and every page came back green`
      : `\n${failures} FALSIFICATION FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

const argv = process.argv.slice(2);
const [baseUrl = "http://127.0.0.1:3111"] = argv.filter((argument) => argument !== "--falsify");

if (argv.includes("--falsify")) {
  await falsify(baseUrl);
} else {
  await sweep(baseUrl);
}

export {
  BLOCK_HANDLE,
  CARET_LINE,
  caretInFirstBlock,
  clearRichTextDocument,
  CONVERT_MENU_NATURAL,
  CONVERT_MENU_ROWS,
  DROPZONE,
  hitAreaLine,
  IMAGE_MEASURE,
  IMAGE_PANEL,
  judgeRowBox,
  judgeRowFit,
  LAYOUT,
  MEASURE,
  measureBlockMenus,
  measureConvertMenu,
  measureFileMenu,
  measureRowFit,
  measureSlashMenu,
  measureTableControl,
  measureUploadBlock,
  openSection,
  PINNED_ROW,
  placeCaretInBody,
  PREVIEW_MAX_SHARE,
  readCarriers,
  READING_MEASURE,
  readOutgoing,
  readPresence,
  RESULT_ROW,
  ROW_BOX,
  selectImageOnce,
  SELECTION_CLEARANCE,
  selectRatio,
  selectTab,
  selectTextOnce,
  SLASH_MENU_CAP,
  SLASH_MENU_VIEWPORT_GUARD,
  SPAN_RESOLUTION,
  STICKY,
  typeLongDocument,
  waitForElement,
};
