# FabPath / 芯路 — Technical & Bilingual Peer Review

## Critical errors

### 1. `[mesa]` (`js/anim/processes.js`) — Pure Au base contact on n-type Si forms a Schottky barrier and kills lifetime
- **Original**:
  - zh: `② 通过金属掩模板蒸发发射极 (Al) 与基极 (Au) 条` / `⑤ 腐蚀周围硅，留下"台面"，限制集电结面积`
  - en: `② Evaporate emitter (Al) and base (Au) stripes through a metal shadow mask` / `⑤ Etch the surrounding Si leaving a "mesa" that limits the collector-junction area`
- **Problem**: Pure gold (`Au`) alloyed onto n-type silicon forms a rectifying Schottky contact rather than an ohmic base contact, and Au is a fast-diffusing deep-level recombination killer in Si. Historically, Bell Labs' 1955–56 alloyed-emitter diffused-base mesa transistor (C. A. Lee) was **p-n-p germanium** using evaporated **Al** (emitter) and **Au-Sb** (gold-antimony alloy, ohmic n-base contact), whereas 1958 silicon mesa transistors used double diffusion (n-p-n) with Al contacts.
- **Replacement** (step ②; and optionally note Ge/Si in step ① or keep Si with Au-Sb):
  - zh: `② 通过金属掩模板蒸发发射极 (Al) 与欧姆基极 (Au-Sb 合金) 条`
  - en: `② Evaporate emitter (Al) and ohmic base (Au-Sb alloy) stripes through a metal shadow mask`

### 2. `[backside_power]` (`js/anim/processes.js`) — UI helper `"④ 腾出空间"` / `"④ Make room"` exposed as a fab step, and missing dielectric liner before nTSV fill
- **Original**:
  - zh: `④ 腾出空间` … `⑦ 金属填充 + 背面粗电源网络：电源线不再与信号线争抢正面布线资源，IR 压降更小`
  - en: `④ Make room` … `⑦ Metal fill + thick backside power grid: power no longer competes with signals for front-side tracks; lower IR drop`
- **Problem**:
  1. `"Make room"` (`ensureHeadroom`) is a canvas-layout step leaked into student-facing captions; learners will mistake it for a real BSPDN process step.
  2. Filling metal directly into an etched silicon nTSV without an insulating liner shorts the power rail directly to the silicon substrate.
- **Replacement** (fold headroom adjustment into step ③, remove step ④, renumber ⑤–⑦ to ④–⑥):
  - zh (step ④): `④ 背面光刻：纳米硅通孔 (nTSV) 对准埋入电源轨`
  - en (step ④): `④ Backside litho: nano-TSVs aligned to buried power rails`
  - zh (step ⑤): `⑤ 刻穿薄硅到达电源轨`
  - en (step ⑤): `⑤ Etch through the thin Si to the power rails`
  - zh (step ⑥): `⑥ 沉积绝缘衬里与阻挡层后填充金属，并构筑背面粗电源网络：电源线不再与信号线争抢正面布线资源，IR 压降更小`
  - en (step ⑥): `⑥ Line with dielectric and barrier, fill metal, and build a thick backside power grid: power no longer competes with signals for front-side tracks; lower IR drop`

### 3. `grown_junction_order` (`js/engine.js`) — FZ growth cannot make melt-doped grown-junction transistors
- **Original**:
  - zh: `把生长结放在工艺链开头，或紧跟 CZ/FZ 生长，表示在拉晶时改变掺杂。`
  - en: `Start the chain with the grown-junction module or place it directly after CZ/FZ growth to model the dopant switch.`
- **Problem**: Grown-junction transistors (Teal & Sparks, 1950–51) were made by dropping dopant pellets into a crucible melt during **CZ** crystal pulling. Float-zone (FZ) has no crucible melt bath (and was developed later, 1952–55), so placing `grown_junction` after FZ is physically and historically wrong.
- **Replacement**:
  - zh: `把生长结放在工艺链开头，或紧跟 CZ 直拉单晶生长，表示在拉晶时改变熔体掺杂。`
  - en: `Start the chain with the grown-junction module or place it directly after CZ crystal growth to model changing the melt dopant during pulling.`

### 4. `implant_before_metal` (`js/engine.js`) — Severity `warning` understates an unrecoverable flow error
- **Original**:
  - `implant_before_metal: ['warning', '注入造成晶格损伤，掺杂原子需要进入替位位置才能充分激活。金属形成后可用热预算下降。', '在第一个金属步骤之前加入炉管、快速热或激光退火。', 'Implantation damages the lattice. Dopants need substitutional sites for electrical activation, and metallization limits the available thermal budget.', 'Add furnace, rapid thermal or laser annealing before the first metallization step.']`
- **Problem**: Once Al (Al–Si eutectic 577 °C; melting point 660 °C) or Cu (~400 °C BEOL budget) is deposited, the wafer can **never** undergo the 900–1100 °C anneal needed to recrystallize amorphous/damaged silicon and electrically activate dopants. Proceeding to metallization without activation is a fatal point-of-no-return **error** in real fabs (whereas `implant_at_end` rightly stays `warning` because the student may still add an anneal).
- **Replacement** (change severity to `'error'`, and update `broken-implant` preset text accordingly):
  - `implant_before_metal` severity: `'warning'` → `'error'`
  - zh: `注入造成晶格损伤，掺杂原子须经高温退火进入替位才能电激活；金属化后受限于热预算，已无法再做高温激活退火。` / Fix: `在第一个金属步骤之前加入炉管退火、快速热退火或激光退火。`
  - en: `Implantation damages the lattice, and dopants require high-temperature annealing to reach substitutional sites. After metallization, the thermal budget is too low to perform activation annealing.` / Fix: `Add furnace, rapid thermal, or laser annealing before the first metallization step.`

### 5. `[hybrid_bonding]` (`js/anim/scenes.js`) — Covalent SiO₂–SiO₂ bonds do not form at room temperature; ambiguous pitch notation
- **Original**:
  - zh: `等离子活化 → 对准贴合：室温下 SiO₂–SiO₂ 先形成范德华/共价键` / `互连间距可 <1–10 µm，密度比微凸点高 100×（3D NAND、堆叠 CIS、SoIC/3D V-Cache）`
  - en: `Plasma activation → align and contact: SiO₂–SiO₂ bonds form at room temperature` / `Pitch <1–10 µm, ~100× the density of micro-bumps (3D NAND, stacked CIS, SoIC / 3D V-Cache)`
- **Problem**:
  1. At room temperature, plasma-activated hydrophilic SiO₂ (`Si–OH`) surfaces bond via **hydrogen bonds and van der Waals forces**, not strong covalent `Si–O–Si` bonds. Covalent `Si–O–Si` bonds form via dehydration condensation during the subsequent **thermal anneal** (~200–400 °C).
  2. `<1–10 µm` is ambiguous; current production pitch is `1–10 µm`, scaling below `1 µm` in next-generation R&D.
