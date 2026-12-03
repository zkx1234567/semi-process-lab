/* Headless smoke test for the animation layer (Claude).
 * Runs every cross-section definition to completion and draws every scene on a mock canvas.
 * node tests/anim.smoke.js
 */
const path = require('path');
global.window = undefined;
const load = (f) => require(path.join(__dirname, '..', f));
load('data/catalog.js'); load('js/anim/sim.js'); load('js/anim/render.js');
load('js/anim/processes.js'); load('js/anim/scenes.js'); load('js/anim/player.js');
const { FabCatalog, FabSim, FabProc, FabScenes, FabAnim } = globalThis;

// mock 2D context: every method is a no-op, gradients return objects with addColorStop
const mockCtx = new Proxy({}, {
  get(t, k) {
    if (k === 'measureText') return (s) => ({ width: String(s).length * 7 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
    if (k in t) return t[k];
    return () => {};
  },
  set(t, k, v) { t[k] = v; return true; },
});

let fail = 0, n = 0;
const t0 = Date.now();
for (const p of FabCatalog.PROCESSES) {
  n++;
  const def = FabProc.D[p.id], sc = FabScenes.SC[p.id];
  if (!def && !sc) { console.log('MISSING animation:', p.id); fail++; continue; }
  if (p.view === 'scene' && !sc) console.log('note: catalog says scene but only xsec def:', p.id);
  try {
    if (def) {
      const opts = p.params ? Object.keys(p.params) : [];
      const variants = [{}];
      for (const k of opts) if (Array.isArray(p.params[k])) p.params[k].forEach((v) => variants.push({ [k]: v }));
      for (const params of variants) {
        const S = new FabSim.Sim(); def.setup && def.setup(S, params);
        const before = S.mat.slice();
        const phases = def.phases(params, { chain: false });
        for (const ph of phases) {
          if (ph.init) ph.init(S, ph);
          if (ph.abs) { const b = S.clone(); ph.abs(S, b, 0.5, ph); ph.abs(S, b, 1, ph); }
          else if (ph.it) for (let k = 0; k < (ph.n || 0); k++) ph.it(S, k, ph);
          if (ph.fx) ph.fx({ ctx: mockCtx, cs: 4, ox: 0, oy: 0, w: 800, h: 480, S, W: S.W, H: S.H, dpr: 1, gx: (x) => x * 4, gy: (y) => y * 4, fs: 12 }, 0.5, 1.2, ph);
        }
        let changed = 0; for (let i = 0; i < before.length; i++) if (before[i] !== S.mat[i]) changed++;
        if (!changed && !['peb', 'sintering', 'hmds_prime', 'laser_anneal', 'furnace_anneal', 'rta', 'rca_clean'].includes(p.id)) console.log(`note: ${p.id} ${JSON.stringify(params)} changed no cells`);
      }
    }
    if (sc) for (const t of [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1]) sc.draw(FabScenes.G(mockCtx, 800, 480, 1), t);
  } catch (e) { fail++; console.log('ERROR', p.id, e.stack.split('\n').slice(0, 3).join(' | ')); }
}
// a long chain
const chain = ['wafer_prep', 'rca_clean', 'sti', 'dry_oxidation', 'poly_gate', 'ldd_spacer', 'rta', 'salicide', 'pecvd', 'cmp',
  'damascene', 'damascene', 'pecvd', 'wafer_probe', 'blade_dicing', 'wire_bonding'].map((id) => ({ id }));
try {
  const t1 = Date.now();
  const snaps = FabAnim.simulateChain(chain);
  console.log(`chain of ${chain.length}: ${snaps.length} snapshots in ${Date.now() - t1} ms`);
  const t2 = Date.now(); FabAnim.simulateChain(chain.concat([{ id: 'final_test' }])); console.log(`cached extend: ${Date.now() - t2} ms`);
} catch (e) { fail++; console.log('CHAIN ERROR', e.stack); }
// determinism: live playback == snapshot == repeated seek (needs a tiny DOM mock)
try {
  const mkCanvas = () => ({ width: 0, height: 0, clientWidth: 800, clientHeight: 480, getContext: () => Object.assign(Object.create(mockCtx), { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }) });
  globalThis.document = { createElement: () => mkCanvas() };
  globalThis.window = globalThis; globalThis.devicePixelRatio = 1;
  globalThis.requestAnimationFrame = () => 1; globalThis.cancelAnimationFrame = () => {};
  const same = (a, b) => { for (const k of ['mat', 'flag', 'dop']) for (let i = 0; i < a[k].length; i++) if (a[k][i] !== b[k][i]) return `${k}[${i}]`; return ''; };
  const steps = ['wafer_prep', 'sti', 'ion_implant', 'poly_gate', 'gaa_nanosheet', 'hkmg_rmg', 'cvd_tungsten', 'backside_power'].map((id) => ({ id }));
  const snaps = FabAnim.simulateChain(steps);
  const cp = FabAnim.createChainPlayer(mkCanvas(), steps);
  for (let g = 0; g < 20000 && !cp.done; g++) cp.step(0.25);
  let d = same(cp.S, snaps[snaps.length - 1].sim); if (d) { fail++; console.log('DETERMINISM live vs snapshot differs at', d); }
  cp.gotoStep(3); const a = cp.S.clone(); cp.gotoStep(3); d = same(a, cp.S); if (d) { fail++; console.log('DETERMINISM repeated seek differs at', d); }
  const odd = FabAnim.simulateChain([{ id: 'toString' }, null, { id: '__proto__' }, { id: 'wafer_prep' }]);
  if (odd.length !== 4 || FabAnim.has('constructor')) { fail++; console.log('unknown-id handling wrong', odd.length); }
  const e = FabAnim.createChainPlayer(mkCanvas(), []); e.gotoStep(0); e.play(); e.destroy();
  cp.destroy(); console.log('determinism + edge cases ok');
} catch (e) { fail++; console.log('DETERMINISM ERROR', e.stack.split('\n').slice(0, 4).join(' | ')); }
console.log(`${n} processes, ${fail} failures, ${Date.now() - t0} ms`);
process.exit(fail ? 1 : 0);
