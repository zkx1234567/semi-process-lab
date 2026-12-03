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
 *   frontier true for research processes not yet in volume production; then also
 *          status { zh, en } (maturity) and refs [{ au, title, journal, year, doi }]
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
    { id: 'frontier', color: '#4dd0e1', name: { zh: '前沿研究工艺（未量产）', en: 'Research Frontier (not in volume production)' } },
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
    // frontier materials
    tio2:    { zh: '二氧化钛', en: 'TiO₂' },
    glass:   { zh: '熔石英/玻璃', en: 'Fused silica / glass' },
    mos2:    { zh: '二硫化钼 (单层)', en: 'MoS₂ (monolayer)' },
    graphene:{ zh: '石墨烯', en: 'Graphene' },
    bi:      { zh: '铋 (半金属)', en: 'Bismuth (semimetal)' },
    cnt:     { zh: '碳纳米管', en: 'Carbon nanotubes' },
    linbo3:  { zh: '铌酸锂', en: 'LiNbO₃' },
    sic:     { zh: '碳化硅', en: 'SiC' },
    ps:      { zh: '聚苯乙烯嵌段', en: 'PS block' },
    pmma:    { zh: '聚甲基丙烯酸甲酯嵌段', en: 'PMMA block' },
  };

  const P = (id, cat, year, zh, en, view, extra) =>
    Object.assign({ id, cat, year, name: { zh, en }, view: view || 'xsec' }, extra || {});

  const R = (au, title, journal, year, doi) => ({ au, title, journal, year, doi });
  const F = (id, year, zh, en, view, status, refs, extra) =>
    P(id, 'frontier', year, zh, en, view, Object.assign({ frontier: true, status: { zh: status[0], en: status[1] }, refs }, extra || {}));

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

    // ── Research frontier (not in volume production) ────────────
    F('metalens_ald', 2016, '超透镜：ALD 反向填充 TiO₂ 纳米柱', 'Metalens: ALD-Filled TiO₂ Nanopillars', 'xsec',
      ['实验室 / 小批量', 'Lab / low volume'],
      [R('M. Khorasaninejad, W. T. Chen, R. C. Devlin, J. Oh, A. Y. Zhu, F. Capasso', 'Metalenses at visible wavelengths: Diffraction-limited focusing and subwavelength resolution imaging', 'Science 352, 1190–1194', 2016, '10.1126/science.aaf6644')]),
    F('metalens_nil', 2023, '晶圆级纳米压印超透镜', 'Wafer-Scale Nanoimprinted Metalens', 'xsec',
      ['中试（消费电子导入中）', 'Pilot production'],
      [R('J. Kim, J. Seong, W. Kim, et al., J. Rho', 'Scalable manufacturing of high-index atomic layer–polymer hybrid metasurfaces for metaphotonics in the visible', 'Nature Materials 22, 474–481', 2023, '10.1038/s41563-023-01485-5')]),
    F('dsa', 2012, '嵌段共聚物定向自组装 (DSA)', 'Directed Self-Assembly of Block Copolymers', 'xsec',
      ['研发 / 先导线评估', 'R&D / pilot-line evaluation'],
      [R('C. M. Bates, T. Seshimo, M. J. Maher, et al., C. G. Willson', 'Polarity-switching top coats enable orientation of sub-10-nm block copolymer domains', 'Science 338, 775–779', 2012, '10.1126/science.1226046')]),
    F('area_selective', 2019, '区域选择性原子层沉积 (AS-ALD)', 'Area-Selective ALD', 'xsec',
      ['研发 / 早期导入', 'R&D / early adoption'],
      [R('A. J. M. Mackus, M. J. M. Merkx, W. M. M. Kessels', 'From the bottom-up: toward area-selective atomic layer deposition with high selectivity', 'Chemistry of Materials 31, 2–12', 2019, '10.1021/acs.chemmater.8b03454')]),
    F('cfet', 2022, '互补场效应晶体管堆叠 (CFET)', 'Complementary FET (Stacked n/p)', 'xsec',
      ['研发（预计 A5 节点以后）', 'R&D (beyond ~A5 node)'],
      [R('L. Tong, J. Wan, et al., W. Bao, P. Zhou', 'Heterogeneous complementary field-effect transistors based on silicon and molybdenum disulfide', 'Nature Electronics', 2022, '10.1038/s41928-022-00881-0')]),
    F('tmd_growth', 2025, '晶圆级单晶二维 MoS₂ 生长', 'Wafer-Scale Single-Crystal 2D MoS₂ Growth', 'xsec',
      ['研究阶段', 'Research'],
      [R('D. Moon, W. Lee, C. Lim, et al., G.-H. Lee', 'Hypotaxy of wafer-scale single-crystal transition metal dichalcogenides', 'Nature 638, 957–964', 2025, '10.1038/s41586-024-08492-9'),
       R('M. Ao, X. Zhou, et al., P. Zhou, W. Bao', 'A RISC-V 32-bit microprocessor based on two-dimensional semiconductors', 'Nature 640, 654–661', 2025, '10.1038/s41586-025-08759-9')]),
    F('semimetal_contact', 2021, '半金属铋接触二维沟道', 'Semimetal (Bi) Contacts to 2D Channels', 'xsec',
      ['研究阶段', 'Research'],
      [R('P.-C. Shen, C. Su, Y. Lin, et al., J. Kong', 'Ultralow contact resistance between semimetal and monolayer semiconductors', 'Nature 593, 211–217', 2021, '10.1038/s41586-021-03472-9')]),
    F('cnt_cmos', 2019, '碳纳米管 CMOS', 'Carbon-Nanotube CMOS', 'xsec',
      ['研究 / 代工厂试产', 'Research / foundry trials'],
      [R('G. Hills, C. Lau, A. Wright, et al., M. M. Shulaker', 'Modern microprocessor built from complementary carbon nanotube transistors', 'Nature 572, 595–602', 2019, '10.1038/s41586-019-1493-8')]),
    F('remote_epitaxy', 2017, '石墨烯远程外延与层转移', 'Remote Epitaxy & Layer Transfer', 'xsec',
      ['研究阶段', 'Research'],
      [R('Y. Kim, S. S. Cruz, K. Lee, et al., J. Kim', 'Remote epitaxy through graphene enables two-dimensional material-based layer transfer', 'Nature 544, 340–343', 2017, '10.1038/nature22053')]),
    F('epigraphene', 2024, 'SiC 上半导体外延石墨烯', 'Semiconducting Epigraphene on SiC', 'xsec',
      ['研究阶段', 'Research'],
      [R('J. Zhao, P. Ji, Y. Li, et al., W. A. de Heer, L. Ma', 'Ultrahigh-mobility semiconducting epitaxial graphene on silicon carbide', 'Nature 625, 60–65', 2024, '10.1038/s41586-023-06811-0')]),
    F('tfln_photonics', 2018, '薄膜铌酸锂光子芯片', 'Thin-Film Lithium Niobate Photonics', 'xsec',
      ['小批量 / 快速产业化', 'Low volume / scaling up'],
      [R('C. Wang, M. Zhang, X. Chen, et al., M. Lončar', 'Integrated lithium niobate electro-optic modulators operating at CMOS-compatible voltages', 'Nature 562, 101–104', 2018, '10.1038/s41586-018-0551-y')]),
    F('stm_hdl', 2012, 'STM 氢脱附原子级光刻', 'STM Hydrogen-Depassivation Lithography', 'scene',
      ['研究（量子器件）', 'Research (quantum devices)'],
      [R('M. Fuechsle, J. A. Miwa, S. Mahapatra, et al., M. Y. Simmons', 'A single-atom transistor', 'Nature Nanotechnology 7, 242–246', 2012, '10.1038/nnano.2012.21'),
       R('M. Kiczynski, S. K. Gorman, H. Geng, et al., M. Y. Simmons', 'Engineering topological states in atom-based semiconductor quantum dots', 'Nature 606, 694–699', 2022, '10.1038/s41586-022-04706-0')]),
    F('tpl_3d', 2022, '双光子 / 双色光片 3D 纳米打印', 'Two-Photon / Light-Sheet 3D Nanoprinting', 'scene',
      ['小批量（微光学、超材料）', 'Low volume (micro-optics, metamaterials)'],
      [R('V. Hahn, P. Rietz, F. Hermann, et al., M. Wegener', 'Light-sheet 3D microprinting via two-colour two-step absorption', 'Nature Photonics 16, 784–791', 2022, '10.1038/s41566-022-01081-0')]),
  ];

  const api = { CATEGORIES, MATERIALS, PROCESSES,
    byId: Object.fromEntries(PROCESSES.map(p => [p.id, p])) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FabCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
