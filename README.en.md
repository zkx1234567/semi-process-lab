# FabPath — Semiconductor Process Lab

[简体中文](README.md) · **Live demo: <https://zkx1234567.github.io/semi-process-lab/?lang=en>**

**FabPath** (`FabPath 芯路`) is a pure-static, offline-ready interactive teaching lab covering semiconductor manufacturing processes from the 1947 point-contact transistor to modern GAA nanosheets, backside power delivery, and High-NA EUV. Every process pairs an animation with structured study notes, and an interactive process-chain builder checks custom flows live against physical constraints so students can learn how materials, thermal budgets, and step order fit together.

![screenshot](docs/screenshot.png)

## Features

- **101 processes across 14 categories**: substrate, historic devices, cleaning, oxidation, doping, annealing, deposition, lithography, etching, planarization, metallization, device modules, packaging & test, and **13 research-frontier processes not yet in volume production** (metalenses, CFET, 2D semiconductors, carbon-nanotube CMOS and more, each citing the original Science / Nature-family papers). Each entry includes an animation plus structured text: summary, principle, key steps, pros, cons, history, applications, typical parameters, and a learning tip.
- **Dual animation engines**:
  - **Cellular cross-section simulator**: powers most wafer processes, modeling deposition with step coverage, isotropic and anisotropic etching, Deal–Grove-like thermal oxidation with bird's beak, ion implantation range, diffusion, CMP, and lithography exposure/development.
  - **18 stand-alone vector scenes**: dedicated scenes for crystal growth, wafer preparation, historic discrete devices, back-end packaging & test, STM atomic-scale lithography and two-photon 3D printing.
- **Interactive process-chain builder & rule engine**: assemble processes into a custom pipeline, reorder steps by drag-and-drop, and configure parameters (material, dopant, mask pattern). A live rule engine reports errors, warnings, and info diagnostics with the underlying physical reason and a concrete fix. The entire pipeline animates on a single cumulative wafer cross-section with per-step thumbnails.
- **14 built-in teaching presets**: 8 historical flows (1959 planar bipolar, 1971 silicon-gate MOS, 1985 1.2 µm CMOS, 1995 0.35 µm CMOS, 2001 130 nm Cu dual damascene, 2011 22 nm FinFET + HKMG, 2025 2 nm GAA + backside power, MEMS), 3 deliberately broken troubleshooting presets, and 3 research flows (2D MoS₂ transistor with Bi semimetal contacts, wafer-scale visible metalens, monolithic CNT CMOS stacked on Cu interconnect).
- **Bilingual & zero-dependency**: toggle between 中文 and English in the UI (or open directly with `?lang=en`). Pure static HTML/JS with no build step and no dependencies—double-click `index.html` to run offline.

## Quick Start

### Run offline

Clone or download the repository and double-click `index.html`. Append `?lang=en` to the URL to open directly in English.

### Local dev server & tests

For local development with caching disabled:

```bash
python dev/serve.py
```

Open `dev/gallery.html` in a browser to inspect all process animations in one gallery.

Run the test suite with Node.js 18+:

```bash
node tests/engine.test.js
node tests/anim.smoke.js
```

## How to Use the Chain Builder

1. **Pick a preset or build from scratch**: load one of the 8 historical flows, 3 deliberately broken teaching presets or 3 research flows, or add steps from the process catalog into your pipeline.
2. **Drag and drop on the flow diagram**: the flow diagram at the top shows the chain as connected blocks. Drag processes from the library straight onto it (between any two steps), drag blocks to reorder, drag a block back to the library to remove it, or use the ← → ＋ ✕ buttons and the keyboard. Adjust per-step parameters such as deposited material, dopant polarity (`p`/`n`) or exposure mask on each block. Steps with problems get red / amber / blue outlines and badges right on the diagram.
3. **Inspect live diagnostics and cumulative playback**: review rule-engine messages as you edit, and play the cumulative cross-section animation or jump between per-step thumbnails.

Example diagnostics students encounter (among checks for copper without a TaN/Ta barrier, implantation without an activation anneal, furnace steps with photoresist on the wafer, high-temperature steps after aluminum, missing PEB for chemically amplified resist, KOH etching with only a resist mask, dicing before backgrinding, and more):

- **Error — Missing copper diffusion barrier**
  - Why: Copper diffuses into Si and SiO₂, creating deep traps and increasing leakage. The seed and plated copper need a continuous diffusion barrier.
  - Fix: Insert sputtered TaN/Ta or ALD TaN directly before depositing the Cu seed.
- **Error — High-temperature step with photoresist on the wafer**
  - Why: This step is modeled above about 200 °C. Ordinary resist can soften, char, or outgas and contaminate the wafer and tool.
  - Fix: Strip the resist before heating. Transfer the pattern to an inorganic hard mask first if needed.
