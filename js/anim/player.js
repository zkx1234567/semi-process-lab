/*
 * FabPath — animation players and public API `window.FabAnim` (Claude).
 * See docs/ARCHITECTURE.md for the contract.
 */
(function (root) {
  const { Sim } = root.FabSim;
  const { Renderer, FX } = root.FabRender;
  const { D } = root.FabProc;
  const { SC, G } = root.FabScenes;
  const tr = (zh, en) => root.FabRender.tr(zh, en);
  const cat = () => root.FabCatalog || { byId: {} };
  const own = (o, k) => !!o && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const getDef = (id) => (own(D, id) ? D[id] : null), getScene = (id) => (own(SC, id) ? SC[id] : null);
  const CHAIN_HEADROOM = 22;

  function procName(id) { const p = own(cat().byId, id) ? cat().byId[id] : null; return p ? tr(p.name.zh, p.name.en) : id; }
  function defaults(id, params) {
    const p = own(cat().byId, id) ? cat().byId[id] : null, out = Object.assign({}, params || {});
    if (p && p.params) for (const k in p.params) if (out[k] == null && Array.isArray(p.params[k])) out[k] = p.params[k][0];
    if (p && p.params && p.params.mask && !out.mask) out.mask = 'lines';
    if (out.mask === true) out.mask = 'lines';
    if (out.mask != null && p && p.params && Array.isArray(p.params.mask) && p.params.mask.indexOf(out.mask) < 0) out.mask = p.params.mask[0];
    return out;
  }

  /* ───────── phase runner ───────── */
  function startPhase(S, ph) {
    ph._applied = 0; ph._el = 0;
    S._dep = S._oxp = S._oxAcc = null; S._er = 0;   // sub-cell accumulators are per phase (clones do not carry them)
    if (ph.init) ph.init(S, ph);
    if (ph.abs) ph._base = S.clone();
  }
  function advance(S, ph, p) {
    if (ph.abs) { ph.abs(S, ph._base, p, ph); return; }
    if (!ph.it || !ph.n) return;
    const target = p >= 1 ? ph.n : Math.floor(p * ph.n);
    while (ph._applied < target) { ph.it(S, ph._applied, ph); ph._applied++; }
  }
  /* one entry point for live play, seek and snapshots so all three give identical grids */
  function enterPhase(S, ph, headroom) { if (headroom) S.ensureHeadroom(headroom); startPhase(S, ph); }

  function chainPhases(step) {
    const id = step && step.id, params = defaults(id, step && step.params), def = getDef(id);
    if (def) {
      const L = (def.chain || def.phases)(params, { chain: true });
      return L.filter((ph) => ph.n !== 0 || ph.abs || ph.fx || ph.cap[0]);
    }
    const sc = getScene(id);
    if (sc) return [{ scene: sc, sceneId: id, dur: Math.min(6, sc.dur), cap: ['', ''] }];
    return [{ cap: ['（此步骤在截面图中无可见变化）', '(no visible change in the cross-section)'], dur: 1.2, n: 0 }];
  }

  /* ───────── drawing helpers ───────── */
  function wrapLines(ctx, text, maxW) {
    const out = []; let line = '';
    const tokens = /[　-鿿]/.test(text) ? Array.from(text) : text.split(/(\s+)/);
    for (const tk of tokens) {
      const test = line + tk;
      if (ctx.measureText(test).width > maxW && line) { out.push(line.trim()); line = tk.trimStart(); } else line = test;
    }
    if (line.trim()) out.push(line.trim());
    return out;
  }
  function drawCaption(ctx, w, h, dpr, text, badge) {
    if (!text && !badge) return;
    const fs = Math.max(11 * dpr, Math.min(15 * dpr, w / 60));
    ctx.font = `500 ${fs}px "Segoe UI","Microsoft YaHei",sans-serif`;
    const lines = text ? wrapLines(ctx, text, w - 28 * dpr).slice(0, 3) : [];
    const bh = lines.length * fs * 1.4 + (lines.length ? 12 * dpr : 0);
    if (lines.length) {
      ctx.fillStyle = 'rgba(6,10,20,0.78)'; ctx.fillRect(0, h - bh, w, bh);
      ctx.fillStyle = '#e8eefc'; ctx.textAlign = 'left';
      lines.forEach((l, i) => ctx.fillText(l, 14 * dpr, h - bh + 6 * dpr + fs * (1.05 + i * 1.4)));
    }
    if (badge) { FX.tag({ ctx, fs, dpr }, badge, 10 * dpr, 22 * dpr, '#ffd54f'); }
  }
  function sizeCanvas(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(200, canvas.clientWidth || 640), ch = Math.max(120, canvas.clientHeight || Math.round(cw * 0.6));
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    return { w: canvas.width, h: canvas.height, dpr };
  }
  function drawScene(canvas, scene, t) {
    const { w, h, dpr } = sizeCanvas(canvas), ctx = canvas.getContext('2d');
    const g = G(ctx, w, h, dpr); ctx.save(); scene.draw(g, Math.max(0, Math.min(1, t))); ctx.restore();
    let cap = ''; for (const c of scene.caps || []) if (t >= c[0]) cap = tr(c[1], c[2]);
    return { ctx, w, h, dpr, cap };
  }

  /* ───────── base player ───────── */
  class BasePlayer {
    constructor(canvas, opt) {
      this.canvas = canvas; this.opt = Object.assign({ showCaption: true, loop: true }, opt || {});
      this.speed = 1; this.playing = false; this._raf = 0; this._last = 0; this._onCaption = null; this._cap = null;
      this.renderer = new Renderer(canvas);
      this._tick = this._tick.bind(this);
      if (typeof ResizeObserver !== 'undefined') { this._ro = new ResizeObserver(() => { if (!this.playing) this.render(); }); this._ro.observe(canvas); }
    }
    /* setting onCaption immediately delivers the current caption */
    get onCaption() { return this._onCaption; }
    set onCaption(fn) { this._onCaption = fn; if (fn && this._cap != null) try { fn(this._cap); } catch (e) { /* ignore */ } }
    play() { if (this.playing || this.destroyed) return; if (this.done && !this.opt.loop && this.restart) { this.restart(); } this.playing = true; this._last = performance.now(); this._raf = requestAnimationFrame(this._tick); }
    pause() { this.playing = false; cancelAnimationFrame(this._raf); this.render(); }
    toggle() { this.playing ? this.pause() : this.play(); }
    setSpeed(s) { this.speed = Math.max(0.1, Math.min(8, +s || 1)); }
    destroy() { this.destroyed = true; this.playing = false; cancelAnimationFrame(this._raf); if (this._ro) this._ro.disconnect(); this._ro = null; this._onCaption = null; this.onStep = null; this.onPhase = null; }
    _tick(now) {
      if (!this.playing || this.destroyed) return;
      const dt = Math.min(0.1, (now - this._last) / 1000); this._last = now;
      this.time = (this.time || 0) + dt;
      this.step(dt * this.speed);
      this.render();
      if (this.done && !this.opt.loop && this._hold > this.holdEnd) { this.playing = false; return; }   // finished: stop scheduling frames
      this._raf = requestAnimationFrame(this._tick);
    }
    _emitCaption(c) { if (c !== this._cap) { this._cap = c; if (this._onCaption) try { this._onCaption(c); } catch (e) { /* ignore */ } } }
  }

  /* runs a list of phase "segments" on a sim; segments may be scene segments */
  class SequencePlayer extends BasePlayer {
    constructor(canvas, opt) { super(canvas, opt); this.holdEnd = 2.2; }
    load(S, phases, meta) {
      this.S = S; this.phases = phases; this.meta = meta || []; this.i = -1; this.done = false; this._hold = 0;
      this._next();
    }
    _next() {
      this.i++;
      if (this.i >= this.phases.length) { this.done = true; this._hold = 0; return; }
      const ph = this.phases[this.i]; ph._el = 0;
      if (!ph.scene) enterPhase(this.S, ph, this.opt.headroom ? CHAIN_HEADROOM : 0);
      if (this.onPhase) this.onPhase(this.i, ph);
    }
    step(dt) {
      if (this.done) { this._hold += dt; if (this._hold > this.holdEnd && this.opt.loop) this.restart(); return; }
      let budget = dt, guard = 0;
      while (budget > 0 && !this.done && guard++ < 50) {
        const ph = this.phases[this.i], dur = Math.max(0.05, ph.dur || 1), rem = dur - ph._el;
        const use = Math.min(budget, rem); ph._el += use; budget -= use;
        const end = ph._el >= dur - 1e-6;
        if (!ph.scene) advance(this.S, ph, end ? 1 : ph._el / dur);
        if (end) this._next(); else break;
      }
    }
    render() {
      if (!this.phases || !this.S) return;
      const ph = this.done ? this.phases[this.phases.length - 1] : this.phases[this.i];
      const badge = this.badge ? this.badge(this.done ? this.phases.length - 1 : this.i) : '';
      if (ph && ph.scene) {
        const t = this.done ? 1 : Math.min(1, ph._el / ph.dur);
        const { ctx, w, h, dpr, cap } = drawScene(this.canvas, ph.scene, t);
        this._emitCaption(cap); if (this.opt.showCaption) drawCaption(ctx, w, h, dpr, cap, badge);
        return;
      }
      const p = ph ? Math.min(1, (ph._el || 0) / (ph.dur || 1)) : 1;
      const fx = ph && ph.fx && !this.done ? { over: (r) => ph.fx(r, p, this.time || 0, ph) } : null;
      const r = this.renderer.draw(this.S, fx);
      const cap = ph ? tr(ph.cap[0], ph.cap[1]) : '';
      this._emitCaption(cap);
      if (this.opt.showCaption) drawCaption(r.ctx, r.w, r.h, r.dpr, this.done ? (this.doneCaption ? this.doneCaption() : cap) : cap, badge);
    }
  }

  class ProcessPlayer extends SequencePlayer {
    constructor(canvas, id, opt) { super(canvas, opt); this.holdEnd = 2.2; this.id = id; this.params = defaults(id, opt && opt.params); this.restart(); this.render(); }
    restart() {
      const id = this.id, def = getDef(id), sc = getScene(id);
      if (def) {
        const S = new Sim(); def.setup && def.setup(S, this.params);
        this.load(S, def.phases(this.params, { chain: false }));
      } else if (sc) {
        this.load(new Sim(), [{ scene: sc, dur: sc.dur, cap: ['', ''] }]);
      } else {
        this.load(new Sim(), [{ cap: ['动画制作中', 'Animation coming soon'], dur: 2, n: 0 }]);
      }
      this.time = 0;
    }
  }

  class ChainPlayer extends SequencePlayer {
    constructor(canvas, steps, opt) {
      super(canvas, Object.assign({ headroom: true, loop: false }, opt || {}));
      // keep every slot (unknown/empty ids become no-op steps) so indices match the UI and simulateChain
      this.steps = (steps || []).map((s) => (s && typeof s.id === 'string' ? s : { id: '' })); this._onStep = null; this.restart(); this.render();
    }
    /* setting onStep immediately delivers the current step */
    get onStep() { return this._onStep; }
    set onStep(fn) { this._onStep = fn; const k = this.owner && this.owner[this.i]; if (fn && k != null) try { fn(k); } catch (e) { /* ignore */ } }
    restart() {
      const phases = [], owner = [];
      this.steps.forEach((st, k) => chainPhases(st).forEach((ph) => { phases.push(ph); owner.push(k); }));
      this.owner = owner; this.stepStart = [];
      owner.forEach((k, i) => { if (this.stepStart[k] == null) this.stepStart[k] = i; });
      this._lastStep = -1;
      this.onPhase = (i) => { const k = owner[i]; if (k != null && k !== this._lastStep) { this._lastStep = k; if (this._onStep) try { this._onStep(k); } catch (e) { /* ignore */ } } };
      this.badge = (i) => { const k = owner[i]; return k == null ? '' : `${tr('步骤', 'Step')} ${k + 1}/${this.steps.length} · ${procName(this.steps[k].id)}`; };
      this.doneCaption = () => tr('工艺链完成。', 'Process chain complete.');
      this.time = 0;
      if (!phases.length) phases.push({ cap: ['工艺链为空：从左侧工艺库添加步骤', 'Empty chain: add steps from the library'], dur: 1, n: 0 });
      this.load(new Sim(), phases);
    }
    gotoStep(k) {
      if (!this.steps.length || this.destroyed) return;
      k = Math.max(0, Math.min(this.steps.length - 1, k | 0));
      const snaps = simulateChain(this.steps.slice(0, k));
      const S = snaps.length ? snaps[snaps.length - 1].sim.clone() : new Sim();
      const start = this.stepStart[k] || 0;
      this.S = S; this.done = false; this.i = start - 1; this._lastStep = -1; this._next(); this.render();
    }
  }

  /* ───────── chain simulation with prefix cache ───────── */
  const cache = new Map();
  function keyOf(step) {
    const p = defaults(step.id, step.params);
    return step.id + JSON.stringify(Object.keys(p).sort().map((k) => [k, p[k]]));
  }
  function simulateChain(steps) {
    const out = []; let S = new Sim(), key = '';
    for (let st of steps || []) {
      if (!st || typeof st.id !== 'string') st = { id: '' };   // keep the slot: a no-op step
      key += '|' + keyOf(st);
      let snap = cache.get(key);
      if (snap) { cache.delete(key); cache.set(key, snap); }   // LRU touch
      if (!snap) {
        S = S.clone();
        const phases = chainPhases(st);
        const scene = phases.find((p) => p.scene);
        for (const ph of phases) { if (ph.scene) continue; enterPhase(S, ph, CHAIN_HEADROOM); advance(S, ph, 1); }
        snap = { sim: S.clone(), scene: scene ? scene.sceneId : null, id: st.id };
        cache.set(key, snap);
        while (cache.size > 400) cache.delete(cache.keys().next().value);
      }
      S = snap.sim; out.push(snap);
    }
    return out;
  }
  const rmap = new WeakMap();
  function drawSnapshot(canvas, snap) {
    if (!canvas || !snap) return;
    if (snap.scene && getScene(snap.scene)) { drawScene(canvas, getScene(snap.scene), 1); return; }
    let r = rmap.get(canvas); if (!r) { r = new Renderer(canvas); rmap.set(canvas, r); }
    r.draw(snap.sim, null, null, true);
  }

  root.FabAnim = {
    setLang(l) { root.FabRender.setLang(l === 'en' ? 'en' : 'zh'); },
    createPlayer(canvas, id, opt) { return new ProcessPlayer(canvas, id, opt); },
    createChainPlayer(canvas, steps, opt) { return new ChainPlayer(canvas, steps, opt); },
    simulateChain, drawSnapshot,
    /* snapshot of a scene step (vector drawing) → full legend, since its colours are not the grid's */
    drawLegend(container, snapOrSim) { const s = snapOrSim && !snapOrSim.scene ? (snapOrSim.sim || snapOrSim) : null; root.FabRender.drawLegend(container, s && s.mat ? s : null); },
    has(id) { return !!(getDef(id) || getScene(id)); },
    ids() { return Object.keys(D).concat(Object.keys(SC)); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
