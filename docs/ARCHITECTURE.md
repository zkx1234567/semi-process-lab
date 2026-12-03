# FabPath 架构与协作契约 / Architecture & Collaboration Contract

纯静态网页，无构建步骤，双击 `index.html` 即可（file:// 下也能用 → 所有数据用 `<script>` 挂到 `window`，不用 fetch）。
Pure static site, no build. Must work from `file://`, so all data is loaded with `<script>` tags as globals (no fetch/JSON).

## 分工 / Ownership

| 部分 | 文件 | 负责 |
|---|---|---|
| 工艺目录（ID 契约） | `data/catalog.js` → `window.FabCatalog` | Claude |
| 工艺动画 + 截面模拟器 | `js/anim/*.js` → `window.FabAnim` | Claude |
| 工艺链规则引擎 | `js/engine.js` → `window.FabEngine` | Codex |
| 界面 | `index.html`, `css/style.css`, `js/app.js`, `js/ui-strings.js` | Codex |
| 测试 | `tests/*.test.js`（node） | Codex |
| 工艺文字（中/英） | `data/text.zh.js`, `data/text.en.js` → `window.FabText.zh / .en` | Antigravity |
| README 中/英 | `README.md`, `README.en.md` | Antigravity 起草，Claude 定稿 |

不要修改别人负责的文件；发现问题写进 `docs/REVIEW-*.md`。
Do not edit files owned by someone else; write findings into `docs/REVIEW-<who>.md`.

Script load order in `index.html`:
`data/catalog.js`, `data/text.zh.js`, `data/text.en.js`, `js/ui-strings.js`, `js/engine.js`, `js/anim/sim.js`, `js/anim/render.js`, `js/anim/processes.js`, `js/anim/scenes.js`, `js/anim/player.js`, `js/app.js`.

## 步骤对象 / Step object

```js
{ id: 'sputtering', params: { material: 'tan' } }   // params optional; defaults = first option in catalog
{ id: 'euv', params: { mask: 'lines' } }              // mask ∈ 'wide' | 'lines' | 'holes' | 'trench'
{ id: 'ion_implant', params: { dopant: 'n' } }        // dopant ∈ 'n' | 'p'
```

## FabEngine (Codex)

```js
FabEngine.validate(steps, lang) -> {
  ok: boolean,                      // no 'error' issues
  issues: [{ index, severity: 'error'|'warning'|'info', code, message, hint }],
  states: [ /* abstract wafer state after each step, for debugging/UI */ ]
}
FabEngine.PRESETS -> [{ id, name:{zh,en}, desc:{zh,en}, steps:[Step] }]
FabEngine.defaultParams(id) -> params
```
`message` explains *what is wrong and why physically*; `hint` says *what to add/move*. Both in the requested language.

## FabAnim (Claude)

```js
FabAnim.setLang('zh'|'en')
const p = FabAnim.createPlayer(canvas, processId, { params })   // looping demo of one process
p.play(); p.pause(); p.restart(); p.setSpeed(1); p.destroy();
p.onCaption = (text) => {}        // optional: current sub-step caption

const c = FabAnim.createChainPlayer(canvas, steps)              // animates the whole chain on one cross-section
c.play(); c.pause(); c.restart(); c.destroy(); c.gotoStep(i)
c.onStep = (i) => {}              // called when step i starts

FabAnim.simulateChain(steps) -> snapshots[]   // one snapshot per step (opaque)
FabAnim.drawSnapshot(canvas, snapshot)        // static thumbnail of a snapshot
FabAnim.drawLegend(container)                 // material colour legend (DOM)
```
Canvases are sized by CSS; players handle devicePixelRatio and resize themselves.

## FabText (Antigravity)

```js
window.FabText = window.FabText || {};
window.FabText.zh = {
  proc: {
    cz_growth: {
      summary: '一句话概括',
      principle: '原理（3-5 句）',
      steps: ['关键步骤1', '...'],     // 3-6 items
      pros: ['优点', ...],             // 3-5 items
      cons: ['缺点', ...],             // 3-5 items
      history: '历史：谁、何时、为什么重要',
      applications: '典型应用',
      params: '典型参数（温度/压力/厚度/分辨率等）',
      tip: '学习提示 / 常见误区'
    }, ...
  },
  cat: { wafer: '分类简介', ... }
};
```
