# Brief for Codex — round 5 (research-frontier processes)

Project `E:\Claude\semi-process-lab` (FabPath, live on GitHub Pages). The user asked (in Chinese) to add **very advanced processes that are not yet in volume production (e.g. metalenses)**, sourced from Science/Nature-family papers, built by Claude (animation) + Codex (code) + Antigravity (text).

Claude has added a 14th category `frontier` ("前沿研究工艺（未量产） / Research Frontier") with **13 processes** to `data/catalog.js`. Each has `frontier: true`, `status: {zh, en}` (maturity) and `refs: [{au, title, journal, year, doi}]` (verified citations). New material ids: `tio2, glass, mos2, graphene, bi, cnt, linbo3, sic, ps, pmma`. Claude is writing the animations right now (`js/anim/*`, don't edit) and Antigravity the texts (`data/text.*.js` will gain the 13 entries + `cat.frontier`). Until they land, `tests/anim.smoke.js` may print MISSING for these ids — expected; re-run at the end, Claude will finish shortly.

## What the animations do (so the engine models the same thing)

| id | view | what it does in a chain | sensible rules (your judgement, keep them physically right) |
|---|---|---|---|
| `metalens_ald` | xsec module | e-beam resist template → low-T ALD TiO₂ (~90 °C) fills holes → etch-back → strip → free-standing TiO₂ nanopillars on the surface | needs a flat wafer; **info** if the substrate is Si (Si absorbs visible light → visible metalenses use fused silica/glass; Si is fine for near-IR); resist/organics rules as usual |
| `metalens_nil` | xsec module | imprint high-index hybrid resin (TiO₂-particle-loaded) with a master stamp, UV cure, demold, thin ALD TiO₂ shell | same substrate info; the cured hybrid resin is organic → warning for later steps > ~200 °C and for O₂ ash |
| `dsa` | xsec module | neutral brush + chemical guide (sparse litho) → spin PS-b-PMMA → anneal ~250 °C → lamellae → selective PMMA removal → PS lines = etch mask at ½ pitch | the remaining PS acts like resist: next must be an etch then `resist_strip`; hot steps with PS present → error (like resist) |
| `area_selective` | xsec | SAM inhibitor on exposed **metal** (Cu), ALD Al₂O₃ grows only on dielectric (dielectric-on-dielectric, for fully self-aligned vias), inhibitor removed | needs a surface with both metal and dielectric exposed (e.g. after damascene / CMP) — else warning "no selectivity to exploit; equivalent to a blanket ALD" |
| `cfet` | xsec module | builds a stacked nanosheet transistor: bottom pFET sheets, middle dielectric isolation, top nFET sheets, wrap-around high-k/metal gate (complete FEOL transistor incl. metal gate) | like `gaa_nanosheet`+`hkmg_rmg` combined: needs wafer, must be before metallization (high thermal budget), satisfies gate/metal-gate prerequisites for contacts; isolation after it = error |
| `tmd_growth` | xsec | grows a monolayer MoS₂ on top (hypotaxy / MOCVD, 400–1000 °C; the 400 °C route is BEOL-compatible) | channel must sit on a dielectric (warning if directly on Si/metal); warning if after Cu and the growth is the high-T route (model ~400 °C OK) |
| `semimetal_contact` | xsec module | litho + e-beam Bi (~20 nm) + Au cap + lift-off on the MoS₂ channel | **error** if no 2D channel (`tmd_growth`) before; Bi melts at 271 °C → **error** for any later step whose temperature exceeds ~250 °C |
| `cnt_cmos` | xsec module | back-gate dielectric assumed; CNT network from solution (incubation), RINSE removal of aggregates, contacts, MIXED oxide doping for n/p | low-T (≤ ~325 °C, BEOL-compatible / monolithic 3D); needs dielectric under; standard resist rules |
| `remote_epitaxy` | xsec module | monolayer graphene on a GaAs seed wafer, GaAs epi through graphene, Ni stressor, peel the membrane and transfer it onto the current wafer (shown as a membrane bonded on top) | host surface must be flat (no device topography — like `soi_before_device`) |
| `epigraphene` | xsec | SiC wafer heated ~1600 °C in Ar: Si sublimes, a carbon buffer layer becomes semiconducting epigraphene (0.6 eV gap) | needs a SiC substrate → **error** unless it is the first step of the chain (the animation replaces the substrate with SiC); 1600 °C rules out any prior films |
| `tfln_photonics` | xsec module | bond a thin LiNbO₃ film (LNOI, Smart-Cut-like) on SiO₂, mask, Ar⁺ ion milling of rib waveguides, clad SiO₂, Au electrodes | needs an oxide surface to bond onto (warning otherwise); warning for later steps > ~800 °C (Li out-diffusion) |
| `stm_hdl` | scene | STM tip removes H atoms from H:Si(100) in UHV, PH₃ dosing, incorporation anneal ~350 °C, low-T Si encapsulation | needs bare Si (error if any metal is present; warning if no `hf_dip`/clean before); later steps > ~500 °C smear atomic dopant placement → warning |
| `tpl_3d` | scene | two-photon / light-sheet printing of 3D polymer micro-optics | organic print → warning for later hot steps; info that it is normally the last fabrication step (printed on finished chips / fiber facets) |

Representative temperatures: add the new ids to your thermal table (metalens_ald 90, metalens_nil 120, dsa 250, area_selective 250, cfet 1000, tmd_growth 400 (or a `params`-free choice; explain in the message that high-quality MOCVD needs ~700–1000 °C), semimetal_contact 80, cnt_cmos 300, remote_epitaxy 650, epigraphene 1600, tfln_photonics 300, stm_hdl 350, tpl_3d 25).

## Tasks

1. **Engine** (`js/engine.js`): state + bilingual rules above (zh + en message and hint, like existing rules; physically correct, US spelling). Make sure existing presets stay unchanged and green.
2. **Presets**: add 2–3 research presets, clearly labelled as research flows, error-free in both languages (info allowed): e.g. "2D MoS₂ 晶体管 + 半金属接触（研究） / 2D MoS₂ transistor with semimetal contacts (research)", "晶圆级可见光超透镜（研究） / wafer-scale visible metalens (research)" and one 3D/BEOL one (e.g. CNT CMOS or 2D layer monolithically on top of a finished Si CMOS + Cu wafer at low temperature). Add tests asserting they validate.
3. **UI** (`js/app.js`, `index.html`, `css/style.css`, `js/ui-strings.js`):
   - Library items and diagram blocks of frontier processes get a small "前沿 / Frontier" badge; library has a quick filter toggle "只看前沿研究 / Frontier only".
   - Detail panel for a frontier process: a status chip (`status`) and a "参考文献 / References" list (authors, title, journal, year) with DOI links `https://doi.org/<doi>` (`target=_blank rel=noopener`). Also show refs if any non-frontier entry ever gets `refs`.
   - The category intro `FabText.<lang>.cat.frontier` as with other categories.
   - About dialog: one line that frontier entries summarize published research, are not yet mass-produced and the numbers are as reported by the cited papers.
   - Materials legend already comes from the animation layer; nothing to do.
4. Tests: `tests/engine.test.js` covers each new rule (positive + negative) and the new presets; both test files green at the end (re-run `tests/anim.smoke.js` after Claude's animations land — if they haven't, say so). Headless Chrome from `file://`: frontier filter, badges, references links, new presets play, zero console errors, both languages.
5. Append "## Round 5 summary" to `docs/REVIEW-codex.md`.

Only edit: `js/engine.js`, `js/app.js`, `js/ui-strings.js`, `index.html`, `css/style.css`, `tests/engine.test.js`, `docs/REVIEW-codex.md`. Node: `C:\Users\sefaf\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe`. Final reply: brief summary + test results.