- **Replacement**:
  - zh (line 706): `等离子活化 → 对准贴合：室温下 SiO₂–SiO₂ 先以氢键/范德华力预键合`
  - en (line 706): `Plasma activation → align and contact: SiO₂–SiO₂ pre-bonds via hydrogen and van der Waals bonds at room temperature`
  - zh (line 707): `退火 (~200–400 °C)：SiO₂ 界面脱水缩合形成共价键，同时铜受热膨胀填满间隙并互扩散 → 铜-铜直接键合，无凸点`
  - en (line 707): `Anneal (~200–400 °C): SiO₂ forms strong covalent Si–O–Si bonds while Cu expands, closes the gap, and interdiffuses → bumpless Cu–Cu bonds`
  - zh (line 708): `互连间距约 1–10 µm（前沿可微缩至 <1 µm），密度比微凸点高约 100×（3D NAND、堆叠 CIS、SoIC/3D V-Cache）`
  - en (line 708): `Pitch 1–10 µm (scaling below 1 µm), ~100× the density of micro-bumps (3D NAND, stacked CIS, SoIC / 3D V-Cache)`

### 6. `[mocvd]` (`js/anim/processes.js`) — Contradictory "low-temperature buffer layer at ~1050 °C"
- **Original**:
  - zh: `① 低温缓冲层 + n-GaN：三甲基镓 (TMGa) + NH₃ 在 ~1050 °C 热分解`
  - en: `① Buffer + n-GaN: TMGa + NH₃ decompose at ~1050 °C`
- **Problem**: The low-temperature GaN (or AlN) nucleation/buffer layer is grown at **~500–600 °C** specifically to wet the mismatched sapphire substrate before ramping to **~1050 °C** for epitaxial n-GaN. Combining both at ~1050 °C contradicts the term "低温缓冲层".
- **Replacement**:
  - zh: `① 先在 ~500–600 °C 生长低温 GaN 缓冲层，再升温至 ~1050 °C 用三甲基镓 (TMGa) + NH₃ 生长 n-GaN`
  - en: `① Grow a low-temperature GaN nucleation buffer (~500–600 °C), then ramp to ~1050 °C to grow n-GaN from TMGa + NH₃`

### 7. `[final_test]` (`js/anim/scenes.js`) — Burn-in placed *after* final test and reject removal
- **Original**:
  - zh: `按结果分档 (binning)：合格品按速度分级，不良品剔除 → 老化 (burn-in)、包装出货`
  - en: `Binning: good parts graded by speed, rejects scrapped → burn-in, pack and ship`
- **Problem**: Putting burn-in after reject screening and directly before pack-and-ship implies stressed devices are shipped without post-burn-in testing! Burn-in precipitates infant-mortality defects and must be followed by final test/screening (typically: pre-burn-in test → burn-in → final test & binning → pack and ship).
- **Replacement**:
  - zh: `（高可靠器件先经老化 burn-in 筛除早期失效，再做终测）按结果分档 (binning)：合格品按速度分级，不良品剔除 → 包装出货`
  - en: `(High-reliability parts undergo burn-in first, then post-burn-in final test) Binning: good parts graded by speed, rejects scrapped → pack and ship`

---

## Should fix

### 1. `al_thermal_budget` (`js/engine.js`) — Missing 577 °C Al–Si eutectic and imprecise spiking mechanism
- **Original**:
  - zh: `铝金属化后超过约 450 °C 会加剧 Al–Si 互扩散，尖刺可穿透浅结。铝在约 660 °C 熔化。`
  - en: `Above roughly 450 °C after Al metallization, Al–Si interdiffusion accelerates and spikes can penetrate shallow junctions. Aluminum melts near 660 °C.`
- **Problem**: Al junction spiking is driven primarily by **solid-state dissolution of Si into Al** (leaving voids in Si that Al fills), and the **Al–Si eutectic melts at 577 °C**, well below pure Al's 660 °C melting point.
- **Replacement**:
  - zh: `铝金属化后超过约 450 °C 会加剧硅向铝中溶解，铝填入空洞形成尖刺并穿透浅结；Al–Si 共晶熔点约 577 °C（纯铝约 660 °C）。`
  - en: `Above roughly 450 °C after Al metallization, silicon dissolves rapidly into aluminum, and Al fills the resulting pits as spikes that can short shallow junctions. The Al–Si eutectic melts at 577 °C (pure Al at 660 °C).`

### 2. `pre_furnace_clean` (`js/engine.js`) — Megasonic clean or SPM alone is insufficient before a furnace
- **Original**:
  - zh: `在最近一次污染步骤后插入 RCA、SPM 或兆声清洗，按污染物与材料选型。`
  - en: `Insert an RCA, piranha or megasonic clean after the last dirty step and choose it for the residue and materials involved.`
- **Problem**: Megasonic DI-water cleaning removes particles only, and SPM (piranha) removes organics but leaves metallic contaminants behind. High-temperature furnace tubes require **RCA cleaning** (SC-1 + SC-2, optionally preceded by SPM for heavy organics) to strip trace metals.
- **Replacement**:
  - zh: `在最近一次污染步骤后插入 RCA 清洗（重有机残留可先做 SPM；兆声仅辅助去颗粒，不能单独替代炉前金属去除）。`
  - en: `Insert an RCA clean after the last dirty step (precede with piranha for heavy organics; megasonic cleaning removes particles only and cannot replace metallic-ion removal before a furnace).`

### 3. `hf_on_al` (`js/engine.js`) — Conflating unbuffered HF and buffered BOE attack on aluminum
- **Original**:
  - zh: `HF/BOE 可破坏铝的保护氧化层，造成铝表面腐蚀或侧向侵蚀。`
  - en: `HF/BOE can remove aluminum’s protective oxide, leading to corrosion or lateral attack.`
- **Problem**: Unbuffered dilute HF attacks Al aggressively, whereas NH₄F-buffered BOE (and dedicated pad-etch formulations) attacks Al much more slowly and is sometimes used to open passivation over Al pads (though prolonged immersion still corrodes Al).
- **Replacement**:
  - zh: `稀 HF 会剧烈腐蚀暴露的铝；BOE 对铝的腐蚀较慢，但长时间或未加缓蚀配方仍会破坏氧化铝保护膜并导致侧蚀。`
  - en: `Unbuffered HF attacks exposed aluminum aggressively; NH₄F-buffered BOE etches Al more slowly, but prolonged exposure or uninhibited formulations can still strip its native oxide and corrode it.`

### 4. `sadp_mandrel` (`js/engine.js`) & `[sadp]` (`js/anim/processes.js`) — Presenting bare photoresist as the standard SADP mandrel
- **Original**:
  - `sadp_mandrel` zh: `在 SADP 前完成一轮旋涂、曝光和显影，提供芯轴图案。`
  - `sadp_mandrel` en: `Coat, expose and develop a mandrel pattern before SADP.`
  - `[sadp]` zh: `① 在光刻胶/芯轴 (mandrel) 上 ALD 保形沉积侧墙材料`
  - `[sadp]` en: `① ALD conformal spacer film over the mandrels`
