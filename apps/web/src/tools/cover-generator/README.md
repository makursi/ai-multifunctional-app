# Cover Generator

Composes a cover in the browser: two texts (left, right) around a centre icon on
a background, at one of four ratios (1:1, 4:3, 16:9, 21:9), exported as a PNG.
Nothing is uploaded — every asset the visitor brings is read with the File API
and encoded in this tab, and the page makes no outbound request (ADR-0005).

## Layout

```
CoverGenerator.tsx            the editor — wires the hooks to the controls
composition-canvas/           the composition itself, shared by the preview and the export
meta.ts                       the Tool Registry entry
rules.md                      this Tool's own rules — page structure, export surface, icon mechanism, the typography promise (ADR-0014)
README.md                     this file: how it works, and what to check by hand
core/                         pure, browser-free logic — the part `pnpm test` covers
hooks/                        the Tool's React state, one hook per concern
read-data-url.ts              the File → data: URL helper shared by the two uploads
```

The threshold for sharing code is ownership, not the number of consumers — see
the toolbox `AGENTS.md`; nothing here becomes a `packages/*` entry until a
second consumer exists.

## How a run works

The page renders the ToolPage shell with the Tool's own title and description,
and a live composition canvas. The state lives in five single-responsibility
hooks — composition, export, icons, fonts, fit — and the composition itself is
one component rendered by both the preview and the off-screen export, so "the
preview and the export are the same composition" holds by construction. The
rendering engine is SnapDOM (`@zumer/snapdom`); the three engine experiments
(blob: backgrounds, data fonts under the CSP, backdrop-filter capture) are
recorded at the bottom of this file.

## What CI covers, and what is still yours

CI runs `fmt:check`, `check:readme`, `lint`, `typecheck`, `test`, `build` and
`pnpm e2e`. The cover generator's behaviour gate (`e2e/cover-generator.spec.ts`)
asserts the full compose-and-download flow with zero off-origin requests and
zero console noise; the pure modules in `core/` are covered by `pnpm test`;
everything browser-shaped is the checklist below.

The touch specs (`#172`/`#175`) assert that a slider follows a finger drag
without scrolling the page, and that a touch on the track — not the thumb —
still scrolls it. Both are driven through Chromium's touch input channel, not a
real device, so the mobile touch drag is still a hand check below, not a machine
one.

The instruments already cover this page: `ui-fingerprint` and `touch-targets`
gained the `/tools/cover-generator` route in `PAGES`. A new fingerprint baseline
is captured with `pnpm --filter @toolbox/web fingerprint capture` when the page
changes, and `touch-targets` measures the page's hit areas at four widths in
both schemes.

## Manual QA checklist

- [ ] The route renders the ToolPage shell with the Tool's own heading and
      description, and a 16:9 canvas frame with the ratio badge.
- [ ] The homepage shows the Tool as the second entry, in the grid (two columns
      from `sm` up; one cell is one Tool).
- [ ] The page makes no outbound request and prints nothing to the console (the
      gate's converter spec stays green).
- [ ] `touch-targets` measures 返回首页 and the header's colour-scheme switch at
      ≥44px at four widths in both schemes.

### Compose and export (#52, the composition tracer)

- [ ] Editing either text, the weight slider or the ratio updates the preview
      immediately.
- [ ] The badge shows the current ratio and its pixel size (e.g.
      `16:9 · 1280×720`).
- [ ] 「下载 16:9」 produces a PNG at the chosen ratio's pixel size (e.g.
      1280×720), named by the rule (`16-9-示例文本.png`), and it opens in an
      image viewer.
- [ ] The preview and the export show the same composition (the export captures
      the same DOM at full size, off screen).
- [ ] The preview scales down without horizontal overflow at 360 / 390 / 768
      / 1024.
- [ ] The flow leaves the page reachable by keyboard: the text inputs and the
      ratio control are focusable, and the download button is a real button.

### Editor layout (#53)

- [ ] Wide screens show the configuration column beside the canvas, one section
      at a time.
- [ ] On a 390px screen the canvas column pins to the top, so the preview stays
      in view while the configuration column scrolls beneath it — one component
      tree with the order swapped, not a second layout.
- [ ] The section tabs pin 1rem below the top of the viewport at every width, so
      a long panel can be scrolled without losing the row.
- [ ] The three sections are a tab row with the same behaviour at every width,
      and only the picked one is in the DOM.
- [ ] The download button, 返回首页, the section tabs and the header's
      colour-scheme switch all keep ≥44px hit areas.
- [ ] Tab and Enter reach the text inputs, the section tabs, the ratio control
      and the download button.

### Icons (#54)

- [ ] 搜索图标 (e.g. `image`) surfaces lucide icons; picking one renders it in
      the preview and in the exported PNG, in the text colour (monochrome, no
      "original colour" switch).
- [ ] 上传图标 renders with its own colours in both preview and export.
- [ ] 显示图标 and 图标背景 switches change the composition and the export.
- [ ] The lucide chunk (~0.6 MB) loads from this origin; DevTools shows no
      outbound request and no console warnings on this page.

### Background (#56)

- [ ] 拖拽或点击上传背景图：出现在预览与导出 PNG 里（`blob:`
      捕获已由实验 #55 验证）。
- [ ] 清除（有背景图时才出现的按钮，#73）移除背景图，并把模糊与灰度两个强度一起归零；按钮随后消失。
- [ ] 背景不透明度 0–100%（样式节）只作用于背景层，并随导出生效。
- [ ] 背景模糊 / 背景灰度（样式节，0–100）：拖动即更新预览与导出；文字与图标保持清晰，只有背景被糊/去色。
- [ ] 无背景图或「背景透明」打开时，模糊/灰度两个 slider 处于禁用态。
- [ ] 超过 10 MB 的背景图被拒，给出「这个背景图有 N MB，上限是 10
      MB。」（copy 有单测）。

