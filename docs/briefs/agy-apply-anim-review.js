// Apply Antigravity's caption review (docs/briefs/agy/out-review-anim.json) to the frontier animations.
// Claude overrides: metalens_ald ② / ⑥ — the Science 2016 lens uses rotated TiO₂ nanofins (Pancharatnam–Berry phase),
// so the caption says that instead of agy's "propagation phase"; nanofin widths are not quoted (unverified numbers).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const J = JSON.parse(fs.readFileSync(path.join(__dirname, 'agy/out-review-anim.json'), 'utf8'));
const over = {
  '② 电子束直写：每个纳米柱位置开孔，柱宽随半径变化 → 编码透镜的相位分布 (Pancharatnam/传播相位)':
    '② 电子束直写：每个纳米鳍位置开孔，鳍的旋转角随半径变化 → 以几何相位 (Pancharatnam–Berry) 编码透镜相位分布',
  '② E-beam writes a hole for every nanopillar; widths vary with radius to encode the lens phase profile':
    '② E-beam writes a slot for every nanofin; the fin rotation angle varies with radius to encode the lens phase (geometric / Pancharatnam–Berry phase)',
  '⑥ 去胶 → 独立的 TiO₂ 纳米柱阵列（宽 80–350 nm、高 600 nm，深宽比 >10）':
    '⑥ 去胶 → 独立的 TiO₂ 纳米鳍阵列（高 600 nm、宽仅数十纳米，侧壁近乎垂直）',
  '⑥ Strip the resist → free-standing TiO₂ nanopillars (80–350 nm wide, 600 nm tall, aspect ratio >10)':
    '⑥ Strip the resist → free-standing TiO₂ nanofins (600 nm tall, only tens of nanometers wide, near-vertical sidewalls)',
};
const files = ['js/anim/processes.js', 'js/anim/scenes.js'].map((f) => path.join(root, f));
const src = files.map((f) => fs.readFileSync(f, 'utf8'));
const miss = [];
let n = 0;
for (const fx of J.fixes) for (const L of ['zh', 'en']) {
  const a = fx['old_' + L]; if (!a) continue;
  const b = over[a] || fx['new_' + L];
  const cands = [a, a.replace(/"/g, '\\"')];
  let done = false;
  for (let i = 0; i < src.length && !done; i++) for (const c of cands) {
    const k = src[i].split(c).length - 1;
    if (k >= 1) { src[i] = src[i].split(c).join(c === a ? b : b.replace(/"/g, '\\"')); n += k; done = true; break; }
  }
  if (!done) miss.push(`${fx.id}.${L}: ${a.slice(0, 50)}`);
}
files.forEach((f, i) => fs.writeFileSync(f, src[i]));
console.log('replaced', n, 'missing', miss);
