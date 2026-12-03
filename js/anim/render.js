/*
 * FabPath — renderer + visual effects for the cross-section simulator (Claude).
 */
(function (root) {
  const { M, F, MAT_LIST, SEMI } = root.FabSim;

  const COLORS = {
    si: [96, 112, 138], sio2: [150, 205, 235], si3n4: [104, 184, 118], poly: [214, 136, 104],
    bpsg: [190, 172, 228], lowk: [226, 214, 160], hfo2: [40, 178, 160], al2o3: [210, 228, 232],
    al: [206, 211, 220], cu: [214, 128, 70], cuseed: [236, 160, 104], w: [92, 98, 112], tin: [204, 166, 62],
    tan: [146, 124, 78], ti: [160, 168, 178], ni: [168, 164, 140], co: [104, 124, 170], ru: [140, 146, 160],
    au: [238, 196, 72], sige: [138, 124, 182], gaas: [126, 90, 146], gan: [78, 130, 156],
    resist: [178, 70, 124], silicide: [70, 56, 96], ge: [120, 128, 120], polymer: [60, 120, 80],
    dirt: [120, 96, 60], sog: [186, 222, 214], carrier: [80, 86, 100], in: [190, 190, 200], algaas: [176, 132, 196], ingan: [120, 200, 120],
    tio2: [236, 240, 250], glass: [118, 160, 170], mos2: [74, 214, 196], graphene: [30, 30, 34], bi: [222, 120, 222],
    cnt: [70, 70, 78], linbo3: [255, 196, 120], sic: [70, 120, 96], ps: [120, 170, 255], pmma: [255, 150, 110], nilresin: [196, 222, 160], sam: [255, 235, 59],
  };
  const EXPOSED = [240, 168, 204];
  const NTYPE = [60, 110, 235], PTYPE = [235, 80, 60];

  let LANG = 'zh';
  const MAT_NAMES = {
    si: ['硅 Si', 'Silicon'], sio2: ['二氧化硅', 'SiO₂'], si3n4: ['氮化硅', 'Si₃N₄'], poly: ['多晶硅', 'Poly-Si'],
    bpsg: ['BPSG', 'BPSG'], lowk: ['低k介质', 'Low-k'], hfo2: ['高k HfO₂', 'High-k HfO₂'], al2o3: ['Al₂O₃', 'Al₂O₃'],
    al: ['铝', 'Al'], cu: ['铜', 'Cu'], cuseed: ['铜籽晶', 'Cu seed'], w: ['钨', 'W'], tin: ['TiN', 'TiN'],
    tan: ['TaN/Ta 阻挡层', 'TaN/Ta barrier'], ti: ['钛', 'Ti'], ni: ['镍', 'Ni'], co: ['钴', 'Co'], ru: ['钌', 'Ru'],
    au: ['金', 'Au'], sige: ['锗硅', 'SiGe'], gaas: ['砷化镓', 'GaAs'], gan: ['氮化镓', 'GaN'],
    resist: ['光刻胶', 'Photoresist'], silicide: ['金属硅化物', 'Silicide'], ge: ['锗', 'Ge'],
    polymer: ['钝化聚合物', 'Passivation polymer'], dirt: ['颗粒/有机沾污', 'Particles / organics'],
    sog: ['旋涂玻璃', 'Spin-on glass'], carrier: ['载片', 'Carrier wafer'], in: ['铟', 'Indium'], algaas: ['铝镓砷', 'AlGaAs'], ingan: ['铟镓氮量子阱', 'InGaN QW'],
    tio2: ['二氧化钛', 'TiO₂'], glass: ['熔石英/玻璃衬底', 'Fused silica / glass'], mos2: ['单层 MoS₂', 'Monolayer MoS₂'], graphene: ['石墨烯', 'Graphene'],
    bi: ['铋 (半金属)', 'Bismuth (semimetal)'], cnt: ['碳纳米管', 'Carbon nanotubes'], linbo3: ['铌酸锂', 'LiNbO₃'], sic: ['碳化硅', 'SiC'],
    ps: ['PS 嵌段', 'PS block'], pmma: ['PMMA 嵌段', 'PMMA block'], nilresin: ['UV 压印树脂', 'UV imprint resin'], sam: ['自组装分子抑制层', 'SAM inhibitor'],
  };
  const tr = (zh, en) => (LANG === 'en' ? en : zh);

  function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  const SUB = 4; // sub-pixels per cell in the cached image
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.off = document.createElement('canvas'); this.offCtx = this.off.getContext('2d');
      this.ver = -1; this.simRef = null;
    }
    resize(W, H) {
      const c = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(200, c.clientWidth || 640), ch = Math.max(120, c.clientHeight || Math.round(cw * 0.6));
      if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
      this.w = c.width; this.h = c.height; this.dpr = dpr;
      if (W) {
        this.cs = Math.min(this.w / W, this.h / H);
        this.ox = (this.w - this.cs * W) / 2; this.oy = (this.h - this.cs * H) / 2;
      }
    }
    /* camera: zoom onto the rows that contain structure (keeps >= minCols columns visible) */
    camera(S, instant) {
      const W = S.W, H = S.H;
      let top = S.top(), deep = top;
      for (let y = H - 1; y > top; y--) {
        let hit = false;
        for (let x = 0; x < W; x += 1) { const k = y * W + x, m = S.mat[k]; if ((m && m !== M.si && m !== M.carrier) || S.dop[k] || (S.flag[k] & ~F.HMDS)) { hit = true; break; } }
        if (hit) { deep = y; break; }
      }
      const y0i = Math.max(0, top - 20), y1i = Math.min(H, Math.max(deep, top + 14) + 10);
      const need = y1i - y0i, minCols = 118;
      let cs = Math.min(this.w / minCols, this.h / need); cs = Math.max(cs, Math.min(this.w / W, this.h / H));
      const cols = Math.min(W, this.w / cs), rows = this.h / cs;
      let vy = H - rows < 0 ? (H - rows) / 2 : Math.min(Math.max(0, y0i - (rows - need) * 0.4), H - rows);
      const tgt = { cs, vx: (W - cols) / 2, vy };
      const c = this.cam && !instant ? this.cam : tgt, a = instant || !this.cam ? 1 : 0.08;
      this.cam = { cs: c.cs + (tgt.cs - c.cs) * a, vx: c.vx + (tgt.vx - c.vx) * a, vy: c.vy + (tgt.vy - c.vy) * a };
      this.cs = this.cam.cs; this.ox = this.w / 2 - (this.cam.vx + (W - 2 * this.cam.vx) / 2) * this.cs;
      this.oy = -this.cam.vy * this.cs;
    }
    buildImage(S) {
      const W = S.W, H = S.H, iw = W * SUB, ih = H * SUB;
      if (this.off.width !== iw || this.off.height !== ih) { this.off.width = iw; this.off.height = ih; this.img = this.offCtx.createImageData(iw, ih); }
      const d = this.img.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = y * W + x, m = S.mat[k], fl = S.flag[k];
        let r, g, b, a = 255;
        if (!m) { a = 0; r = g = b = 0; }
        else {
          const name = MAT_LIST[m];
          let c = (m === M.resist && (fl & F.EXP)) ? EXPOSED : (COLORS[name] || [255, 0, 255]);
          r = c[0]; g = c[1]; b = c[2];
          if (SEMI.has(m) && S.dop[k]) {
            const v = S.dop[k], f = Math.min(0.75, Math.abs(v) * 0.75), t = v > 0 ? NTYPE : PTYPE;
            r += (t[0] - r) * f; g += (t[1] - g) * f; b += (t[2] - b) * f;
          }
        }
        const up = S.get(x, y - 1), dn = y + 1 < H ? S.mat[k + W] : m, lf = x > 0 ? S.mat[k - 1] : m, rt = x + 1 < W ? S.mat[k + 1] : m;
        for (let py = 0; py < SUB; py++) for (let px = 0; px < SUB; px++) {
          const o = ((y * SUB + py) * iw + x * SUB + px) * 4;
          if (!a) { d[o + 3] = 0; continue; }
          let n = (hash(x * SUB + px, y * SUB + py) - 0.5) * 14;
          if (m === M.si || m === M.carrier) { if (((x * SUB + px) + (y * SUB + py)) % 8 === 0) n -= 6; }
          if (m === M.al || m === M.cu || m === M.w || m === M.au || m === M.cuseed) n += (py === 0 ? 10 : 0) + (hash(x, y) - 0.5) * 8;
          let rr = r + n, gg = g + n, bb = b + n;
          // outlines between different materials
          if ((py === 0 && up !== m) || (px === 0 && lf !== m && lf) || (px === SUB - 1 && rt !== m && rt) || (py === SUB - 1 && dn !== m && dn)) {
            if (py === 0 && up === 0) { rr += 30; gg += 30; bb += 30; } else { rr *= 0.62; gg *= 0.62; bb *= 0.62; }
          }
          if ((fl & F.DMG) && hash(x * 7 + px, y * 11 + py) > 0.86) { rr *= 0.55; gg *= 0.55; bb *= 0.55; }
          if ((fl & F.METALION) && py === 0 && hash(x, y + px) > 0.6) { rr = 230; gg = 60; bb = 60; }
          if ((fl & F.HMDS) && py === 0) { rr = 250; gg = 230; bb = 120; }
          if ((fl & F.PASS) && (px === 0 || px === SUB - 1 || py === 0 || py === SUB - 1)) { rr = 70; gg = 170; bb = 90; }
          if ((fl & F.H) && (px + py) % 2 === 0) { rr = 250; gg = 250; bb = 250; }
          d[o] = rr; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255;
        }
      }
      this.offCtx.putImageData(this.img, 0, 0);
    }
    draw(S, fx, info, instant) {
      this.resize(S.W, S.H);
      if (this.zoom !== false) this.camera(S, instant || S !== this.simRef);
      const ctx = this.ctx;
      if (S.ver !== this.ver || S !== this.simRef) { this.buildImage(S); this.ver = S.ver; this.simRef = S; }
      // background (process chamber)
      const g = ctx.createLinearGradient(0, 0, 0, this.h);
      g.addColorStop(0, '#0b1020'); g.addColorStop(1, '#141c2e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
      const r = this.ctxInfo(S, info);
      if (fx && fx.under) fx.under(r);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.off, this.ox, this.oy, this.cs * S.W, this.cs * S.H);
      if (fx && fx.over) fx.over(r);
      return r;
    }
    ctxInfo(S, info) {
      const self = this;
      return Object.assign({
        ctx: this.ctx, cs: this.cs, ox: this.ox, oy: this.oy, w: this.w, h: this.h, S, W: S.W, H: S.H, dpr: this.dpr,
        gx: (x) => self.ox + x * self.cs, gy: (y) => self.oy + y * self.cs,
        fs: Math.max(11 * this.dpr, Math.min(16 * this.dpr, this.w / 55)), top0: Math.max(0, this.oy),
      }, info || {});
    }
  }

  /* ───────────────────────── effects ───────────────────────── */
  const rnd = (i, s = 1) => hash(i * 13 + 7, s * 31 + 3);
  const FX = {
    /* falling/drifting particles toward the surface */
    gas(r, t, color, n = 70, opt = {}) {
      const { ctx } = r, top = Math.max(r.top0, r.gy(opt.y0 || 2)), bot = r.gy(opt.y1 || r.S.top() - 1);
      ctx.fillStyle = color;
      for (let i = 0; i < n; i++) {
        const sp = 0.25 + rnd(i) * 0.5, x = r.gx(rnd(i, 2) * r.W + Math.sin(t * 2 + i) * 2);
        const y = top + (((rnd(i, 3) + t * sp) % 1) * (bot - top));
        ctx.globalAlpha = 0.75;
        ctx.beginPath(); ctx.arc(x, y, (opt.size || 1.6) * r.dpr, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    /* plasma glow + vertical ion streaks */
    plasma(r, t, color = '#b388ff', ions = true, opt = {}) {
      const { ctx } = r, y1 = r.gy(opt.glowTo || Math.max(6, r.S.top() - 8)), t0 = r.top0;
      const g = ctx.createLinearGradient(0, t0, 0, y1);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 9); ctx.fillStyle = g; ctx.fillRect(0, t0, r.w, y1 - t0);
      ctx.globalAlpha = 1;
      if (ions) FX.ions(r, t, opt.ionColor || '#e8d8ff', opt.n || 40, opt.spread || 0);
    },
    ions(r, t, color = '#fff', n = 40, spread = 0) {
      const { ctx } = r, bot = r.gy(r.S.top());
      ctx.strokeStyle = color; ctx.lineWidth = 1.4 * r.dpr; ctx.globalAlpha = 0.85;
      for (let i = 0; i < n; i++) {
        const x = r.gx(rnd(i, 5) * r.W), sp = 0.8 + rnd(i, 6), y = r.top0 + ((rnd(i, 7) + t * sp) % 1) * (bot - r.top0);
        const dx = spread * (rnd(i, 8) - 0.5) * r.cs * 3;
        ctx.beginPath(); ctx.moveTo(x - dx, y - 8 * r.dpr); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    /* heat: furnace glow */
    heat(r, t, label, strength = 1) {
      const { ctx } = r;
      const g = ctx.createLinearGradient(0, 0, 0, r.h);
      g.addColorStop(0, `rgba(255,120,40,${0.18 * strength})`); g.addColorStop(1, `rgba(255,60,20,${0.30 * strength})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, r.w, r.h);
      // coils
      ctx.strokeStyle = `rgba(255,${140 + 60 * Math.sin(t * 4)},60,0.9)`; ctx.lineWidth = 3 * r.dpr;
      for (let i = 0; i < 18; i++) {
        const x = r.ox + (i + 0.5) * r.cs * r.W / 18;
        ctx.beginPath(); ctx.arc(x, r.top0 + 4 * r.dpr, 4 * r.dpr, 0, Math.PI); ctx.stroke();
      }
      if (label) FX.tag(r, label, r.w - 10 * r.dpr, r.top0 + 22 * r.dpr, '#ffb070', 'right');
    },
    /* liquid bath */
    liquid(r, t, color = 'rgba(120,200,255,0.25)', label) {
      const { ctx } = r, s = r.S.surfaces();
      ctx.fillStyle = color; ctx.beginPath();
      const ly = Math.max(r.top0 + 34 * r.dpr, r.gy(Math.max(3, r.S.top() - 14))) + Math.sin(t * 2) * 2 * r.dpr;
      ctx.moveTo(r.ox, ly);
      for (let x = 0; x <= r.W; x += 4) ctx.lineTo(r.gx(x), ly + Math.sin(t * 3 + x * 0.12) * 2 * r.dpr);
      for (let x = r.W - 1; x >= 0; x--) ctx.lineTo(r.gx(x + 1), r.gy(s[x])), ctx.lineTo(r.gx(x), r.gy(s[x]));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 25; i++) {
        const x = r.gx(rnd(i, 9) * r.W), y = ly + ((1 - ((rnd(i, 4) + t * 0.3) % 1)) * (r.gy(r.S.top()) - ly));
        ctx.beginPath(); ctx.arc(x, y, 1.6 * r.dpr, 0, 7); ctx.fill();
      }
      if (label) FX.tag(r, label, r.w - 10 * r.dpr, ly - 8 * r.dpr, '#bfe7ff', 'right');
    },
    /* lithography exposure: mask plate + (optional) lens + light rays */
    light(r, t, mask, color, opt = {}) {
      const { ctx } = r, fn = root.FabSim.maskFn(mask);
      const top = r.gy(r.S.top()), proj = !!opt.lens;
      const my = proj ? r.top0 + 12 * r.dpr : Math.max(r.top0 + 12 * r.dpr, top - 10 * r.dpr);
      const ly = my + (top - my) * 0.3, by = my + (top - my) * 0.62;
      const X0 = r.gx(0), X1 = r.gx(r.W), PW = X1 - X0;
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 10);
      ctx.fillStyle = color;
      const startY = proj ? ly + 6 * r.dpr : my + 3 * r.dpr;
      for (let x = 0; x < r.W; x++) if (fn(x)) ctx.fillRect(r.gx(x), startY, r.cs + 0.5, top - startY);
      if (proj) { ctx.globalAlpha = 0.22; ctx.fillRect(0, r.top0, r.w, ly - r.top0); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(200,230,255,0.25)'; ctx.fillRect(0, my - 3 * r.dpr, r.w, 6 * r.dpr);
      ctx.fillStyle = '#2b2f36';
      for (let x = 0; x < r.W; x++) if (!fn(x)) ctx.fillRect(r.gx(x), my - 3 * r.dpr, r.cs + 0.5, 6 * r.dpr);
      if (proj) {
        ctx.strokeStyle = 'rgba(190,230,255,0.9)'; ctx.fillStyle = 'rgba(160,210,255,0.25)'; ctx.lineWidth = 2 * r.dpr;
        if (opt.mirror) { ctx.beginPath(); ctx.ellipse(r.w / 2, ly + 10 * r.dpr, r.w * 0.47, 10 * r.dpr, 0, Math.PI, 0); ctx.stroke(); }
        else { ctx.beginPath(); ctx.ellipse(r.w / 2, ly, r.w * 0.47, 6 * r.dpr, 0, 0, 7); ctx.fill(); ctx.stroke(); }
        if (opt.water) { ctx.fillStyle = 'rgba(80,160,255,0.3)'; ctx.fillRect(0, top - 12 * r.dpr, r.w, 12 * r.dpr); FX.tag(r, 'H₂O', 10 * r.dpr, top - 16 * r.dpr, '#90caf9'); }
      }
      if (opt.blur != null) {
        const amp = Math.min(16 * r.dpr, (top - by) * 0.5);
        ctx.strokeStyle = '#fff59d'; ctx.lineWidth = 1.5 * r.dpr; ctx.beginPath();
        for (let x = 0; x < r.W; x++) {
          let s2 = 0, c = 0; const R = Math.max(1, opt.blur);
          for (let k = -R * 2; k <= R * 2; k++) { const w = Math.exp(-(k * k) / (2 * R * R)); s2 += (fn(x + k) ? 1 : 0) * w; c += w; }
          const yv = by + amp - (s2 / c) * amp * 2;
          x ? ctx.lineTo(r.gx(x + 0.5), yv) : ctx.moveTo(r.gx(0.5), yv);
        }
        ctx.stroke();
        FX.tag(r, root.FabRender.tr('空间像光强', 'aerial image'), 10 * r.dpr, by - amp - 4 * r.dpr, '#fff59d');
      }
      if (opt.label) FX.tag(r, opt.label, r.w - 10 * r.dpr, my - 8 * r.dpr > r.top0 + r.fs ? my - 8 * r.dpr : my + 22 * r.dpr, color, 'right');
      void X0; void PW;
    },
    /* CMP pad at grid row y */
    pad(r, t, y) {
      const { ctx } = r, py = r.gy(y);
      ctx.fillStyle = '#3a3f52'; ctx.fillRect(r.ox, py - 14 * r.dpr, r.cs * r.W, 14 * r.dpr);
      ctx.fillStyle = '#596079';
      for (let i = 0; i < 30; i++) { const x = r.ox + (((i / 30) + t * 0.6) % 1) * r.cs * r.W; ctx.fillRect(x, py - 14 * r.dpr, 3 * r.dpr, 14 * r.dpr); }
      ctx.fillStyle = 'rgba(240,240,255,0.35)';
      for (let i = 0; i < 40; i++) { const x = r.ox + (((rnd(i, 3)) + t * 0.9) % 1) * r.cs * r.W; ctx.beginPath(); ctx.arc(x, py + 2 * r.dpr, 1.3 * r.dpr, 0, 7); ctx.fill(); }
      FX.arrow(r, r.ox + r.cs * r.W * 0.5, py - 22 * r.dpr, '→ ↻', '#c9d1ff');
    },
    arrow(r, x, y, text, color) { const { ctx } = r; ctx.fillStyle = color; ctx.font = `${r.fs}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(text, x, y); },
    tag(r, text, x, y, color = '#fff', align = 'left') {
      const { ctx } = r; ctx.font = `600 ${r.fs}px "Segoe UI", "Microsoft YaHei", sans-serif`; ctx.textAlign = align;
      const w = ctx.measureText(text).width, pad = 5 * r.dpr, bx = align === 'right' ? x - w - pad : align === 'center' ? x - w / 2 - pad : x - pad;
      ctx.fillStyle = 'rgba(8,12,22,0.7)'; ctx.fillRect(bx, y - r.fs, w + pad * 2, r.fs * 1.35);
      ctx.fillStyle = color; ctx.fillText(text, x, y);
    },
    /* scanning beam (laser / e-beam) at fraction p across the wafer */
    beam(r, p, color, width = 3, label) {
      const { ctx } = r, x = r.gx(p * r.W), y1 = r.gy(r.S.surfaceY(Math.min(r.W - 1, Math.max(0, Math.floor(p * r.W)))));
      const g = ctx.createLinearGradient(x - width * r.dpr * 2, 0, x + width * r.dpr * 2, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - width * r.dpr * 2, r.top0, width * r.dpr * 4, y1 - r.top0);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y1, 4 * r.dpr, 0, 7); ctx.fill();
      if (label) FX.tag(r, label, x + 8 * r.dpr, r.top0 + 20 * r.dpr, color);
    },
    /* spinning chuck indicator */
    spin(r, t, rpm) {
      const { ctx } = r, cx = r.w / 2, cy = r.top0 + 16 * r.dpr;
      ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2 * r.dpr;
      ctx.beginPath(); ctx.ellipse(cx, cy, 30 * r.dpr, 7 * r.dpr, 0, t * 8, t * 8 + 4.5); ctx.stroke();
      if (rpm) FX.tag(r, rpm, cx + 40 * r.dpr, cy + 5 * r.dpr, '#ffd54f');
    },
    /* nozzle dispensing */
    nozzle(r, x, color, flowTo) {
      const { ctx } = r, px = r.gx(x);
      ctx.fillStyle = '#9aa4b8'; ctx.fillRect(px - 5 * r.dpr, r.top0, 10 * r.dpr, 22 * r.dpr);
      if (flowTo) { ctx.fillStyle = color; ctx.fillRect(px - 2 * r.dpr, r.top0 + 22 * r.dpr, 4 * r.dpr, r.gy(flowTo) - r.top0 - 22 * r.dpr); }
    },
    vignetteTitle(r, text) { FX.tag(r, text, 10 * r.dpr, r.h - 10 * r.dpr, '#9fb3d1'); },
  };

  function drawLegend(container, S) {
    if (!container) return;
    const used = new Set();
    if (S) for (let i = 0; i < S.mat.length; i++) used.add(S.mat[i]);
    const items = MAT_LIST.slice(1).filter((n) => !S || used.has(M[n]));
    container.innerHTML = '';
    const mk = (rgb, label) => {
      const el = document.createElement('span'); el.className = 'fab-legend-item';
      el.style.cssText = 'display:inline-flex;align-items:center;gap:4px;margin:2px 8px 2px 0;font-size:12px;';
      const sw = document.createElement('i'); sw.style.cssText = `display:inline-block;width:12px;height:12px;border-radius:2px;background:rgb(${rgb.join(',')})`;
      el.appendChild(sw); el.appendChild(document.createTextNode(label)); container.appendChild(el);
    };
    for (const n of items) mk(COLORS[n], tr(...MAT_NAMES[n]));
    let n = !S, p = !S, ex = !S;
    if (S) for (let i = 0; i < S.mat.length; i++) {
      const m = S.mat[i]; if (!m) continue;
      if (SEMI.has(m)) { if (S.dop[i] > 0.05) n = true; else if (S.dop[i] < -0.05) p = true; }
      if (m === M.resist && (S.flag[i] & 1)) ex = true;
    }
    if (n) mk(NTYPE, tr('N 型掺杂', 'n-type doping'));
    if (p) mk(PTYPE, tr('P 型掺杂', 'p-type doping'));
    if (ex) mk(EXPOSED, tr('已曝光光刻胶', 'Exposed resist'));
  }

  root.FabRender = { Renderer, FX, COLORS, MAT_NAMES, drawLegend, setLang: (l) => { LANG = l; }, tr: (zh, en) => tr(zh, en), getLang: () => LANG };
})(typeof window !== 'undefined' ? window : globalThis);
