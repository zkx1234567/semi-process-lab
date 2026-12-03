# Brief for Codex — FabPath engine + UI

You are one of three collaborators building **FabPath / 芯路**, a bilingual (中文 / English) teaching web app on semiconductor process technology, from 1947 to today. Working directory: `E:\Claude\semi-process-lab`.

READ FIRST: `docs/ARCHITECTURE.md` (the contract) and `data/catalog.js` (the 90 process ids — do not rename/add ids; if you think an id is missing, note it in `docs/REVIEW-codex.md`).

Claude is writing the animations (`js/anim/*`, not there yet — your code must work when `window.FabAnim` is missing: show a placeholder). Antigravity is writing the per-process text (`data/text.zh.js`, `data/text.en.js`, maybe not there yet — fall back gracefully, e.g. "文字撰写中 / text pending").

## You own (create these files only)
- `js/engine.js` — `window.FabEngine` (also `module.exports` for node tests)
- `js/ui-strings.js` — all UI chrome strings in zh + en
- `index.html`, `css/style.css`, `js/app.js`
- `tests/engine.test.js` — run with `C:\Users\sefaf\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe tests/engine.test.js` (no npm deps, use `node:assert`)
- `docs/REVIEW-codex.md` — notes, open questions

## 1. Rule engine (most important — this is the teaching value)

Simulate an *abstract wafer state* step by step and emit issues `{index, severity, code, message, hint}` in zh or en. Messages must explain the **physics/chemistry reason** (e.g. "铝在 >450 °C 会与硅互溶形成尖刺穿透浅结，660 °C 熔化；因此金属化之后不能再进行高温炉管工艺"), hints must say concretely what to add/move/remove. Keep going after an error (best-effort state) so later issues still show.

Suggested state: substrate stage (none / ingot / wafer / historic-device), surface condition (clean, native oxide, organic/particle contaminated, metal contaminated), film stack (top-down list of {material, patterned}), resist {coated, primed, softBaked, exposed (tool), pebDone, developed, hardBaked}, hard-mask present, unactivated dopants / implant damage, metals present & thermal budget ceiling, silicide type, gate/spacer/ILD/CMP flags for modules, backend flags (thinned, probed, diced, attached, bonded, molded, tested).

Rules to implement at minimum (add more where physically justified; severity in brackets):
1. Substrate: wafer-level steps need a wafer → `cz_growth`/`fz_growth` then `wafer_prep` [error]. `wafer_prep` needs an ingot [error]. `soi_smartcut` needs a wafer and must come before device steps [error].
2. Historic device processes (`point_contact`, `grown_junction`, `alloy_junction`, `mesa`, `planar_process`) produce a finished discrete device; afterwards only packaging/test make sense [error for front-end steps]. `grown_junction` needs a melt/crystal pull, i.e. must come right after start or a crystal step (explain). `mesa`/`planar_process` need a wafer.
3. Lithography order: `hmds_prime` → `spin_coat` → `soft_bake` → exposure (`contact_aligner`, `projection_1x`, `g_line_stepper`, `i_line_stepper`, `krf_scanner`, `arf_dry`, `arf_immersion`, `euv`, `high_na_euv`, `ebeam_litho`) → `peb` → `develop` → `hard_bake` → etch / implant → `resist_strip`.
   - exposure without resist [error]; without soft bake [warning]; double exposure before develop [warning];
   - KrF / ArF / ArF-i / EUV / high-NA use chemically amplified resists: missing PEB before develop [error];
   - develop without exposure [error]; HMDS after coating [warning]; coating on top of existing resist [warning];
   - `nanoimprint` needs coated resist and directly gives a patterned resist (develop after it [warning: nothing to develop; residual layer is removed by a brief O₂ descum etch]);
   - `sadp` needs a developed resist (mandrel) [error];
   - `resist_strip` with no resist [error]; chain ends with resist still on wafer [warning].
