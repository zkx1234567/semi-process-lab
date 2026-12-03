// Update README.md / README.en.md for the research-frontier round (counts + frontier section)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(root, 'data/catalog.js'));
const F = FabCatalog.PROCESSES.filter((p) => p.frontier);
const N = FabCatalog.PROCESSES.length, C = FabCatalog.CATEGORIES.length;
const nScenes = FabCatalog.PROCESSES.filter((p) => p.view === 'scene').length;
const refLine = (r) => `${r.au} *${r.title}*. ${r.journal} (${r.year}). [doi:${r.doi}](https://doi.org/${r.doi})`;
const table = (L) => F.map((p) => `| ${p.name[L]} | ${p.year} | ${p.status[L]} | ${p.refs.map(refLine).join('<br>')} |`).join('\n');

function rep(s, a, b) { if (!s.includes(a)) throw new Error('anchor not found: ' + a.slice(0, 60)); return s.split(a).join(b); }

// ---- zh
let z = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
z = rep(z, '**88 项工艺、13 大类别**：覆盖衬底制备、早期器件、清洗、氧化、掺杂、退火、薄膜沉积、光刻、刻蚀、平坦化、金属化、器件模块与封装测试。',
  `**${N} 项工艺、${C} 大类别**：覆盖衬底制备、早期器件、清洗、氧化、掺杂、退火、薄膜沉积、光刻、刻蚀、平坦化、金属化、器件模块、封装测试，以及 **${F.length} 项尚未量产的前沿研究工艺**（超透镜、CFET、二维半导体、碳纳米管 CMOS 等，均附 Science / Nature 系列原始文献）。`);
z = rep(z, '**16 个独立矢量场景**', `**${nScenes} 个独立矢量场景**`);
z = rep(z, '专门演示拉晶生长、晶圆制备、早期分立器件与后段封装测试。', '专门演示拉晶生长、晶圆制备、早期分立器件、后段封装测试，以及 STM 原子级光刻和双光子 3D 打印。');
z = rep(z, '共 88 项工艺，', `共 ${N} 项工艺，`);
z = rep(z, '88 项工艺目录、13 个类别与材料定义', `${N} 项工艺目录、${C} 个类别与材料定义`);
z = rep(z, '全部 88 项工艺', `全部 ${N} 项工艺`);
z = rep(z, '## 工艺列表（按类别）', `## 前沿研究工艺（未量产）

“前沿研究工艺”类别收录已在顶刊发表、但**尚未进入大规模量产**的工艺。每项都有动画、9 项讲解、成熟度标签和可点击的 DOI 文献链接；工艺链规则引擎也为它们加入了专门的物理约束（如铋熔点 271 °C、超透镜衬底在可见光下需透明、外延石墨烯必须从 SiC 衬底开始等），并附带研究型预设流程。文中数字均以所引论文报道为准。

| 工艺 | 年份 | 成熟度 | 参考文献 |
|---|---|---|---|
${table('zh')}

## 工艺列表（按类别）`);
z = rep(z, '- **封装与测试 (`backend`, 11)**', `- **前沿研究工艺 (\`frontier\`, ${F.length})**：${F.map((p) => p.name.zh).join(' · ')}\n- **封装与测试 (\`backend\`, 11)**`);
fs.writeFileSync(path.join(root, 'README.md'), z);

// ---- en
let e = fs.readFileSync(path.join(root, 'README.en.md'), 'utf8');
e = rep(e, '**88 processes across 13 categories**: substrate, historic devices, cleaning, oxidation, doping, annealing, deposition, lithography, etching, planarization, metallization, device modules, and packaging & test.',
  `**${N} processes across ${C} categories**: substrate, historic devices, cleaning, oxidation, doping, annealing, deposition, lithography, etching, planarization, metallization, device modules, packaging & test, and **${F.length} research-frontier processes not yet in volume production** (metalenses, CFET, 2D semiconductors, carbon-nanotube CMOS and more, each citing the original Science / Nature-family papers).`);
e = rep(e, '**16 stand-alone vector scenes**', `**${nScenes} stand-alone vector scenes**`);
e = rep(e, 'historic discrete devices, and back-end packaging & test.', 'historic discrete devices, back-end packaging & test, STM atomic-scale lithography and two-photon 3D printing.');
e = rep(e, '88 processes in 13 categories', `${N} processes in ${C} categories`);
e = rep(e, '# 88 processes, 13 categories, and material definitions', `# ${N} processes, ${C} categories, and material definitions`);
e = rep(e, '## Process List by Category', `## Research Frontier (not yet in volume production)

The *Research Frontier* category covers processes published in top journals that are **not yet in high-volume manufacturing**. Each has an animation, the nine study fields, a maturity tag and clickable DOI references. The chain rule engine has dedicated physical constraints for them (e.g. bismuth melts at 271 °C, visible metalenses need a transparent substrate, epigraphene must start from a SiC wafer) and there are research presets. Numbers are as reported by the cited papers.

| Process | Year | Maturity | References |
|---|---|---|---|
${table('en')}

## Process List by Category`);
e = rep(e, '- **Packaging & Test (`backend`, 11)**', `- **Research Frontier (\`frontier\`, ${F.length})**: ${F.map((p) => p.name.en).join(' · ')}\n- **Packaging & Test (\`backend\`, 11)**`);
fs.writeFileSync(path.join(root, 'README.en.md'), e);
console.log('README updated', N, C, F.length, nScenes);
