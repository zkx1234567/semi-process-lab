// One-off: apply Antigravity peer-review caption fixes to js/anim (Claude-owned files)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const R = {
  'js/anim/processes.js': [
    ['停在阻挡层', '停在停止层'],
    ["'桶式等离子体：只有自由基、无定向离子 → 各向同性', 'Barrel plasma: radicals only, no directed ions → isotropic'",
     "'桶式等离子体：以自由基化学反应为主、几乎无定向离子轰击 → 各向同性', 'Barrel plasma: radical-driven with virtually no directed ion bombardment → isotropic'"],
    ["'① 施主片热氧化，生长将来的埋氧层 (BOX)'", "'① 供体晶圆 (donor wafer) 热氧化，生长将来的埋氧层 (BOX)'"],
    ['施主片剥离（可回收再用）', '供体晶圆剥离（可回收再用）'],
    ['donor is reused', 'donor wafer is reused'],
    ["'⑤ 表面轻抛光 / 退火修复 → SOI 晶圆：顶层硅 / 埋氧 / 支撑硅', '⑤ Touch polish → SOI: top Si / BOX / handle Si'",
     "'⑤ 高温 (~1100 °C) 强化键合并退火修复，再轻抛光 → SOI 晶圆：顶层硅 / 埋氧 / 支撑硅', '⑤ ~1100 °C anneal strengthens the bond and heals damage, then touch polish → SOI: top Si / BOX / handle Si'"],
    ["'② 通过金属掩模板蒸发发射极 (Al) 与基极 (Au) 条', '② Evaporate emitter (Al) and base (Au) stripes through a metal shadow mask'",
     "'② 通过金属掩模板蒸发发射极 (Al) 与欧姆基极 (Au-Sb 合金) 条', '② Evaporate emitter (Al) and ohmic base (Au-Sb alloy) stripes through a metal shadow mask'"],
    ["'③ 稀 HF 漂洗去除化学氧化层；去离子水冲洗、甩干', '③ Dilute HF strips the chemical oxide; DI rinse and spin-dry'",
     "'③ 去离子水冲洗、甩干（经典 RCA 在 SC-1 与 SC-2 间插稀 HF；外延/栅氧前才用末步稀 HF 去化学氧化层）', '③ DI rinse and spin-dry (classic RCA puts an optional dilute-HF dip between SC-1 and SC-2; HF-last only before epi or gate oxide)'"],
    ['剥离亚微米颗粒而不损伤图形', '剥离亚微米颗粒，图形损伤远小于超声波（高深宽比纳米结构仍需控功率）'],
    ['lifts sub-µm particles without damaging patterns', 'lifts sub-µm particles with far less pattern damage than ultrasonics (fragile nanostructures still need power control)'],
    ['仍是直线性沉积（适合剥离 lift-off）', '仍属视线沉积（适合剥离 lift-off）'],
    ["'① 低温缓冲层 + n-GaN：三甲基镓 (TMGa) + NH₃ 在 ~1050 °C 热分解', '① Buffer + n-GaN: TMGa + NH₃ decompose at ~1050 °C'",
     "'① 先在 ~500–600 °C 长低温 GaN 缓冲层，再升温到 ~1050 °C 用 TMGa + NH₃ 生长 n-GaN', '① Low-temperature GaN buffer (~500–600 °C), then ramp to ~1050 °C for n-GaN from TMGa + NH₃'"],
    ['酚醛树脂/DNQ 胶，4× 缩小步进', '酚醛树脂/DNQ 胶，5×（部分 4×）缩小步进'],
    ['novolak/DNQ resist, 4× stepper', 'novolak/DNQ resist, 5× (some 4×) reduction stepper'],
    ["'对准：对准标记套刻到上一层', 'Align: overlay the reticle to the previous layer marks'",
     "'对准：将掩模版与上一层对准标记精确套准', 'Align: align the reticle to the previous layer’s alignment marks'"],
    ['a thin residual layer stays under the teeth; UV cures it', 'a thin residual layer remains beneath the template protrusions; UV cures it'],
    ['坚膜 110–150 °C：进一步交联、提高抗刻蚀/抗注入能力与附着；温度过高会使胶回流、线条变圆',
     '坚膜 110–150 °C（主要用于传统 g/i 线酚醛胶）：进一步硬化/交联、提高抗刻蚀与附着；温度过高会使胶回流变圆（先进 DUV/EUV 胶常省略）'],
    ['Hard bake 110–150 °C: cross-links resist for etch/implant resistance and adhesion',
     'Hard bake 110–150 °C (mainly classic g/i-line novolak resists; usually skipped for DUV/EUV): hardens resist for etch/implant resistance and adhesion'],
    ["'① 在光刻胶/芯轴 (mandrel) 上 ALD 保形沉积侧墙材料', '① ALD conformal spacer film over the mandrels'",
     "'① 在图形化芯轴 (mandrel，产线常为非晶硅/无定形碳) 上低温 ALD 保形沉积侧墙材料', '① Low-temperature ALD conformal spacer film over the patterned mandrels (typically a-Si or amorphous carbon)'"],
    ['② 低能 Ar⁺ 只去除改性层 → 每循环恰好一层，原子级精度、无损伤', '② 低能 Ar⁺ 只去除改性层 → 每循环约一个原子层，原子级精度、近乎无损伤'],
    ['② 快速退火：金属只与裸露的 Si/多晶硅反应生成硅化物，在 SiO₂/Si₃N₄ 侧墙上不反应 → 自对准',
     '② 快速退火：金属只与裸露的 Si/多晶硅反应生成硅化物，在 SiO₂/Si₃N₄ 侧墙上不反应 → 自对准（Ti/Co 去除未反应金属后再做第二步高温退火转低阻相）'],
    ['⑤ 源漏注入：多晶硅栅本身就是掩模 → 源漏与栅自动对准（1968 年硅栅技术的关键）',
     '⑤ 源漏掺杂：多晶硅栅本身作掩模 → 源漏与栅自对准（1968 年硅栅工艺最初用热扩散，后改用离子注入）'],
    ['⑤ S/D implant: the poly gate itself is the mask → source/drain self-aligned to the gate (the 1968',
     '⑤ S/D doping: the poly gate itself is the mask → source/drain self-aligned to the gate (diffused in 1968, implanted later; the'],
    ['② 选择性外延 SiGe (Ge 20–40%)', '② PMOS 源漏选择性外延 SiGe (Ge 20–40%)'],
    ['② Selective SiGe epi (20–40% Ge)', '② PMOS selective SiGe epi (20–40% Ge)'],
    ["'⑧ SiCN 盖层（防铜扩散/电迁移）→ 一层互连完成，重复 10–15 次', '⑧ SiCN cap (diffusion barrier) → one level done; repeat 10–15×'",
     "'⑩ SiCN 盖层（防铜扩散/电迁移）→ 一层互连完成，重复 10–15 次', '⑩ SiCN cap (Cu diffusion / electromigration barrier) → one level done; repeat 10–15×'"],
    ['        ecpPhase(3.5),\n        pCMP({}, 3),', '        num(ecpPhase(3.5), \'⑧\'),\n        num(pCMP({}, 3), \'⑨\'),'],
    ['  const ph = (zh, en, dur, o) => Object.assign({ cap: [zh, en], dur }, o || {});',
     '  const ph = (zh, en, dur, o) => Object.assign({ cap: [zh, en], dur }, o || {});\n  const num = (p, n) => Object.assign(p, { cap: [n + \' \' + p.cap[0], n + \' \' + p.cap[1]] });'],
    // backside power: fold headroom into ③, add dielectric liner, renumber
    ["P.from = S.top(); P.n = Math.max(0, deep - 3 - P.from); },\n        it: (S, k, P) => Ops.removeRow(S, P.from + k),",
     "P.from = S.top(); P.n = Math.max(0, deep - 3 - P.from) + 1; },\n        it: (S, k, P) => (k < P.n - 1 ? Ops.removeRow(S, P.from + k) : S.ensureHeadroom(26)),"],
    ["      ph('④ 腾出空间', '④ Make room', 0.4, { n: 1, it: (S) => S.ensureHeadroom(26) }),\n", ''],
    ["'⑤ 背面光刻：纳米硅通孔 (nTSV) 对准埋入电源轨', '⑤ Backside litho", "'④ 背面光刻：纳米硅通孔 (nTSV) 对准埋入电源轨', '④ Backside litho"],
    ["['⑥ 刻穿薄硅到达电源轨', '⑥ Etch through the thin Si to the power rails'], set('si', 'sio2'), 8, {}, fxPlasma('#9a7bff', 'HBr / CF₄'), 1.8), pStrip(1),",
     "['⑤ 刻穿薄硅到达电源轨', '⑤ Etch through the thin Si to the power rails'], set('si', 'sio2'), 8, {}, fxPlasma('#9a7bff', 'HBr / CF₄'), 1.8), pStrip(1),\n" +
     "      pDep(['⑥ ALD 保形沉积绝缘衬里：防止电源金属与硅衬底短路', '⑥ ALD conformal dielectric liner so the power metal cannot short to the Si'], M.sio2, 1, { conf: 1 }, fxGas('#b3e5fc', 'ALD SiO₂'), 1.4),\n" +
     "      pAniso(['⑥ 定向刻蚀打开孔底衬里，侧壁衬里保留', '⑥ Directional etch opens the liner at the via bottom; sidewall liner stays'], set('sio2'), 1, {}, fxPlasma('#9a7bff', 'CF₄'), 1.2),"],
    ["['⑦ 金属填充 + 背面粗电源网络：电源线", "['⑦ 阻挡层 + 金属填充 + 背面粗电源网络：电源线"],
    ["'⑦ Metal fill + thick backside power grid", "'⑦ Barrier + metal fill + thick backside power grid"],
  ],
  'js/anim/scenes.js': [
    ["'线圈自下而上移动：熔区后方结晶为单晶；杂质偏析到熔区被带走 → 极高纯度、低氧', 'Coil moves upward: single crystal freezes behind the zone;",
     "'底部接籽晶并缩颈，熔区相对棒自下而上扫过：后方沿籽晶取向结晶为单晶；杂质偏析到熔区被带走 → 极高纯度、低氧', 'Seeded with a Dash neck at the bottom, the molten zone travels up the rod: single crystal freezes behind it;"],
    ['首次实现固体放大', '首次实现固态放大'],
    ["'在引线框架/基板的焊盘上点导电银胶或焊料/烧结银', 'Dispense silver epoxy, solder or sintered silver on the lead-frame paddle'",
     "'在引线框架载片台 (die paddle) 或基板芯片位上点导电银胶、焊料或烧结银', 'Dispense silver epoxy, solder or sintered silver onto the lead-frame die paddle or substrate'"],
    ["'等离子活化 → 对准贴合：室温下 SiO₂–SiO₂ 先形成范德华/共价键', 'Plasma activation → align and contact: SiO₂–SiO₂ bonds form at room temperature'",
     "'等离子活化 → 对准贴合：室温下 SiO₂–SiO₂ 先以氢键/范德华力预键合', 'Plasma activation → align and contact: SiO₂–SiO₂ pre-bonds by hydrogen / van der Waals bonds at room temperature'"],
    ["'退火 (~200–400 °C)：铜受热膨胀填满间隙并互扩散 → 铜-铜直接键合，无凸点', 'Anneal (~200–400 °C): Cu expands, closes the gap and inter-diffuses → bumpless Cu–Cu bonds'",
     "'退火 (~200–400 °C)：SiO₂ 界面脱水缩合成共价键；铜受热膨胀填满间隙并互扩散 → 铜-铜直接键合，无凸点', 'Anneal (~200–400 °C): oxide forms covalent Si–O–Si bonds; Cu expands, closes the gap and inter-diffuses → bumpless Cu–Cu bonds'"],
    ["'互连间距可 <1–10 µm，密度比微凸点高 100×", "'互连间距约 1–10 µm（前沿 <1 µm），密度比微凸点高约 100×"],
    ["'Pitch <1–10 µm, ~100×", "'Pitch 1–10 µm (R&D below 1 µm), ~100×"],
    ["'按结果分档 (binning)：合格品按速度分级，不良品剔除 → 老化 (burn-in)、包装出货', 'Binning: good parts graded by speed, rejects scrapped → burn-in, pack and ship'",
     "'按结果分档 (binning)：合格品按速度分级，不良品剔除 → 包装出货（高可靠器件先老化 burn-in 再终测）', 'Binning: good parts graded by speed, rejects scrapped → pack and ship (high-reliability parts get burn-in before this final test)'"],
  ],
};
// US spelling (English strings only; these words never appear in identifiers)
const US = [[/Oxidise/g, 'Oxidize'], [/oxidise/g, 'oxidize'], [/centre/g, 'center'], [/aluminium/g, 'aluminum'], [/leveller/g, 'leveler'],
  [/vapour/g, 'vapor'], [/Demould/g, 'Demold'], [/catalyses/g, 'catalyzes'], [/recrystallises/g, 'recrystallizes'], [/moulding/g, 'molding'], [/mould/g, 'mold']];
let bad = 0;
for (const [f, list] of Object.entries(R)) {
  const p = path.join(root, f); let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of list) {
    const c = s.split(a).length - 1;
    if (c !== 1) { console.log(`!! ${f}: ${c} matches for: ${a.slice(0, 70)}`); bad++; continue; }
    s = s.replace(a, () => b);
  }
  for (const [re, b] of US) s = s.replace(re, b);
  fs.writeFileSync(p, s);
}
console.log(bad ? `${bad} misses` : 'all applied');
