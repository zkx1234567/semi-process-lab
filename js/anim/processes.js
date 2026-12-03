/*
 * FabPath — per-process animation definitions for the cross-section view (Claude).
 * Each definition: { setup(S, params) -> demo start structure, phases(params, ctx) -> [phase] }
 * A phase: { cap:[zh,en], dur:seconds,
 *            n, it(S,k,ph)      incremental: n iterations spread across the phase
 *            abs(S,base,p,ph)   absolute: rebuild from the phase-start snapshot at progress p
 *            init(S,ph)         called once when the phase starts (may set ph.n)
 *            fx(r,p,t,ph)       overlay drawing }
 * ctx.chain === true when running inside a user-built process chain (no demo setup).
 */
(function (root) {
  const { M, F, Ops, B, maskFn, SEMI, METALS, DIELECTRIC } = root.FabSim;
  const { FX } = root.FabRender;
  const T = (a) => (Array.isArray(a) ? root.FabRender.tr(a[0], a[1]) : a);
  const set = (...ms) => new Set(ms.map((m) => (typeof m === 'string' ? M[m] : m)));
  const ph = (zh, en, dur, o) => Object.assign({ cap: [zh, en], dur }, o || {});
  const num = (p, n) => Object.assign(p, { cap: [n + ' ' + p.cap[0], n + ' ' + p.cap[1]] });
  const RES = set('resist', 'polymer');

  /* ───────────── shared fx factories ───────────── */
  const fxHeat = (label, s) => (r, p, t) => FX.heat(r, t, T(label), s);
  const fxGas = (color, label, n) => (r, p, t) => { FX.gas(r, t, color, n || 70); if (label) FX.tag(r, T(label), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, color, 'right'); };
  const fxHeatGas = (color, glabel, hlabel) => (r, p, t) => { FX.heat(r, t, T(hlabel), 0.8); FX.gas(r, t, color, 60); if (glabel) FX.tag(r, T(glabel), 10 * r.dpr, r.top0 + 22 * r.dpr, color); };
  const fxPlasma = (color, label, ions = true, extra) => (r, p, t) => { FX.plasma(r, t, color, ions, extra); if (label) FX.tag(r, T(label), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#e6dcff', 'right'); };
  const fxLiquid = (color, label) => (r, p, t) => FX.liquid(r, t, color, T(label));
  const fxIons = (color, label, n) => (r, p, t) => { FX.ions(r, t, color, n || 55); if (label) FX.tag(r, T(label), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, color, 'right'); };
  const fxNone = null;

  /* ───────────── shared phase factories ───────────── */
  const pDep = (cap, m, n, o, fx, dur = 3) => ph(cap[0], cap[1], dur, { n, it: (S) => Ops.deposit(S, m, o || {}), fx });
  const pStrip = (dur = 1.8) => ph('去除光刻胶（O₂ 等离子灰化）', 'Strip resist (O₂ plasma ash)', dur, {
    n: 14, it: (S) => Ops.etchIso(S, RES), fx: fxPlasma('rgba(150,120,255,0.8)', 'O₂', false) });
  const pPattern = (mask, zh, en, thick = 8, dur = 2) => ph(zh || '光刻：涂胶-曝光-显影（略）', en || 'Lithography: coat → expose → develop', dur, {
    abs: (S, base, p) => { S.copyFrom(base); if (p > 0.5) { Ops.patternResist(S, mask, thick); } },
    fx: (r, p, t) => { if (p <= 0.5) FX.light(r, t, mask, '#b388ff', {}); } });
  const pOx = (zh, en, n, o, label, dur = 3.5) => ph(zh, en, dur, { n, it: (S) => Ops.oxidize(S, o), fx: fxHeat(label) });
  const pIso = (cap, targets, n, fx, dur = 3, o) => ph(cap[0], cap[1], dur, { n, it: (S) => Ops.etchIso(S, targets, o || {}), fx });
  const pAniso = (cap, targets, n, o, fx, dur = 3) => ph(cap[0], cap[1], dur, { n, it: (S) => Ops.etchAniso(S, targets, o || {}), fx });
  const pImplant = (cap, sign, n, o, label, dur = 3) => ph(cap[0], cap[1], dur, { n, it: (S) => Ops.implant(S, Object.assign({ sign }, o || {})), fx: fxIons(sign > 0 ? '#9ec5ff' : '#ffb3a7', label) });
  const pDiffuse = (cap, n, o, fx, dur = 3) => ph(cap[0], cap[1], dur, { n, it: (S) => Ops.diffuse(S, o || {}), fx });
  const pHold = (zh, en, dur = 1.6, fx) => ph(zh, en, dur, { n: 0, fx });
  const pCMP = (o, dur = 3.5) => ph('化学机械抛光 (CMP)：研磨垫+研磨液去除凸起，停在停止层', 'CMP: pad + slurry remove topography and stop on the stop layer', dur, {
    init: (S, P) => { const tg = Ops.cmpTarget(S, o || {}); P.from = tg.from; P.to = tg.to; P.n = Math.max(0, tg.to - tg.from); P.row = tg.from; },
    it: (S, k, P) => { Ops.removeRow(S, P.from + k); P.row = P.from + k + 1; },
    fx: (r, p, t, P) => FX.pad(r, t, P.row == null ? r.S.top() : P.row) });

  /* figure out which film an etch should attack: the most common exposed top material outside resist */
  function exposedTarget(S, allowed) {
    const cnt = {};
    for (let x = 0; x < S.W; x++) {
      const y = S.surfaceY(x); if (y >= S.H) continue;
      const m = S.mat[y * S.W + x]; if (!m || RES.has(m)) continue;
      if (allowed && !allowed.has(m)) continue;
      cnt[m] = (cnt[m] || 0) + 1;
    }
    let best = 0, bm = 0; for (const m in cnt) if (cnt[m] > best) { best = cnt[m]; bm = +m; }
    return bm;
  }
  function filmThickness(S, m) {
    let mx = 0;
    for (let x = 0; x < S.W; x++) {
      let y = S.surfaceY(x), c = 0;
      while (y < S.H && S.mat[y * S.W + x] === m) { c++; y++; }
      mx = Math.max(mx, c);
    }
    return mx;
  }
  const CHEM = {
    [M.sio2]: ['BOE (NH₄F:HF 6:1)', 'BOE (NH₄F:HF 6:1)'], [M.bpsg]: ['BOE', 'BOE'], [M.sog]: ['BOE', 'BOE'], [M.lowk]: ['稀 HF', 'dilute HF'],
    [M.si3n4]: ['热磷酸 160 °C', 'hot H₃PO₄ 160 °C'], [M.al]: ['铝腐蚀液 (H₃PO₄/HNO₃/HAc)', 'Al etch (H₃PO₄/HNO₃/HAc)'],
    [M.si]: ['HNA (HF/HNO₃/HAc)', 'HNA (HF/HNO₃/HAc)'], [M.poly]: ['HNA', 'HNA'], [M.cu]: ['FeCl₃', 'FeCl₃'],
    [M.ti]: ['SC-1', 'SC-1'], [M.tin]: ['SC-1', 'SC-1'], [M.ni]: ['SPM', 'SPM'], [M.co]: ['SPM', 'SPM'],
  };
  const GASES = {
    [M.sio2]: 'CF₄/CHF₃', [M.bpsg]: 'CF₄/CHF₃', [M.lowk]: 'C₄F₈/Ar', [M.sog]: 'CF₄', [M.si3n4]: 'CHF₃/O₂', [M.si]: 'Cl₂/HBr',
    [M.poly]: 'Cl₂/HBr', [M.al]: 'BCl₃/Cl₂', [M.w]: 'SF₆', [M.tin]: 'Cl₂', [M.hfo2]: 'BCl₃', [M.sige]: 'Cl₂/HBr', [M.cu]: 'Cl₂ (!)',
  };

  /* demo structure builders */
  const TOPO = (x) => (x >= 36 && x < 72) || (x >= 118 && x < 128);
  function topo(S, depth = 14) { B.layer(S, M.sio2, depth); B.pattern(S, TOPO, set('sio2'), depth); }
  function maskedFilm(S, film = 'sio2', t = 8, mask = 'trench', rt = 10) { if (film) B.layer(S, M[film], t); Ops.patternResist(S, mask, rt); }
  function implanted(S) {
    B.layer(S, M.sio2, 1); Ops.patternResist(S, (x) => x >= 60 && x < 140, 12);
    for (let i = 0; i < 10; i++) Ops.implant(S, { sign: 1, Rp: 4, sig: 1.5, dose: 0.12 });
    B.strip(S);
  }
  /* a planar MOSFET: field oxide, gate, spacers, S/D */
  function transistor(S, opt = {}) {
    B.fillRect(S, 0, 74, 30, 80, M.sio2); B.fillRect(S, 170, 74, 200, 80, M.sio2);
    B.fillRect(S, 0, 71, 30, 74, M.sio2); B.fillRect(S, 170, 71, 200, 74, M.sio2);
    B.dopeRect(S, 0, 74, 200, 120, -0.18);
    B.fillRect(S, 92, 73, 108, 74, M.sio2);
    B.fillRect(S, 92, 61, 108, 73, opt.gate || M.poly);
    if (opt.spacer !== false) { B.fillRect(S, 88, 63, 92, 74, M.si3n4); B.fillRect(S, 108, 63, 112, 74, M.si3n4); B.fillRect(S, 89, 62, 91, 63, M.si3n4); B.fillRect(S, 109, 62, 111, 63, M.si3n4); }
    B.dopeRect(S, 30, 74, 90, 80, 0.8); B.dopeRect(S, 110, 74, 170, 80, 0.8);
    B.dopeRect(S, 86, 74, 92, 77, 0.45); B.dopeRect(S, 108, 74, 114, 77, 0.45);
  }

  /* ───────────── etch helper used in chains ───────────── */
  function chainEtchPhase(kind) {
    const label = { rie: 'RIE', icp: 'ICP', barrel: 'barrel' }[kind];
    return ph(...({
      rie: ['反应离子刻蚀：离子垂直轰击+化学反应 → 各向异性', 'RIE: vertical ions + chemistry → anisotropic'],
      icp: ['ICP 高密度等离子体：独立控制离子密度与能量，深而直', 'ICP: independent ion density & energy → deep, vertical'],
      barrel: ['桶式等离子体：以自由基化学反应为主、几乎无定向离子轰击 → 各向同性', 'Barrel plasma: radical-driven with virtually no directed ion bombardment → isotropic'],
    }[kind]), 3.5, {
      init: (S, P) => {
        P.m = exposedTarget(S) || M.si;
        const th = filmThickness(S, P.m);
        P.n = P.m === M.si ? (kind === 'icp' ? 26 : 14) : Math.min(30, th + 1);
        if (kind === 'barrel') P.n = Math.min(10, P.n);
      },
      it: (S, k, P) => kind === 'barrel' ? Ops.etchIso(S, new Set([P.m])) :
        Ops.etchAniso(S, new Set([P.m]), kind === 'rie' ? { lat: 0.025, erode: 0.12 } : { lat: 0.004, erode: 0.05 }),
      fx: (r, p, t, P) => { FX.plasma(r, t, kind === 'barrel' ? 'rgba(170,120,255,0.9)' : '#9a7bff', kind !== 'barrel'); FX.tag(r, `${label}: ${GASES[P.m] || 'CF₄'}`, r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#e6dcff', 'right'); },
    });
  }

  /* ───────────── definitions ───────────── */
  const D = {};

  /* ===== Substrate ===== */
  D.soi_smartcut = {
    setup() {},
    phases: () => [
      pOx('① 供体晶圆 (donor wafer) 热氧化，生长将来的埋氧层 (BOX)', '① Oxidize the donor wafer (future buried oxide)', 8, { rate: 0.8, k: 8 }, ['1000 °C', '1000 °C']),
      ph('② 注入 H⁺，在硅表层下形成富氢劈裂面', '② Implant H⁺ to create a hydrogen-rich cleave plane', 2.5, {
        init: (S, P) => { const x = 100; let y = S.surfaceY(x), c = 0; while (S.mat[y * S.W + x] === M.sio2) { y++; c++; } P.Rp = c + 9; },
        n: 6, it: (S, k, P) => Ops.implant(S, { hydrogen: true, Rp: P.Rp, sig: 0.6 }), fx: fxIons('#ffffff', 'H⁺ ~5×10¹⁶ cm⁻²') }),
      ph('③ 翻转，与支撑片在室温下键合', '③ Flip and bond to a handle wafer at room temperature', 2.5, {
        abs: (S, base, p) => {
          S.copyFrom(base); if (p < 0.4) return;
          const W = S.W, H = S.H, J = 86; S.mat.fill(0); S.dop.fill(0); S.flag.fill(0);
          for (let y = J; y < H; y++) for (let x = 0; x < W; x++) S.mat[y * W + x] = M.si;
          for (let x = 0; x < W; x++) {
            let ys = base.surfaceY(x);
            for (let i = 0; ys + i < H && J - 1 - i >= 4; i++) { const a = (ys + i) * W + x, b = (J - 1 - i) * W + x; S.mat[b] = base.mat[a]; S.flag[b] = base.flag[a]; S.dop[b] = base.dop[a]; }
          }
          S.touch();
        },
        fx: (r, p) => { if (p < 0.4) FX.tag(r, T(['⟲ 翻转 180°', '⟲ flip 180°']), r.w / 2, r.h / 2, '#fff', 'center'); } }),
      ph('④ 约 500 °C 退火：氢气泡沿注入面劈裂，供体晶圆剥离（可回收再用）', '④ ~500 °C anneal: H platelets split the wafer along the implant plane; donor wafer is reused', 3, {
        abs: (S, base, p) => {
          S.copyFrom(base); const W = S.W, d = Math.round(p * 60);
          for (let x = 0; x < W; x++) {
            let yh = -1; for (let y = 0; y < S.H; y++) if (base.flag[y * W + x] & F.H) { yh = y; }
            if (yh < 0) continue;
            for (let y = 0; y <= yh; y++) { S.mat[y * W + x] = 0; S.flag[y * W + x] = 0; }
            for (let y = 0; y <= yh; y++) { const yy = y - d; if (yy >= 0) { S.mat[yy * W + x] = base.mat[y * W + x]; } }
            if (p > 0.95) { for (let y = 0; y <= yh; y++) S.mat[y * W + x] = 0; S.flag[(yh + 1) * W + x] |= F.DMG; }
          }
          if (p > 0.95) Ops.clearFlag(S, F.H);
          S.touch();
        }, fx: fxHeat(['500 °C 劈裂', '500 °C split']) }),
      ph('⑤ 高温 (~1100 °C) 强化键合并退火修复，再轻抛光 → SOI 晶圆：顶层硅 / 埋氧 / 支撑硅', '⑤ ~1100 °C anneal strengthens the bond and heals damage, then touch polish → SOI: top Si / BOX / handle Si', 2, {
        n: 1, it: (S) => { const t = S.top(); Ops.removeRow(S, t); Ops.clearFlag(S, F.DMG); }, fx: (r, p, t) => FX.pad(r, t, r.S.top()) }),
    ],
  };

  /* ===== Historic (cross-section) ===== */
  D.mesa = {
    setup(S) { B.dopeRect(S, 0, 74, 200, 120, -0.3); },
    phases: () => [
      ph('① 气相扩散：在整片 P 型晶片表面扩散出 N 型基区', '① Gas-phase diffusion forms an n-type base over the whole p-type wafer', 3.5, {
        n: 18, it: (S) => Ops.diffuse(S, { D: 0.2, source: { sign: 1, conc: 0.9 } }), fx: fxHeatGas('#9ec5ff', 'PH₃/POCl₃', ['~1000 °C', '~1000 °C']) }),
      ph('② 通过金属掩模板蒸发发射极 (Al) 与欧姆基极 (Au-Sb 合金) 条', '② Evaporate emitter (Al) and ohmic base (Au-Sb alloy) stripes through a metal shadow mask', 3, {
        n: 4, it: (S) => {
          for (let x = 86; x < 96; x++) S.set(x, S.surfaceY(x) - 1, M.al);
          for (let x = 104; x < 114; x++) S.set(x, S.surfaceY(x) - 1, M.au); S.touch();
        }, fx: (r, p, t) => FX.light(r, t, (x) => (x >= 86 && x < 96) || (x >= 104 && x < 114), '#e0e0e0', { label: T(['金属掩模+蒸发', 'shadow mask + evaporation']) }) }),
      ph('③ 合金化：Al 进入 N 型基区形成 P⁺ 发射结', '③ Alloy: Al dissolves into the n base forming the p⁺ emitter', 2.2, {
        n: 1, it: (S) => { B.dopeRect(S, 86, 72, 96, 77, -1.0); }, fx: fxHeat('~600 °C') }),
      ph('④ 用黑蜡保护中心区域', '④ Protect the center with black wax', 1.5, {
        n: 1, it: (S) => { for (let x = 70; x < 130; x++) { const s = S.surfaceY(x); for (let y = s - 6; y < s; y++) if (!S.get(x, y)) S.set(x, y, M.resist); } S.touch(); } }),
      pIso(['⑤ 腐蚀周围硅，留下"台面"，限制集电结面积', '⑤ Etch the surrounding Si leaving a "mesa" that limits the collector-junction area'], set('si'), 16, fxLiquid('rgba(140,220,180,0.25)', 'HNO₃/HF')),
      pIso(['⑥ 去蜡 → 台面晶体管（结边缘裸露，易受沾污）', '⑥ Remove wax → mesa transistor (junction edge exposed, unstable)'], RES, 8, null, 2),
    ],
  };

  D.planar_process = {
    setup(S) { B.dopeRect(S, 0, 74, 200, 120, 0.22); },
    phases: () => [
      pOx('① 湿氧氧化生长掩蔽氧化层', '① Grow a masking oxide by wet oxidation', 10, { rate: 0.9, k: 6 }, ['1100 °C H₂O', '1100 °C H₂O'], 2.5),
      pPattern((x) => x >= 55 && x < 145, '② 光刻：开基区窗口', '② Lithography: open the base window'),
      pIso(['③ HF 腐蚀氧化层窗口', '③ HF etches the oxide window'], set('sio2'), 10, fxLiquid('rgba(120,200,255,0.22)', 'HF'), 2),
      pStrip(),
      ph('④ 硼扩散：P 型基区（结在氧化层下横向延伸，被氧化层保护）', '④ Boron diffusion: p base (junction tucks under the oxide → protected)', 3.5, {
        n: 26, it: (S) => Ops.diffuse(S, { D: 0.22, source: { sign: -1, conc: 1 } }), fx: fxHeatGas('#ffb3a7', 'BBr₃', ['1100 °C', '1100 °C']) }),
      pOx('⑤ 再氧化封闭窗口', '⑤ Re-oxidize to close the window', 5, { rate: 0.9, k: 6 }, ['1000 °C', '1000 °C'], 2),
      pPattern((x) => x >= 85 && x < 115, '⑥ 光刻：开发射区窗口', '⑥ Lithography: open the emitter window'),
      pIso(['⑦ 腐蚀发射区窗口', '⑦ Etch the emitter window'], set('sio2'), 7, fxLiquid('rgba(120,200,255,0.22)', 'HF'), 1.8),
      pStrip(1.2),
      ph('⑧ 磷扩散：N⁺ 发射区', '⑧ Phosphorus diffusion: n⁺ emitter', 3, {
        n: 12, it: (S) => Ops.diffuse(S, { D: 0.2, source: { sign: 1, conc: 2.2 } }), fx: fxHeatGas('#9ec5ff', 'POCl₃', ['1000 °C', '1000 °C']) }),
      pPattern((x) => (x >= 93 && x < 107) || (x >= 64 && x < 74) || (x >= 126 && x < 136), '⑨ 光刻：开接触孔', '⑨ Lithography: contact windows'),
      pIso(['⑩ 腐蚀接触孔', '⑩ Etch contacts'], set('sio2'), 8, fxLiquid('rgba(120,200,255,0.22)', 'HF'), 1.8),
      pStrip(1.2),
      pDep(['⑪ 蒸发铝', '⑪ Evaporate aluminum'], M.al, 4, { dir: true }, fxGas('#dfe6ee', 'Al'), 2),
      pPattern((x) => !((x >= 90 && x < 110) || (x >= 60 && x < 78) || (x >= 122 && x < 140)), '⑫ 光刻：铝电极图形', '⑫ Lithography: metal pattern'),
      pIso(['⑬ 腐蚀铝 → 去胶 → 平面晶体管', '⑬ Etch Al → strip → planar transistor'], set('al'), 6, fxLiquid('rgba(200,200,255,0.2)', ['铝腐蚀液', 'Al etchant']), 2),
      pStrip(1.2),
    ],
  };

  /* ===== Cleaning ===== */
  function dirty(S, opt = {}) {
    B.layer(S, M.sio2, 1);
    for (let i = 0; i < 18; i++) { const x = 5 + ((i * 37) % 190), w = 1 + (i % 3), y = S.surfaceY(x); for (let dx = 0; dx < w; dx++) for (let dy = 1; dy <= 1 + (i % 2); dy++) S.set(x + dx, y - dy, M.dirt); }
    if (opt.metal !== false) for (let x = 0; x < S.W; x += 3) { const y = S.surfaceY(x); S.flag[y * S.W + x] |= F.METALION; }
    if (opt.resist) for (let x = 40; x < 60; x++) S.set(x, S.surfaceY(x) - 1, M.resist);
    S.touch();
  }
  D.rca_clean = {
    setup(S) { dirty(S); },
    phases: () => [
      pIso(['① SC-1 (NH₄OH:H₂O₂:H₂O, 75 °C)：氧化并剥离有机物与颗粒', '① SC-1 (NH₄OH:H₂O₂:H₂O, 75 °C) lifts off organics and particles'], set('dirt', 'polymer'), 4, fxLiquid('rgba(160,220,255,0.25)', 'SC-1  75 °C'), 3),
      ph('② SC-2 (HCl:H₂O₂:H₂O, 75 °C)：络合去除金属离子', '② SC-2 (HCl:H₂O₂:H₂O, 75 °C) removes metal ions', 3, {
        abs: (S, base, p) => { S.copyFrom(base); const W = S.W; for (let i = 0; i < S.flag.length; i++) if ((i % W) < p * W) S.flag[i] &= ~F.METALION; S.touch(); },
        fx: fxLiquid('rgba(255,230,150,0.22)', 'SC-2  75 °C') }),
      pIso(['③ 末步稀 HF (HF-last) 去掉化学氧化层，留下氢钝化表面，再冲洗甩干——用于外延/栅氧前；经典 RCA 则把可选 HF 放在 SC-1 与 SC-2 之间，以 SC-2 的化学氧化层收尾', '③ HF-last dip strips the chemical oxide (H-terminated surface), then rinse and dry — used before epi or gate oxide; classic RCA instead puts the optional HF between SC-1 and SC-2 and ends with SC-2 oxide'], set('sio2'), 1, fxLiquid('rgba(120,200,255,0.18)', 'DHF 1%'), 2),
    ],
  };
  D.piranha_clean = {
    setup(S) { dirty(S, { metal: false, resist: true }); },
    phases: () => [
      pIso(['H₂SO₄:H₂O₂ (3:1, ~120 °C) 强氧化，碳化并溶解有机物、残胶', 'H₂SO₄:H₂O₂ (3:1, ~120 °C) oxidizes organics and resist residue'], set('dirt', 'resist', 'polymer'), 10, fxLiquid('rgba(255,200,120,0.25)', 'SPM 120 °C'), 3.5),
      pHold('表面留下一层薄化学氧化物（亲水）', 'A thin chemical oxide remains (hydrophilic)', 1.5),
    ],
  };
  D.hf_dip = {
    setup(S) { B.layer(S, M.sio2, 1); B.fillRect(S, 120, 67, 180, 73, M.sio2); },
    phases: () => [
      pIso(['稀 HF (1–2%) 溶解自然氧化层：SiO₂ + 6HF → H₂SiF₆ + 2H₂O', 'Dilute HF (1–2%) dissolves native oxide: SiO₂ + 6HF → H₂SiF₆ + 2H₂O'], set('sio2'), 2, fxLiquid('rgba(120,200,255,0.22)', 'DHF'), 3),
      pHold('硅表面被氢钝化 (Si–H)，疏水，适合外延与栅氧', 'Si surface is H-terminated (Si–H), hydrophobic, ready for epi / gate oxide', 2, (r) => {
        const { ctx } = r; ctx.fillStyle = '#e8f5e9';
        for (let x = 0; x < r.W; x += 3) { const y = r.S.surfaceY(x); if (r.S.mat[y * r.S.W + x] === M.si) ctx.fillRect(r.gx(x + 0.3), r.gy(y) - 4 * r.dpr, 1.5 * r.dpr, 4 * r.dpr); }
      }),
    ],
  };
  D.megasonic_clean = {
    setup(S) { dirty(S, { metal: false }); },
    phases: () => [
      pIso(['单片旋转 + 兆声波 (~1 MHz) 产生声流，剥离亚微米颗粒，图形损伤远小于超声波（高深宽比纳米结构仍需控功率）', 'Spinning single wafer + ~1 MHz megasonics: acoustic streaming lifts sub-µm particles with far less pattern damage than ultrasonics (fragile nanostructures still need power control)'], set('dirt'), 4, (r, p, t) => {
        FX.liquid(r, t, 'rgba(160,220,255,0.2)', 'dSC-1 + MHz');
        const { ctx } = r; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2 * r.dpr;
        for (let i = 0; i < 6; i++) { const y = r.gy(r.S.top() - 4 - i * 3); ctx.beginPath(); for (let x = 0; x <= r.W; x += 2) { const yy = y + Math.sin(x * 0.5 - t * 20 + i) * 2 * r.dpr; x ? ctx.lineTo(r.gx(x), yy) : ctx.moveTo(r.gx(x), yy); } ctx.stroke(); }
      }, 3.5),
      pHold('去离子水冲洗、IPA/旋转干燥', 'DI rinse, IPA / spin dry', 1.2),
    ],
  };

  /* ===== Oxidation ===== */
  const origLine = (r, p, t, P) => {
    if (P.y0 == null) return; const { ctx } = r; ctx.setLineDash([6 * r.dpr, 4 * r.dpr]); ctx.strokeStyle = '#ffe082'; ctx.lineWidth = 1.2 * r.dpr;
    ctx.beginPath(); ctx.moveTo(r.ox, r.gy(P.y0)); ctx.lineTo(r.ox + r.cs * r.W, r.gy(P.y0)); ctx.stroke(); ctx.setLineDash([]);
    FX.tag(r, T(['原始硅表面', 'original Si surface']), r.ox + 6 * r.dpr, r.gy(P.y0) - 6 * r.dpr, '#ffe082');
  };
  const oxPhase = (zh, en, n, o, label, dur) => ph(zh, en, dur, { init: (S, P) => { P.y0 = S.top(); }, n, it: (S) => Ops.oxidize(S, o),
    fx: (r, p, t, P) => { FX.heat(r, t, T(label)); origLine(r, p, t, P); } });
  D.dry_oxidation = { setup() {}, phases: () => [
    oxPhase('干 O₂ 900–1100 °C：Si + O₂ → SiO₂；速率慢、致密、界面态低（栅氧）。约 44% 的氧化层厚度来自消耗的硅', 'Dry O₂ at 900–1100 °C: Si + O₂ → SiO₂; slow, dense, low interface traps (gate oxide). ~44% of the oxide thickness consumes Si', 9, { rate: 0.45, k: 3 }, ['干 O₂ 1000 °C', 'dry O₂ 1000 °C'], 5)] };
  D.wet_oxidation = { setup() {}, phases: () => [
    oxPhase('湿氧 H₂O 900–1100 °C：Si + 2H₂O → SiO₂ + 2H₂；速率比干氧快 5–10 倍，用于厚场氧/掩蔽层', 'Wet (steam) 900–1100 °C: Si + 2H₂O → SiO₂ + 2H₂; 5–10× faster than dry, used for thick field/masking oxide', 20, { rate: 0.9, k: 7 }, ['H₂O 1000 °C', 'steam 1000 °C'], 5)] };
  D.rto_issg = { setup() {}, phases: () => [
    ph('卤素灯秒级加热 + 原位 H₂/O₂ 生成原子氧：1–2 nm 高质量超薄氧化层', 'Lamp heating in seconds + in-situ H₂/O₂ atomic oxygen: 1–2 nm high-quality ultrathin oxide', 3, {
      init: (S, P) => { P.y0 = S.top(); }, n: 2, it: (S) => Ops.oxidize(S, { rate: 0.95, k: 1, maxD: 2 }),
      fx: (r, p, t, P) => { const { ctx } = r; ctx.fillStyle = `rgba(255,250,220,${0.25 + 0.25 * Math.sin(t * 20)})`; ctx.fillRect(0, 0, r.w, r.h); FX.tag(r, T(['卤素灯 1050 °C，~10 s', 'lamps 1050 °C, ~10 s']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#fff3c4', 'right'); origLine(r, p, t, P); } })] };

  /* ===== Doping ===== */
  const sgn = (params) => ((params && params.dopant) === 'p' ? -1 : 1);
  D.thermal_diffusion = {
    setup(S) { B.layer(S, M.sio2, 8); B.pattern(S, (x) => x >= 70 && x < 130, set('sio2'), 8); },
    phases: (params) => { const s = sgn(params) || -1; const src = s > 0 ? 'POCl₃ / PH₃' : 'BBr₃ / B₂H₆'; return [
      ph('① 预淀积：高温下掺杂源气体在窗口内硅表面形成恒定表面浓度（氧化层作掩蔽）', '① Pre-deposition: a constant surface concentration through the oxide window', 3, {
        n: 10, it: (S) => Ops.diffuse(S, { D: 0.15, source: { sign: s, conc: 1.0 } }), fx: fxHeatGas(s > 0 ? '#9ec5ff' : '#ffb3a7', src, ['~950 °C', '~950 °C']) }),
      pDiffuse(['② 推进：关闭源，杂质按高斯分布向深处和侧向扩散（侧向约为纵向 0.8 倍）', '② Drive-in: source off, dopants spread deeper and sideways (~0.8× lateral)'], 30, { D: 0.25 }, fxHeat(['1100 °C 推进', '1100 °C drive-in']), 4),
    ]; },
  };
  D.ion_implant = {
    setup(S) { B.layer(S, M.sio2, 1); Ops.patternResist(S, 'trench', 12); },
    phases: (params) => { const s = sgn(params); return [
      pImplant(['离子源 → 质量分析 → 加速 → 扫描：离子按射程停在晶格中（光刻胶阻挡）', 'Ion source → mass analysis → acceleration → scan: ions stop at a projected range (resist blocks)'], s, 14, { Rp: 7, sig: 2.2, dose: 0.1 }, s > 0 ? 'As⁺ / P⁺  40 keV  1e15 cm⁻²' : 'B⁺ / BF₂⁺  10 keV  1e15 cm⁻²', 4),
      pHold('注入后：晶格损伤（暗点）+ 杂质未激活 → 必须退火', 'After implant: lattice damage (dark specks) + inactive dopants → anneal required', 1.6),
    ]; },
  };
  D.plasma_doping = {
    setup(S) { B.pattern(S, 'fins', set('si'), 16); },
    phases: (params) => { const s = sgn(params) || -1; return [
      ph('晶圆浸没在等离子体中，脉冲负偏压把离子拉向所有表面：超浅、保形、高剂量（适合鳍片、3D 结构）', 'Wafer immersed in plasma; pulsed bias pulls ions to every surface: ultra-shallow, conformal, high dose (fins, 3D)', 4, {
        n: 6, it: (S) => Ops.surfaceDope(S, s, 0.15, 1), fx: fxPlasma(s > 0 ? 'rgba(120,170,255,0.9)' : 'rgba(255,140,120,0.9)', s > 0 ? 'PH₃ / AsH₃ plasma' : 'B₂H₆ plasma', true, { spread: 2 }) })]; },
  };

  /* ===== Anneal ===== */
  D.furnace_anneal = { setup: implanted, phases: () => [
    pDiffuse(['炉管 900–1100 °C、数十分钟：修复损伤并激活杂质，但杂质明显再扩散（结变深）', 'Furnace 900–1100 °C for tens of minutes: repairs damage and activates dopants, but dopants diffuse a lot (deeper junctions)'], 30, { D: 0.22, heal: 0.25 }, fxHeat(['N₂ 1000 °C × 30 min', 'N₂ 1000 °C × 30 min']), 5)] };
  D.rta = { setup: implanted, phases: () => [
    pDiffuse(['卤素灯 1000–1100 °C、1–10 s（尖峰退火 ~1 s）：激活充分、扩散很少', 'Lamps 1000–1100 °C for 1–10 s (spike ~1 s): good activation, little diffusion'], 6, { D: 0.18, heal: 0.6 }, (r, p, t) => { const { ctx } = r; ctx.fillStyle = `rgba(255,245,220,${0.2 + 0.3 * Math.sin(p * Math.PI)})`; ctx.fillRect(0, 0, r.w, r.h); FX.tag(r, '1050 °C, 1 s', r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#fff3c4', 'right'); }, 3)] };
  D.laser_anneal = { setup: implanted, phases: () => [
    ph('激光/闪光灯：表面在微秒–毫秒内升至 1200–1400 °C，几乎无扩散、激活率最高，体内保持低温', 'Laser / flash: surface reaches 1200–1400 °C for µs–ms; near-zero diffusion, highest activation, bulk stays cool', 4, {
      n: 40, it: (S, k) => { const x0 = Math.floor(k / 40 * S.W), x1 = Math.floor((k + 1) / 40 * S.W); for (let y = 0; y < S.H; y++) for (let x = x0; x < x1; x++) { if (y < 90) S.flag[y * S.W + x] &= ~F.DMG; } S.touch(); },
      fx: (r, p) => FX.beam(r, p, '#ff5252', 3, T(['激光扫描', 'laser scan'])) })] };

  /* ===== Deposition ===== */
  const MAT = (params, def) => M[(params && params.material) || def] || M[def];
  D.thermal_evaporation = { setup: (S) => topo(S), phases: (pr) => [
    pDep(['钨舟电阻加热，金属在高真空中蒸发，直线飞行 → 阶梯侧壁几乎无覆盖（阴影效应）', 'Resistive boat heats metal in high vacuum; atoms fly straight → almost no sidewall coverage (shadowing)'], MAT(pr, 'al'), 6, { dir: true }, (r, p, t) => { FX.ions(r, t, '#e0e0e0', 50); FX.tag(r, '10⁻⁶ Torr', r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#e0e0e0', 'right'); }, 4)] };
  D.ebeam_evaporation = { setup: (S) => topo(S), phases: (pr) => [
    pDep(['电子束 (~10 kV) 轰击坩埚局部熔化：可蒸发难熔金属、纯度高，仍属视线沉积（适合剥离 lift-off）', 'A ~10 kV electron beam melts the source locally: refractory metals, high purity, still line-of-sight (ideal for lift-off)'], MAT(pr, 'al'), 6, { dir: true }, (r, p, t) => { FX.ions(r, t, '#fff59d', 50); FX.tag(r, 'e-beam 10 kV, 10⁻⁷ Torr', r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#fff59d', 'right'); }, 4)] };
  D.sputtering = { setup: (S) => topo(S), phases: (pr) => [
    pDep(['Ar⁺ 轰击靶材溅射出原子，磁控提高等离子体密度；原子入射角分布宽 → 侧壁部分覆盖，开口处有悬垂 (overhang)', 'Ar⁺ sputters target atoms; magnetron confines the plasma; broad arrival angles → partial sidewall coverage and overhangs'], MAT(pr, 'al'), 7, { vis: true, conf: 0.6 }, fxPlasma('rgba(200,140,255,0.9)', 'Ar plasma, 3 mTorr', true, { spread: 3, ionColor: '#ffe0b2' }), 4)] };
  D.si_epitaxy = { setup(S) { B.layer(S, M.sio2, 6); B.pattern(S, (x) => x >= 50 && x < 150, set('sio2'), 6); },
    phases: (pr) => { const m = MAT(pr, 'si'); return [
      ph('H₂ 预烘去除自然氧化层后，SiH₂Cl₂/H₂ 在 1000–1100 °C 分解，原子沿衬底晶格排列（单晶）。加 HCl 时只在裸硅上生长（选择性外延）', 'After an H₂ bake, SiH₂Cl₂/H₂ decomposes at 1000–1100 °C and atoms continue the substrate lattice; with HCl it grows only on bare Si (selective epi)', 5, {
        n: 8, it: (S) => Ops.deposit(S, m, { on: set('si', 'sige'), conf: 0.6, dop: m === M.si ? 0.2 : 0 }), fx: fxHeatGas('#c5e1a5', m === M.sige ? 'SiH₂Cl₂ + GeH₄' : 'SiH₂Cl₂ + H₂ (+PH₃)', ['1050 °C', '1050 °C']) })]; } };
  D.apcvd = { setup: (S) => topo(S), phases: (pr) => [
    pDep(['常压 SiH₄ + O₂ (~400 °C)：质量输运控制，速率高、设备简单，但颗粒多、台阶覆盖一般', 'Atmospheric SiH₄ + O₂ (~400 °C): mass-transport limited, fast and simple, but particulate and mediocre step coverage'], MAT(pr, 'sio2'), 8, { vis: true, conf: 0.55 }, fxGas('#b3e5fc', 'SiH₄ + O₂ (+PH₃, B₂H₆) 760 Torr'), 4)] };
  D.lpcvd = { setup: (S) => topo(S), phases: (pr) => [
    pDep(['低压 0.1–1 Torr、600–800 °C：反应速率控制，分子平均自由程长 → 极好的保形性与均匀性，可立放上百片', '0.1–1 Torr at 600–800 °C: reaction-rate limited, long mean free path → excellent conformality; 100+ wafers per load'], MAT(pr, 'poly'), 7, { conf: 1 }, fxHeatGas('#c5e1a5', pr && pr.material === 'si3n4' ? 'SiH₂Cl₂ + NH₃' : pr && pr.material === 'sio2' ? 'TEOS' : 'SiH₄', ['620–780 °C, 0.3 Torr', '620–780 °C, 0.3 Torr']), 4)] };
  D.pecvd = { setup: (S) => topo(S), phases: (pr) => [
    pDep(['射频等离子体把前驱体分解成活性基团，200–400 °C 即可沉积 → 可在铝/铜之后使用；保形性中等', 'RF plasma cracks precursors into radicals so films grow at 200–400 °C → usable after Al/Cu; moderate conformality'], MAT(pr, 'sio2'), 8, { vis: true, conf: 0.5 }, fxPlasma('rgba(140,200,255,0.9)', 'SiH₄/N₂O/NH₃ RF 13.56 MHz, 350 °C', false), 4)] };
  D.mbe = { setup(S) { for (let i = 0; i < S.mat.length; i++) if (S.mat[i] === M.si) S.mat[i] = M.gaas; S.touch(); },
    phases: (pr) => { const m = MAT(pr, 'gaas'); return [
      ph('超高真空 (10⁻¹⁰ Torr) 中，Ga、As、Al 等束源炉喷出分子束，逐原子层生长；快门控制组分与掺杂 → 原子级陡峭界面（量子阱、HEMT）', 'In UHV (10⁻¹⁰ Torr) effusion cells emit Ga, As, Al beams; growth is monolayer-by-monolayer with shutters → atomically abrupt interfaces (QWs, HEMTs)', 6, {
        n: 12, it: (S, k) => Ops.deposit(S, k % 4 < 2 ? (m === M.gaas ? M.algaas : m) : M.gaas, { dir: true }),
        fx: (r, p, t) => { const { ctx } = r; const cols = ['#ffcc80', '#ce93d8', '#80deea']; for (let i = 0; i < 3; i++) { ctx.strokeStyle = cols[i]; ctx.globalAlpha = 0.6; ctx.lineWidth = 6 * r.dpr; ctx.beginPath(); ctx.moveTo(r.ox + (i === 1 ? r.cs * r.W / 2 : i ? r.cs * r.W : 0), r.top0); ctx.lineTo(r.ox + r.cs * r.W / 2, r.gy(r.S.top())); ctx.stroke(); } ctx.globalAlpha = 1; FX.tag(r, 'Ga · As · Al  10⁻¹⁰ Torr', r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#ffcc80', 'right'); } })]; } };
  D.mocvd = { setup(S) { for (let i = 0; i < S.mat.length; i++) if (S.mat[i] === M.si) S.mat[i] = M.al2o3; S.touch(); },
    phases: (pr) => { const m = MAT(pr, 'gan'); return [
      pDep(['① 先在 ~500–600 °C 长低温 GaN 缓冲层，再升温到 ~1050 °C 用 TMGa + NH₃ 生长 n-GaN', '① Low-temperature GaN buffer (~500–600 °C), then ramp to ~1050 °C for n-GaN from TMGa + NH₃'], m, 8, { dir: true, dop: 0.4 }, fxHeatGas('#b2dfdb', 'TMGa + NH₃', ['1050 °C, 100–300 Torr', '1050 °C, 100–300 Torr']), 3),
      ph('② InGaN/GaN 多量子阱（发光层）', '② InGaN/GaN multiple quantum wells (light-emitting region)', 2.5, { n: 6, it: (S, k) => Ops.deposit(S, k % 2 ? m : M.ingan, { dir: true }), fx: fxHeatGas('#fff59d', 'TMIn + TMGa + NH₃', ['750 °C', '750 °C']) }),
      pDep(['③ p-GaN (Mg 掺杂) → 蓝光 LED 外延片', '③ p-GaN (Mg doped) → blue LED epi-wafer'], m, 4, { dir: true, dop: -0.4 }, fxHeatGas('#ffcdd2', 'Cp₂Mg', ['1000 °C', '1000 °C']), 2.5),
    ]; } };
  D.spin_on_glass = { setup: (S) => topo(S), phases: () => [
    ph('旋涂液态硅氧烷/硅酸盐，填充沟槽、平滑台阶；随后 400 °C 固化', 'Spin on liquid siloxane / silicate: fills gaps and smooths steps; then cure at ~400 °C', 4, {
      abs: (S, base, p) => Ops.spinProfile(S, base, M.sog, 6, Math.min(1, p * 1.3), Math.min(1, 0.2 + p * 1.6)), fx: (r, p, t) => { FX.spin(r, t, '3000 rpm'); if (p < 0.3) FX.nozzle(r, 100, '#b2dfdb', r.S.top()); } }),
    pHold('固化：溶剂挥发、薄膜收缩致密化', 'Cure: solvent out-gasses, film shrinks and densifies', 1.5, fxHeat(['400 °C 固化', '400 °C cure']))] };
  D.hdp_cvd = { setup(S) { B.layer(S, M.si3n4, 3); B.pattern(S, 'trench', set('si3n4', 'si'), 17); },
    phases: (pr) => [
      pDep(['高密度等离子体中"边沉积边溅射"：拐角处被 Ar⁺ 削掉，底部优先生长 → 自下而上无空洞填充窄沟槽', 'Simultaneous deposition and Ar⁺ sputtering: corners are clipped, bottoms grow first → void-free bottom-up gap fill'], MAT(pr, 'sio2'), 22, { bottomUp: true }, fxPlasma('rgba(170,140,255,0.9)', 'SiH₄/O₂/Ar ICP + bias', true, { spread: 1 }), 5)] };
  D.ald = { setup(S) { B.layer(S, M.sio2, 16); B.pattern(S, 'holes', set('sio2'), 16); },
    phases: (pr) => { const m = MAT(pr, 'hfo2'); return [
      ph('循环：前驱体 A 脉冲 → 吹扫 → 反应物 B 脉冲 → 吹扫。表面反应自限制，每周期约 0.1 nm → 深孔中也完全保形、厚度精确到原子层', 'Cycle: precursor A pulse → purge → co-reactant B → purge. Self-limiting surface reactions, ~0.1 nm/cycle → perfectly conformal even in deep holes', 6, {
        n: 3, it: (S) => Ops.deposit(S, m, { conf: 1 }),
        fx: (r, p, t) => { const c = Math.floor(p * 12) % 4; const lab = [['前驱体 A: HfCl₄ / TMA', 'Precursor A: HfCl₄ / TMA'], ['N₂ 吹扫', 'N₂ purge'], ['反应物 B: H₂O / O₃', 'Co-reactant B: H₂O / O₃'], ['N₂ 吹扫', 'N₂ purge']][c]; if (c % 2 === 0) FX.gas(r, t, c ? '#80deea' : '#ffcc80', 80); FX.tag(r, T(lab), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#fff', 'right'); FX.tag(r, `${T(['周期', 'cycle'])} ${Math.floor(p * 30)}`, 10 * r.dpr, r.top0 + 22 * r.dpr, '#b2ebf2'); } })]; } };
  D.cvd_tungsten = { setup(S) { B.layer(S, M.sio2, 16); B.pattern(S, 'holes', set('sio2'), 16); B.conformal(S, M.ti, 1); B.conformal(S, M.tin, 1); },
    phases: (pr, ctx) => [
      pDep(['WF₆ + SiH₄ 成核 → WF₆ + 3H₂ → W + 6HF 体沉积（~400 °C）：保形填充接触孔（中心可能留下缝隙）；Ti/TiN 衬垫防止 WF₆ 侵蚀硅并增强附着', 'WF₆ + SiH₄ nucleation then WF₆ + 3H₂ → W + 6HF (~400 °C): conformal plug fill (a center seam may remain); Ti/TiN liner protects Si from WF₆ and gives adhesion'], M.w, 6, { conf: 1 }, fxHeatGas('#cfd8dc', 'WF₆ + H₂', ['400 °C', '400 °C']), 4),
    ].concat(ctx && ctx.chain ? [] : [pCMP()]) };
  function ecpPhase(dur = 5) {
    return ph('电镀铜：添加剂（加速剂/抑制剂/整平剂）使沟槽底部优先生长 → "超填充"无空洞', 'Cu electroplating: additives (accelerator / suppressor / leveler) make trench bottoms grow fastest → void-free "superfill"', dur, {
      init: (S, P) => { P.field = S.top(); P.acc = new Float32Array(S.W * S.H); },
      n: 20, it: (S, k, P) => {
        const W = S.W, H = S.H, cand = [];
        const on = set('cu', 'cuseed');
        for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
          if (S.mat[y * W + x]) continue;
          const b = S.get(x, y + 1), l = S.get(x - 1, y), rr = S.get(x + 1, y), a = S.get(x, y - 1);
          if (!(on.has(b) || on.has(l) || on.has(rr) || on.has(a))) continue;
          const p = y > P.field + 1 ? (on.has(b) ? 1 : 0.35) : 0.34, kk = y * W + x;
          P.acc[kk] += p; if (P.acc[kk] >= 0.999) cand.push(kk);
        }
        for (const k2 of cand) S.mat[k2] = M.cu; S.touch();
      }, fx: (r, p, t) => { FX.liquid(r, t, 'rgba(80,160,255,0.22)', 'CuSO₄ + H₂SO₄ + additives'); FX.tag(r, T(['晶圆作阴极 (−)', 'wafer = cathode (−)']), 10 * r.dpr, r.top0 + 22 * r.dpr, '#90caf9'); } });
  }
  D.electroplating = { setup(S) { B.layer(S, M.lowk, 16); B.pattern(S, 'trench', set('lowk'), 14); for (const m of [M.tan, M.cuseed]) Ops.deposit(S, m, { vis: true, conf: 0.9 }); },
    phases: () => [ecpPhase(), pHold('之后需要 CMP 去除表面多余铜（覆盖层）', 'CMP is needed next to remove the copper overburden', 1.4)] };

  /* ===== Lithography ===== */
  function coated(S, opt = {}) {
    B.layer(S, M.sio2, 6); Ops.setFlagAll(S, M.sio2, 0);
    for (let x = 0; x < S.W; x++) S.flag[S.surfaceY(x) * S.W + x] |= F.HMDS;
    for (let i = 0; i < (opt.t || 12); i++) Ops.deposit(S, M.resist, { dir: true });
    if (opt.baked !== false) Ops.setFlagAll(S, M.resist, F.BAKED);
  }
  D.hmds_prime = { setup(S) { B.layer(S, M.sio2, 6); },
    phases: () => [
      ph('① 脱水烘：去除表面吸附水', '① Dehydration bake removes adsorbed water', 1.5, { n: 0, fx: fxHeat('150 °C') }),
      ph('② HMDS 蒸气与表面 –OH 反应，生成疏水的三甲基硅基表面，光刻胶附着更好，显影时不易"钻蚀脱胶"', '② HMDS vapor converts –OH groups to hydrophobic trimethylsilyl groups so resist adheres and does not lift during develop', 3.5, {
        abs: (S, base, p) => { S.copyFrom(base); for (let x = 0; x < S.W * p; x++) S.flag[S.surfaceY(x) * S.W + x] |= F.HMDS; S.touch(); },
        fx: (r, p, t) => {
          FX.gas(r, t, '#fff59d', 50); FX.tag(r, 'HMDS vapor', r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#fff59d', 'right');
          const { ctx } = r, cx = r.ox + r.cs * r.W * 0.18, base = r.gy(r.S.top()), wdt = (40 - 22 * p) * r.dpr, hgt = (6 + 16 * p) * r.dpr;
          ctx.fillStyle = 'rgba(120,190,255,0.8)'; ctx.beginPath(); ctx.ellipse(cx, base, wdt, hgt, 0, Math.PI, 0); ctx.fill();
          FX.tag(r, T(['水滴接触角 ', 'water contact angle ']) + Math.round(20 + 55 * p) + '°', cx - 30 * r.dpr, base - 30 * r.dpr, '#bbdefb');
        } }),
    ] };
  D.spin_coat = { setup(S) { B.layer(S, M.sio2, 6); for (let x = 0; x < S.W; x++) S.flag[S.surfaceY(x) * S.W + x] |= F.HMDS; },
    phases: () => [
      ph('滴胶 → 加速到 1000–5000 rpm：离心力甩出多余胶液，溶剂挥发，膜厚 ∝ 1/√转速', 'Dispense → ramp to 1000–5000 rpm: centrifugal thinning + solvent evaporation; thickness ∝ 1/√(spin speed)', 5, {
        abs: (S, base, p) => Ops.spinProfile(S, base, M.resist, 12 + 22 * (1 - p), 1, Math.min(1, 0.12 + p * 1.6)),
        fx: (r, p, t) => { if (p < 0.25) FX.nozzle(r, 100, '#c2185b', r.S.top()); else FX.spin(r, t, `${Math.round(500 + 3500 * Math.min(1, p * 1.4))} rpm`); } }),
      pHold('边缘去胶 (EBR) 后得到均匀胶膜（尚含溶剂，需前烘）', 'Edge-bead removal → uniform film (still contains solvent: soft bake next)', 1.2),
    ] };
  D.soft_bake = { setup: (S) => coated(S, { baked: false }),
    phases: () => [ph('热板 90–110 °C、60–90 s：驱除溶剂、增强附着、膜层致密（不足会粘版、显影失控）', 'Hot plate 90–110 °C for 60–90 s: drives out solvent, densifies, improves adhesion', 3.5, {
      n: 2, it: (S, k) => { if (k === 0) for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); if (y < S.H - 1 && S.get(x, y) === M.resist && S.get(x, y + 1) === M.resist) S.set(x, y, 0); } S.touch(); Ops.setFlagAll(S, M.resist, F.BAKED); },
      fx: (r, p, t) => { const { ctx } = r; ctx.fillStyle = 'rgba(255,120,50,0.35)'; ctx.fillRect(r.ox, r.top0 + r.cs * r.H - 10 * r.dpr, r.cs * r.W, 10 * r.dpr); ctx.fillStyle = 'rgba(220,220,220,0.6)'; for (let i = 0; i < 30; i++) { const x = r.gx((i * 37 % 200)), y = r.gy(r.S.top()) - ((t * 40 + i * 13) % 80) * r.dpr; ctx.beginPath(); ctx.arc(x, y, 2 * r.dpr, 0, 7); ctx.fill(); } FX.tag(r, T(['热板 100 °C，溶剂挥发', 'hot plate 100 °C, solvent out']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#ffab91', 'right'); } })] };

  const TOOL = {
    contact_aligner: { lam: 'Hg 365–436 nm', color: '#c5cae9', blur: 1.2, res: '~1–3 µm', how: ['掩模版与胶面接触（或留 10–50 µm 间隙），1:1 阴影曝光；简单便宜，但掩模磨损、颗粒缺陷多；接近式分辨率差', 'Mask touches the resist (or a 10–50 µm gap), 1:1 shadow printing; cheap but masks wear and defects abound; proximity loses resolution'] },
    projection_1x: { lam: 'Hg g/h/i', color: '#b39ddb', blur: 3, res: '~2–3 µm', lens: true, scan: true, how: ['Perkin-Elmer Micralign：反射式 1:1 投影，弧形视场扫描整片；掩模不接触 → 良率大增', 'Perkin-Elmer Micralign: reflective 1:1 projection scanning an arc field over the whole wafer; no contact → big yield gain'] },
    g_line_stepper: { lam: 'λ = 436 nm, NA 0.3', color: '#7c4dff', blur: 4, res: '~1 µm', lens: true, step: true, how: ['5×/10× 缩小投影，一次曝光一个视场再步进 (step-and-repeat)；分辨率 R = k₁·λ/NA', '5×/10× reduction, expose one field then step (step-and-repeat); resolution R = k₁·λ/NA'] },
    i_line_stepper: { lam: 'λ = 365 nm, NA 0.5–0.6', color: '#651fff', blur: 3.4, res: '~0.35 µm', lens: true, step: true, how: ['汞灯 i 线 + 酚醛树脂/DNQ 胶，5×（部分 4×）缩小步进；至今仍用于非关键层', 'Mercury i-line + novolak/DNQ resist, 5× (some 4×) reduction stepper; still used for non-critical layers'] },
    krf_scanner: { lam: 'λ = 248 nm, NA 0.6–0.8', color: '#ea80fc', blur: 2.6, res: '~130–180 nm', lens: true, scan: true, how: ['KrF 准分子激光 + 化学放大胶 (CAR)；步进扫描：掩模与晶圆反向同步移动，狭缝扫过视场', 'KrF excimer laser + chemically amplified resist; step-and-scan: reticle and wafer move in opposite directions under a slit'] },
    arf_dry: { lam: 'λ = 193 nm, NA 0.75–0.93', color: '#e040fb', blur: 2.2, res: '~65–90 nm', lens: true, scan: true, how: ['ArF 准分子激光，熔石英/CaF₂ 透镜，需丙烯酸类 193 nm 胶', 'ArF excimer, fused-silica/CaF₂ optics, acrylate-based 193 nm resists'] },
    arf_immersion: { lam: 'λ = 193 nm, 水 n=1.44, NA 1.35', color: '#d500f9', blur: 1.8, res: '~38 nm（单次）', lens: true, water: true, scan: true, how: ['物镜与晶圆间充满超纯水，NA 提升到 1.35；配合多重图形可到 7 nm 节点', 'Ultrapure water fills the lens–wafer gap raising NA to 1.35; with multi-patterning reaches the 7 nm node'] },
    euv: { lam: 'λ = 13.5 nm, NA 0.33', color: '#80d8ff', blur: 1.0, res: '~13 nm', mirror: true, scan: true, how: ['锡液滴被 CO₂ 激光打成等离子体发出 13.5 nm 光；全反射式 Mo/Si 多层膜镜、反射式掩模、真空环境', 'Tin droplets hit by a CO₂ laser emit 13.5 nm light; all-reflective Mo/Si multilayer mirrors, reflective mask, vacuum'] },
    high_na_euv: { lam: 'λ = 13.5 nm, NA 0.55', color: '#40c4ff', blur: 0.7, res: '~8 nm', mirror: true, scan: true, how: ['变形 (anamorphic) 光学：一个方向 4×、另一方向 8× 缩小，视场减半；单次曝光取代多重图形', 'Anamorphic optics (4× / 8×), half-field; single exposure replaces multi-patterning'] },
  };
  function exposureDef(id) {
    const tl = TOOL[id];
    return {
      setup: (S) => coated(S),
      phases: (pr) => { const mask = (pr && pr.mask) || 'lines'; return [
        ph('对准：将掩模版与上一层对准标记精确套准', 'Align: align the reticle to the previous layer’s alignment marks', 1.2, { n: 0, fx: (r, p) => {
          const { ctx } = r, cx = r.ox + r.cs * r.W * 0.85, cy = r.top0 + 30 * r.dpr, off = (1 - p) * 12 * r.dpr;
          ctx.strokeStyle = '#ffeb3b'; ctx.lineWidth = 2 * r.dpr; ctx.strokeRect(cx - 8 * r.dpr, cy - 8 * r.dpr, 16 * r.dpr, 16 * r.dpr);
          ctx.strokeStyle = '#4dd0e1'; ctx.beginPath(); ctx.moveTo(cx - 14 * r.dpr + off, cy); ctx.lineTo(cx + 14 * r.dpr + off, cy); ctx.moveTo(cx + off, cy - 14 * r.dpr); ctx.lineTo(cx + off, cy + 14 * r.dpr); ctx.stroke(); } }),
        ph(...tl.how, 4.5, {
          abs: (S, base, p) => { S.copyFrom(base); Ops.expose(S, mask, tl.scan ? p : (tl.step ? (p < 0.5 ? 0.5 : 1) : 1)); },
          fx: (r, p, t) => {
            FX.light(r, t, mask, tl.color, { lens: tl.lens || tl.mirror, mirror: tl.mirror, water: tl.water, blur: tl.blur, label: `${tl.lam}   R ${T(['≈', '≈'])} ${tl.res}` });
            if (tl.scan) { const { ctx } = r, x = r.ox + p * r.cs * r.W; ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x - 6 * r.cs, r.top0, 12 * r.cs, r.cs * r.H * 0.6); FX.tag(r, T(['扫描狭缝 →', 'scan slit →']), x, r.top0 + 40 * r.dpr, '#fff', 'center'); }
            if (tl.mirror) FX.tag(r, T(['真空 · 反射光学', 'vacuum · reflective optics']), 10 * r.dpr, r.top0 + 22 * r.dpr, '#80d8ff');
          } }),
        pHold('曝光区形成潜像（浅色）：正胶曝光区之后会被显影液溶解', 'A latent image forms (light): exposed positive resist will dissolve in developer', 1.4),
      ]; },
    };
  }
  Object.keys(TOOL).forEach((id) => { D[id] = exposureDef(id); });
  D.ebeam_litho = { setup: (S) => coated(S),
    phases: (pr) => { const mask = (pr && pr.mask) || 'lines'; return [
      ph('聚焦电子束 (~2–10 nm 束斑, 30–100 kV) 按版图逐点扫描直写，无需掩模；分辨率极高但产率极低 → 用于制作掩模版与科研', 'A focused electron beam (~2–10 nm spot, 30–100 kV) writes the layout point by point without a mask; superb resolution, very low throughput → mask making & research', 6, {
        abs: (S, base, p) => { S.copyFrom(base); Ops.expose(S, mask, p); }, fx: (r, p) => { const fn = root.FabSim.maskFn(mask), x = Math.floor(p * r.W); FX.beam(r, p, fn(x) ? '#69f0ae' : 'rgba(105,240,174,0.25)', 2, 'e⁻ 100 kV'); } })]; } };
  D.nanoimprint = { setup: (S) => coated(S, { t: 8, baked: false }),
    phases: (pr) => { const mask = (pr && pr.mask) || 'lines'; const fn = maskFn(mask); let stampY = 0;
      const stamp = (r, yy) => { const { ctx } = r; ctx.fillStyle = 'rgba(200,230,255,0.55)'; const top = r.top0; ctx.fillRect(r.ox, top, r.cs * r.W, yy - top - 6 * r.cs); for (let x = 0; x < r.W; x++) if (fn(x)) ctx.fillRect(r.gx(x), yy - 6 * r.cs, r.cs + 0.5, 6 * r.cs); };
      return [
        ph('① 石英模板（带纳米凸起）下压到液态 UV 胶中', '① A quartz template with nano-features presses into liquid UV resist', 2.5, {
          init: (S, P) => { P.top = S.top(); }, n: 0, fx: (r, p, t, P) => { stampY = r.gy(P.top) - (1 - p) * 60 * r.dpr; stamp(r, stampY); } }),
        ph('② 胶液被挤入模板空腔，凸起处只留薄残胶层；UV 照射固化', '② Resist flows into cavities, a thin residual layer remains beneath the template protrusions; UV cures it', 2.5, {
          abs: (S, base, p) => { S.copyFrom(base); const top = base.top(); const d = Math.round(p * 6); for (let x = 0; x < S.W; x++) if (fn(x)) for (let y = top; y < top + d; y++) if (S.get(x, y) === M.resist) S.set(x, y, 0); S.touch(); },
          fx: (r, p, t) => { stamp(r, r.gy(r.S.top())); const { ctx } = r; ctx.fillStyle = `rgba(180,140,255,${p * 0.3})`; ctx.fillRect(0, 0, r.w, r.h); FX.tag(r, 'UV', r.w - 20 * r.dpr, r.top0 + 22 * r.dpr, '#d1c4e9', 'right'); } }),
        ph('③ 脱模；O₂ 等离子体去除残胶层 (descum)，图形可直接用于刻蚀', '③ Demold; an O₂ descum removes the residual layer → ready for etch', 3, {
          init: (S, P) => { P.top = S.top(); }, n: 3, it: (S) => { for (let x = 0; x < S.W; x++) if (fn(x)) { const y = S.surfaceY(x); if (S.get(x, y) === M.resist) S.set(x, y, 0); } S.touch(); },
          fx: (r, p, t, P) => { stamp(r, r.gy(P.top) - p * 60 * r.dpr); } }),
      ]; } };
  D.peb = { setup(S) { coated(S); Ops.expose(S, 'lines'); },
    phases: () => [ph('曝光后烘 90–130 °C：化学放大胶中光生酸催化脱保护反应（一个 H⁺ 可反应上百次）；同时抹平驻波', 'PEB 90–130 °C: in chemically amplified resists the photo-acid catalyzes deprotection (one H⁺ → hundreds of reactions); also smooths standing waves', 4, {
      n: 0, fx: (r, p, t) => {
        FX.heat(r, t, T(['热板 110 °C', 'hot plate 110 °C']), 0.6);
        const { ctx } = r; ctx.fillStyle = '#fff176'; const S = r.S;
        for (let i = 0; i < 160; i++) { const x = (i * 53) % S.W, y = S.top() + ((i * 7) % 10) + Math.sin(t * 4 + i) * 0.6; const k = Math.floor(y) * S.W + x; if (S.mat[k] === M.resist && (S.flag[k] & F.EXP)) { ctx.beginPath(); ctx.arc(r.gx(x + 0.5 + Math.sin(t * 3 + i) * 0.8), r.gy(y), 1.6 * r.dpr, 0, 7); ctx.fill(); } }
        FX.tag(r, T(['H⁺ 光酸扩散催化', 'H⁺ photo-acid catalysis']), 10 * r.dpr, r.top0 + 22 * r.dpr, '#fff176');
      } })] };
  D.develop = { setup(S) { coated(S); Ops.expose(S, 'lines'); },
    phases: () => [ph('碱性显影液 (TMAH 2.38%) 溶解正胶曝光区；去离子水冲洗、甩干', 'Alkaline developer (2.38% TMAH) dissolves exposed positive resist; DI rinse and spin dry', 4, {
      n: 14, it: (S) => Ops.develop(S), fx: fxLiquid('rgba(150,220,255,0.22)', 'TMAH 2.38%') }), pHold('得到光刻胶图形（随后检测 CD 与套刻）', 'Resist pattern ready (CD & overlay inspection next)', 1.3)] };
  D.hard_bake = { setup(S) { coated(S); Ops.expose(S, 'lines'); for (let i = 0; i < 14; i++) Ops.develop(S); },
    phases: () => [ph('坚膜 110–150 °C（主要用于传统 g/i 线酚醛胶）：进一步硬化/交联、提高抗刻蚀与附着；温度过高会使胶回流变圆（先进 DUV/EUV 胶常省略）', 'Hard bake 110–150 °C (mainly classic g/i-line novolak resists; usually skipped for DUV/EUV): hardens resist for etch/implant resistance and adhesion; too hot and lines reflow and round', 3.5, {
      n: 3, it: (S) => Ops.reflow(S, M.resist, 3), fx: fxHeat(['热板 130 °C', 'hot plate 130 °C']) })] };
  D.sadp = { setup(S) { B.layer(S, M.si3n4, 4); Ops.patternResist(S, (x) => !((x % 40) >= 14 && (x % 40) < 26), 12); },
    phases: () => [
      pDep(['① 在图形化芯轴 (mandrel，产线常为非晶硅/无定形碳) 上低温 ALD 保形沉积侧墙材料', '① Low-temperature ALD conformal spacer film over the patterned mandrels (typically a-Si or amorphous carbon)'], M.sio2, 4, { conf: 1 }, fxGas('#b3e5fc', 'ALD SiO₂ (low T)'), 3),
      pAniso(['② 各向异性回刻：去掉水平部分，只留芯轴两侧的侧墙', '② Anisotropic etch-back removes horizontal film, leaving sidewall spacers'], set('sio2'), 4, {}, fxPlasma('#9a7bff', 'CF₄/CHF₃'), 2.5),
      pIso(['③ 去除芯轴 → 侧墙成为硬掩模，图形密度翻倍（间距减半）；重复一次即 SAQP', '③ Pull the mandrels → spacers become the hard mask with doubled density (half pitch); repeat for SAQP'], RES, 14, fxPlasma('rgba(150,120,255,0.8)', 'O₂', false), 2.5),
    ] };
  D.resist_strip = { setup(S) { B.layer(S, M.sio2, 8); Ops.patternResist(S, 'trench', 12); for (let i = 0; i < 8; i++) Ops.etchAniso(S, set('sio2')); },
    phases: () => [pStrip(4), pHold('常配合 SPM/有机溶剂湿法去除残留', 'Often followed by SPM / solvent wet clean for residues', 1.2)] };

  /* ===== Etching ===== */
  D.wet_etch = { setup: (S) => maskedFilm(S, 'sio2', 8, 'trench'),
    phases: () => [ph('湿法腐蚀：各方向速率相同 → 掩模下方横向钻蚀 (undercut)，图形变宽；选择比高、无损伤', 'Wet etch etches equally in all directions → undercut beneath the mask; high selectivity, damage-free', 4.5, {
      init: (S, P) => { P.m = exposedTarget(S) || M.sio2; P.n = Math.min(14, filmThickness(S, P.m) + 3); },
      it: (S, k, P) => Ops.etchIso(S, new Set([P.m])), fx: (r, p, t, P) => FX.liquid(r, t, 'rgba(120,200,255,0.22)', T(CHEM[P.m] || ['腐蚀液', 'etchant'])) })] };
  D.koh_etch = { setup(S) { B.layer(S, M.si3n4, 4); B.pattern(S, (x) => x >= 60 && x < 140, set('si3n4'), 4); },
    phases: () => [ph('KOH 30%、80 °C：(100) 面腐蚀快、(111) 面极慢 → 形成 54.7° 斜面的 V 形槽/金字塔坑（MEMS 体硅加工）；需 Si₃N₄ 掩模', 'KOH 30% at 80 °C: (100) fast, (111) almost stops → V-grooves with 54.7° walls (MEMS bulk micromachining); needs a Si₃N₄ mask', 5, {
      n: 36, it: (S) => Ops.etchKOH(S), fx: (r, p, t) => { FX.liquid(r, t, 'rgba(180,255,200,0.2)', 'KOH 30% 80 °C'); if (p > 0.7) FX.tag(r, '54.7° (111)', r.gx(64), r.gy(r.S.top() + 20), '#c8e6c9'); } })] };
  D.barrel_plasma = { setup(S) { B.layer(S, M.sio2, 3); B.layer(S, M.poly, 8); Ops.patternResist(S, 'trench', 10); },
    phases: () => [chainEtchPhase('barrel')] };
  D.rie = { setup: (S) => maskedFilm(S, 'sio2', 10, 'trench'), phases: () => [chainEtchPhase('rie'), pHold('离子轰击使垂直方向刻蚀远快于侧向 → 陡直侧壁；光刻胶也被少量消耗', 'Ion bombardment makes vertical etch far faster than lateral → steep walls; some resist is consumed', 1.4)] };
  D.icp_etch = { setup: (S) => maskedFilm(S, null, 0, 'holes', 12), phases: () => [chainEtchPhase('icp')] };
  D.drie_bosch = { setup: (S) => maskedFilm(S, null, 0, (x) => (x % 66) >= 26 && (x % 66) < 40, 12),
    phases: () => [ph('Bosch 工艺：SF₆ 各向同性刻蚀 ↔ C₄F₈ 钝化 交替（每循环数秒）；底部钝化被离子打掉，侧壁受保护 → 深宽比 >20:1，侧壁有扇贝纹', 'Bosch: alternate SF₆ isotropic etch ↔ C₄F₈ passivation (seconds each); ions clear the floor, sidewalls stay protected → >20:1 aspect ratio with scalloped walls', 8, {
      n: 13 * 5, it: (S, k) => { const c = k % 5; if (c === 0) Ops.passivate(S); else if (c === 1) Ops.breakFloor(S); else Ops.etchIso(S, set('si'), { skipFlag: F.PASS }); if (k === 13 * 5 - 1) Ops.clearFlag(S, F.PASS); },
      fx: (r, p, t) => { const c = Math.floor(p * 65) % 5; if (c === 0) { FX.gas(r, t, '#81c784', 60); FX.tag(r, T(['C₄F₈ 钝化', 'C₄F₈ passivation']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#81c784', 'right'); } else { FX.plasma(r, t, '#9a7bff', c === 1); FX.tag(r, T(['SF₆ 刻蚀', 'SF₆ etch']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#e6dcff', 'right'); } } })] };
  D.ale = { setup: (S) => maskedFilm(S, null, 0, 'trench', 10),
    phases: () => [ph('自限制循环：① Cl₂ 吸附只改性最表层原子 → 吹扫 → ② 低能 Ar⁺ 只去除改性层 → 每循环约一个原子层，原子级精度、近乎无损伤', 'Self-limiting cycles: ① Cl₂ modifies only the top monolayer → purge → ② low-energy Ar⁺ removes only that layer → ~1 atomic layer per cycle, atomic precision, near-zero damage', 7, {
      n: 12, it: (S, k) => { if (k % 2 === 0) { for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); if (S.get(x, y) === M.si) S.flag[y * S.W + x] |= F.DMG; } S.touch(); } else { for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); const k2 = y * S.W + x; if (S.mat[k2] === M.si && (S.flag[k2] & F.DMG)) { S.mat[k2] = 0; S.flag[k2] = 0; } } S.touch(); } },
      fx: (r, p, t) => { const c = Math.floor(p * 12) % 2; if (!c) { FX.gas(r, t, '#c5e1a5', 60); FX.tag(r, T(['① Cl₂ 吸附改性', '① Cl₂ adsorption']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#c5e1a5', 'right'); } else { FX.ions(r, t, '#e1bee7', 30); FX.tag(r, T(['② Ar⁺ 去除 (~20 eV)', '② Ar⁺ removal (~20 eV)']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#e1bee7', 'right'); } FX.tag(r, `${T(['循环', 'cycle'])} ${Math.floor(p * 6) + 1}`, 10 * r.dpr, r.top0 + 22 * r.dpr, '#fff'); } })] };

  /* ===== Planarization ===== */
  const polyLines = (S) => { B.layer(S, M.sio2, 2); B.layer(S, M.poly, 9); B.pattern(S, (x) => !((x % 50) >= 15 && (x % 50) < 33), set('poly'), 9); };
  D.bpsg_reflow = { setup(S) { polyLines(S); B.conformal(S, M.bpsg, 8); },
    phases: () => [ph('BPSG（含 4–5% B、P）软化点低，850–950 °C 下像糖浆一样流动，使台阶变得平缓（局部平坦化）', 'BPSG (4–5% B and P) softens at 850–950 °C and flows like syrup, smoothing steps (local planarization)', 5, {
      abs: (S, base, p) => Ops.flowProfile(S, base, M.bpsg, 1 + 9 * p), fx: fxHeat(['N₂ 900 °C 回流', 'N₂ 900 °C reflow']) })] };
  D.sog_etchback = { setup(S) { polyLines(S); B.conformal(S, M.sio2, 5); },
    phases: () => [
      ph('① 旋涂 SOG 填平低处', '① Spin-on glass fills the low areas', 2.5, { abs: (S, base, p) => Ops.spinProfile(S, base, M.sog, 4, p, 1), fx: (r, p, t) => FX.spin(r, t, '3000 rpm') }),
      pAniso(['② 等离子体以相同速率回刻 SOG 与氧化层，把平坦的表面"平移"下来', '② Plasma etches SOG and oxide at equal rates, transferring the flat surface down'], set('sog', 'sio2'), 8, {}, fxPlasma('#9a7bff', 'CF₄/O₂'), 3),
    ] };
  D.cmp = { setup(S) { polyLines(S); B.conformal(S, M.sio2, 13); },
    phases: () => [pCMP({}, 5), pHold('全局平坦化：为下一层光刻提供平整焦面（景深要求 <100 nm）', 'Global planarization: a flat focal plane for the next lithography (depth of focus <100 nm)', 1.4)] };

  /* ===== Metallization ===== */
  D.salicide = { setup: (S) => transistor(S),
    phases: (pr) => { const m = MAT(pr, 'co'); return [
      pDep(['① 溅射金属 (Ti/Co/Ni) 覆盖整片', '① Sputter metal (Ti/Co/Ni) over everything'], m, 3, { vis: true, conf: 0.6 }, fxPlasma('rgba(200,140,255,0.9)', 'Ar sputter', true), 2.5),
      ph('② 快速退火：金属只与裸露的 Si/多晶硅反应生成硅化物，在 SiO₂/Si₃N₄ 侧墙上不反应 → 自对准（Ti/Co 去除未反应金属后再做第二步高温退火转低阻相）', '② RTA: metal reacts only where it touches Si/poly; no reaction on oxide/nitride spacers → self-aligned', 3, {
        n: 3, it: (S) => Ops.silicide(S, m), fx: fxHeat(m === M.ni ? '~450 °C (NiSi)' : m === M.ti ? '~700 °C (TiSi₂)' : '~550 °C (CoSi → CoSi₂ 750 °C)') }),
      pIso(['③ 选择性湿法去除未反应金属 → 源、漏、栅上留下低阻硅化物', '③ Selective wet strip of unreacted metal → low-resistance silicide on source, drain and gate'], set('co', 'ti', 'ni'), 4, fxLiquid('rgba(255,200,120,0.22)', 'SPM / APM'), 2.5),
    ]; } };
  D.sintering = { setup(S) { B.layer(S, M.sio2, 8); B.pattern(S, (x) => x >= 90 && x < 110, set('sio2'), 8); B.dopeRect(S, 80, 74, 120, 78, 0.9); B.layer(S, M.al, 11); B.pattern(S, (x) => !(x >= 80 && x < 120), set('al'), 11); },
    phases: () => [ph('合金化：H₂/N₂ 混合气 (forming gas) 400–450 °C、约 30 min：Al/Si 形成欧姆接触，氢钝化 Si/SiO₂ 界面悬挂键；温度过高会产生铝尖刺', 'Forming gas (H₂/N₂) 400–450 °C, ~30 min: Al/Si ohmic contact and H passivates interface dangling bonds; too hot → Al spiking', 4, {
      n: 0, fx: (r, p, t) => { FX.heat(r, t, '425 °C', 0.7); FX.gas(r, t, '#e3f2fd', 40); const { ctx } = r; ctx.fillStyle = '#fff'; for (let x = 0; x < r.W; x += 4) { const y = 74; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 + x); ctx.fillRect(r.gx(x), r.gy(y) - r.dpr, 2 * r.dpr, 2 * r.dpr); } ctx.globalAlpha = 1; FX.tag(r, T(['H 钝化界面', 'H passivates interface']), 10 * r.dpr, r.gy(74) + 18 * r.dpr, '#fff'); } })] };

  /* ===== Device modules ===== */
  D.locos = { setup() {},
    phases: () => [
      pOx('① 垫氧化层（缓冲氮化硅应力）', '① Pad oxide (buffers nitride stress)', 2, { rate: 1, k: 1, maxD: 2 }, '900 °C', 1.5),
      pDep(['② LPCVD 氮化硅（阻挡氧化）', '② LPCVD nitride (oxidation barrier)'], M.si3n4, 4, { conf: 1 }, fxHeatGas('#c8e6c9', 'SiH₂Cl₂ + NH₃', '780 °C'), 1.8),
      pPattern('active', '③ 光刻：有源区保留氮化硅', '③ Lithography: nitride stays on active areas'),
      pAniso(['④ 刻蚀场区氮化硅', '④ Etch nitride in field areas'], set('si3n4'), 5, {}, fxPlasma('#9a7bff', 'CHF₃/O₂'), 1.8), pStrip(1.2),
      ph('⑤ 场氧化：氧化剂沿垫氧横向钻入氮化硅下方 → "鸟嘴"，并把氮化硅边缘抬起', '⑤ Field oxidation: oxidant creeps under the nitride edge → "bird\'s beak" lifts the nitride', 5, { n: 20, it: (S) => Ops.oxidize(S, { rate: 0.8, k: 5 }), fx: fxHeat(['湿氧 1000 °C', 'steam 1000 °C']) }),
      pIso(['⑥ 热磷酸去氮化硅 → LOCOS 隔离（鸟嘴侵占有源区，限制了 0.35 µm 以下的应用）', '⑥ Hot H₃PO₄ strips nitride → LOCOS isolation (the beak eats active area; limits it below ~0.35 µm)'], set('si3n4'), 6, fxLiquid('rgba(200,255,200,0.22)', 'H₃PO₄ 160 °C'), 2),
    ] };
  D.sti = { setup() {},
    phases: () => [
      pOx('① 垫氧化', '① Pad oxide', 1, { rate: 1, k: 1, maxD: 1 }, '900 °C', 1),
      pDep(['② 氮化硅硬掩模/CMP 停止层', '② Nitride hard mask / CMP stop'], M.si3n4, 4, { dir: true }, fxHeatGas('#c8e6c9', 'SiH₂Cl₂ + NH₃', '780 °C'), 1.5),
      pPattern('active', '③ 光刻：定义有源区', '③ Lithography: define active areas'),
      pAniso(['④ 刻蚀氮化硅、氧化层并在硅中刻出浅沟槽 (~300 nm)', '④ Etch nitride, oxide and a shallow Si trench (~300 nm)'], set('si3n4', 'sio2', 'si'), 20, { lat: 0.01 }, fxPlasma('#9a7bff', 'Cl₂/HBr/O₂'), 3), pStrip(1.2),
      pOx('⑤ 衬垫氧化：修复刻蚀损伤、圆化沟槽角', '⑤ Liner oxidation repairs damage and rounds corners', 1, { rate: 1, k: 1, maxD: 1 }, '1000 °C', 1.2),
      pDep(['⑥ HDP-CVD 氧化物自下而上填满沟槽', '⑥ HDP-CVD oxide fills the trenches bottom-up'], M.sio2, 26, { bottomUp: true }, fxPlasma('rgba(170,140,255,0.9)', 'HDP SiH₄/O₂', true), 3),
      pCMP({}, 3),
      pIso(['⑦ 去氮化硅 → 平坦、无鸟嘴的浅沟槽隔离', '⑦ Strip nitride → flat isolation without bird\'s beak'], set('si3n4'), 5, fxLiquid('rgba(200,255,200,0.22)', 'H₃PO₄ 160 °C'), 1.8),
    ] };
  D.poly_gate = { setup(S) { B.fillRect(S, 0, 71, 30, 80, M.sio2); B.fillRect(S, 170, 71, 200, 80, M.sio2); B.fillRect(S, 80, 71, 120, 80, M.sio2); B.dopeRect(S, 0, 74, 200, 120, -0.18); },
    phases: (pr, ctx) => [
      pOx('① 生长薄栅氧化层', '① Grow a thin gate oxide', 1, { rate: 1, k: 1, maxD: 1 }, ['干氧 900 °C', 'dry O₂ 900 °C'], 1.4),
      pDep(['② LPCVD 多晶硅（可掺磷降低电阻）', '② LPCVD poly-Si (P-doped for low resistance)'], M.poly, 9, { conf: 1 }, fxHeatGas('#ffccbc', 'SiH₄', '620 °C'), 2),
      pPattern('gate', '③ 光刻：栅图形', '③ Lithography: gate pattern'),
      pAniso(['④ 刻蚀多晶硅，停在栅氧上', '④ Etch poly, stop on gate oxide'], set('poly'), 10, { lat: 0.005 }, fxPlasma('#9a7bff', 'Cl₂/HBr'), 2), pStrip(1.2),
    ].concat(ctx && ctx.chain
      ? [pHold('（工艺链中：源漏掺杂由后续的注入/扩散步骤分别完成）', '(In a chain, source/drain doping is done by the later implant / diffusion steps)', 1.2)]
      : [pImplant(['⑤ 源漏掺杂：多晶硅栅本身作掩模 → 源漏与栅自对准（1968 年硅栅工艺最初用热扩散，后改用离子注入）', '⑤ S/D doping: the poly gate itself is the mask → source/drain self-aligned to the gate (diffused in 1968, implanted later; the silicon-gate key idea)'], 1, 8, { Rp: 5, sig: 1.5, dose: 0.13 }, 'As⁺ 50 keV', 3)]) };
  D.ldd_spacer = { setup: (S) => transistor(S, { spacer: false }),
    phases: (pr, ctx) => [
      pImplant(['① 轻掺杂漏 (LDD) 浅注入，降低漏端电场、抑制热载流子', '① Light, shallow LDD implant lowers the drain field and hot-carrier damage'], 1, 4, { Rp: 2.5, sig: 1, dose: 0.08 }, 'P⁺ / As⁺ low dose', 2.2),
      pDep(['② 保形沉积氮化硅/氧化硅', '② Conformal nitride / oxide deposition'], M.si3n4, 4, { conf: 1 }, fxHeatGas('#c8e6c9', 'LPCVD Si₃N₄', '700 °C'), 2),
      pAniso(['③ 各向异性回刻：平面上的膜被去掉，栅两侧留下侧墙 (spacer)', '③ Anisotropic etch-back leaves sidewall spacers beside the gate'], set('si3n4'), 5, {}, fxPlasma('#9a7bff', 'CHF₃/O₂'), 2),
    ].concat(ctx && ctx.chain
      ? [pHold('（工艺链中：源漏掺杂由后续的注入/扩散步骤分别完成）', '(In a chain, source/drain doping is done by the later implant / diffusion steps)', 1.2)]
      : [pImplant(['④ 重掺杂源漏注入：被侧墙挡开，形成 LDD 阶梯结构', '④ Heavy S/D implant, offset by the spacers → stepped LDD profile'], 1, 7, { Rp: 5, sig: 1.5, dose: 0.15 }, 'As⁺ 5e15', 2.5)]) };
  D.strained_sige = { setup(S) { transistor(S); for (let i = 0; i < S.dop.length; i++) S.dop[i] = Math.min(S.dop[i], 0) * -1; },
    phases: () => [
      pAniso(['① 源漏区硅凹槽刻蚀（栅与侧墙保护沟道）', '① Recess-etch the S/D silicon (gate and spacers protect the channel)'], set('si'), 7, { lat: 0.06 }, fxPlasma('#9a7bff', 'HBr/Cl₂'), 2.5),
      ph('② PMOS 源漏选择性外延 SiGe (Ge 20–40%) 填回：晶格常数更大 → 对沟道施加单轴压应力，空穴迁移率提升 ~50%', '② PMOS selective SiGe epi (20–40% Ge) refill: larger lattice → uniaxial compressive strain, hole mobility +~50%', 3.5, {
        n: 9, it: (S) => Ops.deposit(S, M.sige, { on: set('si', 'sige'), conf: 0.8, dop: -0.6 }),
        fx: (r, p, t) => { FX.heat(r, t, '650 °C SiH₂Cl₂ + GeH₄ + B₂H₆', 0.6); if (p > 0.6) { FX.tag(r, '→  ←', r.gx(100), r.gy(80), '#ffeb3b', 'center'); FX.tag(r, T(['压应力', 'compressive strain']), r.gx(100), r.gy(86), '#ffeb3b', 'center'); } } }),
    ] };
  D.hkmg_rmg = {
    setup(S) { transistor(S); B.conformal(S, M.sio2, 14); const tg = Ops.cmpTarget(S); for (let y = tg.from; y < tg.to; y++) Ops.removeRow(S, y); },
    phases: () => [
      pIso(['① 已有：假多晶硅栅 + 侧墙 + 层间介质 CMP 露出栅顶。选择性去除假栅多晶硅', '① Given: dummy poly gate + spacers + ILD polished to open the gate. Selectively remove the dummy poly'], set('poly'), 14, fxLiquid('rgba(200,200,255,0.2)', 'TMAH / NH₄OH'), 2.5),
      pIso(['② 去除假栅氧化层', '② Remove the dummy oxide'], set('sio2'), 1, fxLiquid('rgba(120,200,255,0.2)', 'DHF'), 1.2),
      ph('（GAA：若存在 SiGe 牺牲层，此时选择性去除，释放纳米片沟道）', '(GAA: if SiGe sacrificial layers exist, they are removed now to release the nanosheets)', 2, {
        init: (S, P) => { P.n = S.has(M.sige) ? 22 : 0; }, it: (S) => Ops.etchIso(S, set('sige')), fx: fxPlasma('rgba(170,200,255,0.9)', 'HCl vapor', false) }),
      pDep(['③ ALD 高 k (HfO₂，~2 nm)：同样电容下物理厚度更大 → 栅漏电降低几个数量级', '③ ALD high-k HfO₂ (~2 nm): thicker for the same capacitance → gate leakage down by orders of magnitude'], M.hfo2, 1, { conf: 1 }, fxGas('#80cbc4', 'HfCl₄ / H₂O'), 2),
      pDep(['④ ALD 功函数金属 (TiN/TiAl)：设定阈值电压，消除多晶硅耗尽', '④ ALD work-function metal (TiN/TiAl) sets Vt, no poly depletion'], M.tin, 1, { conf: 1 }, fxGas('#ffe082', 'TiCl₄ / NH₃'), 1.6),
      pDep(['⑤ 填充低阻金属 (W/Al)', '⑤ Fill with low-resistance metal (W/Al)'], M.w, 7, { conf: 1 }, fxGas('#cfd8dc', 'WF₆ / H₂'), 2),
      pCMP({ fill: [M.hfo2, M.tin] }, 2.5),
    ] };
  D.finfet = { setup() {},
    phases: (pr, ctx) => { const L = [
      pDep(['① 氮化硅硬掩模', '① Nitride hard mask'], M.si3n4, 3, { dir: true }, fxHeatGas('#c8e6c9', 'Si₃N₄', '780 °C'), 1.2),
      pPattern('fins', '② 光刻/SAQP 定义鳍片', '② Lithography / SAQP defines the fins'),
      pAniso(['③ 刻蚀出高而窄的硅鳍', '③ Etch tall, narrow Si fins'], set('si3n4', 'si'), 26, { lat: 0.003 }, fxPlasma('#9a7bff', 'HBr/Cl₂/O₂'), 3), pStrip(1),
      pDep(['④ 氧化物填充鳍间隙', '④ Oxide fills between fins'], M.sio2, 30, { bottomUp: true }, fxPlasma('rgba(170,140,255,0.9)', 'FCVD / HDP', true), 2.5),
      pCMP({}, 2),
      pAniso(['⑤ 回刻氧化物，露出鳍片上部（有效沟道高度）', '⑤ Recess the oxide to reveal the upper fin (effective channel height)'], set('sio2'), 13, {}, fxPlasma('#9a7bff', 'SiCoNi / HF vapor', false), 2),
      pIso(['⑥ 去氮化硅帽 → 鳍片就绪', '⑥ Remove the nitride cap → fins ready'], set('si3n4'), 4, fxLiquid('rgba(200,255,200,0.22)', 'H₃PO₄'), 1.4),
    ];
    if (!ctx || !ctx.chain) L.push(
      pDep(['⑦（示意）高k + 金属栅从三面包住鳍片 → 栅控能力强，短沟道效应小', '⑦ (preview) high-k + metal gate wraps three sides of the fin → strong gate control'], M.hfo2, 1, { conf: 1 }, null, 1.2),
      pDep(['', ''], M.tin, 6, { conf: 1 }, null, 1.5));
    return L; } };
  D.gaa_nanosheet = { setup() {},
    phases: (pr, ctx) => { const L = [
      ph('① 外延生长 SiGe/Si 交替超晶格（3 对）', '① Epitaxial SiGe/Si superlattice (3 pairs)', 3.5, { n: 18, it: (S, k) => Ops.deposit(S, Math.floor(k / 3) % 2 === 0 ? M.sige : M.si, { dir: true }), fx: fxHeatGas('#d1c4e9', 'SiH₄ / GeH₄', '600 °C') }),
      pDep(['② 硬掩模', '② Hard mask'], M.si3n4, 2, { dir: true }, null, 0.8),
      pPattern((x) => !((x >= 40 && x < 80) || (x >= 120 && x < 160)), '③ 光刻：纳米片堆叠宽度', '③ Lithography: nanosheet stack width'),
      pAniso(['④ 刻蚀出纳米片堆叠鳍', '④ Etch the stacked fins'], set('si3n4', 'si', 'sige'), 28, { lat: 0.003 }, fxPlasma('#9a7bff', 'HBr/Cl₂'), 2.5), pStrip(1),
      pDep(['⑤ 浅槽隔离氧化物', '⑤ STI oxide'], M.sio2, 9, { bottomUp: true }, null, 1.2),
      pIso(['⑥ 去硬掩模（假栅、侧墙、内侧墙、源漏外延在此视图中省略）', '⑥ Remove hard mask (dummy gate, spacers, inner spacers, S/D epi omitted in this view)'], set('si3n4'), 3, null, 1.5),
    ]; if (ctx && ctx.chain) { L.push(pHold('（工艺链中：沟道释放与高k金属栅在之后的“后栅替代”步骤完成）', '(In a chain the channel release and HKMG happen later in the gate-last replacement step)', 1.5)); return L; } L.push(
      pIso(['⑦ 沟道释放：高选择比刻蚀去掉 SiGe 牺牲层，硅纳米片悬空（两端由源漏支撑）', '⑦ Channel release: highly selective etch removes the SiGe, leaving suspended Si sheets (anchored by S/D)'], set('sige'), 22, fxPlasma('rgba(170,200,255,0.9)', 'HCl vapor / CF₄-O₂', false), 3),
      pDep(['⑧ ALD 高k 包裹每一片', '⑧ ALD high-k wraps every sheet'], M.hfo2, 1, { conf: 1 }, fxGas('#80cbc4', 'HfCl₄/H₂O'), 1.5),
      pDep(['⑨ 功函数金属 + 栅金属填满片间 → 栅极四面环绕 (Gate-All-Around)', '⑨ Work-function + fill metal between sheets → gate all around'], M.tin, 6, { conf: 1 }, fxGas('#ffe082', 'TiN / W'), 2.5));
    return L; } };
  D.damascene = { setup(S) { B.layer(S, M.sio2, 4); },
    phases: () => {
      const via = (x) => (x >= 40 && x < 47) || (x >= 97 && x < 104) || (x >= 154 && x < 161);
      const trench = (x) => (x >= 30 && x < 58) || (x >= 88 && x < 113) || (x >= 145 && x < 172);
      return [
        ph('① 沉积低 k 介质（若顶层还不是介质）', '① Deposit low-k dielectric (if the top is not dielectric yet)', 1.8, { init: (S, P) => { P.n = 16; }, it: (S) => Ops.deposit(S, M.lowk, { dir: true }), fx: fxPlasma('rgba(255,240,180,0.8)', 'PECVD SiCOH', false) }),
        pPattern(via, '② 光刻：通孔 (via)', '② Lithography: vias'),
        pAniso(['③ 刻蚀通孔', '③ Etch vias'], set('lowk'), 10, {}, fxPlasma('#9a7bff', 'C₄F₈/Ar'), 1.8), pStrip(1),
        pPattern(trench, '④ 光刻：沟槽 (trench)', '④ Lithography: trenches'),
        pAniso(['⑤ 刻蚀沟槽，同时把通孔打通到下层', '⑤ Etch trenches while the vias punch through to the level below'], set('lowk'), 7, {}, fxPlasma('#9a7bff', 'C₄F₈/Ar'), 1.8), pStrip(1),
        pDep(['⑥ PVD TaN/Ta 阻挡层：阻止铜扩散进介质与硅', '⑥ PVD TaN/Ta barrier stops Cu diffusing into dielectric and Si'], M.tan, 1, { vis: true, conf: 1 }, fxPlasma('rgba(200,140,255,0.9)', 'PVD Ta', true), 1.4),
        pDep(['⑦ PVD 铜籽晶层（电镀导电层）', '⑦ PVD Cu seed (conductive layer for plating)'], M.cuseed, 1, { vis: true, conf: 1 }, fxPlasma('rgba(255,170,120,0.9)', 'PVD Cu', true), 1.4),
        num(ecpPhase(3.5), '⑧'),
        num(pCMP({}, 3), '⑨'),
        pDep(['⑩ SiCN 盖层（防铜扩散/电迁移）→ 一层互连完成，重复 10–15 次', '⑩ SiCN cap (Cu diffusion / electromigration barrier) → one level done; repeat 10–15×'], M.si3n4, 1, { dir: true }, null, 1.4),
      ]; } };
  D.backside_power = { setup(S) { transistor(S, { gate: M.w }); B.layer(S, M.sio2, 6); B.fillRect(S, 60, 72, 66, 90, M.w); B.fillRect(S, 140, 72, 146, 90, M.w); },
    phases: () => [
      ph('① 正面完成后键合载片', '① Bond a carrier wafer onto the finished front side', 2, { abs: (S, base, p) => { S.copyFrom(base); if (p > 0.4) { S.ensureHeadroom(20); const t = S.top(); for (let y = Math.max(0, t - 14); y < t; y++) for (let x = 0; x < S.W; x++) S.set(x, y, y >= t - 2 ? M.sio2 : M.carrier); S.touch(); } } }),
      ph('② 翻转晶圆：背面朝上', '② Flip: backside up', 1.5, { abs: (S, base, p) => { S.copyFrom(base); if (p > 0.5) S.flipY(); } }),
      ph('③ 研磨 + CMP + 选择性刻蚀把衬底减薄到只剩几百纳米', '③ Grind + CMP + selective etch thin the substrate to a few hundred nm', 3, {
        init: (S, P) => { let deep = 0; for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) { const m = S.mat[y * S.W + x]; if (m && m !== M.si) { deep = y; y = S.H; break; } } P.from = S.top(); P.n = Math.max(0, deep - 3 - P.from) + 1; },
        it: (S, k, P) => (k < P.n - 1 ? Ops.removeRow(S, P.from + k) : S.ensureHeadroom(26)), fx: (r, p, t) => FX.pad(r, t, r.S.top()) }),
      pPattern((x) => (x >= 60 && x < 66) || (x >= 140 && x < 146), '④ 背面光刻：纳米硅通孔 (nTSV) 对准埋入电源轨', '④ Backside litho: nano-TSVs aligned to buried power rails'),
      pAniso(['⑤ 刻穿薄硅到达电源轨', '⑤ Etch through the thin Si to the power rails'], set('si', 'sio2'), 8, {}, fxPlasma('#9a7bff', 'HBr / CF₄'), 1.8), pStrip(1),
      pDep(['⑥ ALD 保形沉积绝缘衬里：防止电源金属与硅衬底短路', '⑥ ALD conformal dielectric liner so the power metal cannot short to the Si'], M.sio2, 1, { conf: 1 }, fxGas('#b3e5fc', 'ALD SiO₂'), 1.4),
      pAniso(['⑥ 定向刻蚀打开孔底衬里，侧壁衬里保留', '⑥ Directional etch opens the liner at the via bottom; sidewall liner stays'], set('sio2'), 1, {}, fxPlasma('#9a7bff', 'CF₄'), 1.2),
      pDep(['⑦ 阻挡层 + 金属填充 + 背面粗电源网络：电源线不再与信号线争抢正面布线资源，IR 压降更小', '⑦ Barrier + metal fill + thick backside power grid: power no longer competes with signals for front-side tracks; lower IR drop'], M.cu, 6, { dir: true }, fxGas('#ffab91', 'W / Cu'), 2.5),
    ] };

  /* ===== Backend (cross-section) ===== */
  D.tsv = { setup(S) { B.layer(S, M.sio2, 2); Ops.patternResist(S, (x) => (x % 66) >= 28 && (x % 66) < 40, 10); },
    phases: () => [
      ph('① Bosch 深硅刻蚀出 5–10 µm 宽、50–100 µm 深的孔', '① Bosch deep etch of 5–10 µm wide, 50–100 µm deep holes', 4, {
        n: 10 * 5, it: (S, k) => { const c = k % 5; if (c === 0) Ops.passivate(S); else if (c === 1) { Ops.breakFloor(S); Ops.etchAniso(S, set('sio2')); } else Ops.etchIso(S, set('si'), { skipFlag: F.PASS }); if (k === 49) Ops.clearFlag(S, F.PASS); }, fx: fxPlasma('#9a7bff', 'SF₆ / C₄F₈') }), pStrip(1),
      pDep(['② 绝缘衬里 (SiO₂)', '② Insulating liner (SiO₂)'], M.sio2, 1, { conf: 1 }, null, 1.2),
      pDep(['③ 阻挡层 + 籽晶层', '③ Barrier + seed'], M.tan, 1, { conf: 1 }, null, 0.8), pDep(['', ''], M.cuseed, 1, { conf: 1 }, null, 0.8),
      ecpPhase(3.5), pCMP({}, 2.5),
      pHold('之后背面减薄露出铜柱 → 实现芯片垂直堆叠 (HBM、3D IC)', 'Later backside thinning reveals the Cu pillars → vertical die stacking (HBM, 3D IC)', 1.6),
    ] };

  /* chain-time adapters for generic etches (the demo setup is ignored in chains) */
  D.barrel_plasma.chain = () => [chainEtchPhase('barrel')];
  D.rie.chain = () => [chainEtchPhase('rie')];
  D.icp_etch.chain = () => [chainEtchPhase('icp')];
  D.koh_etch.chain = D.koh_etch.phases;
  D.damascene.chain = () => {
    const L = D.damascene.phases();
    L[0].init = (S, P) => { const m = exposedTarget(S); P.n = (DIELECTRIC.has(m) && filmThickness(S, m) >= 10) ? 0 : 16; };
    return L;
  };

  /* ═════════════ Research frontier (not in volume production) ═════════════ */
  const FRES = set('resist', 'polymer', 'ps', 'pmma', 'sam');
  const hash01 = (x, y) => { let h = Math.imul((x | 0) * 73856093 ^ (y | 0) * 19349663, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const ease3 = (x) => x * x * (3 - 2 * x);
  const substrate = (S, m) => { B.fillRect(S, 0, 74, S.W, S.H, m); };
  const pLiftoff = (dur = 2) => ph('剥离 (lift-off)：溶剂溶解光刻胶，胶上的金属随之漂走，只留开口处的图形', 'Lift-off: solvent dissolves the resist and the metal on top floats away, leaving metal only in the openings', dur, {
    n: 1, it: (S) => Ops.liftoff(S), fx: fxLiquid('rgba(160,220,255,0.18)', ['丙酮 / NMP', 'acetone / NMP']) });
  /* a metasurface pillar layout: Fresnel-like zones → pillar width varies with radius */
  const lensMask = (x) => { if (x < 5 || x >= 195) return false; const r = (x - 100) / 95, zone = (r * r * 3.2) % 1, wd = 2 + Math.round(4 * (1 - zone)), c = x % 10; return c >= 5 - (wd >> 1) && c < 5 - (wd >> 1) + wd; };
  /* focusing-light overlay: plane wave from below → converging cone above */
  const fxFocus = (label) => (r, p, t) => {
    const { ctx } = r, top = r.gy(r.S.top()), fy = Math.max(r.top0 + 14 * r.dpr, top - 48 * r.cs), cx = r.gx(100);
    ctx.save(); ctx.globalAlpha = 0.25 + 0.5 * p;
    for (let i = 0; i <= 12; i++) {
      const x = r.gx(10 + i * 15); const g = ctx.createLinearGradient(x, top, cx, fy);
      g.addColorStop(0, 'rgba(120,255,160,0.0)'); g.addColorStop(1, 'rgba(120,255,160,0.9)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.4 * r.dpr; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(cx, fy); ctx.stroke();
    }
    const gl = ctx.createRadialGradient(cx, fy, 0, cx, fy, 12 * r.dpr); gl.addColorStop(0, 'rgba(180,255,200,0.95)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gl; ctx.fillRect(cx - 12 * r.dpr, fy - 12 * r.dpr, 24 * r.dpr, 24 * r.dpr); ctx.restore();
    if (label) FX.tag(r, T(label), cx + 14 * r.dpr, fy, '#b9f6ca');
  };
  /* the top row index of the first cell of material m in column x (or -1) */
  const firstY = (S, x, m) => { for (let y = 0; y < S.H; y++) if (S.mat[y * S.W + x] === m) return y; return -1; };

  D.metalens_ald = { setup: (S) => substrate(S, M.glass),
    phases: () => [
      pDep(['① 在熔石英晶圆上旋涂电子束胶 (ZEP/PMMA)，胶厚 = 将来纳米柱高度 (~600 nm)', '① Spin e-beam resist (ZEP/PMMA) on fused silica; resist thickness = future pillar height (~600 nm)'], M.resist, 16, { dir: true }, (r, p, t) => FX.spin(r, t, '3000 rpm'), 2),
      ph('② 电子束直写：每个纳米鳍位置开孔，鳍的旋转角随半径变化 → 以几何相位 (Pancharatnam–Berry) 编码透镜相位分布', '② E-beam writes a slot for every nanofin; the fin rotation angle varies with radius to encode the lens phase (geometric / Pancharatnam–Berry phase)', 3, {
        abs: (S, base, p) => { S.copyFrom(base); Ops.expose(S, lensMask, p); }, fx: (r, p) => FX.beam(r, p, lensMask(Math.floor(p * r.W)) ? '#69f0ae' : 'rgba(105,240,174,0.25)', 2, 'e⁻ 100 kV') }),
      ph('③ 显影：得到高深宽比孔阵列模板', '③ Develop → a high-aspect-ratio hole template', 1.5, { n: 18, it: (S) => Ops.develop(S), fx: fxLiquid('rgba(255,200,240,0.18)', ['显影液', 'developer']) }),
      pDep(['④ 低温 ALD TiO₂ (~90 °C, TDMAT/H₂O)：从孔壁两侧保形生长直到合拢，无空洞、侧壁近乎垂直', '④ Low-temperature ALD TiO₂ (~90 °C, TDMAT/H₂O) grows conformally from both walls until the holes close: void-free, near-vertical sidewalls'], M.tio2, 4, { conf: 1 }, fxGas('#e3f2fd', 'TDMAT / H₂O · 90 °C'), 3),
      ph('⑤ 回刻表面多余 TiO₂ (Cl₂/BCl₃ RIE) 至露出胶面', '⑤ Etch back the TiO₂ overlayer (Cl₂/BCl₃ RIE) until the resist is exposed', 2, {
        init: (S, P) => { const x0 = 3; P.n = Math.max(1, firstY(S, x0, M.resist) - S.surfaceY(x0)); }, it: (S) => Ops.etchAniso(S, set('tio2')), fx: fxPlasma('#9a7bff', 'Cl₂/BCl₃') }),
      ph('⑥ 去胶 → 独立的 TiO₂ 纳米鳍阵列（高 600 nm、宽仅数十纳米，侧壁近乎垂直）', '⑥ Strip the resist → free-standing TiO₂ nanofins (600 nm tall, only tens of nanometers wide, near-vertical sidewalls)', 2, {
        n: 20, it: (S) => Ops.etchIso(S, FRES), fx: fxPlasma('rgba(150,120,255,0.8)', 'O₂', false) }),
      pHold('平面超透镜：亚波长纳米柱逐点控制相位 → 一层 600 nm 的平面结构就能聚焦可见光 (NA 0.8，Khorasaninejad 等，Science 2016)', 'Flat metalens: sub-wavelength pillars set the phase point by point → a 600 nm-thin layer focuses visible light (NA 0.8; Khorasaninejad et al., Science 2016)', 2.5,
        fxFocus(['焦点', 'focus'])),
    ] };

  D.metalens_nil = { setup: (S) => substrate(S, M.glass),
    phases: () => { const fn = lensMask; let stampTop = 0;
      const stamp = (r, yy) => { const { ctx } = r; ctx.fillStyle = 'rgba(200,230,255,0.5)'; ctx.fillRect(r.ox, r.top0, r.cs * r.W, Math.max(0, yy - r.top0 - 12 * r.cs)); for (let x = 0; x < r.W; x++) if (!fn(x)) ctx.fillRect(r.gx(x), yy - 12 * r.cs, r.cs + 0.5, 12 * r.cs); FX.tag(r, T(['软模板（由 ArF 浸没光刻母版复制）', 'soft stamp (replicated from an ArF-immersion master)']), 10 * r.dpr, r.top0 + 22 * r.dpr, '#cfe8ff'); };
      return [
        pDep(['① 在玻璃晶圆上旋涂 UV 纳米压印树脂', '① Spin UV nanoimprint resin on a glass wafer'], M.nilresin, 14, { dir: true }, (r, p, t) => FX.spin(r, t, '2000 rpm'), 2),
        ph('② 母版复制的软模板压入树脂（模板上的孔就是超透镜纳米柱的负形）', '② A stamp replicated from the master presses into the resin (its holes are the negative of the nanopillars)', 2.5, {
          init: (S, P) => { P.top = S.top(); }, n: 0, fx: (r, p, t, P) => { stampTop = r.gy(P.top) - (1 - p) * 50 * r.dpr; stamp(r, stampTop + 12 * r.cs); } }),
        ph('③ 树脂被挤入模板孔中，柱间只留薄残余层；UV 固化', '③ Resin fills the stamp holes, leaving a thin residual layer between pillars; UV cure', 2.5, {
          init: (S, P) => { P.top = S.top(); P.base = firstY(S, 100, M.nilresin) < 0 ? S.top() : S.top() + 14; },
          abs: (S, base, p, P) => { S.copyFrom(base); const d = Math.round(p * 11); for (let x = 0; x < S.W; x++) if (!fn(x)) for (let y = P.top; y < P.top + d; y++) if (S.get(x, y) === M.nilresin) S.set(x, y, 0); S.touch(); },
          fx: (r, p, t, P) => { stamp(r, r.gy(P.top) + 12 * r.cs); const { ctx } = r; ctx.fillStyle = `rgba(180,140,255,${p * 0.3})`; ctx.fillRect(0, 0, r.w, r.h); FX.tag(r, 'UV 365 nm', r.w - 20 * r.dpr, r.top0 + 22 * r.dpr, '#d1c4e9', 'right'); } }),
        ph('④ 脱模：一次压印即得整片晶圆的超透镜阵列，模板可重复使用', '④ Demold: one imprint patterns metalenses across the whole wafer; the stamp is reused', 1.8, {
          init: (S, P) => { P.top = S.top(); }, n: 0, fx: (r, p, t, P) => stamp(r, r.gy(P.top) - p * 60 * r.dpr + 12 * r.cs) }),
        pDep(['⑤ 低温 ALD 包覆 ~20 nm TiO₂ 壳层 → 原子层-聚合物杂化纳米柱，等效折射率大增，可见光效率从 ~10% 提到 ~90%', '⑤ Low-temperature ALD wraps a ~20 nm TiO₂ shell → atomic-layer/polymer hybrid pillars with a much higher effective index; visible efficiency rises from ~10% to ~90%'], M.tio2, 1, { conf: 1 }, fxGas('#e3f2fd', 'ALD TiO₂'), 1.8),
        pHold('晶圆级、低成本：DUV 母版 + 纳米压印 + 原子层-聚合物杂化材料，可见光高效超透镜 (Kim 等，Nature Materials 2023)', 'Wafer-scale and low-cost: DUV master + nanoimprint + atomic-layer/polymer hybrid → efficient visible metalenses (Kim et al., Nature Materials 2023)', 2.5,
          fxFocus(['焦点', 'focus'])),
      ]; } };

  D.dsa = { setup(S) { B.layer(S, M.sio2, 5); },
    phases: () => { const L0 = 6, guide = (x) => x % 24 < 3;
      const target = (x) => (Math.floor((x + 1.5) / (L0 / 2)) % 2 === 0 ? M.ps : M.pmma);
      return [
        ph('① 化学预图形：稀疏光刻（周期 4L₀）定义交联 PS 引导条，其余为中性刷层', '① Chemical pre-pattern: sparse litho (pitch 4L₀) defines cross-linked PS guide stripes; neutral brush elsewhere', 2, {
          n: 1, it: (S) => { for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); S.set(x, y - 1, guide(x) ? M.ps : M.polymer); } S.touch(); }, fx: fxGas('#bbdefb', 'brush / guide') }),
        ph('② 旋涂 PS-b-PMMA 嵌段共聚物：两种嵌段起初无序混合', '② Spin PS-b-PMMA block copolymer: the blocks start disordered', 2, {
          init: (S, P) => { P.y0 = S.top(); }, n: 8, it: (S, k, P) => { for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x) - 1; if (y >= 0) S.set(x, y, hash01(x, y) < 0.5 ? M.ps : M.pmma); } S.touch(); }, fx: (r, p, t) => FX.spin(r, t, '1500 rpm') }),
        ph('③ 热退火 ~250 °C：嵌段相分离成垂直层片（周期 L₀ ≈ 20–30 nm），并锁定到引导条上 → 密度倍增 4×', '③ Anneal ~250 °C: the blocks phase-separate into vertical lamellae (period L₀ ≈ 20–30 nm) registered to the guides → 4× density multiplication', 3.5, {
          init: (S, P) => { P.y0 = S.top(); P.y1 = P.y0 + 8; },
          abs: (S, base, p, P) => { S.copyFrom(base); for (let y = P.y0; y < P.y1; y++) for (let x = 0; x < S.W; x++) { const m = S.get(x, y); if ((m === M.ps || m === M.pmma) && hash01(x * 3 + 1, y * 7 + 2) < p * 1.05) S.set(x, y, target(x)); } S.touch(); },
          fx: fxHeat(['250 °C · N₂', '250 °C · N₂'], 0.7) }),
        ph('④ 选择性去除 PMMA（UV 照射 + 乙酸 / O₂ 等离子），并打开下方刷层', '④ Remove the PMMA selectively (UV + acetic acid / O₂ plasma) and open the brush below', 2, {
          n: 12, it: (S) => Ops.etchAniso(S, set('pmma', 'polymer')), fx: fxPlasma('rgba(150,120,255,0.8)', 'O₂ (short)', false) }),
        ph('⑤ 以 PS 线条为掩模刻蚀下层 → 半节距 ~L₀/2（高 χ 嵌段共聚物可达亚 10 nm）', '⑤ Etch the film below with the PS lines as the mask → half-pitch ~L₀/2 (sub-10 nm with high-χ BCPs)', 2.5, {
          init: (S, P) => { const x = 4; let y = S.surfaceY(x); while (y < S.H && FRES.has(S.mat[y * S.W + x])) y++; P.m = S.mat[Math.min(S.H - 1, y) * S.W + x] || M.sio2; P.n = Math.max(2, Math.min(8, filmThickness(S, P.m))); },
          it: (S, k, P) => Ops.etchAniso(S, new Set([P.m])), fx: fxPlasma('#9a7bff', 'CF₄/CHF₃') }),
        ph('⑥ 去除 PS 与刷层 → 密集线条（缺陷率与对准仍是量产障碍）', '⑥ Strip the PS and brush → dense lines (defectivity and placement are still the barriers to volume use)', 2, {
          n: 14, it: (S) => Ops.etchIso(S, FRES), fx: fxPlasma('rgba(150,120,255,0.8)', 'O₂', false) }),
      ]; } };

  D.area_selective = { setup(S) { B.layer(S, M.sio2, 8); for (const [a, b] of [[14, 34], [70, 92], [130, 150], [172, 186]]) B.fillRect(S, a, 66, b, 73, M.cu); },
    phases: () => [
      ph('① 起点：铜线嵌在介质中（大马士革 + CMP 后）。气相自组装单分子层 (SAM) 只吸附在金属表面', '① Start: Cu lines inlaid in dielectric (after damascene + CMP). A vapor-phase self-assembled monolayer (SAM) binds only to the metal', 2.5, {
        n: 1, it: (S) => { for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); if (y < S.H && METALS.has(S.mat[y * S.W + x])) S.set(x, y - 1, M.sam); } S.touch(); }, fx: fxGas('#fff59d', ['抑制剂分子 (硫醇/膦酸)', 'inhibitor (thiol / phosphonate)']) }),
      ph('② ALD Al₂O₃ 循环：前驱体只在介质表面成核，被 SAM 覆盖的金属上不生长 → 介质上自对准地"长高"', '② ALD Al₂O₃ cycles: precursors nucleate only on the dielectric; the SAM-covered metal stays bare → the dielectric grows up self-aligned', 3.5, {
        n: 6, it: (S, k) => { const add = []; for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); if (y >= S.H) continue; const m = S.mat[y * S.W + x]; if (DIELECTRIC.has(m)) add.push(x, y - 1); else if (m === M.sam && k >= 3 && hash01(x, k) < 0.06) add.push(x, y - 1); } for (let i = 0; i < add.length; i += 2) S.set(add[i], add[i + 1], M.al2o3); S.touch(); },
        fx: fxGas('#e0f7fa', 'TMA / H₂O') }),
      ph('③ 选择性随循环数下降：SAM 上偶有缺陷核 → 插入短暂回刻"纠错"', '③ Selectivity degrades with cycles: stray nuclei appear on the SAM → a short etch-back "correction" step', 2, {
        n: 1, it: (S) => { for (let x = 0; x < S.W; x++) { let y = S.surfaceY(x); while (y < S.H && S.mat[y * S.W + x] === M.al2o3 && S.get(x, y + 1) !== M.sio2 && S.get(x, y + 1) !== M.al2o3) { S.set(x, y, 0); y++; } } S.touch(); }, fx: fxPlasma('#9a7bff', 'BCl₃ (short)', false) }),
      pIso(['④ 去除 SAM（H₂ 等离子体/退火）→ 介质自对准凸起：下一层通孔自动落到铜线上（全自对准通孔，可容忍套刻偏差）', '④ Remove the SAM (H₂ plasma / anneal) → self-aligned dielectric ridges: the next via lands on the Cu automatically (fully self-aligned via)'], set('sam'), 2, fxPlasma('rgba(200,230,255,0.8)', 'H₂', false), 2),
    ] };

  D.cfet = { setup() {},
    phases: () => {
      const st = [M.sige, M.si, M.sige, M.si, M.ge, M.sige, M.si, M.sige, M.si];
      return [
        ph('① 外延多层堆叠：底部 SiGe/Si（将来的 pFET 片）+ 高 Ge 中间牺牲层 + 顶部 SiGe/Si（nFET 片）', '① Epitaxial stack: bottom SiGe/Si (future pFET sheets) + high-Ge middle sacrificial layer + top SiGe/Si (nFET sheets)', 3.5, {
          n: st.length * 2, it: (S, k) => Ops.deposit(S, st[k >> 1], { dir: true }), fx: fxHeatGas('#d1c4e9', 'SiH₄ / GeH₄', ['~600 °C 外延', '~600 °C epi']) }),
        pDep(['② 硬掩模', '② Hard mask'], M.si3n4, 2, { dir: true }, null, 0.8),
        pPattern((x) => !((x >= 44 && x < 84) || (x >= 116 && x < 156)), '③ 光刻：堆叠鳍宽度', '③ Lithography: stack width'),
        pAniso(['④ 一次刻穿上下两层器件的堆叠', '④ Etch through both device tiers at once'], set('si3n4', 'si', 'sige', 'ge'), 30, { lat: 0.002 }, fxPlasma('#9a7bff', 'HBr/Cl₂'), 2.5), pStrip(1),
        ph('⑤ 浅槽隔离氧化物填到堆叠底部', '⑤ STI oxide fills the trenches up to the stack bottom', 1.4, {
          init: (S, P) => { P.lvl = S.top() + 20; }, n: 1, it: (S, k, P) => { for (let y = P.lvl; y < S.H; y++) for (let x = 0; x < S.W; x++) if (!S.get(x, y)) S.set(x, y, M.sio2); S.touch(); }, fx: fxPlasma('rgba(170,140,255,0.9)', 'HDP / FCVD', true) }),
        pIso(['⑥ 去硬掩模', '⑥ Remove the hard mask'], set('si3n4'), 3, null, 1),
        ph('⑦ 中间高 Ge 层被选择性去除并回填介质 → 上下器件之间的介质隔离 (MDI)', '⑦ The high-Ge middle layer is removed selectively and refilled with dielectric → middle dielectric isolation (MDI) between the tiers', 2.5, {
          abs: (S, base, p) => { S.copyFrom(base); for (let i = 0; i < S.mat.length; i++) if (S.mat[i] === M.ge && hash01(i % S.W, (i / S.W) | 0) < p * 1.1) { S.mat[i] = M.sio2; S.dop[i] = 0; } S.touch(); }, fx: fxGas('#b3e5fc', 'HCl → ALD SiO₂') }),
        pIso(['⑧ 沟道释放：去掉 SiGe，上下两层硅纳米片悬空', '⑧ Channel release: remove the SiGe; both tiers of Si sheets are suspended'], set('sige'), 22, fxPlasma('rgba(170,200,255,0.9)', 'HCl vapor', false), 2.5),
        pDep(['⑨ ALD 高 k 包裹所有纳米片', '⑨ ALD high-k wraps every sheet'], M.hfo2, 1, { conf: 1 }, fxGas('#80cbc4', 'HfCl₄/H₂O'), 1.5),
        pDep(['⑩ 底层 pFET 功函数金属填充', '⑩ Fill the bottom pFET work-function metal'], M.tin, 7, { conf: 1 }, fxGas('#ffe082', 'TiN'), 2),
        ph('⑪ 把 p 型金属回刻到中间隔离层以下', '⑪ Recess the p-type metal below the middle isolation', 2, {
          init: (S, P) => { const iso = firstY(S, 64, M.sio2); P.top = S.top(); P.iso = iso >= 0 ? iso : P.top + 10; P.n = Math.max(1, P.iso + 1 - P.top); },
          it: (S, k, P) => { const y = P.top + k; for (let x = 0; x < S.W; x++) if (S.get(x, y) === M.tin) S.set(x, y, 0); S.touch(); }, fx: fxPlasma('#9a7bff', 'Cl₂ recess') }),
        pDep(['⑫ 顶层 nFET 功函数金属 (TiAl 类) 填充 → 上下栅独立调阈值', '⑫ Top nFET work-function metal (TiAl-type) fill → separate thresholds for the two tiers'], M.ti, 7, { conf: 1 }, fxGas('#cfd8dc', 'TiAl'), 2),
        ph('n 与 p 晶体管上下叠放而非并排：标准单元面积可再缩小约 40–50%（imec 路线图；异质 Si/MoS₂ CFET 见 Nature Electronics 2022）', 'nFET stacked on top of pFET instead of side by side: ~40–50% smaller standard cells (imec roadmap; heterogeneous Si/MoS₂ CFET in Nature Electronics 2022)', 2.5, {
          n: 0, fx: (r) => { FX.tag(r, T(['顶层 nFET', 'top nFET']), r.gx(118), r.gy(r.S.top() + 6), '#90caf9'); FX.tag(r, T(['底层 pFET', 'bottom pFET']), r.gx(118), r.gy(r.S.top() + 16), '#ef9a9a'); } }),
      ]; } };

  D.tmd_growth = { setup(S) { substrate(S, M.al2o3); },
    phases: () => { const pores = [12, 44, 80, 116, 150, 186];
      return [
        ph('① 转移带纳米孔的单晶单层石墨烯到衬底上（SiO₂ 或蓝宝石等）', '① Transfer single-crystal monolayer graphene with nanopores onto the substrate (SiO₂ or sapphire)', 2, {
          n: 1, it: (S) => { for (let x = 0; x < S.W; x++) if (!pores.some((c) => Math.abs(x - c) < 2)) { const y = S.surfaceY(x); S.set(x, y - 1, M.graphene); } S.touch(); }, fx: fxGas('#cfd8dc', ['湿法/干法转移', 'wet / dry transfer']) }),
        ph('② 前驱体经纳米孔在石墨烯下方成核：所有晶核的取向都由上方单晶石墨烯向下引导 (hypotaxy，"向下外延")，不依赖衬底晶格', '② Precursors pass through the pores to nucleate beneath the graphene: all orientations are templated downward by the overlying graphene (hypotaxy), even on amorphous substrates', 3.5, {
          init: (S, P) => { P.g = []; for (let x = 0; x < S.W; x++) P.g[x] = firstY(S, x, M.graphene); P.done = new Uint8Array(S.W); },
          n: 40, it: (S, k, P) => { for (let x = 0; x < S.W; x++) { if (P.done[x]) continue; const d = Math.min(...pores.map((c) => Math.abs(x - c))); if (d <= k) { P.done[x] = 1; const y = S.surfaceY(x); const g = firstY(S, x, M.graphene); if (g >= 0) S.insertUp(x, g, M.mos2); else S.set(x, y - 1, M.mos2); } } S.touch(); },
          fx: fxHeatGas('#b2ebf2', 'MoO₃ + S / H₂S', ['~400–1000 °C', '~400–1000 °C']) }),
        ph('③ 同取向晶畴无缝合并 → 晶圆级单晶单层 MoS₂（4 英寸，Moon 等，Nature 2025）', '③ Aligned domains merge seamlessly → wafer-scale single-crystal monolayer MoS₂ (4-inch; Moon et al., Nature 2025)', 1.6, { n: 0, fx: (r) => FX.tag(r, T(['无晶界', 'no grain boundaries']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#80deea', 'right') }),
        pIso(['④ 温和 O₂ 等离子 / 剥离去除石墨烯 → 0.65 nm 厚的二维沟道层', '④ Mild O₂ plasma / peel removes the graphene → a 0.65 nm-thick 2D channel'], set('graphene'), 2, fxPlasma('rgba(150,120,255,0.7)', 'O₂ (mild)', false), 1.8),
      ]; } };

  D.semimetal_contact = { setup(S) { B.dopeRect(S, 0, 74, S.W, S.H, 0.9); B.layer(S, M.hfo2, 3); B.layer(S, M.mos2, 1); },
    phases: () => [
      pPattern((x) => (x >= 34 && x < 72) || (x >= 128 && x < 166), '① 电子束/光刻开出源漏接触窗口（剥离用倒梯形胶）', '① Litho opens the source/drain contact windows (undercut resist for lift-off)', 10, 2),
      pDep(['② 低能电子束蒸发半金属铋 (~20 nm)：铋与 MoS₂ 之间几乎没有金属诱导带隙态 → 费米能级不被钉扎', '② Gentle e-beam evaporation of semimetal Bi (~20 nm): negligible metal-induced gap states → no Fermi-level pinning'], M.bi, 2, { dir: true }, (r, p, t) => { FX.ions(r, t, '#f48fb1', 40); FX.tag(r, 'Bi · e-beam', r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#f48fb1', 'right'); }, 2.2),
      pDep(['③ 金盖层 (Au) 保护铋并降低电阻', '③ Au cap protects the Bi and lowers resistance'], M.au, 3, { dir: true }, fxGas('#ffe082', 'Au'), 1.5),
      pLiftoff(2),
      pHold('接触电阻 ~123 Ω·µm、零肖特基势垒 (Shen 等，Nature 2021)；铋 271 °C 熔化 → 之后热预算须很低', 'Contact resistance ~123 Ω·µm with zero Schottky barrier (Shen et al., Nature 2021); Bi melts at 271 °C → very low thermal budget afterwards', 2.4,
        (r) => { FX.tag(r, T(['源 (Bi/Au)', 'source (Bi/Au)']), r.gx(36), r.gy(r.S.top()) - 6 * r.dpr, '#f8bbd0'); FX.tag(r, T(['漏 (Bi/Au)', 'drain (Bi/Au)']), r.gx(130), r.gy(r.S.top()) - 6 * r.dpr, '#f8bbd0'); FX.tag(r, T(['单层 MoS₂ 沟道', 'monolayer MoS₂ channel']), r.gx(78), r.gy(r.S.top() + 5) + 14 * r.dpr, '#80deea'); }),
    ] };

  D.cnt_cmos = { setup(S) { B.dopeRect(S, 0, 74, S.W, S.H, 0.9); B.layer(S, M.hfo2, 3); },
    phases: () => [
      ph('① 晶圆浸入半导体型碳纳米管溶液 (纯度 >99.99%) 孵育：管随机沉积成网络，也夹带少量团聚管束', '① Incubate the wafer in a semiconducting-CNT solution (>99.99% purity): tubes deposit as a random network, plus some aggregated bundles', 3, {
        n: 3, it: (S, k) => { for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); if (k === 0) { if (hash01(x, 5) < 0.82) S.set(x, y - 1, M.cnt); } else if (hash01((x / 4) | 0, 11) < 0.12 && hash01(x, k + 20) < 0.8) S.set(x, y - 1, M.cnt); } S.touch(); }, fx: fxLiquid('rgba(90,90,110,0.25)', ['CNT 溶液', 'CNT solution']) }),
      ph('② RINSE：涂一层胶后超声剥离，团聚管束随胶被拉走，单根管留在表面 (缺陷密度降 ~250×)', '② RINSE: coat a polymer, then sonicate — aggregated bundles leave with it while single tubes stay (~250× fewer defects)', 2.5, {
        init: (S, P) => { P.base = []; for (let x = 0; x < S.W; x++) { let low = -1; for (let y = 0; y < S.H; y++) if (S.mat[y * S.W + x] === M.cnt) low = y; P.base[x] = low >= 0 ? low : S.surfaceY(x); } },
        n: 2, it: (S, k, P) => { if (k === 0) { B.layer(S, M.resist, 4); } else { for (let x = 0; x < S.W; x++) for (let y = 0; y < P.base[x]; y++) { const m = S.get(x, y); if (m === M.cnt || m === M.resist) S.set(x, y, 0); } S.touch(); } }, fx: fxLiquid('rgba(160,220,255,0.2)', ['超声剥离', 'sonicated release']) }),
      pPattern((x) => !((x >= 40 && x < 90) || (x >= 110 && x < 160)), '③ 光刻定义有源区，O₂ 等离子刻掉区外的管', '③ Litho defines the active areas; O₂ plasma removes tubes elsewhere', 8, 1.6),
      pAniso(['（刻蚀区外 CNT）', '(etch CNTs outside)'], set('cnt'), 1, {}, fxPlasma('rgba(150,120,255,0.8)', 'O₂', false), 1), pStrip(1.2),
      pPattern((x) => (x >= 40 && x < 50) || (x >= 80 && x < 90) || (x >= 110 && x < 120) || (x >= 150 && x < 160), '④ 光刻接触窗口', '④ Litho: contact windows', 8, 1.4),
      pDep(['⑤ 蒸发接触金属：p 型用 Pt/Pd、n 型用 Ti (示意为一种颜色)', '⑤ Evaporate contacts: Pt/Pd for p-type, Ti for n-type (one color here)'], M.au, 3, { dir: true }, fxGas('#ffe082', 'Pt / Ti'), 1.6),
      pLiftoff(1.6),
      ph('⑥ MIXED 掺杂：右侧器件用 ALD HfOₓ 包覆（固定电荷 → n 型），左侧保持 p 型 → 互补 CNFET', '⑥ MIXED doping: ALD HfOₓ encapsulation turns the right devices n-type (fixed charge); the left stay p-type → complementary CNFETs', 2.5, {
        n: 2, it: (S, k) => { if (k === 0) { for (let x = 100; x < S.W; x++) { const y = S.surfaceY(x); S.set(x, y - 1, M.hfo2); S.set(x, y - 2, M.hfo2); } } for (let i = 0; i < S.mat.length; i++) if (S.mat[i] === M.cnt) S.dop[i] = (i % S.W) >= 100 ? 0.9 : -0.9; S.touch(); }, fx: fxGas('#80cbc4', 'ALD HfOₓ') }),
      pHold('全程 ≤ ~325 °C，可在硅 CMOS 与铜互连之上单片三维集成；RV16X-NANO：14 702 个 CNFET 的 16 位 RISC-V 处理器 (Hills 等，Nature 2019)', 'Everything stays ≤ ~325 °C, so CNT tiers can be built monolithically above Si CMOS and Cu wiring; RV16X-NANO: a 16-bit RISC-V CPU with 14,702 CNFETs (Hills et al., Nature 2019)', 2.6),
    ] };

  D.remote_epitaxy = { setup(S) { substrate(S, M.gaas); },
    phases: (pr, ctx) => {
      if (ctx && ctx.chain) return [
        pHold('（另一片 GaAs 籽晶晶圆上：单层石墨烯 → 远程外延 GaAs → Ni 应力层 → 剥离出单晶薄膜）', '(On a separate GaAs seed wafer: monolayer graphene → remote-epitaxial GaAs → Ni stressor → peel off a single-crystal membrane)', 2),
        ph('把剥下的单晶 GaAs 薄膜转移键合到当前晶圆上（异质集成，籽晶晶圆可重复使用）', 'Transfer and bond the peeled single-crystal GaAs membrane onto this wafer (heterogeneous integration; the seed wafer is reused)', 2.5, {
          abs: (S, base, p) => { S.copyFrom(base); if (p > 0.7) B.layer(S, M.gaas, 8); },
          fx: (r, p) => { if (p > 0.7) return; const { ctx: c } = r, y = r.gy(r.S.top()) - (1 - p / 0.7) * 80 * r.dpr - 8 * r.cs; c.fillStyle = 'rgba(126,90,146,0.95)'; c.fillRect(r.gx(0), y, r.cs * r.W, 8 * r.cs); FX.tag(r, T(['GaAs 薄膜', 'GaAs membrane']), r.gx(4), y - 6 * r.dpr, '#ce93d8'); } }),
      ];
      return [
        ph('① 在 GaAs 籽晶晶圆上转移单层石墨烯（必须是单层：过厚会屏蔽衬底势场）', '① Transfer monolayer graphene onto a GaAs seed wafer (must be one layer: thicker graphene screens the substrate potential)', 2, {
          n: 1, it: (S) => B.layer(S, M.graphene, 1), fx: fxGas('#cfd8dc', ['转移', 'transfer']) }),
        pDep(['② MOCVD 生长 GaAs：衬底的离子势场"穿透"石墨烯 → 薄膜沿衬底晶向单晶生长，但与衬底之间只有范德华结合', '② MOCVD GaAs: the substrate potential "reaches through" the graphene → the film grows single-crystal in registry, yet is only van der Waals-bonded'], M.gaas, 10, { dir: true }, fxHeatGas('#e1bee7', 'TMGa + AsH₃', ['~650 °C', '~650 °C']), 3),
        pDep(['③ 沉积 Ni 应力层并贴热释放胶带', '③ Deposit a Ni stressor and apply thermal-release tape'], M.ni, 3, { dir: true }, fxGas('#d7ccc8', 'Ni'), 1.5),
        ph('④ 沿石墨烯界面整片剥离：得到独立单晶薄膜，可转移到任意衬底', '④ Peel along the graphene interface: a free-standing single-crystal membrane, transferable to any substrate', 3, {
          init: (S, P) => { P.g = firstY(S, 100, M.graphene); },
          abs: (S, base, p, P) => { S.copyFrom(base); const d = Math.round(ease3(p) * 24); if (d <= 0 || P.g < 0) return; for (let y = 0; y < P.g; y++) for (let x = 0; x < S.W; x++) { const k = y * S.W + x; const m = base.mat[k]; if (!m) continue; S.mat[k] = 0; S.dop[k] = 0; if (y - d >= 0) S.mat[(y - d) * S.W + x] = m; } S.touch(); },
          fx: (r, p) => FX.tag(r, T(['↑ 剥离', '↑ peel']), r.w - 12 * r.dpr, r.top0 + 22 * r.dpr, '#ce93d8', 'right') }),
        pHold('籽晶晶圆（仍带石墨烯）可反复外延 → 昂贵的化合物半导体衬底被"复印"多次 (Kim 等，Nature 2017)', 'The seed wafer (graphene still on it) can be reused → the costly compound wafer is "copied" many times (Kim et al., Nature 2017)', 2),
      ]; } };

  D.epigraphene = { setup(S) { substrate(S, M.sic); },
    phases: () => [
      ph('（工艺链中：本工艺需要单晶 SiC 衬底，替换当前晶圆）', '(In a chain: this needs a single-crystal SiC substrate, replacing the wafer)', 1, {
        abs: (S, base, p) => { S.copyFrom(base); if (S.has(M.sic) && !S.has(M.si)) return; if (p > 0.3) { B.fillRect(S, 0, 0, S.W, S.H, 0); for (let i = 0; i < S.dop.length; i++) { S.dop[i] = 0; S.flag[i] = 0; } substrate(S, M.sic); } } }),
      ph('① SiC 在 Ar 气中加热到 ~1600 °C：表面 Si 升华，碳原子留下来重排', '① Heat SiC to ~1600 °C in argon: surface Si sublimes and the remaining carbon reorganizes', 3.5, {
        n: 2, it: (S) => Ops.removeRow(S, S.top()), fx: (r, p, t) => { FX.heat(r, t, T(['~1600 °C · Ar', '~1600 °C · Ar']), 1); FX.gas(r, t, '#a5d6a7', 40); FX.tag(r, T(['Si ↑ 升华', 'Si ↑ sublimes']), r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#a5d6a7', 'right'); } }),
      ph('② 碳形成与 SiC 共价键合的"缓冲层"石墨烯 → 打开约 0.6 eV 带隙的半导体外延石墨烯 (SEG)', '② The carbon forms a "buffer-layer" graphene covalently bonded to SiC → semiconducting epigraphene (SEG) with a ~0.6 eV gap', 2.5, {
        n: 1, it: (S) => { const y = S.top(); for (let x = 0; x < S.W; x++) if (S.get(x, y) === M.sic) S.set(x, y, M.graphene); S.touch(); }, fx: fxHeat(['~1600 °C · Ar', '~1600 °C · Ar'], 0.6) }),
      pHold('室温迁移率 >5000 cm²/V·s，约为硅的 10 倍 (Zhao 等，Nature 2024)；面积、均匀性与器件工艺仍待攻克', 'Room-temperature mobility >5000 cm²/V·s, ~10× silicon (Zhao et al., Nature 2024); area, uniformity and device processing are still open', 2.4),
    ] };

  D.tfln_photonics = { setup(S) { B.layer(S, M.sio2, 8); },
    phases: () => {
      const ribs = (x) => (x >= 74 && x < 90) || (x >= 110 && x < 126);
      return [
        ph('① 键合薄膜铌酸锂 (LNOI)：体 LN 晶圆注 He⁺ → 与氧化硅键合 → 沿注入面劈裂 → CMP，得到 ~600 nm LN 层', '① Bond thin-film LiNbO₃ (LNOI): He⁺-implanted bulk LN → bond to oxide → split along the implant → CMP, leaving ~600 nm of LN', 2.5, {
          abs: (S, base, p) => { S.copyFrom(base); if (p > 0.55) B.layer(S, M.linbo3, 6); },
          fx: (r, p) => { if (p > 0.55) return; const { ctx: c } = r, y = r.gy(r.S.top()) - (1 - p / 0.55) * 70 * r.dpr - 6 * r.cs; c.fillStyle = 'rgba(255,196,120,0.95)'; c.fillRect(r.gx(0), y, r.cs * r.W, 6 * r.cs); } }),
        pPattern(ribs, '② 电子束/DUV 光刻定义波导掩模', '② E-beam / DUV litho defines the waveguide mask', 6, 1.8),
        ph('③ Ar⁺ 离子铣：铌酸锂难以化学刻蚀，只能物理溅射；掩模边缘被逐渐削薄 → 约 60–70° 斜侧壁的脊形波导（只刻一半深度）', '③ Ar⁺ ion milling: LiNbO₃ resists chemical etching, so it is sputtered physically; the mask edge erodes → ~60–70° sloped rib waveguides (half-depth etch)', 3.5, {
          n: 3, it: (S) => { Ops.etchAniso(S, set('linbo3')); const rm = []; for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) if (S.mat[y * S.W + x] === M.resist && (S.get(x - 1, y) === 0 || S.get(x + 1, y) === 0)) rm.push(x, y); for (let i = 0; i < rm.length; i += 2) S.set(rm[i], rm[i + 1], 0); S.touch(); },
          fx: fxIons('#ffcc80', 'Ar⁺ milling') }),
        ph('④ 去胶并湿法清除侧壁再沉积物 (SC-1)', '④ Strip the mask and remove sidewall redeposition (SC-1)', 1.6, { n: 12, it: (S) => Ops.etchIso(S, FRES), fx: fxLiquid('rgba(160,220,255,0.18)', 'SC-1') }),
        pPattern((x) => (x >= 52 && x < 70) || (x >= 94 && x < 106) || (x >= 130 && x < 148), '⑤ 光刻电极窗口（电极紧贴波导两侧）', '⑤ Litho: electrode windows right beside the waveguides', 8, 1.6),
        pDep(['⑥ 蒸发金电极', '⑥ Evaporate gold electrodes'], M.au, 3, { dir: true }, fxGas('#ffe082', 'Au'), 1.6),
        pLiftoff(1.6),
        pHold('电光系数大 (r₃₃ ≈ 31 pm/V)、光损耗低：CMOS 级驱动电压、>100 GHz 带宽的调制器 (Wang 等，Nature 2018)', 'Large electro-optic coefficient (r₃₃ ≈ 31 pm/V) and low loss: modulators driven at CMOS voltages with >100 GHz bandwidth (Wang et al., Nature 2018)', 2.4,
          (r) => FX.tag(r, T(['脊形 LN 波导', 'LN rib waveguide']), r.gx(74), r.gy(r.S.top()) - 6 * r.dpr, '#ffcc80')),
      ]; } };

  root.FabProc = { D, exposedTarget, TOOL };
})(typeof window !== 'undefined' ? window : globalThis);
