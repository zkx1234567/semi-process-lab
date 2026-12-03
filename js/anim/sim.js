/*
 * FabPath — cross-section simulator (Claude).
 * A coarse cellular model of a wafer cross-section. Every process is expressed as
 * repeated cell operations (deposit, etch, oxidise, implant, diffuse, polish ...),
 * so the same operations drive both the single-process demos and the whole-chain view.
 * Grid y = 0 is the top (gas side); the substrate fills the bottom.
 */
(function (root) {
  const MAT_LIST = ['empty', 'si', 'sio2', 'si3n4', 'poly', 'bpsg', 'lowk', 'hfo2', 'al2o3',
    'al', 'cu', 'cuseed', 'w', 'tin', 'tan', 'ti', 'ni', 'co', 'ru', 'au', 'sige', 'gaas', 'gan',
    'resist', 'silicide', 'ge', 'polymer', 'dirt', 'sog', 'carrier', 'in', 'algaas', 'ingan',
    // research-frontier materials
    'tio2', 'glass', 'mos2', 'graphene', 'bi', 'cnt', 'linbo3', 'sic', 'ps', 'pmma', 'nilresin', 'sam'];
  const M = {}; MAT_LIST.forEach((n, i) => { M[n] = i; });

  // flags
  const F = { EXP: 1, DMG: 2, PASS: 4, H: 8, BAKED: 16, HMDS: 32, METALION: 64, PART: 128 };

  const SEMI = new Set([M.si, M.poly, M.sige, M.ge, M.gaas, M.gan, M.algaas, M.ingan, M.mos2, M.graphene, M.cnt, M.sic]);
  const OXIDISABLE = new Set([M.si, M.poly, M.sige]);
  const METALS = new Set([M.al, M.cu, M.cuseed, M.w, M.tin, M.tan, M.ti, M.ni, M.co, M.ru, M.au, M.in, M.bi]);
  const DIELECTRIC = new Set([M.sio2, M.si3n4, M.bpsg, M.lowk, M.hfo2, M.al2o3, M.sog, M.tio2, M.glass, M.linbo3]);

  /* mulberry32 with explicit, copyable state (clones replay the same random stream) */
  function makeRng(S) {
    return function () {
      let a = S._rs = (S._rs + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  class Sim {
    constructor(W = 200, H = 120, surf = 74, seed = 7) {
      this.W = W; this.H = H;
      this.mat = new Uint8Array(W * H);
      this.dop = new Float32Array(W * H);
      this.flag = new Uint8Array(W * H);
      this._rs = seed | 0; this.rng = makeRng(this);
      this.ver = 0;              // bumps on every change (render cache key)
      this.meta = {};            // free-form info (e.g. last mask)
      for (let y = surf; y < H; y++) for (let x = 0; x < W; x++) this.mat[y * W + x] = M.si;
    }
    clone() {
      const s = Object.create(Sim.prototype);
      s.W = this.W; s.H = this.H;
      s.mat = this.mat.slice(); s.dop = this.dop.slice(); s.flag = this.flag.slice();
      s._rs = this._rs; s.rng = makeRng(s);
      s.ver = this.ver + 1; s.meta = JSON.parse(JSON.stringify(this.meta));
      return s;
    }
    copyFrom(o) { this.mat.set(o.mat); this.dop.set(o.dop); this.flag.set(o.flag); this.meta = JSON.parse(JSON.stringify(o.meta)); this._rs = o._rs; this.ver++; }
    touch() { this.ver++; }
    idx(x, y) { return y * this.W + x; }
    get(x, y) {
      if (y < 0) return 0;
      if (y >= this.H) return M.si;
      if (x < 0) x = 0; else if (x >= this.W) x = this.W - 1;
      return this.mat[y * this.W + x];
    }
    set(x, y, m) { if (x >= 0 && x < this.W && y >= 0 && y < this.H) { this.mat[y * this.W + x] = m; } }
    surfaceY(x) { for (let y = 0; y < this.H; y++) if (this.mat[y * this.W + x]) return y; return this.H; }
    surfaces() { const s = new Int16Array(this.W); for (let x = 0; x < this.W; x++) s[x] = this.surfaceY(x); return s; }
    top() { let m = this.H; for (let x = 0; x < this.W; x++) m = Math.min(m, this.surfaceY(x)); return m; }
    has(m) { for (let i = 0; i < this.mat.length; i++) if (this.mat[i] === m) return true; return false; }
    count(m) { let c = 0; for (let i = 0; i < this.mat.length; i++) if (this.mat[i] === m) c++; return c; }
    gauss() { let u = 0, v = 0; while (!u) u = this.rng(); v = this.rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

    /* insert `m` into column x at row y, pushing everything above it up by one */
    insertUp(x, y, m) {
      const W = this.W;
      for (let yy = 0; yy < y; yy++) {
        const a = yy * W + x, b = (yy + 1) * W + x;
        this.mat[a] = this.mat[b]; this.dop[a] = this.dop[b]; this.flag[a] = this.flag[b];
      }
      const i = y * W + x; this.mat[i] = m; this.dop[i] = 0; this.flag[i] = 0;
    }
    /* keep at least `room` empty rows above the structure: shift all down, dropping substrate rows */
    ensureHeadroom(room = 22) {
      const t = this.top();
      if (t >= room) return 0;
      const d = room - t, W = this.W, H = this.H;
      for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) {
        const a = y * W + x, src = y - d;
        if (src >= 0) { const b = src * W + x; this.mat[a] = this.mat[b]; this.dop[a] = this.dop[b]; this.flag[a] = this.flag[b]; }
        else { this.mat[a] = 0; this.dop[a] = 0; this.flag[a] = 0; }
      }
      this.touch(); return d;
    }
    /* mirror vertically (wafer flip) */
    flipY() {
      const W = this.W, H = this.H;
      for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) {
        const a = y * W + x, b = (H - 1 - y) * W + x;
        [this.mat[a], this.mat[b]] = [this.mat[b], this.mat[a]];
        [this.dop[a], this.dop[b]] = [this.dop[b], this.dop[a]];
        [this.flag[a], this.flag[b]] = [this.flag[b], this.flag[a]];
      }
      this.touch();
    }
  }

  /* ───────────────────────── masks ───────────────────────── */
  // a mask function returns true where the mask is TRANSPARENT (light passes / opening)
  const MASKS = {
    wide:   (x) => x >= 70 && x < 130,
    lines:  (x) => Math.floor(x / 10) % 2 === 1 && x >= 10 && x < 190,
    holes:  (x) => (x % 50) >= 21 && (x % 50) < 29,
    trench: (x) => (x % 66) >= 25 && (x % 66) < 41,
    // device-level masks used by modules
    active: (x) => !((x >= 30 && x < 80) || (x >= 120 && x < 170)),   // open = field
    gate:   (x) => !((x >= 50 && x < 60) || (x >= 140 && x < 150)),   // open = everything except gates
    contact:(x) => (x >= 38 && x < 44) || (x >= 66 && x < 72) || (x >= 128 && x < 134) || (x >= 156 && x < 162),
    fins:   (x) => !((x % 25) >= 10 && (x % 25) < 15 && x > 20 && x < 180),
  };
  function maskFn(m) { return typeof m === 'function' ? m : (Object.prototype.hasOwnProperty.call(MASKS, m) ? MASKS[m] : MASKS.lines); }

  /* ───────────────────────── geometry helpers ───────────────────────── */
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function solidNeighbors(S, x, y) {
    let below = S.get(x, y + 1), above = S.get(x, y - 1), l = S.get(x - 1, y), r = S.get(x + 1, y);
    return { below, above, l, r, any: below || above || l || r };
  }
  function exposed(S, x, y) { // solid cell touching empty
    return S.get(x, y - 1) === 0 || S.get(x - 1, y) === 0 || S.get(x + 1, y) === 0 || S.get(x, y + 1) === 0;
  }
  const RAY_A = [-60, -40, -20, 0, 20, 40, 60].map(a => a * Math.PI / 180);
  function visibility(S, x, y) {
    let ok = 0;
    for (const a of RAY_A) {
      const dx = Math.sin(a), dy = -Math.cos(a);
      let px = x + 0.5, py = y + 0.5, hit = false;
      for (let k = 0; k < 200; k++) {
        px += dx; py += dy;
        if (py < 0) break;
        if (px < 0 || px >= S.W) { break; }
        if (S.mat[(py | 0) * S.W + (px | 0)]) { hit = true; break; }
      }
      if (!hit) ok++;
    }
    return ok / RAY_A.length;
  }

  /* ───────────────────────── operations (one iteration each) ───────────────────────── */
  const Ops = {};

  /* generic deposition.
     o.conf  0..1 sidewall coverage, o.vis use line-of-sight shading, o.dir pure line-of-sight from top,
     o.on    Set of materials it nucleates on (selective growth), o.rate probability scale,
     o.dop   in-situ doping value */
  Ops.deposit = function (S, m, o = {}) {
    const W = S.W, H = S.H, cand = [];
    if (!S._dep || S._dep.length !== W * H) S._dep = new Float32Array(W * H);
    const rate = o.rate == null ? 1 : o.rate;
    if (o.dir) {
      for (let x = 0; x < W; x++) {
        const s = S.surfaceY(x);
        if (s > 0 && s <= H && S.rng() < rate) cand.push(x, s - 1);
      }
    } else {
      for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
        if (S.mat[y * W + x]) continue;
        const n = solidNeighbors(S, x, y);
        if (!n.any) continue;
        if (o.on) { if (!(o.on.has(n.below) || o.on.has(n.l) || o.on.has(n.r) || o.on.has(n.above))) continue; }
        let p;
        const v = o.vis ? visibility(S, x, y) : 1;
        if (n.below) p = o.vis ? 0.2 + 0.8 * v : 1;
        else if (n.l || n.r) p = (o.conf == null ? 1 : o.conf) * (o.vis ? Math.min(1, v * 1.6) : 1);
        else p = (o.conf == null ? 1 : o.conf) * 0.6 * (o.vis ? v : 1);
        if (o.bottomUp) { // HDP-like: favour cells with solid below, suppress sidewalls
          p = n.below ? 1 : 0.12;
        }
        const k = y * W + x;
        S._dep[k] += p * rate;
        if (S._dep[k] >= 0.999) { S._dep[k] = 0; cand.push(x, y); }
      }
    }
    for (let i = 0; i < cand.length; i += 2) {
      const k = cand[i + 1] * W + cand[i];
      S.mat[k] = m; S.dop[k] = o.dop || 0; S.flag[k] = 0;
    }
    S.touch(); return cand.length / 2;
  };

  /* liquid / spin-on fill: absolute profile (frac 0..1 of final), planarising */
  Ops.spinProfile = function (S, base, m, thick, frac, spread) {
    S.copyFrom(base);
    const W = S.W, s = base.surfaces(), sm = new Float32Array(W), R = 18;
    for (let x = 0; x < W; x++) {
      let a = 0, c = 0;
      for (let k = -R; k <= R; k++) { const xx = Math.min(W - 1, Math.max(0, x + k)); a += s[xx]; c++; }
      sm[x] = a / c;
    }
    const cx = W / 2, reach = spread == null ? W : spread * W * 0.6;
    for (let x = 0; x < W; x++) {
      if (Math.abs(x - cx) > reach) continue;
      const level = Math.min(s[x] - 1, sm[x] - thick * frac) | 0;
      for (let y = Math.max(0, level); y < s[x]; y++) { const k = y * W + x; if (!S.mat[k]) { S.mat[k] = m; S.flag[k] = 0; } }
    }
    S.touch();
  };

  /* isotropic etch of `targets` (Set). o.rate */
  Ops.etchIso = function (S, targets, o = {}) {
    const W = S.W, H = S.H, cand = [], rate = o.rate == null ? 1 : o.rate;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const m = S.mat[y * W + x];
      if (!m || !targets.has(m)) continue;
      if (o.skipFlag && (S.flag[y * W + x] & o.skipFlag)) continue;
      if (exposed(S, x, y) && S.rng() < rate) cand.push(y * W + x);
    }
    for (const k of cand) { S.mat[k] = 0; S.dop[k] = 0; S.flag[k] = 0; }
    S.touch(); return cand.length;
  };

  /* KOH: removes Si only where the cell above is open and the {111} diagonals allow it */
  Ops.etchKOH = function (S) {
    const W = S.W, H = S.H, cand = [];
    for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (S.mat[k] !== M.si || S.mat[k - W] !== 0) continue;
      const dl = S.get(x - 1, y - 1), dr = S.get(x + 1, y - 1);
      const relax = (y % 7 === 0 || y % 7 === 3);
      if (!relax && (dl !== 0 || dr !== 0)) continue;
      cand.push(k);
    }
    for (const k of cand) { S.mat[k] = 0; S.dop[k] = 0; }
    S.touch(); return cand.length;
  };

  /* directional (ion-driven) etch: removes the top cell of each column if it is a target.
     o.lat lateral prob, o.erode prob of eroding resist, o.sel prob of attacking non-targets, o.rate */
  Ops.etchAniso = function (S, targets, o = {}) {
    const W = S.W, cand = [], rate = o.rate == null ? 1 : o.rate;
    let erodeNow = false;
    if (o.erode) { S._er = (S._er || 0) + o.erode; if (S._er >= 1) { S._er -= 1; erodeNow = true; } }
    for (let x = 0; x < W; x++) {
      const y = S.surfaceY(x); if (y >= S.H) continue;
      const k = y * W + x, m = S.mat[k];
      if (targets.has(m)) { if (S.rng() < rate) cand.push(k); }
      else if (m === M.resist || m === M.polymer || m === M.ps) { if (erodeNow) cand.push(k); }
      else if (o.sel && S.rng() < o.sel) cand.push(k);
      // also hit cells exposed below an overhang-free opening at the same depth (trench floor)
    }
    if (o.lat) {
      for (let y = 1; y < S.H; y++) for (let x = 0; x < W; x++) {
        const k = y * W + x, m = S.mat[k];
        if (!targets.has(m) || !(m === M.si || m === M.poly || m === M.sige)) continue;
        if ((S.get(x - 1, y) === 0 || S.get(x + 1, y) === 0) && S.rng() < o.lat) cand.push(k);
      }
    }
    for (const k of cand) { S.mat[k] = 0; S.dop[k] = 0; S.flag[k] = 0; }
    S.touch(); return cand.length;
  };

  /* Bosch sub-steps */
  Ops.passivate = function (S) {
    const W = S.W, H = S.H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x; if (S.mat[k] && exposed(S, x, y)) S.flag[k] |= F.PASS;
    }
    S.touch();
  };
  Ops.breakFloor = function (S) {
    for (let x = 0; x < S.W; x++) { const y = S.surfaceY(x); if (y < S.H) S.flag[y * S.W + x] &= ~F.PASS; }
    S.touch();
  };
  Ops.clearFlag = function (S, f) { for (let i = 0; i < S.flag.length; i++) S.flag[i] &= ~f; S.touch(); };

  /* thermal oxidation (Deal–Grove-like): oxidant diffuses through SiO2 (blocked by nitride;
     the thin pad oxide under a nitride edge is a slow path -> bird's beak). Deterministic progress
     accumulation keeps fronts smooth; vertical growth lifts the column (volume x2.27), lateral growth
     expands sideways into open space. */
  Ops.oxidize = function (S, o = {}) {
    const W = S.W, H = S.H, N = W * H, rate = o.rate || 0.6, k0 = o.k || 4, maxD = o.maxD || 40;
    if (!S._oxp || S._oxp.length !== N) S._oxp = new Float32Array(N);
    const dist = new Int16Array(N).fill(9999), buckets = [[]];
    for (let i = 0; i < N; i++) if (!S.mat[i]) { dist[i] = 0; buckets[0].push(i); }
    const nitrideAbove = (x, y) => S.get(x, y - 1) === M.si3n4 || S.get(x, y - 2) === M.si3n4;
    for (let d = 0; d < buckets.length && d <= maxD; d++) {
      const B = buckets[d]; if (!B) continue;
      for (let h = 0; h < B.length; h++) {
        const i = B[h]; if (dist[i] !== d) continue;
        const x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of N4) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const j = yy * W + xx; if (S.mat[j] !== M.sio2) continue;
          const nd = d + (nitrideAbove(xx, yy) ? 3 : 1);
          if (nd < dist[j] && nd <= maxD) { dist[j] = nd; (buckets[nd] || (buckets[nd] = [])).push(j); }
        }
      }
    }
    const conv = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x; if (!OXIDISABLE.has(S.mat[k])) continue;
      let d = 9999, fromAbove = false;
      for (const [dx, dy] of N4) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
        const dd = dist[yy * W + xx];
        if (dd < d || (dd === d && dy === -1)) { d = dd; fromAbove = dy === -1; }
      }
      if (d > maxD) continue;
      S._oxp[k] += rate * k0 / (k0 + d) * (S.mat[k] === M.poly ? 1.3 : 1);
      if (S._oxp[k] >= 1) { S._oxp[k] = 0; conv.push(x, y, fromAbove ? 1 : 0); }
    }
    S._oxAcc = S._oxAcc || new Float32Array(W);
    const topConv = new Int16Array(W).fill(-1), side = [];
    for (let i = 0; i < conv.length; i += 3) {
      const x = conv[i], y = conv[i + 1], k = y * W + x;
      S.mat[k] = M.sio2; S.dop[k] = 0; S.flag[k] = 0;
      if (conv[i + 2]) { S._oxAcc[x] += 1.27; if (topConv[x] < 0 || y < topConv[x]) topConv[x] = y; }
      else side.push(x, y);
    }
    for (let i = 0; i < side.length; i += 2) {
      const x = side[i], y = side[i + 1];
      for (const dx of [-1, 1]) if (S.get(x + dx, y) === 0 && x + dx >= 0 && x + dx < W && S.rng() < 0.6) { S.set(x + dx, y, M.sio2); break; }
    }
    for (let x = 0; x < W; x++) {
      while (S._oxAcc[x] >= 1 && topConv[x] > 0) { S.insertUp(x, topConv[x], M.sio2); S._oxAcc[x] -= 1; }
    }
    S.touch(); return conv.length / 3;
  };

  /* ion implantation: o.sign (+1 n, -1 p), o.Rp mean range (cells), o.sig straggle, o.dose */
  const STOP = { [M.resist]: 0.75, [M.sio2]: 1, [M.si3n4]: 1.3, [M.poly]: 1, [M.si]: 1, [M.sige]: 1.1,
    [M.al]: 1.2, [M.cu]: 2.5, [M.w]: 3, [M.tin]: 2, [M.lowk]: 0.8, [M.bpsg]: 1, [M.hfo2]: 2 };
  Ops.implant = function (S, o) {
    const W = S.W, H = S.H, Rp = o.Rp || 8, sig = o.sig || 2.5, dose = o.dose || 0.12, sign = o.sign || 1;
    for (let x = 0; x < W; x++) for (let n = 0; n < 3; n++) {
      let budget = Rp + sig * S.gauss(), xx = x;
      if (budget < 0.5) budget = 0.5;
      for (let y = 0; y < H; y++) {
        if (o.tiltStraggle) xx = Math.min(W - 1, Math.max(0, xx + (S.rng() < 0.08 ? (S.rng() < 0.5 ? -1 : 1) : 0)));
        const k = y * W + xx, m = S.mat[k];
        if (!m) continue;
        budget -= (STOP[m] || 1.5);
        if (budget <= 0) {
          if (o.hydrogen) { S.flag[k] |= F.H; }
          else if (SEMI.has(m)) { S.dop[k] += sign * dose; S.flag[k] |= F.DMG; }
          break;
        }
      }
    }
    S.touch();
  };

  /* conformal plasma doping: dopant into the outermost semiconductor cells */
  Ops.surfaceDope = function (S, sign, amount, depth = 1) {
    const W = S.W, H = S.H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x; if (!SEMI.has(S.mat[k])) continue;
      let near = false;
      for (let dy = -depth; dy <= depth && !near; dy++) for (let dx = -depth; dx <= depth; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > depth) continue;
        if (S.get(x + dx, y + dy) === 0) { near = true; break; }
      }
      if (near) { S.dop[k] += sign * amount; S.flag[k] |= F.DMG; }
    }
    S.touch();
  };

  /* dopant diffusion in semiconductors; o.D coefficient, o.heal probability to clear damage,
     o.source {sign, conc}: keep exposed semiconductor surface at a fixed concentration (predeposition) */
  Ops.diffuse = function (S, o = {}) {
    const W = S.W, H = S.H, D = o.D == null ? 0.2 : o.D, d = S.dop, nd = d.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x, m = S.mat[k]; if (!SEMI.has(m)) continue;
      let acc = 0;
      for (const [dx, dy] of N4) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
        const j = yy * W + xx; if (SEMI.has(S.mat[j])) acc += d[j] - d[k];
      }
      nd[k] = d[k] + D * acc;
      if (o.heal && (S.flag[k] & F.DMG) && S.rng() < o.heal) S.flag[k] &= ~F.DMG;
    }
    d.set(nd);
    if (o.source) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = y * W + x; if (!SEMI.has(S.mat[k])) continue;
        if (S.get(x, y - 1) === 0 || S.get(x - 1, y) === 0 || S.get(x + 1, y) === 0) d[k] = o.source.sign * o.source.conc;
      }
    }
    S.touch();
  };

  /* CMP: remove rows from the top down to a stop level */
  const LINERS = new Set([M.tan, M.tin, M.ti, M.cuseed]);
  Ops.cmpTarget = function (S, o = {}) {
    const W = S.W, H = S.H;
    const s = S.surfaces();
    // majority material at the topmost layer
    const cnt = {};
    for (let x = 0; x < W; x++) if (s[x] < H) { const m = S.mat[s[x] * W + x]; cnt[m] = (cnt[m] || 0) + 1; }
    let topM = 0, best = -1; for (const m in cnt) if (cnt[m] > best) { best = cnt[m]; topM = +m; }
    const fill = new Set([topM]);
    if (topM === M.cu) { fill.add(M.cuseed); }
    if (topM === M.w) { fill.add(M.tin); fill.add(M.ti); }
    if (o.fill) o.fill.forEach(m => fill.add(m));
    let top = H; for (let x = 0; x < W; x++) top = Math.min(top, s[x]);
    for (let y = top; y < H; y++) {
      let c = 0;
      for (let x = 0; x < W; x++) { const m = S.mat[y * W + x]; if (m && !fill.has(m) && !LINERS.has(m) && m !== M.resist) c++; }
      if (c >= (o.minCells || 12)) return { from: top, to: y };
    }
    return { from: top, to: top };
  };
  Ops.removeRow = function (S, y) {
    const W = S.W; for (let x = 0; x < W; x++) { const k = y * W + x; S.mat[k] = 0; S.dop[k] = 0; S.flag[k] = 0; } S.touch();
  };

  /* lithography */
  Ops.expose = function (S, mask, frac = 1, blur = 0) {
    const W = S.W, H = S.H, fn = maskFn(mask);
    const xmax = Math.floor(W * frac);
    for (let x = 0; x < xmax; x++) {
      let open = fn(x);
      if (blur && !open) { for (let b = 1; b <= blur; b++) if (fn(x - b) || fn(x + b)) { open = S.rng() < 0.5 / b; break; } }
      if (!open) continue;
      for (let y = 0; y < H; y++) { const k = y * W + x; if (S.mat[k] === M.resist) S.flag[k] |= F.EXP; else if (S.mat[k] && S.mat[k] !== M.resist) break; }
    }
    S.touch();
  };
  Ops.develop = function (S) {
    const W = S.W, H = S.H, cand = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x; if (S.mat[k] === M.resist && (S.flag[k] & F.EXP) && exposed(S, x, y)) cand.push(k);
    }
    for (const k of cand) { S.mat[k] = 0; S.flag[k] = 0; }
    S.touch(); return cand.length;
  };
  Ops.patternResist = function (S, mask, thick = 10) {  // instant coat + expose + develop
    for (let i = 0; i < thick; i++) Ops.deposit(S, M.resist, { dir: true });
    Ops.expose(S, mask);
    for (let i = 0; i < thick + 40; i++) if (!Ops.develop(S)) break;
    Ops.setFlagAll(S, M.resist, F.BAKED);
  };
  Ops.setFlagAll = function (S, m, f) { for (let i = 0; i < S.mat.length; i++) if (S.mat[i] === m) S.flag[i] |= f; S.touch(); };

  /* salicide reaction: metal touching Si/poly -> silicide */
  Ops.silicide = function (S, metal) {
    const W = S.W, H = S.H, cand = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x; if (S.mat[k] !== metal) continue;
      for (const [dx, dy] of N4) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
        const j = yy * W + xx;
        if (S.mat[j] === M.si || S.mat[j] === M.poly || S.mat[j] === M.sige) { if (S.rng() < 0.5) cand.push(k, j); break; }
      }
    }
    for (const k of cand) { S.mat[k] = M.silicide; S.flag[k] = 0; }
    S.touch(); return cand.length;
  };

  /* reflow: material slides downhill (simple granular flow) */
  Ops.reflow = function (S, m, slope = 1) {
    const W = S.W; let moved = 0;
    for (let x = 0; x < W; x++) {
      const y = S.surfaceY(x); if (y >= S.H || S.mat[y * W + x] !== m) continue;
      const dir = S.rng() < 0.5 ? -1 : 1;
      for (const dx of [dir, -dir]) {
        const xx = x + dx; if (xx < 0 || xx >= W) continue;
        const y2 = S.surfaceY(xx);
        if (y2 - y > slope && S.get(xx, y2 - 1) === 0 && S.get(x, y + 1)) {
          S.mat[y * W + x] = 0; S.mat[(y2 - 1) * W + xx] = m; moved++; break;
        }
      }
    }
    S.touch(); return moved;
  };

  /* viscous flow (absolute): relax the top surface of material m toward a blurred profile */
  Ops.flowProfile = function (S, base, m, R) {
    S.copyFrom(base);
    const W = S.W, s = base.surfaces(), sm = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let a = 0, c = 0; const r = Math.max(1, Math.round(R));
      for (let k = -r; k <= r; k++) { const xx = Math.min(W - 1, Math.max(0, x + k)); a += s[xx]; c++; }
      sm[x] = a / c;
    }
    for (let x = 0; x < W; x++) {
      const nt = Math.round(sm[x]);
      if (nt < s[x]) { for (let y = Math.max(0, nt); y < s[x]; y++) S.mat[y * W + x] = m; }
      else for (let y = s[x]; y < nt && y < S.H; y++) { if (S.mat[y * W + x] === m) S.mat[y * W + x] = 0; else break; }
    }
    S.touch();
  };

  /* blanket uniform etch of every exposed top cell in the set (etch-back) */
  Ops.etchBack = function (S, targets) { return Ops.etchAniso(S, targets, {}); };
  /* lift-off: dissolve the resist and float away everything sitting on it (per column) */
  Ops.liftoff = function (S) {
    const W = S.W, H = S.H; let n = 0;
    for (let x = 0; x < W; x++) {
      let low = -1; for (let y = 0; y < H; y++) if (S.mat[y * W + x] === M.resist) low = y;
      for (let y = 0; y <= low; y++) { const k = y * W + x; if (S.mat[k]) n++; S.mat[k] = 0; S.dop[k] = 0; S.flag[k] = 0; }
    }
    S.touch(); return n;
  };

  /* build helpers (instant) */
  const B = {
    layer(S, m, t, o) { for (let i = 0; i < t; i++) Ops.deposit(S, m, Object.assign({ dir: true }, o || {})); },
    conformal(S, m, t) { for (let i = 0; i < t; i++) Ops.deposit(S, m, { conf: 1 }); },
    pattern(S, mask, targets, depth, thick = 8) {
      Ops.patternResist(S, mask, thick);
      for (let i = 0; i < depth; i++) Ops.etchAniso(S, targets);
      B.strip(S);
    },
    strip(S) { for (let i = 0; i < 60; i++) if (!Ops.etchIso(S, new Set([M.resist, M.polymer]))) break; },
    fillRect(S, x0, y0, x1, y1, m) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) S.set(x, y, m); S.touch(); },
    dopeRect(S, x0, y0, x1, y1, v) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = y * S.W + x; if (SEMI.has(S.mat[k])) S.dop[k] = v; } S.touch(); },
  };

  root.FabSim = { Sim, M, F, MAT_LIST, SEMI, METALS, DIELECTRIC, OXIDISABLE, MASKS, maskFn, Ops, B, mulberry32: (a) => makeRng({ _rs: a | 0 }), visibility };
})(typeof window !== 'undefined' ? window : globalThis);