- **Problem**: Production SADP almost always transfers the lithography pattern into a hard **mandrel film** (amorphous silicon `a-Si` or amorphous carbon `a-C`/SOC) before ALD spacer deposition, because ALD thermal/plasma exposure degrades and shrinks photoresist.
- **Replacement**:
  - `sadp_mandrel` zh: `在 SADP 前先完成一轮光刻（实际产线通常再将图形转移至非晶硅或无定形碳硬芯轴），以提供芯轴图案。`
  - `sadp_mandrel` en: `Pattern a mandrel before SADP via lithography (production flows typically transfer the resist image into an a-Si or amorphous-carbon mandrel first).`
  - `[sadp]` zh: `① 在图形化芯轴 (mandrel，产线常为非晶硅/无定形碳) 上低温 ALD 保形沉积侧墙材料`
  - `[sadp]` en: `① Low-temperature ALD deposits a conformal spacer film over the patterned mandrels (typically a-Si or amorphous carbon)`

### 5. Rule severities (`js/engine.js`) — Four severity mismatches vs. real fab impact
- **`strip_without_resist`**: Currently `'error'` → change to **`'warning'`** for consistency with `bake_without_resist`, `cmp_without_film`, and `sinter_no_metal` (running strip with no resist is redundant—or harmful on low-k—rather than physically impossible).
- **`isotropic_fine_etch`**: Currently `'info'` → change to **`'warning'`** (barrel plasma isotropic undercut ~1:1 laterally will destroy DUV/EUV fine linewidths).
- **`era_resolution`**: Currently `'info'` → change to **`'warning'`** (2–5 µm contact printing physically cannot resolve ~20 nm advanced channels by two orders of magnitude).
- **`salicide_bridge`**: Currently `'warning'` → consider **`'error'`** (siliciding a MOSFET with exposed gate sidewalls and no insulating spacers reliably bridges and shorts gate to source/drain).

### 6. `[rca_clean]` step ③ (`js/anim/processes.js`) — Standard RCA puts dilute HF *between* SC-1 and SC-2, not at the end
- **Original**:
  - zh: `③ 稀 HF 漂洗去除化学氧化层；去离子水冲洗、甩干`
  - en: `③ Dilute HF strips the chemical oxide; DI rinse and spin-dry`
- **Problem**: Classic Kern RCA clean performs `SC-1 → (optional dilute HF oxide strip) → SC-2`, ending with SC-2's protective hydrophilic chemical oxide to prevent particle re-adhesion and watermarks. An HF-last step after SC-2 is optional and used specifically before epitaxy or gate oxidation.
- **Replacement**:
  - zh: `③ 去离子水冲洗、甩干（经典 RCA 在 SC-1 与 SC-2 间插稀 HF 漂洗；仅在外延/栅氧前按需采用末步稀 HF 去除化学氧化层）`
  - en: `③ DI rinse and spin-dry (classic RCA places an optional dilute HF strip between SC-1 and SC-2; HF-last after SC-2 is used only when a bare H-terminated surface is needed for epi or gate oxide)`

### 7. `[poly_gate]` step ⑤ (`js/anim/processes.js`) — 1968 silicon-gate self-alignment used thermal diffusion, not ion implantation
- **Original**:
  - zh: `⑤ 源漏注入：多晶硅栅本身就是掩模 → 源漏与栅自动对准（1968 年硅栅技术的关键）`
  - en: `⑤ S/D implant: the poly gate itself is the mask → source/drain self-aligned to the gate (the 1968 silicon-gate key idea)`
- **Problem**: Federico Faggin's 1968 silicon-gate MOS process (and Intel 4004 in 1971) used **thermal diffusion** for self-aligned source/drain doping; ion implantation replaced diffusion in the mid-to-late 1970s.
- **Replacement**:
  - zh: `⑤ 源漏掺杂/注入：多晶硅栅本身作掩模 → 源漏与栅自对准（1968 年硅栅工艺最初用热扩散，后改用离子注入）`
  - en: `⑤ S/D doping/implant: the poly gate itself acts as the mask → self-aligned source/drain (originally thermal diffusion in 1968, later ion implantation)`

### 8. `[strained_sige]` step ② (`js/anim/processes.js`) — Specify PMOS only
- **Original**:
  - zh: `② 选择性外延 SiGe (Ge 20–40%) 填回：晶格常数更大 → 对沟道施加单轴压应力，空穴迁移率提升 ~50%`
  - en: `② Selective SiGe epi (20–40% Ge) refill: larger lattice → uniaxial compressive strain, hole mobility +~50%`
- **Problem**: Uniaxial compressive strain boosts **PMOS** hole mobility but *degrades* NMOS electron mobility (NMOS uses tensile stress liners or Si:C/Si:P). Omitting "PMOS" can mislead students into thinking embedded SiGe applies to both transistor polarities.
- **Replacement**:
  - zh: `② PMOS 选择性外延 SiGe (Ge 20–40%) 填回：晶格常数更大 → 对沟道施加单轴压应力，空穴迁移率提升 ~50%`
  - en: `② PMOS selective SiGe epi (20–40% Ge) refill: larger lattice → uniaxial compressive strain, boosting hole mobility ~50%`

### 9. `[hard_bake]` (`js/anim/processes.js`) — Modern DUV/EUV CAR resists generally do not thermally cross-link
- **Original**:
  - zh: `坚膜 110–150 °C：进一步交联、提高抗刻蚀/抗注入能力与附着；温度过高会使胶回流、线条变圆`
  - en: `Hard bake 110–150 °C: cross-links resist for etch/implant resistance and adhesion; too hot and lines reflow and round`
- **Problem**: Thermal hard-bake cross-linking applies mainly to g-line/i-line novolak/DNQ resists; 193 nm acrylate and EUV chemically amplified resists generally skip traditional high-T hard bake to avoid reflow and CD loss.
- **Replacement**:
  - zh: `坚膜 110–150 °C（主要用于传统 g/i 线酚醛胶）：进一步硬化/交联、提高抗刻蚀与附着；温度过高会使胶回流变圆（先进 DUV/EUV 胶常省略）`
  - en: `Hard bake 110–150 °C (mainly for classic g/i-line novolak resists): hardens/cross-links for etch resistance and adhesion; too hot causes reflow (usually omitted for advanced DUV/EUV resists)`

### 10. `[soft_bake]` i-line stepper caption (`js/anim/processes.js`) — Classic i-line steppers are predominantly 5×, not 4×
- **Original**:
  - zh: `汞灯 i 线 + 酚醛树脂/DNQ 胶，4× 缩小步进；至今仍用于非关键层`
  - en: `Mercury i-line + novolak/DNQ resist, 4× stepper; still used for non-critical layers`
- **Problem**: Classic i-line steppers are predominantly **5×** reduction tools (4× became the industry standard with KrF/ArF scanners, though some late i-line tools offered 4×).
- **Replacement**:
  - zh: `汞灯 i 线 + 酚醛树脂/DNQ 胶，5×（部分 4×）缩小步进；至今仍用于非关键层`
  - en: `Mercury i-line + novolak/DNQ resist, 5× (some 4×) reduction stepper; still used for non-critical layers`

