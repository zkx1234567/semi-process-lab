# Brief for Codex — round 4 (process-chain block diagram with drag-and-drop)

Project `E:\Claude\semi-process-lab` (FabPath). The user asked (in Chinese): "排序做成框图，可以拖放工艺模块到链条上" — turn the chain ordering into a **block diagram (flow chart)**, and let students **drag process modules from the library onto the chain**.

Today the chain is a compact vertical list (`#chain-steps`, `js/app.js` ~L310–350) in the right-hand panel; rows can be reordered by HTML5 drag, and library items are added with the "+ 加入工艺链" button only.

## What to build

1. **Flow board (框图).** Replace the vertical list with a full-width "工艺流程框图 / Process flow diagram" board placed directly under the page header, above the three-column area (library | detail | right panel). The right panel keeps the chain tools (preset select, clear, import/export/share), diagnostics and the chain cross-section.
   - Each step is a **block**: step number, category colour bar (use the catalog category colours already used for the dots), process name, year, compact parameter `<select>` when the process has params, and a ✕ remove button. Selected block is highlighted.
   - Blocks are connected by **arrows** and flow left→right, wrapping to the next row (snake/boustrophedon or simple wrap with a return connector — your call, but the reading order must be unambiguous). Visually group consecutive steps by category is NOT required.
   - **Diagnostics on the diagram:** blocks with an error get a red outline + "✖" badge, warnings amber + "!", info blue; hovering/focusing a badge shows the message (title/tooltip). Clicking a diagnostic in the list scrolls the board to and highlights the block (keep the existing `gotoStep` jump of the cross-section).
   - The board has a sensible max height (~45vh) with internal scroll for long presets (80-step `cu-130nm` must stay usable), plus a step count. Empty state: a dashed drop zone "把左侧工艺拖到这里 / Drag processes here".
   - Clicking a block selects it: shows that process in the detail panel and jumps the chain cross-section to that step (`chainPlayer.gotoStep(i)`).
2. **Drag-and-drop.**
   - **Library → board:** every library item is draggable; dropping it on the board inserts it at the drop position (between blocks, shown by an insertion caret / gap), or at the end when dropped on empty space. Defaults for params as today.
   - **Reorder:** blocks can be dragged to a new position on the board.
   - **Remove by dragging** a block back onto the library panel (optional, nice to have).
   - Implement with **Pointer Events** (mouse + touch + pen) rather than HTML5 DnD so it also works on tablets; use a small movement threshold so clicks still select; show a floating ghost of the block/item while dragging; auto-scroll the board (and window) near edges while dragging; Esc cancels.
   - Keyboard accessibility must remain: library "+ 加入工艺链" button stays; blocks get ← → (move earlier/later) buttons or Alt+←/→ shortcuts, Delete removes, and `aria` labels/live-region announcements for moves (bilingual via `js/ui-strings.js`).
3. Re-validate and refresh thumbnails/cross-section after every change exactly as the current list does (reuse the existing state/update functions; don't duplicate engine logic). Undo is not required.
4. Responsive: at ≤ 820 px the board stacks above everything at full width; at 390 px blocks may become a single column with downward arrows. No horizontal page overflow at 1280 / 820 / 390 / 320 px.
5. Bilingual strings for all new UI in `js/ui-strings.js`; update the About dialog's "how to use" text to mention dragging.
6. Tests: keep `tests/engine.test.js` and `tests/anim.smoke.js` green. In headless Chrome from `file://` verify: drag a library item onto an empty board, insert between two blocks, reorder a block, remove a block, keyboard move, diagnostics badges on the `broken-*` presets, the 80-step preset scrolls, zero console errors; both languages. Describe what you tested.
7. Append "## Round 4 summary" to `docs/REVIEW-codex.md`.

Only edit: `js/app.js`, `js/ui-strings.js`, `index.html`, `css/style.css`, `tests/engine.test.js` (if needed), `docs/REVIEW-codex.md`. Do not touch `js/anim/*`, `data/*`, `js/engine.js` (unless a real bug), READMEs. Node: `C:\Users\sefaf\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe`. Final reply: brief summary + test results.
