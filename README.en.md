# FabPath — Semiconductor Process Lab

[简体中文](README.md) · **Live demo: <https://zkx1234567.github.io/semi-process-lab/?lang=en>**

**FabPath** (`FabPath 芯路`) is a pure-static, offline-ready interactive teaching lab covering semiconductor manufacturing processes from the 1947 point-contact transistor to modern GAA nanosheets, backside power delivery, and High-NA EUV. Every process pairs an animation with structured study notes, and an interactive process-chain builder checks custom flows live against physical constraints so students can learn how materials, thermal budgets, and step order fit together.

![screenshot](docs/screenshot.png)

## Features

- **88 processes across 13 categories**: substrate, historic devices, cleaning, oxidation, doping, annealing, deposition, lithography, etching, planarization, metallization, device modules, and packaging & test. Each entry includes an animation plus structured text: summary, principle, key steps, pros, cons, history, applications, typical parameters, and a learning tip.
- **Dual animation engines**:
  - **Cellular cross-section simulator**: powers most wafer processes, modeling deposition with step coverage, isotropic and anisotropic etching, Deal–Grove-like thermal oxidation with bird's beak, ion implantation range, diffusion, CMP, and lithography exposure/development.
  - **16 stand-alone vector scenes**: dedicated scenes for crystal growth, wafer preparation, historic discrete devices, and back-end packaging & test.
- **Interactive process-chain builder & rule engine**: assemble processes into a custom pipeline, reorder steps by drag-and-drop, and configure parameters (material, dopant, mask pattern). A live rule engine reports errors, warnings, and info diagnostics with the underlying physical reason and a concrete fix. The entire pipeline animates on a single cumulative wafer cross-section with per-step thumbnails.
- **11 built-in teaching presets**: 8 historical flows (1959 planar bipolar, 1971 silicon-gate MOS, 1985 1.2 µm CMOS, 1995 0.35 µm CMOS, 2001 130 nm Cu dual damascene, 2011 22 nm FinFET + HKMG, 2025 2 nm GAA + backside power, and MEMS) plus 3 deliberately broken troubleshooting presets.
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

1. **Pick a preset or build from scratch**: load one of the 8 historical flows or 3 deliberately broken teaching presets, or add steps from the process catalog into your pipeline.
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

## Process List by Category

88 processes in 13 categories (category IDs defined in [`data/catalog.js`](data/catalog.js)):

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
│   ├── catalog.js              # 88 processes, 13 categories, and material definitions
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