- **Error — Aluminum thermal budget exceeded**
  - Why: Above roughly 450 °C after Al metallization, silicon dissolves rapidly into aluminum, and Al fills the resulting pits as spikes that can short shallow junctions. The Al–Si eutectic melts at 577 °C (pure Al at 660 °C).
  - Fix: Move the hot step before aluminum deposition or choose a qualified low-temperature process.

## Research Frontier (not yet in volume production)

The *Research Frontier* category covers processes published in top journals that are **not yet in high-volume manufacturing**. Each has an animation, the nine study fields, a maturity tag and clickable DOI references. The chain rule engine has dedicated physical constraints for them (e.g. bismuth melts at 271 °C, visible metalenses need a transparent substrate, epigraphene must start from a SiC wafer) and there are research presets. Numbers are as reported by the cited papers.

| Process | Year | Maturity | References |
|---|---|---|---|
| Metalens: ALD-Filled TiO₂ Nanopillars | 2016 | Lab / low volume | M. Khorasaninejad, W. T. Chen, R. C. Devlin, J. Oh, A. Y. Zhu, F. Capasso *Metalenses at visible wavelengths: Diffraction-limited focusing and subwavelength resolution imaging*. Science 352, 1190–1194 (2016). [doi:10.1126/science.aaf6644](https://doi.org/10.1126/science.aaf6644) |
| Wafer-Scale Nanoimprinted Metalens | 2023 | Pilot production | J. Kim, J. Seong, W. Kim, et al., J. Rho *Scalable manufacturing of high-index atomic layer–polymer hybrid metasurfaces for metaphotonics in the visible*. Nature Materials 22, 474–481 (2023). [doi:10.1038/s41563-023-01485-5](https://doi.org/10.1038/s41563-023-01485-5) |
| Directed Self-Assembly of Block Copolymers | 2012 | R&D / pilot-line evaluation | C. M. Bates, T. Seshimo, M. J. Maher, et al., C. G. Willson *Polarity-switching top coats enable orientation of sub-10-nm block copolymer domains*. Science 338, 775–779 (2012). [doi:10.1126/science.1226046](https://doi.org/10.1126/science.1226046) |
| Area-Selective ALD | 2019 | R&D / early adoption | A. J. M. Mackus, M. J. M. Merkx, W. M. M. Kessels *From the bottom-up: toward area-selective atomic layer deposition with high selectivity*. Chemistry of Materials 31, 2–12 (2019). [doi:10.1021/acs.chemmater.8b03454](https://doi.org/10.1021/acs.chemmater.8b03454) |
| Complementary FET (Stacked n/p) | 2022 | R&D (beyond ~A5 node) | L. Tong, J. Wan, et al., W. Bao, P. Zhou *Heterogeneous complementary field-effect transistors based on silicon and molybdenum disulfide*. Nature Electronics (2022). [doi:10.1038/s41928-022-00881-0](https://doi.org/10.1038/s41928-022-00881-0) |
| Wafer-Scale Single-Crystal 2D MoS₂ Growth | 2025 | Research | D. Moon, W. Lee, C. Lim, et al., G.-H. Lee *Hypotaxy of wafer-scale single-crystal transition metal dichalcogenides*. Nature 638, 957–964 (2025). [doi:10.1038/s41586-024-08492-9](https://doi.org/10.1038/s41586-024-08492-9)<br>M. Ao, X. Zhou, et al., P. Zhou, W. Bao *A RISC-V 32-bit microprocessor based on two-dimensional semiconductors*. Nature 640, 654–661 (2025). [doi:10.1038/s41586-025-08759-9](https://doi.org/10.1038/s41586-025-08759-9) |
| Semimetal (Bi) Contacts to 2D Channels | 2021 | Research | P.-C. Shen, C. Su, Y. Lin, et al., J. Kong *Ultralow contact resistance between semimetal and monolayer semiconductors*. Nature 593, 211–217 (2021). [doi:10.1038/s41586-021-03472-9](https://doi.org/10.1038/s41586-021-03472-9) |
| Carbon-Nanotube CMOS | 2019 | Research / foundry trials | G. Hills, C. Lau, A. Wright, et al., M. M. Shulaker *Modern microprocessor built from complementary carbon nanotube transistors*. Nature 572, 595–602 (2019). [doi:10.1038/s41586-019-1493-8](https://doi.org/10.1038/s41586-019-1493-8) |
| Remote Epitaxy & Layer Transfer | 2017 | Research | Y. Kim, S. S. Cruz, K. Lee, et al., J. Kim *Remote epitaxy through graphene enables two-dimensional material-based layer transfer*. Nature 544, 340–343 (2017). [doi:10.1038/nature22053](https://doi.org/10.1038/nature22053) |
| Semiconducting Epigraphene on SiC | 2024 | Research | J. Zhao, P. Ji, Y. Li, et al., W. A. de Heer, L. Ma *Ultrahigh-mobility semiconducting epitaxial graphene on silicon carbide*. Nature 625, 60–65 (2024). [doi:10.1038/s41586-023-06811-0](https://doi.org/10.1038/s41586-023-06811-0) |
| Thin-Film Lithium Niobate Photonics | 2018 | Low volume / scaling up | C. Wang, M. Zhang, X. Chen, et al., M. Lončar *Integrated lithium niobate electro-optic modulators operating at CMOS-compatible voltages*. Nature 562, 101–104 (2018). [doi:10.1038/s41586-018-0551-y](https://doi.org/10.1038/s41586-018-0551-y) |
| STM Hydrogen-Depassivation Lithography | 2012 | Research (quantum devices) | M. Fuechsle, J. A. Miwa, S. Mahapatra, et al., M. Y. Simmons *A single-atom transistor*. Nature Nanotechnology 7, 242–246 (2012). [doi:10.1038/nnano.2012.21](https://doi.org/10.1038/nnano.2012.21)<br>M. Kiczynski, S. K. Gorman, H. Geng, et al., M. Y. Simmons *Engineering topological states in atom-based semiconductor quantum dots*. Nature 606, 694–699 (2022). [doi:10.1038/s41586-022-04706-0](https://doi.org/10.1038/s41586-022-04706-0) |
| Two-Photon / Light-Sheet 3D Nanoprinting | 2022 | Low volume (micro-optics, metamaterials) | V. Hahn, P. Rietz, F. Hermann, et al., M. Wegener *Light-sheet 3D microprinting via two-colour two-step absorption*. Nature Photonics 16, 784–791 (2022). [doi:10.1038/s41566-022-01081-0](https://doi.org/10.1038/s41566-022-01081-0) |

## Process List by Category

101 processes in 14 categories (category IDs defined in [`data/catalog.js`](data/catalog.js)):

- **Substrate (`wafer`, 4)**: Czochralski Crystal Growth · Float-Zone Crystal Growth · Wafer Slicing, Lapping & Polishing · SOI by Smart Cut
- **Historic Devices (`historic`, 5)**: Point-Contact Transistor · Grown-Junction Process · Alloy-Junction Process · Mesa Transistor Process · Planar Process (Hoerni)
- **Cleaning (`clean`, 4)**: RCA Standard Clean · Piranha (SPM) Clean · HF Dip (Native-Oxide Strip) · Single-Wafer Megasonic Clean
- **Oxidation (`oxid`, 3)**: Dry Thermal Oxidation · Wet Thermal Oxidation · Rapid Thermal Oxidation / ISSG
- **Doping (`doping`, 3)**: Thermal Diffusion (Predep + Drive-in) · Ion Implantation · Plasma Doping (PLAD)
- **Annealing (`anneal`, 3)**: Furnace Anneal · Rapid Thermal / Spike Anneal · Laser / Millisecond Anneal
- **Deposition (`depo`, 14)**: Thermal Evaporation · E-beam Evaporation · Silicon Vapor-Phase Epitaxy · Atmospheric-Pressure CVD · Low-Pressure CVD · Magnetron Sputtering (PVD) · Plasma-Enhanced CVD · Molecular Beam Epitaxy · Metal-Organic CVD · Spin-On Glass / Dielectric · High-Density-Plasma CVD · Atomic Layer Deposition · CVD Tungsten Fill · Copper Electroplating (ECP)
- **Lithography (`litho`, 19)**: HMDS Priming · Photoresist Spin Coating · Soft Bake · Contact / Proximity Printing · 1× Projection Scanning · g-line Stepper (436 nm) · i-line Stepper (365 nm) · KrF DUV Scanner (248 nm) · ArF Dry Scanner (193 nm) · ArF Immersion (193i) · EUV Lithography (13.5 nm) · High-NA EUV (0.55 NA) · E-beam Direct Write · Nanoimprint Lithography · Post-Exposure Bake · Develop · Hard Bake · Self-Aligned Double/Quad Patterning · Resist Strip (Ashing / Wet)
- **Etching (`etch`, 7)**: Isotropic Wet Etch (BOE/HF) · KOH Anisotropic Wet Etch · Barrel Plasma Etch · Reactive Ion Etching · High-Density Plasma Etch (ICP) · Deep RIE (Bosch Process) · Atomic Layer Etching
- **Planarization (`planar`, 3)**: BPSG Reflow · SOG Etch-back · Chemical-Mechanical Polishing
- **Metallization (`metal`, 2)**: Self-Aligned Silicide · Contact Sintering (Forming Gas)
- **Device Modules (`module`, 10)**: LOCOS Isolation · Shallow Trench Isolation · Self-Aligned Poly-Si Gate · LDD & Sidewall Spacer · Strained Si: Embedded SiGe S/D · High-k / Metal Gate (Gate-Last) · FinFET Fin Formation · GAA Nanosheet · Copper Dual Damascene · Backside Power Delivery
- **Research Frontier (`frontier`, 13)**: Metalens: ALD-Filled TiO₂ Nanopillars · Wafer-Scale Nanoimprinted Metalens · Directed Self-Assembly of Block Copolymers · Area-Selective ALD · Complementary FET (Stacked n/p) · Wafer-Scale Single-Crystal 2D MoS₂ Growth · Semimetal (Bi) Contacts to 2D Channels · Carbon-Nanotube CMOS · Remote Epitaxy & Layer Transfer · Semiconducting Epigraphene on SiC · Thin-Film Lithium Niobate Photonics · STM Hydrogen-Depassivation Lithography · Two-Photon / Light-Sheet 3D Nanoprinting
- **Packaging & Test (`backend`, 11)**: Wafer Probe Test · Backgrinding · Blade Dicing · Stealth Laser Dicing · Die Attach · Wire Bonding · Flip-Chip (C4 Bumps) · Through-Silicon Via · Hybrid Bonding · Molding / Encapsulation · Final Test

## Project Structure

```text
.
├── index.html                  # App entry point (double-click to run offline)
├── css/
│   └── style.css               # Stylesheet
├── js/
│   ├── app.js                  # UI and process-chain builder
│   ├── engine.js               # Rule engine, wafer state machine, and presets
│   ├── ui-strings.js           # Bilingual UI strings
│   └── anim/
│       ├── sim.js              # Cellular cross-section simulator
│       ├── render.js           # Cross-section renderer
│       ├── processes.js        # Per-process cross-section animation definitions
│       ├── scenes.js           # 16 stand-alone vector animation scenes
│       └── player.js           # Animation player and timeline controller
├── data/
│   ├── catalog.js              # 101 processes, 14 categories, and material definitions
│   ├── text.zh.js              # Simplified Chinese process text
│   └── text.en.js              # English process text
├── tests/
│   ├── engine.test.js          # Rule-engine unit tests (Node 18+)
│   └── anim.smoke.js           # Animation smoke tests (Node 18+)
├── docs/
│   ├── ARCHITECTURE.md         # Architecture overview
│   ├── REVIEW-codex.md         # Codex's cross-review of the engine and animation code
│   ├── REVIEW-agy.md           # Antigravity's technical and bilingual text review
│   └── briefs/                 # Collaboration briefs and helper scripts
└── dev/
    ├── gallery.html            # Animation gallery
    ├── sheet.html              # Animation contact sheet
    └── serve.py                # No-cache local dev server
```

## How to Add a New Process

1. **Catalog entry**: add a new entry to `PROCESSES` in `data/catalog.js` with a unique `id`, `cat`, `year`, bilingual `name`, `view` (`'xsec'` or `'scene'`), and optional `params`.
2. **Process text**: add matching entries keyed by `id` in both `data/text.zh.js` and `data/text.en.js` (summary, principle, key steps, pros, cons, history, applications, typical parameters, and learning tip).
3. **Animation definition**: implement the cross-section operation in `js/anim/processes.js` (for `'xsec'`) or a vector scene in `js/anim/scenes.js` (for `'scene'`).
4. **Optional engine rule**: if the process introduces new thermal, material, or ordering constraints, update `js/engine.js` and add coverage in `tests/engine.test.js`. Run `node tests/engine.test.js` and `node tests/anim.smoke.js` to verify.

## Credits

Built collaboratively by three AI contributors who cross-reviewed each other's work:

- **Claude (Anthropic)** — animations, cross-section simulator, and integration
- **Codex (OpenAI)** — rule engine, UI, and tests
- **Antigravity (Google Gemini)** — all bilingual process text and technical review

The cross-review notes are in [`docs/REVIEW-codex.md`](docs/REVIEW-codex.md) and [`docs/REVIEW-agy.md`](docs/REVIEW-agy.md).

## Disclaimer

The wafer cross-sections are schematic teaching models—they are not to scale and are not a TCAD simulator. Process-chain checks use simplified teaching rules. Always verify against standard textbooks and process specifications for real manufacturing or engineering work.

## License

Licensed under the MIT License.