### 11. `[ale]` (`js/anim/processes.js`) — Overstating "exactly one layer" and "damage-free"
- **Original**:
  - zh: `自限制循环：① Cl₂ 吸附只改性最表层原子 → 吹扫 → ② 低能 Ar⁺ 只去除改性层 → 每循环恰好一层，原子级精度、无损伤`
  - en: `Self-limiting cycles: ① Cl₂ modifies only the top monolayer → purge → ② low-energy Ar⁺ removes only that layer → exactly one layer per cycle`
- **Problem**: Real directional Cl₂/Ar⁺ ALE removes ~0.5–1.5 monolayers per cycle (depending on Cl₂ saturation and ion energy), and low-energy Ar⁺ still induces slight subsurface mixing ("near-zero damage", not literally zero). English also drops the damage point.
- **Replacement**:
  - zh: `自限制循环：① Cl₂ 吸附仅改性最表层原子 → 吹扫 → ② 低能 Ar⁺ 仅去除改性层 → 每循环约去一个原子层，原子级精度、近乎无损伤`
  - en: `Self-limiting cycles: ① Cl₂ modifies only the top monolayer → purge → ② low-energy Ar⁺ removes only that layer → ~1 atomic layer per cycle with atomic precision and near-zero damage`

### 12. `[megasonic_clean]` (`js/anim/processes.js`) — Megasonic cavitation can damage fragile nanostructures
- **Original**:
  - zh: `单片旋转 + 兆声波 (~1 MHz) 产生声流，剥离亚微米颗粒而不损伤图形`
  - en: `Spinning single wafer + ~1 MHz megasonics: acoustic streaming lifts sub-µm particles without damaging patterns`
- **Problem**: Megasonic cavitation is well known to collapse or fracture high-aspect-ratio sub-20 nm structures unless power and dissolved gas are tightly controlled.
- **Replacement**:
  - zh: `单片旋转 + 兆声波 (~1 MHz) 产生声流，可剥离亚微米颗粒且比超声波大幅降低图形损伤（高深宽比纳米结构仍需控功率）`
  - en: `Spinning single wafer + ~1 MHz megasonics: acoustic streaming lifts sub-µm particles with far less pattern damage than ultrasonics (high-aspect-ratio nanostructures still need power control)`

### 13. `[fz_growth]` (`js/anim/scenes.js`) — Missing seed crystal / Dash neck required for single-crystal growth
- **Original**:
  - zh: `线圈自下而上移动：熔区后方结晶为单晶；杂质偏析到熔区被带走 → 极高纯度、低氧`
  - en: `Coil moves upward: single crystal freezes behind the zone; impurities segregate into the zone → ultra-pure, low oxygen`
- **Problem**: Without a bottom **seed crystal** and Dash neck, melting a poly-Si rod only zone-refines it into coarse poly-Si rather than an oriented dislocation-free single crystal. (Also, in industrial needle-eye FZ, the coil stays fixed while the rod translates downward so the zone travels upward relative to the rod.)
- **Replacement**:
  - zh: `底部接籽晶缩颈，熔区相对自下而上扫过：熔区后方沿籽晶取向结晶为单晶，杂质偏析随熔区带走 → 极高纯度、低氧`
  - en: `Seeded with a Dash neck at the bottom, the molten zone travels upward along the rod: single crystal freezes behind it while impurities segregate into the zone → ultra-pure, low oxygen`

### 14. `[soi_smartcut]` step ⑤ (`js/anim/processes.js`) — Missing ~1100 °C bond-strengthening anneal in en & reversed order in zh
- **Original**:
  - zh: `⑤ 表面轻抛光 / 退火修复 → SOI 晶圆：顶层硅 / 埋氧 / 支撑硅`
  - en: `⑤ Touch polish → SOI: top Si / BOX / handle Si`
- **Problem**: After ~500 °C splitting, a high-temperature anneal (~1100 °C) is needed to strengthen the bonded Si/BOX interface into covalent bonds and repair H-implant damage, followed by touch CMP/smoothing. English omits the anneal, and Chinese puts polish before anneal.
- **Replacement**:
  - zh: `⑤ 高温 (~1100 °C) 强化键合并退火修复，再轻抛光 → SOI 晶圆：顶层硅 / 埋氧 / 支撑硅`
  - en: `⑤ High-temperature anneal (~1100 °C) to strengthen the bond and heal damage, followed by touch polish → SOI: top Si / BOX / handle Si`

---

## Nice to have

### 1. Standardize English spelling to US English across all captions
- **Original**: `js/engine.js` uses US English (`aluminum`, `molding`, `oxidize`, `planarizing`), while `js/anim/processes.js` and `js/anim/scenes.js` mix UK spellings (`Oxidise`, `centre`, `Re-oxidise`, `aluminium`, `oxidises`, `leveller`, `vapour`, `Demould`, `catalyses`, `recrystallises`, `mould`, `moulding`) with US spellings (`planarization`, `passivates`).
- **Problem**: Semiconductor literature (IEEE, SEMI, textbooks) overwhelmingly uses US English; mixing UK and US within the same app looks inconsistent.
- **Replacement** (en only): `Oxidise` → `Oxidize`, `Re-oxidise` → `Re-oxidize`, `oxidises` → `oxidizes`, `centre` → `center`, `aluminium` → `aluminum`, `leveller` → `leveler`, `vapour` → `vapor`, `Demould` → `Demold`, `catalyses` → `catalyzes`, `recrystallises` → `recrystallizes`, `mould` → `mold`, `moulding` → `molding`.

### 2. CMP caption (`js/anim/processes.js`, line 267) — `阻挡层` vs. `停止层`
- **Original**: `化学机械抛光 (CMP)：研磨垫+研磨液去除凸起，停在阻挡层` / `CMP: pad + slurry remove topography and stop on the stop layer`
- **Problem**: `阻挡层` refers to a diffusion barrier (`barrier layer`); CMP stop layer is `停止层` (already used in `[sti]`).
- **Replacement**:
  - zh: `化学机械抛光 (CMP)：研磨垫+研磨液去除凸起，停在停止层`
  - en: `CMP: pad + slurry remove topography and stop on the stop layer` *(unchanged)*

### 3. SOI terminology consistency (`soi_before_device` vs. `[soi_smartcut]`) — `供体晶圆` vs. `施主片`
- **Original**: `engine.js` uses `供体硅层`; `processes.js` uses `施主片`.
- **Problem**: In Chinese semiconductor textbooks, `施主` strongly denotes n-type donor dopants (P, As), which can confuse learners in SOI Smart Cut. Using `供体晶圆` / `供体片` consistently avoids ambiguity.
- **Replacement** (`[soi_smartcut]` ① & ④):
  - zh ①: `① 供体晶圆 (donor wafer) 热氧化，生长将来的埋氧层 (BOX)`
  - en ①: `① Oxidize the donor wafer (future buried oxide)`
  - zh ④: `④ 约 500 °C 退火：氢气泡沿注入面劈裂，供体晶圆剥离（可回收再用）`
  - en ④: `④ ~500 °C anneal: H platelets split the wafer along the implant plane; donor wafer is reused`

### 4. `missing_peb` (`js/engine.js`) — Natural Chinese lithography term `显影对比度`
- **Original**: `…才能产生足够的显影对比。`
- **Problem**: Standard Chinese textbook term for development contrast is `显影对比度`.
- **Replacement**:
  - zh: `该曝光工具在本模型中使用化学放大胶，曝光生成的光酸需要后烘驱动扩散和化学反应，才能产生足够的显影对比度。`
  - en: *(unchanged)*

