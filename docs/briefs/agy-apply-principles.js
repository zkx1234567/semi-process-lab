// Apply Antigravity's rewritten `principle` texts (docs/briefs/agy/principles-out.json) to data/text.*.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const raw = fs.readFileSync(path.join(__dirname, 'agy/principles-out.json'), 'utf8');
const J = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
for (const l of ['zh', 'en']) {
  const f = path.join(root, `data/text.${l}.js`); let s = fs.readFileSync(f, 'utf8');
  for (const [id, txt] of Object.entries(J[l] || {})) {
    const km = new RegExp(`["']?${id}["']?\\s*:\\s*\\{`).exec(s);
    if (!km) { console.log('no key', l, id); continue; }
    const pi = s.indexOf('principle', km.index), q0 = s.indexOf(':', pi) + 1;
    const m = /^\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/.exec(s.slice(q0));
    if (!m) { console.log('no string', l, id); continue; }
    const n = (txt.match(l === 'zh' ? /[。！？]/g : /[.!?](\s|$)/g) || []).length;
    s = s.slice(0, q0) + ' ' + JSON.stringify(txt) + s.slice(q0 + m[0].length);
    console.log(l, id, 'sentences:', n);
  }
  fs.writeFileSync(f, s);
}
