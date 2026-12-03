const cat = require('../../data/catalog.js');
const fs = require('fs');
const groups = [['wafer','historic'],['clean','oxid','doping','anneal'],['depo'],['litho'],['etch','planar','metal'],['module'],['backend']];
groups.forEach((g, i) => {
  const items = cat.PROCESSES.filter(p => g.includes(p.cat));
  const list = items.map(p => `- id: ${p.id} | ${p.name.zh} / ${p.name.en} | ~${p.year}${p.params ? ' | params: ' + JSON.stringify(p.params) : ''}${p.module ? ' | macro module (contains its own patterning sub-steps)' : ''}`).join('\n');
  const cats = cat.CATEGORIES.filter(c => g.includes(c.id)).map(c => `- ${c.id}: ${c.name.zh} / ${c.name.en}`).join('\n');
  const prompt = `You are the technical writer of "FabPath / 芯路", a bilingual teaching web app about semiconductor manufacturing processes from 1947 to today (audience: undergraduate students and engineers new to fabs). Write accurate, textbook-quality, concrete content (real temperatures, pressures, chemistries, wavelengths, resolutions, thicknesses, named inventors/companies/years). No marketing fluff. Chinese must be natural professional Simplified Chinese (use standard 中文 terms used in Chinese textbooks such as 《微电子制造科学原理与工程技术》, with English abbreviations in parentheses where customary). English must be natural technical English. The two languages carry the same facts but each reads natively (not word-for-word).

Write entries for these processes:
${list}

And one-paragraph (2-3 sentences) introductions for these categories:
${cats}

OUTPUT: ONLY one JSON object, no markdown fences, no commentary, exactly this shape:
{"proc":{"<id>":{"zh":{ENTRY},"en":{ENTRY}}, ...}, "cat":{"<catid>":{"zh":"...","en":"..."}}}
where ENTRY = {"summary": one sentence, "principle": 3-5 sentences on the physics/chemistry, "steps": [3-6 short strings, the key sub-steps in order], "pros": [3-5 short strings], "cons": [3-5 short strings], "history": 2-3 sentences (who, when, why it mattered, what replaced it / what it replaced), "applications": 1-2 sentences, "params": typical process parameters in one line, "tip": one learning tip or common misconception, especially about what must come before/after this step in a process flow}.
Every id listed must be present. Use straight double quotes for JSON, escape inner quotes. Use Unicode subscripts/°C/µm as needed.`;
  fs.writeFileSync(`docs/briefs/agy/prompt-${i}.txt`, prompt);
  console.log(i, items.length);
});