### 5. `[barrel_plasma]` (`js/anim/processes.js`, line 273) — Soften absolute "radicals only"
- **Original**: `桶式等离子体：只有自由基、无定向离子 → 各向同性` / `Barrel plasma: radicals only, no directed ions → isotropic`
- **Problem**: Ions still exist in the plasma, though a perforated Faraday cage/etch tunnel shields the wafer from directed ion bombardment. Matching `isotropic_fine_etch` (`主要由自由基驱动`) is more accurate.
- **Replacement**:
  - zh: `桶式等离子体：以自由基化学反应为主、几乎无定向离子轰击 → 各向同性`
  - en: `Barrel plasma: radical-driven with virtually no directed ion bombardment → isotropic`

### 6. `[ebeam_evaporation]` (`js/anim/processes.js`, line 364) — Natural Chinese term for `line-of-sight`
- **Original**: `…仍是直线性沉积（适合剥离 lift-off）`
- **Problem**: `直线性沉积` is slightly stiff; `视线沉积` or `定向直线沉积` is more natural textbook Chinese.
- **Replacement**:
  - zh: `电子束 (~10 kV) 轰击坩埚局部熔化：可蒸发难熔金属、纯度高，仍属视线沉积（适合剥离 lift-off）`
  - en: *(unchanged)*

### 7. `[point_contact]` (`js/anim/scenes.js`, line 633) — `固体放大` → `固态放大`
- **Original**: `…→ 首次实现固体放大（Bardeen & Brattain，贝尔实验室，1947.12.16）`
- **Problem**: `solid-state` in electronics is `固态`, not `固体` (solid object).
- **Replacement**:
  - zh: `发射极注入空穴，调制集电极电流 → 首次实现固态放大（Bardeen & Brattain，贝尔实验室，1947.12.16）`
  - en: *(unchanged)*

### 8. `[die_attach]` (`js/anim/scenes.js`, line 685) — `焊盘` used for `lead-frame paddle`
- **Original**: `在引线框架/基板的焊盘上点导电银胶或焊料/烧结银` / `Dispense silver epoxy, solder or sintered silver on the lead-frame paddle`
- **Problem**: `焊盘` means I/O bond pad; `lead-frame paddle` is `载片台 (die paddle)` or `芯片承载岛`.
- **Replacement**:
  - zh: `在引线框架载片台 (die paddle) 或基板芯片位上点导电银胶、焊料或烧结银`
  - en: `Dispense silver epoxy, solder, or sintered silver onto the lead-frame die paddle or substrate`

### 9. `[soft_bake]` alignment caption (`js/anim/processes.js`, line 434) — `套刻` vs. `对准`
- **Original**: `对准：对准标记套刻到上一层` / `Align: overlay the reticle to the previous layer marks`
- **Problem**: `套刻` (`overlay`) is the alignment accuracy metric rather than the verb for aligning a reticle to marks.
- **Replacement**:
  - zh: `对准：将掩模版与上一层对准标记精确套准`
  - en: `Align: align the reticle to the previous layer’s alignment marks`

### 10. `[nanoimprint]` (`js/anim/processes.js`, line 444) — Colloquial English `"under the teeth"`
- **Original**: `② Resist flows into cavities, a thin residual layer stays under the teeth; UV cures it`
- **Problem**: `"teeth"` is informal for nanoimprint template protrusions/features.
- **Replacement**:
  - zh: *(unchanged)*
  - en: `② Resist flows into the cavities while a thin residual layer remains beneath the template protrusions; UV cures it`

### 11. `[damascene]` (`js/anim/processes.js`, lines 584–585) — Step numbering skips electroplating and CMP
- **Original**: `⑦ PVD 铜籽晶层（电镀导电层）` followed by unnumbered `ecpPhase` and `pCMP`, then `⑧ SiCN 盖层（防铜扩散/电迁移）→ 一层互连完成，重复 10–15 次`
- **Problem**: Jumping from ⑦ directly to ⑧ makes the numbered outline look like Cu electroplating and CMP were skipped.
- **Replacement**: Number the intermediate plating and CMP captions `⑧` and `⑨` (or update step ⑧ to `⑩`):
  - zh: `⑩ SiCN 盖层（防铜扩散/电迁移）→ 一层互连完成，重复 10–15 次`
  - en: `⑩ SiCN cap (Cu diffusion/electromigration barrier) → one interconnect level done; repeat 10–15×`

### 12. `[salicide]` (`js/anim/processes.js`, line 506) — Note two-step RTA for Ti/Co salicide
- **Original**: `② 快速退火：金属只与裸露的 Si/多晶硅反应生成硅化物，在 SiO₂/Si₃N₄ 侧墙上不反应 → 自对准` / `② RTA: metal reacts only where it touches Si/poly; no reaction on oxide/nitride spacers → self-aligned`
- **Problem**: TiSi₂ (C49→C54) and CoSi₂ (CoSi→CoSi₂) require a **two-step RTA** (RTA1 → selective strip → higher-T RTA2 to reach the low-resistivity phase). Mentioning this concisely prevents students from thinking a single low-T anneal finishes Ti/Co salicide.
- **Replacement**:
  - zh: `② 快速退火：金属仅与裸露 Si/多晶硅反应生成硅化物，在 SiO₂/Si₃N₄ 侧墙上不反应 → 自对准（Ti/Co 去未反应金属后常再做第二步高温退火转低阻相）`
  - en: `② RTA: metal reacts only on exposed Si/poly, not on oxide/nitride spacers → self-aligned (Ti/Co typically use a second higher-T RTA after strip to form the low-resistance phase)`

---

## Missing rules

### 1. `missing_pad_opening` (`error`)
- **When to trigger**: Final passivation (`pecvd` Si₃N₄/SiO₂ or dielectric cap) is deposited over the last metal layer, and `wafer_probe`, `wire_bonding`, or `flip_chip` is run without patterning and etching pad-opening windows through the passivation.
- **Why**: Students frequently add PECVD passivation after seeing `missing_passivation`, then forget to open the bond pads, leaving probe needles/wire bonds hitting insulating nitride.
- **Diagnostic**:
  - zh: `末层金属已被钝化介质完全覆盖，未开焊盘窗口时探针或键合线无法与金属电接触。` | Fix: `在钝化层沉积后增加光刻与刻蚀（并去胶）打开焊盘窗口，再进行针测或键合。`
  - en: `Passivation completely covers the top metal. Without etched pad openings, probes or bonds cannot make electrical contact.` | Fix: `Pattern and etch pad openings through the passivation (and strip resist) before probing or bonding.`