4. Any step >~200 °C while resist is on the wafer (oxidation, diffusion, anneals, LPCVD, epitaxy, APCVD, PECVD, HDP, MOCVD, MBE, reflow, high-temp modules) [error: resist carbonises/outgasses, contaminates furnace].
5. Thermal budget after metallization: once Al is present no step > ~450 °C [error: Al spiking, melts at 660 °C]; once Cu present ≤ ~400 °C [error]; after NiSi salicide ≤ ~550 °C [warning, NiSi → NiSi₂ phase change]; front-end furnace steps after any metal = also furnace contamination [error].
6. Wet chemistry vs metals: `rca_clean` / `piranha_clean` with Al or Cu exposed [error: dissolves metal]; HF/BOE `wet_etch` with exposed Al [warning].
7. Pre-furnace cleaning: thermal oxidation / diffusion / epitaxy / LPCVD gate stacks after a contaminating step (wafer_prep, resist strip, CMP, etch, implant) with no `rca_clean`/`piranha_clean`/`megasonic_clean` in between [warning]. `si_epitaxy` needs `hf_dip` after the last clean/oxide exposure, otherwise native oxide breaks crystal alignment [warning]. `hf_dip` then a long wait/other step before epi — ignore.
8. Doping: ion implant / plasma doping leaves unactivated dopants & lattice damage; need anneal (`furnace_anneal`, `rta`, `laser_anneal`, or a subsequent high-T step) before metallization / end of chain [warning]. `thermal_diffusion` without an oxide mask pattern → blanket diffusion [warning]. Implant/diffusion through undeveloped resist [error].
9. Etch: an etch step with no pattern (no developed resist and no patterned hard mask) is a blanket etch [warning]; nothing left to etch [error]. `koh_etch` needs exposed Si and a nitride/oxide hard mask — KOH dissolves photoresist [error if only resist]. `barrel_plasma` is isotropic, warn if used for fine patterns after a DUV/EUV exposure (info).
10. Planarization: `cmp` with nothing deposited since last CMP [warning]; `bpsg_reflow` requires BPSG (`apcvd` with material bpsg) [error] and no metal [error]; `sog_etchback` requires `spin_on_glass` [error].
11. Copper: `sputtering` cuseed (or `electroplating`) without a prior TaN/Ta barrier (`sputtering` tan or `ald` tan) [error: Cu diffuses into Si/SiO₂, deep-level traps]; `electroplating` without Cu seed [error]; Cu plated but no `cmp` afterwards [warning: overburden shorts all lines]; Cu patterned by RIE/plasma etch [error: Cu halides non-volatile → use damascene].
12. `cvd_tungsten` without Ti/TiN glue/barrier [error: WF₆ attacks Si, W peels off oxide].
13. `salicide` needs exposed Si/poly; without a spacer → [warning: bridging gate–S/D]. Sets thermal ceiling.
14. Modules: `ldd_spacer` needs a gate (`poly_gate`) [error]; `strained_sige` needs gate+spacer; `hkmg_rmg` needs a dummy poly gate + ILD deposition + CMP to open the poly [error]; `finfet` before gate [error if after gate]; `gaa_nanosheet` needs wafer, gate formation must follow; `locos`/`sti` must precede gate [error]; `damascene` needs a dielectric on top and must come after contacts/front-end (warn if no transistor/doping at all); `backside_power` needs front-side interconnect done [error].
15. Packaging order: `wafer_probe` after metallization (warn if no metal: nothing to probe); `backgrinding` before dicing [error if after]; dicing (`blade_dicing`/`stealth_dicing`) after which no wafer-level step [error]; `die_attach` needs dicing; `wire_bonding` needs die_attach and Al/Au/Cu pads (any metal) [error]; `flip_chip` needs dicing + metal; `molding` needs bonding (wire or flip-chip); `final_test` after molding [warning otherwise]; `tsv` before dicing; `hybrid_bonding` needs a fresh CMP surface [warning] and before dicing [error].
16. Missing final passivation (no PECVD Si₃N₄/SiO₂ after last metal) before packaging [warning: moisture/scratches corrode Al].
17. Consecutive duplicate identical steps [info]. Chain empty → info.
18. Era/consistency info (non-blocking): e.g. mixing a 1960s contact aligner with GAA nanosheets → info "anachronism, physically fine but resolution ~ 2-5 µm cannot pattern 20 nm features".

