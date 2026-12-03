// Merge Antigravity's frontier texts (docs/briefs/agy/out-frontier.json) into data/text.*.js without touching other entries
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(root, 'data/catalog.js'));
let raw = fs.readFileSync(path.join(__dirname, 'agy/out-frontier.json'), 'utf8').trim().replace(/^```(?:json)?/, '').replace(/```$/, '');
const J = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
const keys = ['summary', 'principle', 'steps', 'pros', 'cons', 'history', 'applications', 'params', 'tip'];
const ids = FabCatalog.PROCESSES.filter((p) => p.frontier).map((p) => p.id);
const bad = [];
for (const id of ids) for (const L of ['zh', 'en']) for (const k of keys) if (!J.proc[id] || !J.proc[id][L] || J.proc[id][L][k] == null) bad.push(`${id}.${L}.${k}`);
if (bad.length) { console.log('incomplete:', bad); process.exit(1); }
for (const L of ['zh', 'en']) {
  const f = path.join(root, `data/text.${L}.js`);
  delete globalThis.FabText; require(f); const T = globalThis.FabText[L];
  // rebuild proc in catalog order so the file stays tidy
  const proc = {};
  for (const p of FabCatalog.PROCESSES) proc[p.id] = p.frontier ? J.proc[p.id][L] : T.proc[p.id];
  const cat = Object.assign({}, T.cat, { frontier: J.cat.frontier[L] });
  const head = fs.readFileSync(f, 'utf8').split('\n')[0];
  fs.writeFileSync(f, `${head}\nwindow.FabText = window.FabText || {};\nwindow.FabText.${L} = ${JSON.stringify({ proc, cat }, null, 1)};\n`);
  delete require.cache[require.resolve(f)];
}
console.log('merged', ids.length, 'entries');
