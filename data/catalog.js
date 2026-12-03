/*
 * FabPath — process catalog (the shared contract between engine, text and animation).
 * Owner: Claude (animation). Do not rename ids: engine rules (js/engine.js),
 * text (data/text.zh.js / text.en.js) and animations (js/anim/*) are all keyed by them.
 *
 * Fields
 *   id     unique id
 *   cat    category id (see CATEGORIES)
 *   year   approximate year of introduction into production / first demonstration
 *   name   { zh, en } short display name
 *   view   'xsec'  -> animated on the wafer cross-section simulator
 *          'scene' -> stand-alone scene (crystal growth, dicing, bonding ...)
 *   params optional: { material: [list of material ids, first = default] }
 *          or { mask: ['lines','wide','holes','trench'] } for exposure steps (first = default)
 *   module true for macro steps that contain their own internal patterning
 */
(function (root) {
  const CATEGORIES = [
    { id: 'wafer',    color: '#8a9bb0', name: { zh: '衬底制备', en: 'Substrate' } },
    { id: 'historic', color: '#b08a5a', name: { zh: '早期器件工艺', en: 'Historic Devices' } },
    { id: 'clean',    color: '#5ab0a8', name: { zh: '清洗', en: 'Cleaning' } },
    { id: 'oxid',     color: '#6fa8dc', name: { zh: '氧化', en: 'Oxidation' } },
    { id: 'doping',   color: '#e06666', name: { zh: '掺杂', en: 'Doping' } },
    { id: 'anneal',   color: '#f6b26b', name: { zh: '退火', en: 'Annealing' } },
    { id: 'depo',     color: '#93c47d', name: { zh: '薄膜沉积', en: 'Deposition' } },
    { id: 'litho',    color: '#c27ba0', name: { zh: '光刻', en: 'Lithography' } },
    { id: 'etch',     color: '#e69138', name: { zh: '刻蚀', en: 'Etching' } },
    { id: 'planar',   color: '#76a5af', name: { zh: '平坦化', en: 'Planarization' } },
    { id: 'metal',    color: '#bcbcbc', name: { zh: '金属化', en: 'Metallization' } },
    { id: 'module',   color: '#8e7cc3', name: { zh: '器件模块', en: 'Device Modules' } },
    { id: 'backend',  color: '#a4805a', name: { zh: '封装与测试', en: 'Packaging & Test' } },
  ];

  /* Material ids used by params and by the animation simulator */
  const MATERIALS = {
    si:      { zh: '单晶硅', en: 'Silicon' },
    sio2:    { zh: '二氧化硅', en: 'SiO₂' },
    si3n4:   { zh: '氮化硅', en: 'Si₃N₄' },
    poly:    { zh: '多晶硅', en: 'Poly-Si' },
    bpsg:    { zh: '硼磷硅玻璃', en: 'BPSG' },
    lowk:    { zh: '低k介质 SiCOH', en: 'Low-k SiCOH' },
    hfo2:    { zh: '高k HfO₂', en: 'High-k HfO₂' },
    al2o3:   { zh: '氧化铝', en: 'Al₂O₃' },
    al:      { zh: '铝', en: 'Aluminum' },
    cu:      { zh: '铜', en: 'Copper' },
    cuseed:  { zh: '铜籽晶层', en: 'Cu seed' },
    w:       { zh: '钨', en: 'Tungsten' },
    tin:     { zh: '氮化钛', en: 'TiN' },
    tan:     { zh: '氮化钽/钽', en: 'TaN/Ta' },
    ti:      { zh: '钛', en: 'Titanium' },
    ni:      { zh: '镍', en: 'Nickel' },
    co:      { zh: '钴', en: 'Cobalt' },
    ru:      { zh: '钌', en: 'Ruthenium' },
    au:      { zh: '金', en: 'Gold' },
    sige:    { zh: '锗硅', en: 'SiGe' },
    gaas:    { zh: '砷化镓', en: 'GaAs' },
    gan:     { zh: '氮化镓', en: 'GaN' },
    resist:  { zh: '光刻胶', en: 'Photoresist' },
    silicide:{ zh: '金属硅化物', en: 'Silicide' },
  };

  const P = (id, cat, year, zh, en, view, extra) =>
    Object.assign({ id, cat, year, name: { zh, en }, view: view || 'xsec' }, extra || {});

  const PROCESSES = [
    // ── Substrate ───────────────────────────────────────────────
    P('cz_growth',      'wafer', 1950, '直拉法单晶生长 (CZ)', 'Czochralski Crystal Growth', 'scene'),
    P('fz_growth',      'wafer', 1953, '区熔法单晶生长 (FZ)', 'Float-Zone Crystal Growth', 'scene'),
    P('wafer_prep',     'wafer', 1958, '切片、研磨与抛光', 'Wafer Slicing, Lapping & Polishing', 'scene'),
    P('soi_smartcut',   'wafer', 1995, 'SOI 智能剥离 (Smart Cut)', 'SOI by Smart Cut', 'xsec'),

    // ── Historic discrete devices ───────────────────────────────
    P('point_contact',  'historic', 1947, '点接触晶体管', 'Point-Contact Transistor', 'scene'),
    P('grown_junction', 'historic', 1951, '生长结工艺', 'Grown-Junction Process', 'scene'),
    P('alloy_junction', 'historic', 1952, '合金结工艺', 'Alloy-Junction Process', 'scene'),
    P('mesa',           'historic', 1957, '台面晶体管工艺', 'Mesa Transistor Process', 'xsec'),
    P('planar_process', 'historic', 1959, '平面工艺 (Hoerni)', 'Planar Process (Hoerni)', 'xsec'),

    // ── Cleaning ────────────────────────────────────────────────
    P('rca_clean',      'clean', 1965, 'RCA 标准清洗', 'RCA Standard Clean', 'xsec'),
    P('piranha_clean',  'clean', 1970, 'SPM 食人鱼清洗', 'Piranha (SPM) Clean', 'xsec'),
    P('hf_dip',         'clean', 1970, 'HF 稀释漂洗去自然氧化层', 'HF Dip (Native-Oxide Strip)', 'xsec'),
    P('megasonic_clean','clean', 1990, '单片兆声/喷淋清洗', 'Single-Wafer Megasonic Clean', 'xsec'),

    // ── Oxidation ───────────────────────────────────────────────
    P('dry_oxidation',  'oxid', 1957, '干氧热氧化', 'Dry Thermal Oxidation', 'xsec'),
    P('wet_oxidation',  'oxid', 1957, '湿氧热氧化', 'Wet Thermal Oxidation', 'xsec'),
    P('rto_issg',       'oxid', 1999, '快速热氧化 / 原位水汽生成 (ISSG)', 'Rapid Thermal Oxidation / ISSG', 'xsec'),

    // ── Doping ──────────────────────────────────────────────────
    P('thermal_diffusion','doping', 1956, '热扩散掺杂（预淀积+推进）', 'Thermal Diffusion (Predep + Drive-in)', 'xsec',
      { params: { dopant: ['p', 'n'] } }),
    P('ion_implant',    'doping', 1973, '离子注入', 'Ion Implantation', 'xsec',
      { params: { dopant: ['n', 'p'] } }),
    P('plasma_doping',  'doping', 2005, '等离子体浸没掺杂 (PLAD)', 'Plasma Doping (PLAD)', 'xsec',
      { params: { dopant: ['p', 'n'] } }),

    // ── Annealing ───────────────────────────────────────────────
    P('furnace_anneal', 'anneal', 1960, '炉管退火', 'Furnace Anneal', 'xsec'),
    P('rta',            'anneal', 1985, '快速热退火 (RTA/尖峰退火)', 'Rapid Thermal / Spike Anneal', 'xsec'),
    P('laser_anneal',   'anneal', 2005, '激光/毫秒退火', 'Laser / Millisecond Anneal', 'xsec'),

    // ── Deposition ──────────────────────────────────────────────
    P('thermal_evaporation','depo', 1950, '热蒸发镀膜', 'Thermal Evaporation', 'xsec', { params: { material: ['al', 'au'] } }),
    P('ebeam_evaporation',  'depo', 1965, '电子束蒸发', 'E-beam Evaporation', 'xsec', { params: { material: ['al', 'au', 'ti'] } }),
    P('si_epitaxy',     'depo', 1960, '硅气相外延 (VPE)', 'Silicon Vapor-Phase Epitaxy', 'xsec', { params: { material: ['si', 'sige'] } }),
    P('apcvd',          'depo', 1965, '常压化学气相沉积 (APCVD)', 'Atmospheric-Pressure CVD', 'xsec', { params: { material: ['sio2', 'bpsg'] } }),
    P('lpcvd',          'depo', 1975, '低压化学气相沉积 (LPCVD)', 'Low-Pressure CVD', 'xsec', { params: { material: ['poly', 'si3n4', 'sio2'] } }),
    P('sputtering',     'depo', 1975, '磁控溅射 (PVD)', 'Magnetron Sputtering (PVD)', 'xsec', { params: { material: ['al', 'ti', 'tin', 'tan', 'cuseed', 'ni', 'co'] } }),
    P('pecvd',          'depo', 1978, '等离子体增强 CVD (PECVD)', 'Plasma-Enhanced CVD', 'xsec', { params: { material: ['sio2', 'si3n4', 'lowk'] } }),
    P('mbe',            'depo', 1970, '分子束外延 (MBE)', 'Molecular Beam Epitaxy', 'xsec', { params: { material: ['gaas', 'sige'] } }),
    P('mocvd',          'depo', 1980, '金属有机化学气相沉积 (MOCVD)', 'Metal-Organic CVD', 'xsec', { params: { material: ['gan', 'gaas'] } }),
    P('spin_on_glass',  'depo', 1980, '旋涂玻璃/旋涂介质 (SOG/SOD)', 'Spin-On Glass / Dielectric', 'xsec'),
    P('hdp_cvd',        'depo', 1995, '高密度等离子体 CVD (HDP-CVD)', 'High-Density-Plasma CVD', 'xsec', { params: { material: ['sio2'] } }),
    P('ald',            'depo', 2001, '原子层沉积 (ALD)', 'Atomic Layer Deposition', 'xsec', { params: { material: ['hfo2', 'al2o3', 'tin', 'tan', 'ru'] } }),
    P('cvd_tungsten',   'depo', 1988, 'CVD 钨填充', 'CVD Tungsten Fill', 'xsec'),
    P('electroplating', 'depo', 1997, '电化学镀铜 (ECP)', 'Copper Electroplating (ECP)', 'xsec'),

    // ── Lithography ─────────────────────────────────────────────
    P('hmds_prime',     'litho', 1970, 'HMDS 增粘处理', 'HMDS Priming', 'xsec'),
    P('spin_coat',      'litho', 1960, '旋涂光刻胶', 'Photoresist Spin Coating', 'xsec'),
    P('soft_bake',      'litho', 1960, '前烘（软烘）', 'Soft Bake', 'xsec'),
    P('contact_aligner','litho', 1960, '接触/接近式曝光', 'Contact / Proximity Printing', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('projection_1x',  'litho', 1973, '1:1 投影扫描曝光', '1× Projection Scanning', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('g_line_stepper', 'litho', 1978, 'g 线步进曝光 (436 nm)', 'g-line Stepper (436 nm)', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('i_line_stepper', 'litho', 1990, 'i 线步进曝光 (365 nm)', 'i-line Stepper (365 nm)', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('krf_scanner',    'litho', 1995, 'KrF 深紫外扫描 (248 nm)', 'KrF DUV Scanner (248 nm)', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('arf_dry',        'litho', 2001, 'ArF 干式扫描 (193 nm)', 'ArF Dry Scanner (193 nm)', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('arf_immersion',  'litho', 2006, 'ArF 浸没式 (193i)', 'ArF Immersion (193i)', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('euv',            'litho', 2019, '极紫外光刻 (EUV 13.5 nm)', 'EUV Lithography (13.5 nm)', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('high_na_euv',    'litho', 2025, '高数值孔径 EUV (0.55 NA)', 'High-NA EUV (0.55 NA)', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('ebeam_litho',    'litho', 1975, '电子束直写', 'E-beam Direct Write', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('nanoimprint',    'litho', 2005, '纳米压印光刻', 'Nanoimprint Lithography', 'xsec', { params: { mask: ['lines', 'wide', 'holes', 'trench'] } }),
    P('peb',            'litho', 1990, '曝光后烘 (PEB)', 'Post-Exposure Bake', 'xsec'),
    P('develop',        'litho', 1960, '显影', 'Develop', 'xsec'),
    P('hard_bake',      'litho', 1960, '坚膜（后烘）', 'Hard Bake', 'xsec'),
    P('sadp',           'litho', 2009, '自对准双重图形 (SADP/SAQP)', 'Self-Aligned Double/Quad Patterning', 'xsec', { module: true }),
    P('resist_strip',   'litho', 1975, '去胶（等离子灰化/湿法）', 'Resist Strip (Ashing / Wet)', 'xsec'),

    // ── Etching ─────────────────────────────────────────────────
    P('wet_etch',       'etch', 1957, '湿法各向同性刻蚀 (BOE/HF)', 'Isotropic Wet Etch (BOE/HF)', 'xsec'),
    P('koh_etch',       'etch', 1967, 'KOH 各向异性湿法刻蚀', 'KOH Anisotropic Wet Etch', 'xsec'),
    P('barrel_plasma',  'etch', 1971, '桶式等离子体刻蚀', 'Barrel Plasma Etch', 'xsec'),
    P('rie',            'etch', 1976, '反应离子刻蚀 (RIE)', 'Reactive Ion Etching', 'xsec'),
    P('icp_etch',       'etch', 1993, '高密度等离子体刻蚀 (ICP)', 'High-Density Plasma Etch (ICP)', 'xsec'),
    P('drie_bosch',     'etch', 1994, '深反应离子刻蚀 (Bosch)', 'Deep RIE (Bosch Process)', 'xsec'),
    P('ale',            'etch', 2015, '原子层刻蚀 (ALE)', 'Atomic Layer Etching', 'xsec'),

    // ── Planarization ───────────────────────────────────────────
    P('bpsg_reflow',    'planar', 1980, 'BPSG 高温回流', 'BPSG Reflow', 'xsec'),
    P('sog_etchback',   'planar', 1985, 'SOG 回刻平坦化', 'SOG Etch-back', 'xsec'),
    P('cmp',            'planar', 1990, '化学机械抛光 (CMP)', 'Chemical-Mechanical Polishing', 'xsec'),

    // ── Metallization ───────────────────────────────────────────
    P('salicide',       'metal', 1985, '自对准硅化物 (Salicide)', 'Self-Aligned Silicide', 'xsec', { params: { material: ['co', 'ti', 'ni'] } }),
    P('sintering',      'metal', 1965, '合金化烧结 (Forming-gas)', 'Contact Sintering (Forming Gas)', 'xsec'),

    // ── Device modules (macro steps) ────────────────────────────
    P('locos',          'module', 1970, '局部氧化隔离 (LOCOS)', 'LOCOS Isolation', 'xsec', { module: true }),
    P('sti',            'module', 1996, '浅沟槽隔离 (STI)', 'Shallow Trench Isolation', 'xsec', { module: true }),
    P('poly_gate',      'module', 1968, '自对准多晶硅栅', 'Self-Aligned Poly-Si Gate', 'xsec', { module: true }),
    P('ldd_spacer',     'module', 1980, 'LDD 与侧墙', 'LDD & Sidewall Spacer', 'xsec', { module: true }),
    P('strained_sige',  'module', 2003, '应变硅：SiGe 源漏', 'Strained Si: Embedded SiGe S/D', 'xsec', { module: true }),
    P('hkmg_rmg',       'module', 2007, '高k金属栅（后栅/替代栅）', 'High-k / Metal Gate (Gate-Last)', 'xsec', { module: true }),
    P('finfet',         'module', 2011, 'FinFET 鳍形成', 'FinFET Fin Formation', 'xsec', { module: true }),
    P('gaa_nanosheet',  'module', 2022, 'GAA 纳米片环栅', 'GAA Nanosheet', 'xsec', { module: true }),
    P('damascene',      'module', 1997, '铜双大马士革互连', 'Copper Dual Damascene', 'xsec', { module: true }),
    P('backside_power', 'module', 2025, '背面供电 (BSPDN)', 'Backside Power Delivery', 'xsec', { module: true }),

    // ── Packaging & test ────────────────────────────────────────
    P('wafer_probe',    'backend', 1965, '晶圆针测 (CP)', 'Wafer Probe Test', 'scene'),
    P('backgrinding',   'backend', 1975, '背面减薄', 'Backgrinding', 'scene'),
    P('blade_dicing',   'backend', 1965, '砂轮划片', 'Blade Dicing', 'scene'),
    P('stealth_dicing', 'backend', 2002, '激光隐形切割', 'Stealth Laser Dicing', 'scene'),
    P('die_attach',     'backend', 1960, '装片（芯片粘接）', 'Die Attach', 'scene'),
    P('wire_bonding',   'backend', 1957, '引线键合', 'Wire Bonding', 'scene'),
    P('flip_chip',      'backend', 1964, '倒装焊 (C4 凸点)', 'Flip-Chip (C4 Bumps)', 'scene'),
    P('tsv',            'backend', 2010, '硅通孔 (TSV)', 'Through-Silicon Via', 'xsec'),
    P('hybrid_bonding', 'backend', 2016, '混合键合', 'Hybrid Bonding', 'scene'),
    P('molding',        'backend', 1965, '塑封', 'Molding / Encapsulation', 'scene'),
    P('final_test',     'backend', 1965, '成品测试 (FT)', 'Final Test', 'scene'),
  ];

  const api = { CATEGORIES, MATERIALS, PROCESSES,
    byId: Object.fromEntries(PROCESSES.map(p => [p.id, p])) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FabCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