### 2. `missing_ild_after_rmg` (`error`)
- **When to trigger**: Contact etch (`rie`/`wet_etch`) or contact metallization (`sputtering` Ti/TiN, `cvd_tungsten`) immediately follows `hkmg_rmg` with no insulating cap/ILD deposited over the replacement metal gate.
- **Why**: After gate-opening CMP and RMG fill, the top of the metal gate is flush and exposed. Without a self-aligned contact (SAC) cap or upper ILD, contact etch/fill shorts the gate to source/drain. *(This also catches an actual bug in `finfet-22nm` and `gaa-2nm`.)*
- **Diagnostic**:
  - zh: `替代金属栅完成后栅顶金属处于暴露状态，直接开接触孔或沉积接触金属会将栅极与源漏短接。` | Fix: `在 HKMG 后栅之后先沉积层间介质/自对准接触盖层，再光刻刻蚀接触孔并填充钨。`
  - en: `The replacement metal gate top is exposed after gate-last fill. Etching contacts or depositing contact metal directly can short the gate to source/drain.` | Fix: `Deposit an ILD or self-aligned contact cap after HKMG replacement before patterning and filling contacts.`

### 3. `backgrinding_after_bspdn` (`error`)
- **When to trigger**: `backgrinding` appears after `backside_power`.
- **Why**: `backside_power` already bonds a carrier wafer, thins the silicon substrate to a few hundred nm, and builds the backside power grid; running `backgrinding` afterward grinds away the newly built power network. *(Catches an actual bug in `gaa-2nm`.)*
- **Diagnostic**:
  - zh: `背面供电流程已经完成晶圆减薄并构筑了背面电源网络，后续再做背面研磨会磨毁背面金属或器件层。` | Fix: `删除背面供电之后的背面研磨步骤。`
  - en: `Backside power already thins the silicon to a few hundred nm and builds the backside power grid. Backgrinding afterward would grind away that network.` | Fix: `Remove backgrinding after backside power delivery.`

### 4. `au_missing_adhesion` (`warning`)
- **When to trigger**: Evaporating/sputtering gold (`material: "au"`) directly on Si, SiO₂, or Si₃N₄ without a preceding Ti (or Cr) adhesion layer.
- **Why**: Gold has extremely poor adhesion to SiO₂/Si₃N₄/Si and peels off during lift-off or wire bonding (and Au is strictly banned from CMOS FEOL tools due to deep-level lifetime killing). *(Catches an actual bug in `mems`.)*
- **Diagnostic**:
  - zh: `金与硅、氧化硅和氮化硅的附着力很差，直接沉积易在剥离或键合时脱落；且金会污染前段硅器件载流子寿命。` | Fix: `在蒸镀金之前先沉积薄 Ti（或 Cr）粘附层，并避免将金带入前段 CMOS 产线。`
  - en: `Gold adheres poorly to Si, SiO₂, and Si₃N₄ and readily peels during lift-off or bonding; Au also degrades carrier lifetime in front-end silicon.` | Fix: `Deposit a thin Ti (or Cr) adhesion layer before gold evaporation, and keep Au out of front-end CMOS lines.`

### 5. `wet_etch_fine_pattern` (`warning`)
- **When to trigger**: Isotropic `wet_etch` is used to transfer a pattern exposed by KrF, ArF, ArF immersion, EUV, or e-beam lithography (or after `g_line`/`i_line` fine contact/line masks on thick films).
- **Why**: The engine currently flags `barrel_plasma` (`isotropic_fine_etch`), yet allows isotropic `wet_etch` on DUV/EUV patterns even though 1:1 lateral undercut completely destroys sub-micron features.
- **Diagnostic**:
  - zh: `湿法腐蚀为各向同性，横向钻蚀量接近刻蚀深度，会严重破坏亚微米或 DUV/EUV 细图形线宽。` | Fix: `精细图形转移改用各向异性的 RIE、ICP 或 ALE 刻蚀。`
  - en: `Wet etching is isotropic, undercutting laterally by roughly the etch depth and destroying sub-micron or DUV/EUV fine features.` | Fix: `Use directional RIE, ICP, or ALE for fine pattern transfer.`

### 6. `o2_ash_on_lowk_or_cu` (`warning`)
- **When to trigger**: Standard oxidizing `resist_strip` (O₂ plasma ash) runs while porous `lowk` dielectric or bare `cu` is exposed.
- **Why**: O₂ plasma depletes methyl (`Si–CH₃`) groups from SiCOH low-k dielectrics (raising `k` and causing moisture absorption) and oxidizes exposed copper. Real BEOL fabs use H₂/N₂ reducing plasma or specialized wet strippers.
- **Diagnostic**:
  - zh: `O₂ 等离子灰化会剥离低 k 介质中的甲基导致 k 值升高和吸湿，并氧化暴露的铜表面。` | Fix: `在低 k 或露铜后段工艺中，实际产线需改用 H₂/N₂ 还原性等离子体或相容湿法去胶。`
  - en: `O₂ plasma ashing strips methyl groups from low-k dielectrics (raising k and moisture uptake) and oxidizes exposed copper.` | Fix: `In BEOL low-k or exposed-Cu flows, production fabs replace O₂ ash with reducing H₂/N₂ plasma or Cu-compatible wet strippers.`

### 7. `mems_mechanical_package_damage` (`warning`)
- **When to trigger**: `backgrinding`, `blade_dicing`, or `molding` runs after deep MEMS micromachining (`koh_etch` or `drie_bosch`).
- **Why**: Backgrinding and high-pressure DI-water blade dicing shatter fragile MEMS membranes/cantilevers and cause stiction; epoxy transfer molding fills and locks moving micromirrors or pressure diaphragms. *(Catches an actual bug in `mems`.)*
- **Diagnostic**:
  - zh: `MEMS 释放空腔或深槽结构非常脆弱：背面研磨与水冲砂轮划片易致薄膜碎裂粘连，环氧塑封会直接封死活动结构。` | Fix: `优先改用隐形切割 (stealth dicing)，并采用带光学窗或压力孔的腔体封装替代环氧塑封。`
  - en: `Released MEMS cavities and membranes are fragile: backgrinding and water-jet blade dicing can fracture or cause stiction, and epoxy transfer molding locks moving parts shut.` | Fix: `Use stealth dicing instead of blade dicing, and use an open-cavity/window package rather than solid epoxy molding.`

### 8. `liftoff_process_mismatch` (`warning`)
- **When to trigger**: Metal is deposited directly onto developed photoresist (lift-off pattern) using conformal `sputtering`/`cvd_tungsten`, OR followed by O₂ plasma `resist_strip` instead of solvent lift-off.
- **Why**: Students frequently confuse subtractive metal etch with lift-off; conformal sputtering coats resist sidewalls (preventing lift-off), and O₂ plasma ashing cannot float away the metal overburden (leaving metal flakes across the wafer).
- **Diagnostic**:
  - zh: `在光刻胶图形上直接沉积金属属于剥离 (lift-off) 工艺，需要视线蒸发与有机溶剂浸泡剥离；溅射易包覆侧壁且 O₂ 等离子灰化无法带走顶层金属。` | Fix: `工业铝互连请先整面沉积金属，再光刻、刻蚀并去胶；若刻意做剥离，请用电子束蒸发并配合溶剂剥离。`
  - en: `Depositing metal onto patterned resist is a lift-off flow, which requires line-of-sight evaporation and solvent lift-off; conformal sputtering coats sidewalls and O₂ plasma ashing cannot remove the metal overburden.` | Fix: `For standard subtractive Al wiring, deposit blanket metal first, then pattern, etch, and strip; for intentional lift-off, use e-beam evaporation with solvent lift-off.`

