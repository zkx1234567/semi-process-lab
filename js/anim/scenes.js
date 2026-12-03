/*
 * FabPath — stand-alone scene animations (Claude): crystal growth, wafer prep,
 * historic discrete devices and packaging/test. Pure vector drawing on a 2D canvas.
 * Each scene: { dur: seconds, caps: [[t0, zh, en], ...], draw(g, t) } with t in [0,1].
 */
(function (root) {
  const tr = (zh, en) => root.FabRender.tr(zh, en);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const ease = (x) => x * x * (3 - 2 * x);
  const hsh = (i) => { let h = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  /* drawing helper bound to a context */
  function G(ctx, w, h, dpr) {
    const g = {
      ctx, w, h, dpr, fs: Math.max(11 * dpr, Math.min(16 * dpr, w / 55)),
      rect(x, y, ww, hh, fill, stroke) { if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, ww, hh); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = dpr; ctx.strokeRect(x, y, ww, hh); } },
      rr(x, y, ww, hh, r, fill, stroke) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, ww, hh, r) : ctx.rect(x, y, ww, hh); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5 * dpr; ctx.stroke(); } },
      circ(x, y, r, fill, stroke) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5 * dpr; ctx.stroke(); } },
      ell(x, y, rx, ry, fill, stroke) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5 * dpr; ctx.stroke(); } },
      line(x1, y1, x2, y2, c, lw = 1.5) { ctx.strokeStyle = c; ctx.lineWidth = lw * dpr; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); },
      poly(pts, fill, stroke) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5 * dpr; ctx.stroke(); } },
      text(s, x, y, c = '#dde6f5', align = 'center', size = 1) { ctx.font = `600 ${g.fs * size}px "Segoe UI","Microsoft YaHei",sans-serif`; ctx.textAlign = align; ctx.fillStyle = c; ctx.fillText(s, x, y); },
      tag(s, x, y, c = '#fff', align = 'left') { root.FabRender.FX.tag({ ctx, fs: g.fs, dpr }, s, x, y, c, align); },
      lin(x0, y0, x1, y1, stops) { const gr = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; },
      glow(x, y, r, c) { const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); },
      bg() { ctx.fillStyle = g.lin(0, 0, 0, h, [[0, '#0b1020'], [1, '#161f33']]); ctx.fillRect(0, 0, w, h); },
    };
    return g;
  }
  const SI = (g, x0, x1) => g.lin(x0, 0, x1, 0, [[0, '#5c6b80'], [0.35, '#aab6c8'], [0.6, '#7d8ba0'], [1, '#4b5768']]);

  const SC = {};

  SC.cz_growth = {
    dur: 11,
    caps: [[0, '电子级多晶硅 (9N–11N) 在石英坩埚中熔化（1414 °C 以上），Ar 保护', 'Electronic-grade poly-Si (9N–11N) melts in a quartz crucible (>1414 °C) under argon'],
      [0.12, '籽晶浸入熔体后快速提拉"缩颈"(Dash 颈)，排除位错', 'Seed dips into the melt, then a thin "Dash neck" is pulled to eliminate dislocations'],
      [0.25, '放肩：降低拉速/温度，直径扩大到 300 mm', 'Shoulder: slow the pull so the diameter grows to 300 mm'],
      [0.38, '等径生长：籽晶与坩埚反向旋转，拉速 ~1 mm/min；掺杂剂 (B/P) 预先溶入熔体', 'Body: seed and crucible counter-rotate, ~1 mm/min; dopant (B/P) is dissolved in the melt'],
      [0.9, '收尾成锥，冷却 → 单晶硅锭（含氧 ~10¹⁸ cm⁻³，来自石英坩埚）', 'Tail cone, cool down → single-crystal ingot (~10¹⁸ cm⁻³ oxygen from the quartz)']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w / 2, cw = w * 0.42, ct = h * 0.62, cb = h * 0.9;
      const melt = ct + (cb - ct) * (0.18 + 0.35 * seg(t, 0.38, 0.95));
      // heaters
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.rr(cx + s * (cw / 2 + 18 * dpr) - 6 * dpr, ct + i * (cb - ct) / 6, 12 * dpr, (cb - ct) / 7, 3 * dpr, `rgba(255,${90 + 40 * Math.sin(t * 40 + i)},40,0.9)`);
      g.glow(cx, melt, cw * 0.7, 'rgba(255,140,40,0.25)');
      // crucible + melt
      g.rr(cx - cw / 2, ct, cw, cb - ct, 10 * dpr, 'rgba(220,230,255,0.15)', '#cfd8e6');
      g.rr(cx - cw / 2 + 4 * dpr, melt, cw - 8 * dpr, cb - melt - 4 * dpr, 8 * dpr, g.lin(0, melt, 0, cb, [[0, '#ffb74d'], [1, '#e65100']]));
      // ingot geometry
      const R = cw * 0.3, top = h * 0.06;
      const pull = seg(t, 0.12, 1);
      let len = 0; const parts = [];
      const neckL = h * 0.06 * clamp(pull / 0.12), shoulderL = h * 0.06 * seg(pull, 0.12, 0.27), bodyL = h * 0.45 * seg(pull, 0.27, 0.92), tailL = h * 0.05 * seg(pull, 0.92, 1);
      const seedTip = t < 0.12 ? top + (melt - top) * ease(t / 0.12) : melt - (neckL + shoulderL + bodyL + tailL);
      g.line(cx, 0, cx, seedTip - 10 * dpr, '#90a4ae', 3);
      g.rect(cx - 5 * dpr, seedTip - 12 * dpr, 10 * dpr, 12 * dpr, '#b0bec5');
      if (t >= 0.12) {
        let y = seedTip; const pts = [];
        const nr = 3 * dpr, sr = (R) * seg(pull, 0.12, 0.27) + nr;
        pts.push([cx - nr, y]); y += neckL; pts.push([cx - nr, y]); y += shoulderL; pts.push([cx - sr, y]); y += bodyL; pts.push([cx - sr, y]);
        const tr2 = sr * (1 - seg(pull, 0.92, 1) * 0.8); y += tailL; pts.push([cx - tr2, y]); pts.push([cx + tr2, y]);
        pts.push([cx + sr, y - tailL]); pts.push([cx + sr, y - tailL - bodyL]); pts.push([cx + nr, seedTip + neckL]); pts.push([cx + nr, seedTip]);
        g.poly(pts, SI(g, cx - sr, cx + sr));
        // rotation stripes
        g.ctx.save(); g.ctx.beginPath(); pts.forEach((p, i) => (i ? g.ctx.lineTo(...p) : g.ctx.moveTo(...p))); g.ctx.closePath(); g.ctx.clip();
        for (let i = 0; i < 8; i++) { const x = cx - sr + ((i / 8 + t * 3) % 1) * 2 * sr; g.line(x, seedTip, x, y, 'rgba(255,255,255,0.12)', 2); }
        g.ctx.restore();
        g.glow(cx, melt, sr * 0.9, 'rgba(255,200,120,0.35)');
      }
      g.tag('1420 °C', cx + cw / 2 - 10 * dpr, cb - 10 * dpr, '#ffcc80', 'right');
      g.tag(tr('↻ 籽晶  ↺ 坩埚', '↻ seed  ↺ crucible'), 12 * dpr, 24 * dpr, '#b3e5fc');
      g.tag(tr('Ar 气氛', 'Ar ambient'), w - 12 * dpr, 24 * dpr, '#cfd8dc', 'right');
    },
  };

  SC.fz_growth = {
    dur: 9,
    caps: [[0, '多晶硅棒竖直夹持，无坩埚', 'A poly-Si rod is held vertically — no crucible'],
      [0.12, '射频线圈感应加热出一段熔区，熔区由表面张力托住', 'An RF coil melts a short zone, held up by surface tension'],
      [0.3, '底部接籽晶并缩颈，熔区相对棒自下而上扫过：后方沿籽晶取向结晶为单晶；杂质偏析到熔区被带走 → 极高纯度、低氧', 'Seeded with a Dash neck at the bottom, the molten zone travels up the rod: single crystal freezes behind it; impurities segregate into the zone → ultra-pure, low oxygen'],
      [0.85, 'FZ 硅：电阻率高、氧含量低，用于功率器件与探测器；但直径受限 (≤200 mm)', 'FZ silicon: high resistivity, low O — power devices & detectors; diameter limited (≤200 mm)']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w / 2, R = w * 0.08, top = h * 0.08, bot = h * 0.92;
      const zy = bot - (bot - top) * (0.08 + 0.8 * seg(t, 0.12, 0.95));
      // crystal below, poly above
      g.rect(cx - R, zy + 10 * dpr, 2 * R, bot - zy - 10 * dpr, SI(g, cx - R, cx + R));
      g.rect(cx - R, top, 2 * R, zy - top - 10 * dpr, '#6d6a66');
      for (let i = 0; i < 90; i++) { const y = top + hsh(i) * (zy - top - 12 * dpr), x = cx - R + hsh(i + 99) * 2 * R; g.rect(x, y, 6 * dpr, 3 * dpr, 'rgba(160,150,140,0.5)'); }
      g.ell(cx, zy, R * 1.02, 12 * dpr, '#ffa726'); g.glow(cx, zy, R * 2.2, 'rgba(255,160,60,0.35)');
      for (let i = -1; i <= 1; i++) g.ell(cx, zy + i * 9 * dpr, R * 1.7, 6 * dpr, null, `rgba(255,${150 + 50 * Math.sin(t * 30)},80,0.95)`);
      g.tag(tr('RF 线圈', 'RF coil'), cx + R * 1.8, zy, '#ffcc80');
      g.tag(tr('多晶硅', 'poly-Si'), cx + R + 10 * dpr, top + 30 * dpr, '#bcaaa4');
      g.tag(tr('单晶硅', 'single crystal'), cx + R + 10 * dpr, bot - 20 * dpr, '#cfd8dc');
    },
  };

  SC.wafer_prep = {
    dur: 11,
    caps: [[0, '整形：磨外圆、磨出定位槽 (notch)', 'Shape: grind the diameter and a notch'],
      [0.08, '多线切割：钢线携带金刚石磨料往复运动，一次切出数百片 ~0.9 mm 厚的晶片', 'Multi-wire saw: diamond wires cut hundreds of ~0.9 mm slices at once'],
      [0.45, '研磨 + 腐蚀：去除切割损伤层，改善平整度', 'Lapping + etching remove saw damage and improve flatness'],
      [0.7, '双面抛光 + 最终 CMP：镜面，表面粗糙度 <0.2 nm，300 mm 片厚 775 µm', 'Double-side polish + final CMP: mirror finish, roughness <0.2 nm; 300 mm wafers are 775 µm thick']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      if (t < 0.45) {
        const cy = h * 0.52, x0 = w * 0.15, x1 = w * 0.85, R = h * 0.18, p = seg(t, 0.08, 0.42);
        g.rect(x0, cy - R, x1 - x0, 2 * R, g.lin(0, cy - R, 0, cy + R, [[0, '#4b5768'], [0.4, '#aab6c8'], [1, '#4b5768']]));
        g.ell(x0, cy, R * 0.3, R, '#8796ab', '#cfd8dc');
        const n = 26;
        for (let i = 0; i < n; i++) {
          const x = x0 + (i + 0.5) * (x1 - x0) / n, depth = clamp(p * 1.2 - i * 0.005) * 2 * R;
          g.line(x, cy - R - 30 * dpr, x, cy - R + depth, '#e0e0e0', 1);
          if (depth > 0) g.line(x, cy - R, x, cy - R + depth, '#0b1020', 2);
        }
        g.ctx.setLineDash([4 * dpr, 4 * dpr]); g.ctx.lineDashOffset = -t * 400;
        g.line(x0 - 20 * dpr, cy - R - 30 * dpr, x1 + 20 * dpr, cy - R - 30 * dpr, '#ffeb3b', 2); g.ctx.setLineDash([]);
        g.tag(tr('金刚石线 ↔', 'diamond wire ↔'), x0, cy - R - 40 * dpr, '#ffeb3b');
      } else {
        const cx = w / 2, cy = h * 0.55, R = Math.min(w, h) * 0.3, p = seg(t, 0.45, 1);
        g.ell(cx, cy + R * 0.25, R * 1.25, R * 0.42, '#37474f'); // pad
        for (let i = 0; i < 12; i++) { const a = t * 25 + i; g.circ(cx + Math.cos(a) * R * 1.1, cy + R * 0.25 + Math.sin(a) * R * 0.35, 2 * dpr, 'rgba(255,255,255,0.5)'); }
        const shine = seg(p, 0.45, 1);
        g.ell(cx, cy, R, R * 0.33, g.lin(cx - R, 0, cx + R, 0, [[0, '#6b7a8f'], [0.5, `rgb(${150 + 100 * shine},${160 + 90 * shine},${180 + 70 * shine})`], [1, '#6b7a8f']]), '#cfd8dc');
        if (shine > 0.3) g.ell(cx - R * 0.3, cy - R * 0.05, R * 0.4, R * 0.06, `rgba(255,255,255,${0.5 * shine})`);
        g.tag(p < 0.45 ? tr('研磨/腐蚀', 'lapping / etch') : 'CMP  Ra < 0.2 nm', w - 12 * dpr, 24 * dpr, '#b3e5fc', 'right');
        g.tag(`${Math.round(925 - 150 * p)} µm`, 12 * dpr, 24 * dpr, '#ffe082');
      }
    },
  };

  SC.point_contact = {
    dur: 9,
    caps: [[0, '一块 N 型锗晶体放在金属底座（基极）上', 'An n-type germanium crystal sits on a metal base'],
      [0.2, '三角塑料楔的边缘包金箔，在尖端用刀片划开 → 两个相距 ~50 µm 的金点接触（发射极与集电极）', 'A plastic wedge wrapped in gold foil, slit at the tip → two gold contacts ~50 µm apart (emitter & collector)'],
      [0.45, '发射极注入空穴，调制集电极电流 → 首次实现固态放大（Bardeen & Brattain，贝尔实验室，1947.12.16）', 'The emitter injects holes that modulate collector current → first solid-state amplification (Bardeen & Brattain, Bell Labs, 16 Dec 1947)'],
      [0.8, '机械脆弱、噪声大、难以复现，很快被结型晶体管取代', 'Fragile, noisy and irreproducible — soon replaced by junction transistors']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w / 2, by = h * 0.62;
      g.rect(cx - w * 0.2, by + h * 0.12, w * 0.4, h * 0.06, '#8d6e63');
      g.rect(cx - w * 0.12, by, w * 0.24, h * 0.12, '#78887a', '#a5b5a7');
      const d = 1 - ease(seg(t, 0.15, 0.35));
      const ty = by - d * h * 0.25;
      g.poly([[cx - w * 0.08, ty - h * 0.35], [cx + w * 0.08, ty - h * 0.35], [cx, ty]], 'rgba(200,220,255,0.25)', '#b0bec5');
      g.line(cx - w * 0.08, ty - h * 0.35, cx - 3 * dpr, ty, '#ffd54f', 3); g.line(cx + w * 0.08, ty - h * 0.35, cx + 3 * dpr, ty, '#ffd54f', 3);
      g.line(cx - w * 0.08, ty - h * 0.35, cx - w * 0.25, ty - h * 0.35, '#ffd54f', 2); g.line(cx + w * 0.08, ty - h * 0.35, cx + w * 0.25, ty - h * 0.35, '#ffd54f', 2);
      g.text(tr('发射极 E', 'Emitter E'), cx - w * 0.3, ty - h * 0.37, '#ffe082'); g.text(tr('集电极 C', 'Collector C'), cx + w * 0.3, ty - h * 0.37, '#ffe082');
      g.text(tr('N 型锗', 'n-Ge'), cx, by + h * 0.07, '#e0f2f1'); g.text(tr('基极 B', 'Base B'), cx, by + h * 0.22, '#d7ccc8');
      if (t > 0.45) {
        const a = seg(t, 0.45, 0.6);
        const wave = (x0, amp, col) => { g.ctx.strokeStyle = col; g.ctx.lineWidth = 2 * dpr; g.ctx.beginPath(); for (let i = 0; i <= 60; i++) { const x = x0 + i * w * 0.003, y = h * 0.2 + Math.sin(i * 0.35 - t * 40) * amp; i ? g.ctx.lineTo(x, y) : g.ctx.moveTo(x, y); } g.ctx.stroke(); };
        wave(w * 0.05, 5 * dpr * a, '#80deea'); wave(w * 0.77, 22 * dpr * a, '#ff8a80');
        g.text(tr('输入', 'in'), w * 0.14, h * 0.12, '#80deea'); g.text(tr('输出 ×18', 'out ×18'), w * 0.86, h * 0.12, '#ff8a80');
      }
    },
  };

  SC.grown_junction = {
    dur: 9,
    caps: [[0, '用直拉法生长 N 型锗/硅单晶', 'Pull an n-type Ge/Si crystal by Czochralski growth'],
      [0.3, '生长中途向熔体投入受主杂质（镓/硼）→ 薄 P 层；随后投入更多施主 → 再变 N', 'Mid-growth, drop acceptor (Ga/B) into the melt → thin p layer; then more donor → n again'],
      [0.65, '切成小条，每条含 N-P-N 两个结，P 层即基区（Teal & Shockley 团队，1950–51）', 'Dice into bars, each with an n-p-n structure; the thin p layer is the base (Teal, Shockley et al., 1950–51)'],
      [0.85, '基区宽度难以控制（~10 µm）、频率低，很快被合金结/扩散工艺取代', 'Base width hard to control (~10 µm), low frequency → replaced by alloy and diffused junctions']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w * 0.35, mt = h * 0.72, R = w * 0.07;
      g.rr(cx - w * 0.17, mt, w * 0.34, h * 0.2, 8 * dpr, g.lin(0, mt, 0, h, [[0, '#ffb74d'], [1, '#e65100']]), '#cfd8dc');
      const grow = seg(t, 0, 0.65), Lmax = h * 0.55, L = Lmax * grow, top = mt - L;
      const bands = [[0, '#5c7cc0'], [0.48, '#c0605c'], [0.56, '#5c7cc0']];
      for (let i = 0; i < bands.length; i++) {
        const a = bands[i][0], b = i + 1 < bands.length ? bands[i + 1][0] : 1;
        if (a < grow) g.rect(cx - R, top + a * Lmax, 2 * R, (Math.min(b, grow) - a) * Lmax, bands[i][1]);
      }
      g.line(cx, 0, cx, top, '#90a4ae', 3);
      if (t > 0.25 && t < 0.315) { const p = seg(t, 0.25, 0.31); g.circ(cx + w * 0.1, h * 0.2 + p * (mt - h * 0.2), 6 * dpr, '#ff5252'); g.tag(tr('镓/硼', 'Ga/B'), cx + w * 0.12, h * 0.2, '#ff8a80'); }
      if (t > 0.315 && t < 0.37) { const p = seg(t, 0.315, 0.365); g.circ(cx - w * 0.1, h * 0.2 + p * (mt - h * 0.2), 6 * dpr, '#448aff'); g.tag(tr('锑/磷', 'Sb/P'), cx - w * 0.2, h * 0.2, '#82b1ff'); }
      if (t > 0.65) {
        const bx = w * 0.62, by = h * 0.4, bw = w * 0.3, bh = h * 0.12, a = seg(t, 0.65, 0.75);
        g.ctx.globalAlpha = a;
        g.rect(bx, by, bw * 0.45, bh, '#5c7cc0'); g.rect(bx + bw * 0.45, by, bw * 0.1, bh, '#c0605c'); g.rect(bx + bw * 0.55, by, bw * 0.45, bh, '#5c7cc0');
        g.text('N', bx + bw * 0.22, by + bh * 0.65, '#fff'); g.text('P', bx + bw * 0.5, by - 6 * dpr, '#ff8a80'); g.text('N', bx + bw * 0.78, by + bh * 0.65, '#fff');
        g.text(tr('E    B    C', 'E    B    C'), bx + bw / 2, by + bh + 22 * dpr, '#ffe082');
        g.ctx.globalAlpha = 1;
      }
    },
  };

  SC.alloy_junction = {
    dur: 9,
    caps: [[0, '薄 N 型锗片两面各放一粒铟球', 'Place an indium pellet on each side of a thin n-type Ge wafer'],
      [0.2, '加热到 ~550 °C：铟熔化并溶解下方的锗', 'Heat to ~550 °C: indium melts and dissolves the germanium beneath'],
      [0.55, '冷却：锗从铟中再结晶，含铟 → P 型区，形成 P-N-P 两个结（GE/RCA，1952）', 'Cool: Ge recrystallizes with In → p-regions, forming p-n-p (GE/RCA, 1952)'],
      [0.8, '焊上引线即晶体管；基区宽度取决于合金深度，难以做薄（频率受限）', 'Attach leads → transistor; base width depends on alloy depth, hard to make thin (limited frequency)']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w / 2, cy = h * 0.52, W2 = w * 0.32, H2 = h * 0.07;
      const heat = seg(t, 0.2, 0.5) * (1 - seg(t, 0.55, 0.7));
      if (heat > 0) g.glow(cx, cy, w * 0.45, `rgba(255,120,40,${0.35 * heat})`);
      g.rect(cx - W2, cy - H2, 2 * W2, 2 * H2, '#5c7cc0', '#90caf9');
      const melt = seg(t, 0.2, 0.55), depth = H2 * 0.75 * melt;
      for (const s of [-1, 1]) {
        const y0 = cy + s * H2;
        if (melt > 0) g.ell(cx, y0, w * 0.07, depth, t > 0.55 ? '#c0605c' : 'rgba(220,220,230,0.9)');
        const r = w * 0.05 * (1 - 0.3 * melt);
        g.ell(cx, y0 + s * (r * 0.8 - melt * 4 * dpr), w * 0.06, r * (1 - 0.5 * melt), t > 0.55 ? '#b0bec5' : '#dfe3ea', '#fff');
        if (t > 0.8) g.line(cx, y0 + s * r * 1.5, cx + s * w * 0.15, y0 + s * h * 0.25, '#ffd54f', 2);
      }
      if (t > 0.8) g.line(cx + W2, cy, cx + W2 + w * 0.1, cy, '#ffd54f', 2);
      g.text(tr('In', 'In'), cx - w * 0.12, cy - H2 - h * 0.06, '#eceff1');
      if (t > 0.6) { g.text(tr('P 发射区', 'p emitter'), cx - w * 0.22, cy - H2 - 4 * dpr, '#ff8a80'); g.text(tr('N 基区', 'n base'), cx + W2 + w * 0.06, cy - 10 * dpr, '#82b1ff'); g.text(tr('P 集电区', 'p collector'), cx - w * 0.22, cy + H2 + 20 * dpr, '#ff8a80'); }
      if (heat > 0) g.tag('550 °C', w - 12 * dpr, 24 * dpr, '#ffab91', 'right');
    },
  };

  /* wafer top-view helper */
  function waferTop(g, cx, cy, R, n, colorFn) {
    g.circ(cx, cy, R, g.lin(cx - R, cy - R, cx + R, cy + R, [[0, '#6b7a8f'], [0.5, '#b8c4d6'], [1, '#5d6a80']]), '#cfd8dc');
    const s = (2 * R) / n, cells = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = cx - R + i * s, y = cy - R + j * s;
      if (Math.hypot(x + s / 2 - cx, y + s / 2 - cy) > R - s * 0.75) continue;
      cells.push([x, y, s]);
    }
    cells.forEach((c, k) => { const col = colorFn ? colorFn(k, cells.length) : null; g.rect(c[0] + 1, c[1] + 1, c[2] - 2, c[2] - 2, col || 'rgba(40,60,90,0.35)', 'rgba(0,0,0,0.25)'); });
    return cells;
  }

  SC.wafer_probe = {
    dur: 9,
    caps: [[0, '探针卡上的数百–数万根探针同时接触芯片焊盘', 'A probe card with hundreds to tens of thousands of needles touches the die pads'],
      [0.15, '测试机施加电信号：直流参数、功能、速度分档；探针台逐颗步进', 'The tester applies DC, functional and speed tests; the prober steps die by die'],
      [0.75, '失效芯片打墨点/记录晶圆图 (wafer map)，只封装良品 → 节省封装成本', 'Failing dies are inked / mapped so only good dies are packaged']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w * 0.4, cy = h * 0.52, R = Math.min(w * 0.33, h * 0.42);
      let N = 0; const cur = Math.floor(seg(t, 0.1, 0.95) * 200);
      const cells = waferTop(g, cx, cy, R, 14, (k, n) => { N = n; const idx = Math.floor(seg(t, 0.1, 0.95) * n); if (k < idx) return hsh(k + 3) < 0.13 ? '#e53935' : '#43a047'; return null; });
      const idx = Math.min(cells.length - 1, Math.floor(seg(t, 0.1, 0.95) * cells.length));
      const c = cells[idx];
      if (c) { g.rect(c[0], c[1], c[2], c[2], null, '#ffeb3b'); for (let i = 0; i < 8; i++) g.line(c[0] + c[2] * (i / 7), c[1] - 50 * dpr, c[0] + c[2] * (i / 7), c[1] + c[2] * 0.2, '#cfd8dc', 1); g.rect(c[0] - 20 * dpr, c[1] - 62 * dpr, c[2] + 40 * dpr, 14 * dpr, '#455a64'); }
      let pass = 0, fail = 0; for (let k = 0; k < idx; k++) (hsh(k + 3) < 0.13 ? fail++ : pass++);
      g.tag(`PASS ${pass}`, w * 0.8, h * 0.35, '#66bb6a'); g.tag(`FAIL ${fail}`, w * 0.8, h * 0.45, '#ef5350');
      g.tag(`${tr('良率', 'Yield')} ${idx ? Math.round(100 * pass / idx) : 0}%`, w * 0.8, h * 0.55, '#fff'); void N; void cur;
    },
  };

  SC.backgrinding = {
    dur: 8,
    caps: [[0, '正面贴保护胶带，晶圆正面朝下吸附在多孔陶瓷吸盘上', 'Front side taped, wafer face-down on a porous ceramic chuck'],
      [0.15, '金刚石砂轮高速旋转，粗磨 → 精磨，把 775 µm 减薄到 50–100 µm（堆叠芯片可到 <30 µm）', 'A diamond wheel spins: coarse then fine grind from 775 µm down to 50–100 µm (<30 µm for stacked dies)'],
      [0.8, '应力消除（干抛/湿刻蚀）去除损伤层，防止碎片与翘曲', 'Stress relief (dry polish / wet etch) removes the damaged layer to prevent cracks and warpage']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const x0 = w * 0.12, x1 = w * 0.88, cy = h * 0.68;
      g.rect(x0 - 10 * dpr, cy + 14 * dpr, x1 - x0 + 20 * dpr, h * 0.12, '#3e4a5c');
      g.rect(x0, cy + 6 * dpr, x1 - x0, 8 * dpr, '#80cbc4');
      const p = seg(t, 0.15, 0.85), th = (1 - 0.88 * p) * h * 0.18;
      g.rect(x0, cy + 6 * dpr - th, x1 - x0, th, SI(g, x0, x1));
      const wx = x0 + (x1 - x0) * (0.5 + 0.4 * Math.sin(t * 9)), wy = cy + 6 * dpr - th;
      g.rr(wx - w * 0.13, wy - h * 0.2, w * 0.26, h * 0.2 - 4 * dpr, 6 * dpr, '#607d8b');
      for (let i = 0; i < 12; i++) { const xx = wx - w * 0.13 + ((i / 12 + t * 6) % 1) * w * 0.26; g.rect(xx, wy - 8 * dpr, 6 * dpr, 6 * dpr, '#b0bec5'); }
      for (let i = 0; i < 20; i++) g.circ(wx + (hsh(i) - 0.5) * w * 0.3, wy - ((t * 3 + hsh(i + 7)) % 1) * h * 0.1, 2 * dpr, 'rgba(120,190,255,0.7)');
      g.tag(`${Math.round(775 - 725 * p)} µm`, 12 * dpr, 24 * dpr, '#ffe082');
      g.tag(tr('砂轮 ~5000 rpm + 冷却水', 'wheel ~5000 rpm + coolant'), w - 12 * dpr, 24 * dpr, '#b3e5fc', 'right');
    },
  };

  SC.blade_dicing = {
    dur: 9,
    caps: [[0, '晶圆贴在带框架的 UV 膜上', 'The wafer is mounted on UV tape in a frame'],
      [0.1, '金刚石刀片 (~20–30 µm 厚、30000–60000 rpm) 沿切割道切开，去离子水冷却冲洗', 'A diamond blade (~20–30 µm thick, 30–60 krpm) cuts along the streets with DI-water cooling'],
      [0.75, '缺点：崩边、机械应力、切割道宽 (~60 µm)；对低 k 与薄片不友好', 'Drawbacks: chipping, mechanical stress, wide streets (~60 µm); hard on low-k and thin wafers']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w * 0.45, cy = h * 0.52, R = Math.min(w * 0.33, h * 0.4);
      g.circ(cx, cy, R * 1.25, null, '#78909c'); g.circ(cx, cy, R * 1.18, 'rgba(180,200,255,0.08)');
      const n = 12, s = 2 * R / n;
      waferTop(g, cx, cy, R, n);
      const p = seg(t, 0.1, 0.95), total = 2 * (n - 1), done = p * total;
      g.ctx.save(); g.ctx.beginPath(); g.ctx.arc(cx, cy, R, 0, 7); g.ctx.clip();
      for (let k = 0; k < total; k++) {
        const f = clamp(done - k); if (f <= 0) break;
        const horiz = k < n - 1, i = horiz ? k : k - (n - 1), pos = -R + (i + 1) * s;
        if (horiz) g.line(cx - R, cy + pos, cx - R + 2 * R * f, cy + pos, '#0b1020', 3); else g.line(cx + pos, cy - R, cx + pos, cy - R + 2 * R * f, '#0b1020', 3);
        if (f < 1) { const bx = horiz ? cx - R + 2 * R * f : cx + pos, by = horiz ? cy + pos : cy - R + 2 * R * f; g.ctx.restore(); g.circ(bx, by, 12 * dpr, 'rgba(200,220,240,0.5)', '#eceff1'); for (let q = 0; q < 8; q++) g.circ(bx + (hsh(q + k) - 0.5) * 30 * dpr, by - hsh(q * 3 + t * 100 | 0) * 20 * dpr, 1.5 * dpr, '#81d4fa'); g.ctx.save(); g.ctx.beginPath(); g.ctx.arc(cx, cy, R, 0, 7); g.ctx.clip(); }
      }
      g.ctx.restore();
      g.tag(tr('刀片 40000 rpm', 'blade 40000 rpm'), w - 12 * dpr, 24 * dpr, '#b3e5fc', 'right');
    },
  };

  SC.stealth_dicing = {
    dur: 9,
    caps: [[0, '红外激光（硅可透过）聚焦在晶圆内部', 'An infrared laser (Si is transparent) is focused inside the wafer'],
      [0.12, '焦点处多光子吸收形成改质层与微裂纹，表面完好、无碎屑、无需冷却水（浜松光子，2002）', 'Multiphoton absorption forms a modified layer with micro-cracks inside; surface intact, no debris, no water (Hamamatsu, 2002)'],
      [0.65, '扩张胶膜：沿改质层裂开分离 → 切割道几乎为零，适合超薄片与 MEMS', 'Expand the tape: dies split along the modified layers → near-zero kerf, ideal for thin wafers & MEMS']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const y0 = h * 0.45, th = h * 0.14, x0 = w * 0.08, x1 = w * 0.92, n = 6, sw = (x1 - x0) / n;
      const ex = seg(t, 0.65, 0.9) * 14 * dpr;
      g.rect(x0 - 20 * dpr, y0 + th, x1 - x0 + 40 * dpr, 6 * dpr, '#80cbc4');
      for (let i = 0; i < n; i++) { const xs = x0 + i * sw + (i - (n - 1) / 2) * ex; g.rect(xs, y0, sw - 1, th, SI(g, xs, xs + sw)); }
      const p = seg(t, 0.05, 0.62), lx = x0 + p * (x1 - x0);
      for (let i = 1; i < n; i++) { const xc = x0 + i * sw + (i - (n - 1) / 2) * ex - ex / 2; if (lx > xc) for (let k = 0; k < 4; k++) g.rect(xc - 1.5 * dpr, y0 + th * (0.25 + k * 0.15), 3 * dpr, th * 0.08, '#ff5252'); }
      if (t < 0.64) { g.poly([[lx - 26 * dpr, y0 - h * 0.25], [lx + 26 * dpr, y0 - h * 0.25], [lx, y0 + th * 0.55]], 'rgba(255,82,82,0.25)'); g.circ(lx, y0 + th * 0.55, 5 * dpr, '#ff8a80'); g.rect(lx - 30 * dpr, y0 - h * 0.3, 60 * dpr, 16 * dpr, '#455a64'); }
      g.tag(tr('1064 nm 脉冲激光', '1064 nm pulsed laser'), w - 12 * dpr, 24 * dpr, '#ff8a80', 'right');
    },
  };

  SC.die_attach = {
    dur: 8,
    caps: [[0, '顶针从膜下顶起芯片，吸嘴拾取 (pick)', 'Ejector pins push the die up; a vacuum collet picks it'],
      [0.35, '在引线框架载片台 (die paddle) 或基板芯片位上点导电银胶、焊料或烧结银', 'Dispense silver epoxy, solder or sintered silver onto the lead-frame die paddle or substrate'],
      [0.6, '放置 (place) 并加压，随后固化 (~150–175 °C)：提供机械固定、导热与（背面）导电', 'Place with force, then cure (~150–175 °C): mechanical, thermal and (backside) electrical connection']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const tapeY = h * 0.75, lfY = h * 0.72, dw = w * 0.1, dh = h * 0.05;
      g.rect(w * 0.05, tapeY, w * 0.35, 5 * dpr, '#80cbc4');
      for (let i = 0; i < 3; i++) if (i !== 1 || t < 0.2) g.rect(w * 0.08 + i * w * 0.11, tapeY - dh, dw, dh, '#7d8ba0');
      g.rect(w * 0.55, lfY, w * 0.38, 8 * dpr, '#c9a640'); g.rect(w * 0.66, lfY - 4 * dpr, w * 0.16, 4 * dpr, '#d4b45a');
      if (t > 0.35) g.ell(w * 0.74, lfY - 4 * dpr, w * 0.045 * seg(t, 0.35, 0.5), 5 * dpr, '#e0e0e0');
      const pick = [w * 0.08 + w * 0.11 + dw / 2, tapeY - dh], place = [w * 0.74, lfY - 6 * dpr];
      let x, y, has = false;
      if (t < 0.2) { const p = ease(seg(t, 0, 0.2)); x = pick[0]; y = h * 0.2 + (pick[1] - h * 0.2) * p; }
      else if (t < 0.6) { const p = ease(seg(t, 0.2, 0.6)); has = true; x = pick[0] + (place[0] - pick[0]) * p; y = pick[1] - Math.sin(p * Math.PI) * h * 0.35; }
      else { const p = seg(t, 0.6, 0.7); has = true; x = place[0]; y = place[1]; if (p >= 1) has = 'placed'; }
      if (has) g.rect(x - dw / 2, y - dh, dw, dh, '#7d8ba0');
      g.rect(x - 8 * dpr, y - dh - h * 0.25, 16 * dpr, h * 0.25, '#90a4ae');
      if (t > 0.7) g.tag(tr('固化 150 °C', 'cure 150 °C'), w - 12 * dpr, 24 * dpr, '#ffab91', 'right');
    },
  };

  SC.wire_bonding = {
    dur: 10,
    caps: [[0, '电火花 (EFO) 在劈刀尖端把金/铜线熔成小球', 'An electric flame-off melts the Au/Cu wire tip into a ball'],
      [0.1, '第一焊点：球压在芯片铝焊盘上，超声 + 热 + 压力形成金属间键合（球焊）', '1st bond: the ball is pressed onto the Al pad with ultrasound + heat + force (ball bond)'],
      [0.3, '劈刀拉出弧线到引线框架引脚，第二焊点为楔形焊 (stitch)，扯断尾丝', 'The capillary loops to the lead; 2nd bond is a stitch (wedge), then the tail breaks'],
      [0.65, '每秒可焊 20+ 根线；成本低、灵活，但电感大、焊盘只能在芯片四周', '20+ wires per second; cheap and flexible, but high inductance and pads only at the periphery']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const base = h * 0.78; g.rect(w * 0.1, base, w * 0.8, 10 * dpr, '#c9a640');
      const dx = w * 0.25, dw = w * 0.25, dh = h * 0.08; g.rect(dx, base - dh, dw, dh, '#7d8ba0');
      const pads = [dx + dw * 0.2, dx + dw * 0.5, dx + dw * 0.8], leads = [w * 0.68, w * 0.76, w * 0.84];
      leads.forEach((lx) => g.rect(lx - 12 * dpr, base - 6 * dpr, 24 * dpr, 6 * dpr, '#d4b45a'));
      pads.forEach((px) => g.rect(px - 8 * dpr, base - dh - 3 * dpr, 16 * dpr, 3 * dpr, '#cfd8dc'));
      const per = 1 / 3;
      const wire = (i, f) => {
        const p0 = [pads[i], base - dh - 3 * dpr], p1 = [leads[i], base - 6 * dpr], c = [p0[0] + 10 * dpr, p0[1] - h * (0.25 - i * 0.04)];
        g.ctx.strokeStyle = '#ffd54f'; g.ctx.lineWidth = 2 * dpr; g.ctx.beginPath(); g.ctx.moveTo(...p0);
        const N = 30; let last = p0;
        for (let k = 1; k <= N * f; k++) { const s = k / N, x = (1 - s) * (1 - s) * p0[0] + 2 * (1 - s) * s * c[0] + s * s * p1[0], y = (1 - s) * (1 - s) * p0[1] + 2 * (1 - s) * s * c[1] + s * s * p1[1]; g.ctx.lineTo(x, y); last = [x, y]; }
        g.ctx.stroke(); g.circ(p0[0], p0[1] - 3 * dpr, 5 * dpr, '#ffd54f'); return last;
      };
      let cap = [w * 0.5, h * 0.2];
      for (let i = 0; i < 3; i++) {
        const a = seg(t, i * per, (i + 1) * per);
        if (a <= 0) continue;
        if (a >= 1) { wire(i, 1); continue; }
        if (a < 0.15) { const p = a / 0.15; cap = [pads[i], h * 0.25 + (base - dh - 10 * dpr - h * 0.25) * p]; g.glow(cap[0], cap[1] + 14 * dpr, 12 * dpr, 'rgba(160,220,255,0.8)'); }
        else if (a < 0.3) { cap = [pads[i] + Math.sin(t * 400) * 1.5 * dpr, base - dh - 10 * dpr]; wire(i, 0); g.tag(tr('超声 120 kHz', 'ultrasonic 120 kHz'), w - 12 * dpr, 24 * dpr, '#b3e5fc', 'right'); }
        else if (a < 0.85) { const f = (a - 0.3) / 0.55; cap = wire(i, f); }
        else { wire(i, 1); cap = [leads[i], base - 12 * dpr - (a - 0.85) / 0.15 * h * 0.3]; }
      }
      g.poly([[cap[0] - 7 * dpr, cap[1] - h * 0.18], [cap[0] + 7 * dpr, cap[1] - h * 0.18], [cap[0] + 2 * dpr, cap[1] - 6 * dpr], [cap[0] - 2 * dpr, cap[1] - 6 * dpr]], '#eceff1');
    },
  };

  SC.flip_chip = {
    dur: 9,
    caps: [[0, '晶圆级在焊盘上做凸点下金属化 (UBM) 与焊料凸点（C4，IBM 1964）', 'Wafer-level UBM and solder bumps on the pads (C4, IBM 1964)'],
      [0.18, '芯片翻转，正面朝下对准基板焊盘', 'The die is flipped face-down and aligned to the substrate pads'],
      [0.5, '回流焊：焊料熔化，表面张力使芯片自对准', 'Reflow: solder melts; surface tension self-aligns the die'],
      [0.72, '底部填充胶 (underfill) 毛细流入并固化，分散热应力；面阵列 I/O、短互连、低电感', 'Underfill wicks in and cures to spread thermal stress; area-array I/O, short low-inductance paths']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const sy = h * 0.72, sx = w * 0.2, sw = w * 0.6; g.rect(sx, sy, sw, h * 0.08, '#2e7d32');
      const n = 7, dw = w * 0.36, dh = h * 0.07, cx = w / 2;
      for (let i = 0; i < n; i++) g.rect(cx - dw / 2 + (i + 0.5) * dw / n - 8 * dpr, sy - 3 * dpr, 16 * dpr, 3 * dpr, '#d4b45a');
      const flip = ease(seg(t, 0.18, 0.35)), down = ease(seg(t, 0.35, 0.5));
      const yTop = h * 0.2 + down * (sy - h * 0.2 - dh - 14 * dpr);
      const reflow = seg(t, 0.5, 0.65);
      g.ctx.save(); g.ctx.translate(cx, yTop + dh / 2); g.ctx.scale(1, Math.cos(flip * Math.PI));
      g.rect(-dw / 2, -dh / 2, dw, dh, '#7d8ba0', '#b0bec5');
      for (let i = 0; i < n; i++) { const bx = -dw / 2 + (i + 0.5) * dw / n; g.ell(bx, -dh / 2 - 7 * dpr, 7 * dpr * (1 + 0.25 * reflow), 7 * dpr * (1 - 0.25 * reflow), '#cfd8dc'); }
      g.ctx.restore();
      if (reflow > 0 && reflow < 1) g.tag(tr('回流 ~240 °C', 'reflow ~240 °C'), w - 12 * dpr, 24 * dpr, '#ffab91', 'right');
      const uf = seg(t, 0.72, 0.95);
      if (uf > 0) { g.ctx.globalAlpha = 0.6; g.rect(cx - dw / 2 - 6 * dpr, sy - 14 * dpr, (dw + 12 * dpr) * uf, 14 * dpr, '#5d4037'); g.ctx.globalAlpha = 1; g.tag(tr('底部填充', 'underfill'), cx - dw / 2, sy + h * 0.14, '#bcaaa4'); }
    },
  };

  SC.hybrid_bonding = {
    dur: 9,
    caps: [[0, '两片表面经 CMP 达到原子级平整：铜焊盘略微凹陷于 SiO₂ 中', 'Both surfaces are CMP-polished to atomic flatness; Cu pads are slightly recessed in SiO₂'],
      [0.15, '等离子活化 → 对准贴合：室温下 SiO₂–SiO₂ 先以氢键/范德华力预键合', 'Plasma activation → align and contact: SiO₂–SiO₂ pre-bonds by hydrogen / van der Waals bonds at room temperature'],
      [0.5, '退火 (~200–400 °C)：SiO₂ 界面脱水缩合成共价键；铜受热膨胀填满间隙并互扩散 → 铜-铜直接键合，无凸点', 'Anneal (~200–400 °C): oxide forms covalent Si–O–Si bonds; Cu expands, closes the gap and inter-diffuses → bumpless Cu–Cu bonds'],
      [0.8, '互连间距约 1–10 µm（前沿 <1 µm），密度比微凸点高约 100×（3D NAND、堆叠 CIS、SoIC/3D V-Cache）', 'Pitch 1–10 µm (R&D below 1 µm), ~100× the density of micro-bumps (3D NAND, stacked CIS, SoIC / 3D V-Cache)']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cx = w / 2, W2 = w * 0.38, th = h * 0.14, gap = (1 - ease(seg(t, 0.15, 0.45))) * h * 0.18;
      const yb = h * 0.55, yt = yb - gap;
      const anneal = seg(t, 0.5, 0.8), rec = 5 * dpr * (1 - anneal);
      if (anneal > 0 && anneal < 1) g.glow(cx, yb, w * 0.5, 'rgba(255,140,60,0.2)');
      g.rect(cx - W2, yb, 2 * W2, th, '#5f6f86'); g.rect(cx - W2, yb, 2 * W2, 10 * dpr, '#96cdeb');
      g.rect(cx - W2, yt - th, 2 * W2, th, '#5f6f86'); g.rect(cx - W2, yt - 10 * dpr, 2 * W2, 10 * dpr, '#96cdeb');
      for (let i = 0; i < 8; i++) {
        const px = cx - W2 + (i + 0.5) * 2 * W2 / 8 - 12 * dpr;
        g.rect(px, yb + rec, 24 * dpr, 10 * dpr - rec, '#d6804a'); g.rect(px, yt - 10 * dpr, 24 * dpr, 10 * dpr - rec, '#d6804a');
      }
      g.tag(tr('上晶圆/芯片（翻转）', 'top wafer / die (flipped)'), cx - W2, yt - th - 8 * dpr, '#cfd8dc');
      if (anneal > 0) g.tag(`${Math.round(25 + 325 * Math.min(1, anneal * 1.2))} °C`, w - 12 * dpr, 24 * dpr, '#ffab91', 'right');
    },
  };

  SC.molding = {
    dur: 9,
    caps: [[0, '完成键合的引线框架放入模具型腔', 'The bonded lead frame is loaded into the mold cavity'],
      [0.25, '传递模塑：环氧模塑料 (EMC) 加热到 ~175 °C 变为流体，被压入型腔包住芯片与引线', 'Transfer molding: epoxy molding compound melts at ~175 °C and is pushed into the cavity'],
      [0.65, '固化后开模、去溢料、电镀引脚、激光打标；保护芯片免受湿气、冲击与光', 'Cure, open, deflash, plate leads, laser-mark; protects against moisture, shock and light']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const cy = h * 0.6, x0 = w * 0.22, x1 = w * 0.78;
      g.rect(w * 0.08, cy, w * 0.84, 6 * dpr, '#c9a640');
      g.rect(w * 0.42, cy - h * 0.06, w * 0.16, h * 0.06, '#7d8ba0');
      for (const s of [-1, 1]) { g.ctx.strokeStyle = '#ffd54f'; g.ctx.lineWidth = 1.5 * dpr; g.ctx.beginPath(); g.ctx.moveTo(w * 0.5 + s * w * 0.06, cy - h * 0.06); g.ctx.quadraticCurveTo(w * 0.5 + s * w * 0.12, cy - h * 0.14, w * 0.5 + s * w * 0.2, cy); g.ctx.stroke(); }
      const close = ease(seg(t, 0, 0.2)) * (1 - ease(seg(t, 0.78, 0.9)));
      const top = cy - h * 0.18, gapT = (1 - close) * h * 0.25;
      g.rect(x0 - 40 * dpr, top - h * 0.18 - gapT, x1 - x0 + 80 * dpr, h * 0.18, '#546e7a', '#90a4ae');
      g.rect(x0 - 40 * dpr, cy + 6 * dpr + h * 0.08 + gapT, x1 - x0 + 80 * dpr, h * 0.18, '#546e7a', '#90a4ae');
      const fill = seg(t, 0.25, 0.65), done = t > 0.78;
      if (fill > 0) { g.ctx.globalAlpha = done ? 1 : 0.9; g.rect(x0, top, (x1 - x0) * fill, cy - top, '#212121'); g.rect(x0, cy + 6 * dpr, (x1 - x0) * fill, h * 0.08, '#212121'); g.ctx.globalAlpha = 1; }
      if (done) g.text('FAB 2026', w / 2, cy - h * 0.07, `rgba(230,230,230,${seg(t, 0.85, 0.95)})`, 'center', 1.2);
      if (fill > 0 && fill < 1) g.tag('EMC 175 °C', w - 12 * dpr, 24 * dpr, '#ffab91', 'right');
    },
  };

  SC.final_test = {
    dur: 8,
    caps: [[0, '分选机 (handler) 把封装好的芯片送入测试插座', 'The handler inserts the packaged chip into a test socket'],
      [0.25, 'ATE 测试：功能、时序、功耗、IDDQ，常在 −40 / 25 / 125 °C 多温度下进行', 'ATE runs functional, timing, power and IDDQ tests, often at −40 / 25 / 125 °C'],
      [0.7, '按结果分档 (binning)：合格品按速度分级，不良品剔除 → 包装出货（高可靠器件先老化 burn-in 再终测）', 'Binning: good parts graded by speed, rejects scrapped → pack and ship (high-reliability parts get burn-in before this final test)']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const sx = w * 0.3, sy = h * 0.62;
      g.rect(sx - w * 0.12, sy, w * 0.24, h * 0.08, '#37474f', '#78909c');
      const p = ease(seg(t, 0, 0.22)), out = ease(seg(t, 0.7, 0.9));
      const cx = sx + out * w * 0.45, cy = h * 0.2 + p * (sy - h * 0.2 - h * 0.05) - out * h * 0.1;
      g.rect(cx - w * 0.07, cy, w * 0.14, h * 0.05, '#212121'); for (let i = 0; i < 6; i++) { g.rect(cx - w * 0.065 + i * w * 0.025, cy + h * 0.05, 4 * dpr, 6 * dpr, '#cfd8dc'); }
      const scope = [w * 0.58, h * 0.12, w * 0.36, h * 0.3];
      g.rect(...scope, '#102027', '#4dd0e1');
      if (t > 0.25) {
        for (let r = 0; r < 4; r++) { g.ctx.strokeStyle = ['#69f0ae', '#ffeb3b', '#40c4ff', '#ff80ab'][r]; g.ctx.lineWidth = 1.5 * dpr; g.ctx.beginPath(); for (let i = 0; i <= 40; i++) { const x = scope[0] + i * scope[2] / 40, bit = hsh(i + r * 50 + Math.floor(t * 20)) > 0.5 ? 1 : 0, y = scope[1] + (r + 0.8) * scope[3] / 4.4 - bit * 10 * dpr; i ? g.ctx.lineTo(x, y) : g.ctx.moveTo(x, y); } g.ctx.stroke(); }
      }
      if (t > 0.65) { g.tag('PASS → BIN 1', w * 0.62, h * 0.55, '#69f0ae'); }
      g.tag('−40 / 25 / 125 °C', 12 * dpr, 24 * dpr, '#b3e5fc');
    },
  };

  /* ═════════════ Research frontier scenes ═════════════ */
  SC.stm_hdl = {
    dur: 14,
    caps: [[0, '超高真空中的 Si(100) 表面：先经 ~1100 °C 瞬间高温闪退火清洁，再用原子氢把每个硅悬挂键钝化成 Si–H（白点 = H 原子）', 'Si(100) in ultra-high vacuum: flash-cleaned at ~1100 °C, then every dangling bond is capped with atomic hydrogen (white dots = H)'],
      [0.1, 'STM 针尖在 ~4–7 V 偏压下逐个"拔掉"氢原子：只有图形处露出活性悬挂键（亮点）——原子级分辨率的光刻', 'An STM tip at ~4–7 V bias removes hydrogen atoms one by one: only the pattern exposes reactive dangling bonds (bright) — lithography with atomic resolution'],
      [0.47, '通入 PH₃：磷烷分子只吸附在去氢的位置上', 'Dose PH₃: phosphine adsorbs only on the depassivated sites'],
      [0.62, '~350 °C 并入退火：P 原子替换进入硅晶格成为施主，H 释放', '~350 °C incorporation anneal: P atoms substitute into the Si lattice as donors; H is released'],
      [0.76, '~250 °C 低温分子束外延覆盖硅层：施主位置被"冻结"，形成源、漏、栅与单个施主（单原子晶体管，Fuechsle 等，Nat. Nanotechnol. 2012）', '~250 °C low-temperature Si overgrowth freezes the donors in place: source, drain, gates and a single donor (single-atom transistor; Fuechsle et al., Nat. Nanotechnol. 2012)'],
      [0.9, '用同样方法排列 10 个量子点模拟拓扑 SSH 模型 (Kiczynski 等，Nature 2022)；速度极慢、需超高真空与低温 → 尚无量产路径', 'The same method arranged 10 quantum dots to simulate the topological SSH model (Kiczynski et al., Nature 2022); very slow, UHV- and cryo-bound → no volume path yet']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const NC = 26, NR = 11, x0 = w * 0.08, x1 = w * 0.92, y0 = h * 0.34, y1 = h * 0.86;
      const dx = (x1 - x0) / (NC - 1), dy = (y1 - y0) / (NR - 1), rr = Math.min(dx, dy);
      const pat = (i, j) => ((i >= 1 && i <= 8 && j >= 4 && j <= 6) || (i >= 17 && i <= 24 && j >= 4 && j <= 6) || (i === 12 && j === 5) || (i >= 10 && i <= 14 && (j === 1 || j === 9)));
      const sites = []; for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) if (pat(i, j)) sites.push([i, j]);
      const wr = seg(t, 0.1, 0.46), nDone = Math.floor(wr * sites.length);
      const done = new Set(sites.slice(0, nDone).map(([i, j]) => i + ',' + j));
      const ph3 = seg(t, 0.47, 0.6), inc = seg(t, 0.62, 0.74), cap = seg(t, 0.76, 0.9);
      // Si dimer rows
      for (let j = 0; j < NR; j++) g.rr(x0 - rr * 0.45, y0 + j * dy - rr * 0.28, x1 - x0 + rr * 0.9, rr * 0.56, rr * 0.28, 'rgba(110,125,150,0.45)');
      for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) {
        const x = x0 + i * dx, y = y0 + j * dy, key = i + ',' + j, open = done.has(key);
        g.circ(x, y, rr * 0.28, '#7d8ba0');
        if (!open) g.circ(x, y - rr * 0.08, rr * 0.16, '#eef3ff');
        else {
          if (ph3 <= 0) { g.glow(x, y, rr * 0.6, 'rgba(120,255,200,0.55)'); g.circ(x, y, rr * 0.12, '#b9f6ca'); }
          const seen = hsh(i * 31 + j * 7) < ph3 * 1.1;
          if (ph3 > 0 && seen) {
            if (inc < 1) { g.circ(x, y - rr * 0.1 * (1 - inc), rr * 0.2, '#ff9800'); for (let k = 0; k < 3; k++) if (inc < 0.6) g.circ(x + Math.cos(k * 2.1) * rr * 0.28, y - rr * 0.1 + Math.sin(k * 2.1) * rr * 0.28 - inc * rr, rr * 0.08, '#fff'); }
            else { g.glow(x, y, rr * 0.55, 'rgba(255,152,0,0.45)'); g.circ(x, y, rr * 0.2, '#ff9800', '#ffe0b2'); }
          } else if (ph3 > 0) { g.glow(x, y, rr * 0.5, 'rgba(120,255,200,0.4)'); }
        }
      }
      // floating PH3 molecules
      if (ph3 > 0 && ph3 < 1) for (let k = 0; k < 14; k++) { const x = x0 + hsh(k) * (x1 - x0), y = h * 0.12 + ((hsh(k + 50) + t * 4) % 1) * (y0 - h * 0.14); g.circ(x, y, rr * 0.16, '#ff9800'); for (let q = 0; q < 3; q++) g.circ(x + Math.cos(q * 2.1 + t * 9) * rr * 0.24, y + Math.sin(q * 2.1 + t * 9) * rr * 0.24, rr * 0.07, '#fff'); }
      if (inc > 0 && inc < 1) g.glow(w / 2, (y0 + y1) / 2, w * 0.6, 'rgba(255,140,60,0.16)');
      // encapsulation overlay
      if (cap > 0) { g.ctx.globalAlpha = 0.6 * cap; g.rect(x0 - rr, y0 - rr, x1 - x0 + 2 * rr, (y1 - y0 + 2 * rr) * ease(cap), '#5c6b80'); g.ctx.globalAlpha = 1; }
      // STM tip
      if (t >= 0.04 && t < 0.47) {
        const cur = sites[Math.min(sites.length - 1, nDone)] || sites[0];
        const tx = x0 + cur[0] * dx, ty = y0 + cur[1] * dy;
        g.poly([[tx, ty - rr * 0.6], [tx - rr * 1.2, ty - h * 0.22], [tx + rr * 1.2, ty - h * 0.22]], g.lin(tx - rr, 0, tx + rr, 0, [[0, '#9e9e9e'], [0.5, '#eeeeee'], [1, '#757575']]));
        g.line(tx, ty - rr * 0.6, tx, ty - rr * 0.25, 'rgba(255,235,59,0.9)', 2);
        g.tag(tr('STM 针尖 · 4–7 V', 'STM tip · 4–7 V'), tx + rr * 1.4, ty - h * 0.18, '#fff59d');
      }
      // labels
      if (t > 0.76) {
        g.tag(tr('源', 'source'), x0 + 3 * dx, y0 + 7.6 * dy, '#ffcc80'); g.tag(tr('漏', 'drain'), x0 + 19 * dx, y0 + 7.6 * dy, '#ffcc80');
        g.tag(tr('单个 P 施主', 'single P donor'), x0 + 12 * dx + rr, y0 + 5 * dy - rr * 1.2, '#ffcc80'); g.tag(tr('栅', 'gate'), x0 + 15 * dx, y0 + dy, '#ffcc80');
      }
      g.tag(tr('UHV · ~10⁻¹¹ mbar', 'UHV · ~10⁻¹¹ mbar'), w - 12 * dpr, 24 * dpr, '#cfd8dc', 'right');
      g.tag(tr('俯视：Si(100)-2×1:H', 'top view: Si(100)-2×1:H'), 12 * dpr, 24 * dpr, '#b3e5fc');
    },
  };

  SC.tpl_3d = {
    dur: 13,
    caps: [[0, '一滴光敏树脂置于玻璃基片上；树脂对激光波长本身透明', 'A drop of photoresin sits on a glass substrate; the resin is transparent at the laser wavelength'],
      [0.08, '飞秒激光 (~780 nm) 经高数值孔径物镜聚焦：只有焦点处光强足以发生双光子吸收 → 体素 (~100 nm) 内聚合', 'A femtosecond laser (~780 nm) focused by a high-NA objective: only at the focus is the intensity high enough for two-photon absorption → polymerization in a ~100 nm voxel'],
      [0.18, '焦点在三维空间逐点扫描，逐层"写"出木堆光子晶体——任意三维形状、无需掩模，但逐点写入很慢', 'The focus scans point by point in 3D, writing a woodpile photonic crystal layer by layer — any 3D shape without masks, but serial writing is slow'],
      [0.6, '提速：双色两步吸收 + 光片——红光光片照亮一整层、蓝光投影图形，一次写出整个平面 (~7×10⁶ 体素/秒，Hahn 等，Nature Photonics 2022)', 'Speed-up: two-color two-step absorption + light sheet — a red sheet lights a whole plane while a blue projected pattern writes it at once (~7×10⁶ voxels/s; Hahn et al., Nature Photonics 2022)'],
      [0.86, '显影洗掉未聚合树脂 → 三维微光学/超材料结构；量产瓶颈：速度、面积与材料', 'Develop away the unexposed resin → 3D micro-optics / metamaterials; bottlenecks for volume use: speed, area and materials']],
    draw(g, t) {
      const { w, h, dpr } = g; g.bg();
      const sy = h * 0.74, cx = w * 0.5, devel = seg(t, 0.86, 0.96);
      g.rect(w * 0.1, sy, w * 0.8, h * 0.06, 'rgba(160,200,215,0.55)', '#b2dfdb');
      g.tag(tr('玻璃基片', 'glass substrate'), w * 0.12, sy + h * 0.045, '#b2dfdb');
      // resin drop
      if (devel < 1) { g.ctx.globalAlpha = 0.35 * (1 - devel); g.ell(cx, sy, w * 0.34, h * 0.42, '#ffe082'); g.ctx.globalAlpha = 1; }
      // woodpile: 4 layers, 5 logs each; layers alternate along x (bars) and along view (dots)
      const L = 4, N = 6, bw = w * 0.36, lh = h * 0.05, wx = cx - bw / 2;
      const wp = seg(t, 0.18, 0.58) * L * N; let fx = null, fy = null;
      for (let l = 0; l < L; l++) for (let k = 0; k < N; k++) {
        const idx = l * N + k, fr = clamp(wp - idx); if (fr <= 0) continue;
        const y = sy - (l + 0.5) * lh;
        if (l % 2 === 0) { const x = wx + k * bw / (N - 1); g.circ(x, y, lh * 0.32 * fr, '#80cbc4'); if (fr < 1) { fx = x; fy = y; } }
        else { const y2 = y; g.rr(wx - lh * 0.3, y2 - lh * 0.25, (bw + lh * 0.6) * (k === N - 1 ? 1 : 1) * (idx + 1 > wp ? fr : 1) , lh * 0.5, lh * 0.25, k === 0 || idx + 1 <= wp ? '#4db6ac' : '#4db6ac'); if (fr < 1) { fx = wx + bw * fr; fy = y2; } }
      }
      // light-sheet dome (microlens) on the right half
      const ls = seg(t, 0.6, 0.84), dx0 = cx + w * 0.2, R = w * 0.09, nS = 10;
      for (let s = 0; s < nS; s++) { const f = clamp(ls * nS - s); if (f <= 0) continue; const yy = sy - (s + 0.5) * (R / nS), half = Math.sqrt(Math.max(0, R * R - ((s + 0.5) * R / nS) ** 2)); g.rect(dx0 - half, yy - R / nS / 2, 2 * half * f, R / nS, '#4dd0e1'); }
      if (ls > 0 && ls < 1) { const s = Math.floor(ls * nS), yy = sy - (s + 0.5) * (R / nS); g.rect(w * 0.1, yy - 2 * dpr, w * 0.8, 4 * dpr, 'rgba(255,90,90,0.7)'); g.glow(dx0, yy, R * 1.2, 'rgba(90,140,255,0.4)'); g.tag(tr('红光光片 + 蓝光图形', 'red light sheet + blue pattern'), w * 0.62, yy - 12 * dpr, '#90caf9'); }
      // focused fs laser cone (from below, through the substrate)
      if (fx != null && t < 0.6) {
        g.poly([[fx, fy], [fx - w * 0.07, h * 0.98], [fx + w * 0.07, h * 0.98]], 'rgba(255,82,82,0.28)');
        g.glow(fx, fy, 14 * dpr, 'rgba(255,240,200,0.95)');
        g.tag(tr('飞秒激光焦点 (双光子)', 'fs-laser focus (two-photon)'), fx + 16 * dpr, fy - 10 * dpr, '#ff8a80');
      }
      g.rr(cx - w * 0.08, h * 0.88, w * 0.16, h * 0.1, 6 * dpr, '#37474f', '#90a4ae');
      g.tag(tr('物镜 NA 1.4', 'objective NA 1.4'), cx + w * 0.09, h * 0.95, '#cfd8dc');
      g.tag(tr('木堆光子晶体', 'woodpile photonic crystal'), wx, sy - L * lh - 10 * dpr, '#80cbc4');
      if (ls > 0.3) g.tag(tr('微透镜', 'microlens'), dx0 - R, sy - R - 10 * dpr, '#80deea');
    },
  };

  root.FabScenes = { SC, G };
})(typeof window !== 'undefined' ? window : globalThis);
