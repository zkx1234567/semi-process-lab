// Extract reviewable text: engine diagnostics + presets, animation captions
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const eng = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8');
const E = require(path.join(root, 'js/engine.js'));
let out = '## A. Rule-engine diagnostics (js/engine.js)\n\n';
const lines = eng.split('\n').filter((l) => /[一-鿿]/.test(l) || /^\s+'[A-Z]/.test(l) || /^\s+\w+: \['(error|warning|info)'/.test(l));
out += lines.join('\n') + '\n\n## B. Presets\n\n';
for (const p of E.PRESETS) out += `### ${p.id}: ${p.name.zh} / ${p.name.en}\n${p.desc.zh}\n${p.desc.en}\nSteps: ${p.steps.map((s) => s.id + (s.params ? JSON.stringify(s.params) : '')).join(' → ')}\n\n`;
fs.writeFileSync(path.join(__dirname, 'review-engine.txt'), out);
let caps = '## Animation captions (zh || en)\n';
for (const f of ['js/anim/processes.js', 'js/anim/scenes.js']) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  caps += `\n### ${f}\n`;
  const re = /(?:(?:D|SC)\.(\w+) = )|'([^']*[一-鿿][^']*)', '([^']*)'/g;
  let m;
  while ((m = re.exec(s))) { if (m[1]) caps += `\n[${m[1]}]\n`; else caps += `- ${m[2]}  ||  ${m[3]}\n`; }
}
fs.writeFileSync(path.join(__dirname, 'review-captions.txt'), caps);
console.log(out.length, caps.length);