Also: `FabEngine.PRESETS` — at least 8 full, *valid* chains (0 errors; warnings ok only if explained in desc) with zh/en name+desc:
- 1959 平面工艺双极晶体管 (planar bipolar from steps, not the macro)
- 1971 PMOS/NMOS 硅栅工艺 (LOCOS, poly gate, Al)
- 1985 1.2 µm CMOS (LOCOS, LDD spacer, BPSG reflow, Al)
- 1995 0.35 µm CMOS (STI-less ok, W plug via `cvd_tungsten`, CMP, Al)
- 2001 130 nm Cu damascene (STI, salicide Co, Cu dual damascene built from steps: PECVD low-k → litho → RIE → sputter TaN → sputter Cu seed → ECP → CMP)
- 2011 22 nm FinFET + HKMG (finfet, poly dummy gate, spacer, strained SiGe, ILD, CMP, hkmg_rmg, damascene)
- 2025 2 nm GAA + backside power
- MEMS 微镜/压力传感器 (KOH, DRIE)
- plus 2-3 deliberately **broken** teaching presets (name prefixed "错误示范 / Broken:") e.g. Cu without barrier, implant without anneal, oxidation with resist on.
Write tests asserting every non-broken preset has 0 errors and each broken preset triggers its intended code; plus targeted tests for each rule.

## 2. UI (`index.html`, `css/style.css`, `js/app.js`, `js/ui-strings.js`)

Single page, language toggle zh/en (default zh; `?lang=en` or `#lang=en` selects English; remember in localStorage). Clean, modern, dark "cleanroom/lithography yellow-light" accent theme OK, responsive ≥ 1280 px primarily but usable on tablet.
- **Library panel**: processes grouped by category (colors from catalog), search box (matches zh+en names), sort toggle "按类别 / 按年代（时间线）". Each item shows name + year.
- **Detail panel**: big `<canvas>` with `FabAnim.createPlayer(canvas, id, {params})` (play/pause/restart/speed), caption line fed by `player.onCaption`, param selector (material / dopant / mask) that recreates the player, then FabText sections: summary, principle, key steps, **优点 / 缺点 two-column cards**, history, applications, typical params, tip. Button "＋ 加入工艺链 / Add to chain".
- **Chain builder**: horizontal (or vertical) list of step cards: index, name, param select, ↑ ↓ ✕, drag-and-drop reorder, insert-after. Live validation on every change: cards with errors red, warnings amber, info blue; issue list below with message + hint; clicking an issue scrolls/highlights the step. Badge: "✔ 工艺链可行 / ✖ N 个错误". Presets dropdown, clear, export/import JSON, shareable URL hash (`#chain=` base64url of compact JSON).
- **Chain cross-section**: canvas with `FabAnim.createChainPlayer(canvas, steps)` + step thumbnails via `FabAnim.simulateChain` / `drawSnapshot` if available; play whole chain, highlight current step via `onStep`.
- Material legend via `FabAnim.drawLegend(container)` if available.
- Footer: project credits ("Animations: Claude · Code: Codex · Text: Antigravity"), MIT license.
No external CDNs/fonts (offline). Vanilla JS, no frameworks.

## Process
- Work only on your files. Keep code readable; comments in English.
- Run the tests until green. Open `index.html` mentally/with node smoke checks (you may write `tests/smoke.test.js` that loads catalog+engine in node).
- At the end write `docs/REVIEW-codex.md`: what you built, rule list, anything in catalog you would change, and anything you want Claude/Antigravity to check.
- Final reply: short summary of files and test results.
