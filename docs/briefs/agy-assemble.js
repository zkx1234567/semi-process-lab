// Merge Antigravity's JSON batches into data/text.zh.js and data/text.en.js
const fs = require('fs'), path = require('path');
const cat = require('../../data/catalog.js');
const dir = path.join(__dirname, 'agy');
const proc = {}, catText = {};
for (const f of fs.readdirSync(dir).filter((f) => /^out-.*\.json$/.test(f)).sort()) {
  let s = fs.readFileSync(path.join(dir, f), 'utf8').trim();
  s = s.replace(/^```(?:json)?/, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch (e) { console.log('PARSE FAIL', f, e.message); continue; }
  Object.assign(proc, j.proc || {}); Object.assign(catText, j.cat || {});
}
const missing = cat.PROCESSES.filter((p) => !proc[p.id]).map((p) => p.id);
const extra = Object.keys(proc).filter((id) => !cat.byId[id]);
const keys = ['summary', 'principle', 'steps', 'pros', 'cons', 'history', 'applications', 'params', 'tip'];
const bad = [];
for (const id in proc) for (const L of ['zh', 'en']) for (const k of keys) if (!proc[id][L] || proc[id][L][k] == null) bad.push(`${id}.${L}.${k}`);
console.log('missing:', missing, 'extra:', extra, 'incomplete:', bad.slice(0, 20), bad.length);
for (const L of ['zh', 'en']) {
  const out = { proc: {}, cat: {} };
  for (const p of cat.PROCESSES) if (proc[p.id]) out.proc[p.id] = proc[p.id][L];
  for (const c of cat.CATEGORIES) if (catText[c.id]) out.cat[c.id] = catText[c.id][L];
  const js = `/* FabPath process text (${L === 'zh' ? '中文' : 'English'}) — written by Antigravity (Gemini 4 Neon), assembled from docs/briefs/agy/out-*.json */\nwindow.FabText = window.FabText || {};\nwindow.FabText.${L} = ${JSON.stringify(out, null, 1)};\n`;
  fs.writeFileSync(path.join(__dirname, '..', '..', 'data', `text.${L}.js`), js);
}