---

## Preset comments

### Cross-preset architectural note (`poly_gate` & `ldd_spacer` overlap)
In `cmos-12um`, `cmos-035um`, `cu-130nm`, `finfet-22nm`, and `gaa-2nm`, `poly_gate` (step ⑤) and `ldd_spacer` (step ④) **both** already animate heavy S/D ion implants inside their composite modules, yet every preset then adds explicit `ion_implant{"dopant":"n"}` / `ion_implant{"dopant":"p"}` steps afterward. In `finfet-22nm` and `gaa-2nm`, `poly_gate` also stands in for a **dummy poly gate** (which does *not* receive a real gate oxide or S/D implant). Clarifying this in the preset notes—or making `poly_gate` stop after gate etch when used in a chain—will avoid confusing students watching the animation.

### 1. `planar-bipolar` (1959 平面工艺双极晶体管)
- **Critical — Al lift-off instead of subtractive Al wet etch**: The sequence `spin_coat → soft_bake → contact_aligner{"mask":"lines"} → develop → thermal_evaporation{"material":"al"} → resist_strip` is lift-off (and incompatible with O₂ ash), contradicting both 1959 Fairchild planar production and `[planar_process]` steps ⑪–⑬ (`蒸发铝 → 光刻 → 腐蚀铝 → 去胶`).
  - **Fix**: Replace that segment with `thermal_evaporation{"material":"al"} → spin_coat → soft_bake → contact_aligner{"mask":"lines"} → develop → hard_bake → wet_etch → resist_strip`.
- **Should fix — Thin `dry_oxidation` after base diffusion**: Re-oxidizing the base window with `dry_oxidation` grows a thin oxide poorly suited to masking heavy phosphorus emitter diffusion; `wet_oxidation` is realistic.
- **Minor historical note**: `rca_clean` (1965), `blade_dicing` (1970s), and epoxy `molding` (mid-1960s; 1959 2N697 used TO-5 metal cans) post-date 1959, though the preset description already includes a good period-stand-in disclaimer.