### Fonts (#58)

- [ ] 上传字体 renders in preview and export (per experiment #57).
- [ ] A font over 20 MB is refused with its size named; an unreadable font
      shows 「这个字体文件无法载入。」.
- [ ] 获取系统字体: where Local Font Access exists, picking a family applies it;
      elsewhere it shows 「此浏览器不支持读取系统字体。」 — a hint, not a dead
      control.
- [ ] 系统字体列表是一个可搜索的下拉（#78）：默认折叠，输入关键字按子串、大小写不敏感过滤（`ya`
      命中 `Yatra`），无匹配时显示「没有匹配的字体」，选中即收起并应用。
- [ ] 下拉在点「获取系统字体」之前是禁用态（占位文案「先获取系统字体」）；上传字体不写进下拉的值，两条路径互不干扰。
- [ ] The typography promise in the README and `rules.md` matches behaviour: the
      exported glyphs depend on the machine that drew them.

### Styles (#59)

- [ ] 字体大小 / 图标大小 / 图标圆角 / 间距 sliders change the preview and the
      export identically; 等比缩放 links them (pure `proportionalSizes`,
      unit-tested).
- [ ] On a touch screen, dragging any slider thumb moves the value and does not
      scroll the page; vertical scrolling still works outside the slider itself
      (real device, not just the CI spec).
- [ ] 颜色同步 plus 文字 / 图标 / 背景 colours: with sync on the library icon
      follows the text colour; a colour the visitor picks lands in the exported
      pixels.
- [ ] 阴影 scope (全部 / 文字 / 图标 / 无) and colour render in both preview and
      export.

### Export finish (#60)

- [ ] 文件名 is pre-filled by the rule and editable, sanitized for the
      filesystem; 背景透明 exports alpha for PNG (and only PNG — the option says
      so).
- [ ] The largest base ratio (21:9 → 2560×1080) matches the pixel cap constant
      (unit-tested); the cap pins the ratio table only, not a scaled export.

### Export scale (#75, #76)

- [ ] 导出缩放 sits in the export section, below the ratio control and above the
      download button: 1x / 2x / 3x / 4x, 1x by default.
- [ ] The exported PNG's pixel size is the ratio base multiplied by the scale,
      for every ratio (16:9 @2x → 2560×1440), and it opens in an image viewer.
- [ ] The preview is unchanged by the scale — it affects export resolution only.
- [ ] Above 1x the default filename gains `@Nx` (`16-9-示例文本@2x.png`) and the
      button reads 「下载 16:9 @2x」; at 1x both are exactly as before.
- [ ] No pixel ceiling is added at the top scale: SnapDOM's own clamp is the
      guard (the decision in #75).

The design decisions live in `rules.md`. The spec is issue #50 (tickets
#51–#61); the slices after it have their own issues: #63 (hooks and the
composition canvas), #66–#71 (background blur and grayscale), #73 (clear the
background), #75 (export scale), #78 (searchable system-font picker).

**引擎实验 #55（2026-09-22，通过，随后被 #61 门禁修正）**：`blob:` 背景图与
`blob:`
上传图标都能被 SnapDOM 捕获。方法：无头 Chrome（chromium-1243）里用 canvas 生成绿色 320×180 背景图与红色 64×64 图标（都是
`blob:` URL），SnapDOM 320×180 PNG 导出后读像素：中心 `[0,255,0,255]`、图标位
`[255,0,0,255]`、`warnings: []`。

**✅ 修正已落地（#61，2026-09-22）**：上面的实验跑在**无 CSP 的 about:blank**
上；真实站点的 CSP（`connect-src 'self'`）会拦 SnapDOM 对 `blob:` 的
`fetch()`。因此上传（背景图 + 图标）改为 `FileReader.readAsDataURL` 存 `data:`
URL（`img-src 'self' blob: data:` 放行、无需 fetch），导出选项加
`reconcile: true`
消除 SnapDOM 的文字重排警告。e2e 门禁对全流程（含上传与导出）断言零 outbound + 零 console 噪音。

**引擎实验 #57（2026-09-22，通过）**：`FontFace(ArrayBuffer)`
注册的字体在 SnapDOM 的 SVG-as-image 序列化下正常光栅化。方法：无头 Chrome 对着
`next start` 的**生产构建**（CSP `font-src 'self'` 生效），字节来自同源
`fetch()`
的页内字体，注册后画「字形甲乙」再导出 PNG：采样最暗像素 17（字形已绘制）、`warnings: []`、零 console 噪音（CSP 没拦）。结论：字体上传走
`File.arrayBuffer() → new FontFace → document.fonts.add` 即可，SnapDOM 的
`embedFonts` 会把它内联进文件。两条引擎实验（#55、#57）均已闭合。

**引擎实验 #69（2026-09-26，通过）**：`backdropFilter` 的 `blur()` 与
`grayscale()`
都能被 SnapDOM（v3.1.0）忠实捕获进导出 PNG。方法：无头 Chrome（Playwright 钉的 chromium-1243）里
`blob:` URL 载入 `dist/snapdom.mjs`，画「红/蓝硬边界 +
`backdropFilter: blur(30px)`」与「纯红 +
`backdropFilter: grayscale(100%)`」两个用例，导出 PNG 读像素：边界处
`[129,0,126]`（红蓝混，证明 blur 真糊了）、纯红变
`[54,54,54]`（中性灰，证明 grayscale 真去色了）、`warnings: []`。结论：`backdrop-filter`
在简单 blur/grayscale 下不触发 `backdrop-filter-failed`
降级，覆盖层方案（背景在文字/图标之后被糊/去色）成立。