### 2. `silicon-gate` (1971 PMOS/NMOS 硅栅工艺)
- **Critical — Masked S/D lithography defeats self-aligned silicon gate**: After `poly_gate`, the preset runs `contact_aligner{"mask":"holes"} → develop → hard_bake → wet_etch → resist_strip → thermal_diffusion{"dopant":"n"}`. The entire breakthrough of the 1968–71 single-polarity silicon-gate process is that the polysilicon gate *itself* acts as the mask for blanket thin-oxide removal and self-aligned S/D diffusion—**no S/D lithography mask is used**! Also `dry_oxidation` right before `poly_gate` duplicates `poly_gate` step ①.
  - **Fix**: Remove the redundant `dry_oxidation` before `poly_gate`, and remove the `holes` lithography before S/D diffusion (use a blanket `wet_etch` oxide dip directly after `poly_gate`, followed by `rca_clean → thermal_diffusion{"dopant":"n"}`, or rely on `poly_gate`'s self-aligned doping).
- **Critical — Same Al lift-off bug as `planar-bipolar`**: Change `develop → thermal_evaporation{"material":"al"} → resist_strip` to subtractive Al wet etch (`thermal_evaporation{"material":"al"} → spin_coat → soft_bake → contact_aligner{"mask":"lines"} → develop → hard_bake → wet_etch → resist_strip`).

### 3. `cmos-12um` (1985 1.2 µm CMOS)
- **Should fix — `wet_etch` for 1.2 µm BPSG contact holes**: Opening ~1.2 µm contacts through ~1 µm BPSG with isotropic `wet_etch` undercuts ~1 µm per side, widening contacts past 3 µm and shorting to gates. By 1985 1.2 µm CMOS, contact etching used anisotropic **`rie`** (just as the Al etch right after it does).
  - **Fix**: Change `wet_etch` after `g_line_stepper{"mask":"holes"}` to `rie`.
- **Should fix — Redundant `dry_oxidation` before `poly_gate`**: Remove `dry_oxidation` before `poly_gate` to match `cmos-035um` and `cu-130nm` (since `poly_gate` grows the gate oxide internally).
- **Minor**: Running `rta` before `apcvd{"material":"bpsg"} → bpsg_reflow` (900 °C furnace reflow) undermines RTA's low thermal budget; in 1985 1.2 µm CMOS, S/D activation and BPSG reflow were typically combined in a furnace (or RTA followed reflow).

### 4. `cmos-035um` (1995 0.35 µm CMOS)
- **Critical / Should fix — Well drive-in uses `rta` instead of `furnace_anneal`**: `ion_implant{"dopant":"n"} → resist_strip → rta → rca_clean → locos` cannot drive a 1.5–3 µm CMOS n-well in 1–10 seconds.
  - **Fix**: Change the first `rta` (well anneal) to **`furnace_anneal`** (matching `cmos-12um`).
- **Should fix — Missing ILD CMP before contact lithography and W-CMP**: Depositing `pecvd{"material":"sio2"}` directly over gate topography and running i-line contact litho + `cvd_tungsten → cmp` without planarizing the ILD first causes DOF issues and tungsten puddles in valleys.
  - **Fix**: Insert **`cmp`** right after `pecvd{"material":"sio2"}`.
- **Nice to have**: Consider adding `salicide{"material":"ti"}` after S/D `rta` (standard at 0.35 µm logic CMOS, especially beneath W plugs).

### 5. `cu-130nm` (2001 130 nm 铜双大马士革)
- **Should fix — Missing ILD CMP**: Insert **`cmp`** after `pecvd{"material":"sio2"}` before KrF (248 nm) contact lithography and W-plug CMP.
- **Should fix — Missing well implants**: The flow has complementary n and p S/D implants with no well implant/anneal after `sti`, leaving one transistor type without a well. Add a well implant + anneal (or state in the description that well formation is omitted for brevity).
- **Should fix — `hard_bake` on KrF CAR**: Remove the 5 `hard_bake` steps after `krf_scanner → peb → develop` (DUV chemically amplified resists do not use traditional thermal hard bake).
- **Should fix — Wire bonding onto bare Cu**: Opening `pecvd{"material":"si3n4"}` directly over Cu and running `wire_bonding` causes Cu pad oxidation failures; either add an Al pad cap (`sputtering{"material":"al"}` + pattern) before passivation or use `flip_chip` (or note the simplification).

### 6. `finfet-22nm` (2011 22 nm FinFET + HKMG)
- **Critical — `finfet → sti` is backwards/destructive**: `[finfet]` already deposits and recesses the inter-fin STI oxide! Running standalone `sti` afterward etches trenches across the fins.
  - **Fix**: Remove `sti` after `finfet`.
- **Critical — Missing ILD/cap after `hkmg_rmg`**: Immediately following `hkmg_rmg` with contact lithography + `rie` + `cvd_tungsten` shorts contacts directly to the exposed replacement metal gate top.
  - **Fix**: Insert **`pecvd{"material":"sio2"}`** (upper ILD/contact dielectric) after `hkmg_rmg` and before contact lithography.
- **Should fix — Lithography realism & packaging**:
  1. Replace `arf_immersion` on the coarse `wide` implant mask and the final passivation `holes` opening with **`i_line_stepper`** (mix-and-match lithography; remove `peb` and `hard_bake` accordingly, and remove `hard_bake` on remaining ArF immersion steps).
  2. Replace `wire_bonding` with **`flip_chip`** (22 nm logic processors used flip-chip, and bare Cu is not wire-bonded directly).
  3. Clarify in the description that `strained_sige` provides in-situ B-doped pMOS S/D while `ion_implant{"dopant":"n"}` represents nMOS S/D:
     - zh: `先形成鳍与鳍间浅槽隔离，再制作假栅、侧墙及原位硼掺杂 SiGe 源漏（PMOS）与 n 型源漏注入（NMOS）。ILD CMP 露出假栅后完成替代金属栅并补沉积层间介质，接着制作钨接触、铜布线与倒装焊封装。`
     - en: `Form fins with inter-fin isolation, then dummy gate, spacers, in-situ B-doped SiGe S/D (PMOS), and n-type S/D implant (NMOS). After ILD CMP and replacement metal gate, deposit an upper ILD cap, build tungsten contacts and copper wiring, and finish with flip-chip packaging.`

### 7. `gaa-2nm` (2025 2 nm GAA + 背面供电)
- **Critical — `gaa_nanosheet → sti` is redundant/destructive**: `[gaa_nanosheet]` step ⑤ already forms STI oxide. Remove `sti`.
- **Critical — `backgrinding`, `blade_dicing`, and `wire_bonding` after `backside_power`**: `backside_power` already bonds a carrier wafer, thins the substrate to a few hundred nm, and builds the backside power grid! Running `backgrinding` afterward destroys the BSPDN; `blade_dicing` and perimeter `wire_bonding` are completely unrealistic for 2 nm GAA + BSPDN.
  - **Fix**: Remove `backgrinding`, replace `blade_dicing` with **`stealth_dicing`**, and replace `die_attach → wire_bonding` with **`flip_chip`** (or `hybrid_bonding`).
- **Critical — Missing ILD/cap after `hkmg_rmg`**: Insert **`pecvd{"material":"sio2"}`** after `hkmg_rmg` before contact lithography + `cvd_tungsten`.
- **Should fix — `euv` on coarse implant & passivation masks + `hard_bake`**: Use `i_line_stepper` for the coarse `wide` mask and final passivation `holes` (never a $200M EUV scanner!), and remove `hard_bake` on EUV CAR.
- **Should fix — 2 nm process approximations**: Note in the description that catalog `ion_implant` and `cvd_tungsten` stand in for 2 nm selective epitaxial nMOS S/D (Si:P) and Co/Ru/Mo MOL contacts:
  - zh: `教学示意流程：准备纳米片沟道（含隔离），形成假栅、侧墙与替代金属栅，补沉积层间介质后完成正面接触、铜互连与背面供电，最后采用隐形切割与倒装焊/先进封装。目录中的注入与钨塞分别示意 2 nm 的外延源漏与 Co/Ru/Mo 局部接触。`
  - en: `An illustrative flow prepares nanosheet channels (with isolation), builds a dummy and replacement gate, caps with ILD, completes front-side contacts, Cu wiring, and backside power, and finishes with stealth dicing and flip-chip packaging. Catalog implant and W plugs stand in for 2 nm epitaxial S/D and Co/Ru/Mo local contacts.`

### 8. `mems` (MEMS 微镜 / 压力传感器)
- **Critical — Bare Au without Ti/Cr adhesion layer**: `ebeam_evaporation{"material":"au"}` directly onto Si/Si₃N₄ will peel off.
  - **Fix**: Insert **`sputtering{"material":"ti"}`** (or Ti adhesion layer) directly before `ebeam_evaporation{"material":"au"}`.
- **Critical — `backgrinding`, `blade_dicing`, and `molding` destroy the released MEMS device**: Backgrinding and water-jet blade dicing shatter released KOH/DRIE membranes, and solid epoxy `molding` glues shut the micromirror/pressure diaphragm!
  - **Fix**: Remove `backgrinding`, replace `blade_dicing` with **`stealth_dicing`** (its own caption says "ideal for thin wafers & MEMS"!), and remove `molding` (or note open-cavity/window packaging in the description).
- **Should fix — Order of metallization vs. deep release**: Spin-coating resist and evaporating Au *after* deep KOH cavities and Bosch DRIE trenches causes severe resist pooling on the same surface. Pattern Ti/Au electrodes **before** deep DRIE release (or note that KOH is etched from the wafer backside).
- **Updated description**:
  - zh: `先用氮化硅硬掩模定义背面 KOH 体硅空腔，在正面制作 Ti/Au 电极（Ti 作粘附层），再用 Bosch DRIE 释放深槽结构，并以无水隐形切割分离芯片。活动微镜/膜片需采用带窗口或通气孔的腔体封装而非环氧塑封，且为避免膜应力保留无末层 PECVD 钝化的提示。`
  - en: `A nitride mask defines a backside KOH bulk-silicon cavity, front-side Ti/Au electrodes (Ti for adhesion) are formed, and Bosch DRIE releases the deep trenches before dry stealth dicing. Moving micromirrors/diaphragms require cavity/window packaging rather than epoxy molding, and the final PECVD passivation warning is kept visible because cap stress affects moving membranes.`

### 9. `broken-cu`, `broken-implant`, `broken-resist`
- **`broken-implant`**: If `implant_before_metal` is upgraded from `warning` to `error` (see Critical error #4), update the preset description:
  - zh: `离子注入之后直接蒸镀铝。规则将金属化前未激活掺杂报告为错误。`
  - en: `Al follows implantation directly. The engine flags missing dopant activation before metallization as an error.`
  - Also consider changing the Al step from lift-off (`develop → thermal_evaporation{"material":"al"} → resist_strip`) to subtractive Al wet etch so it doesn't introduce a second unintended process quirk.
- **`broken-cu`**: Good demonstration of missing TaN/Ta barrier; minor cleanup to drop `hard_bake` after KrF `develop`.
- **`broken-resist`**: Clean, accurate, and effective as written.

## Round 5 — research-frontier captions (Antigravity → Claude)

Antigravity reviewed the captions of the 13 frontier animations (`docs/briefs/agy/out-review-anim.json`, applied by `docs/briefs/agy-apply-anim-review.js`). Accepted: DSA sub-10 nm needs high-χ BCPs (not PS-b-PMMA); SAM = 自组装单分子层; fully self-aligned vias still need via lithography but tolerate overlay error; hypotaxy orientation is set by the single-crystal graphene above, not the substrate; 闪蒸 → 闪退火 for Si(100) flash cleaning; light-sheet printing uses a red (660 nm) sheet and a blue (440 nm) projected pattern (animation colors swapped too). Claude's override: the Science 2016 metalens encodes phase by **rotating TiO₂ nanofins (Pancharatnam–Berry phase)**, so the caption says that rather than "propagation phase", and unverified nanofin widths were dropped.
