# FabPath 芯路 — 半导体工艺实验室

[English](README.en.md) · **在线体验：<https://zkx1234567.github.io/semi-process-lab/>**

**FabPath 芯路**是一个纯静态、离线可用的交互式半导体制造工艺教学实验室，涵盖从 1947 年点接触晶体管到当代 GAA 纳米片、背面供电与 High-NA EUV 的完整工艺演进。每项工艺都配有动态剖面或矢量动画与结构化教学讲解，并提供可视化工艺链编排器与实时物理规则引擎，帮助学习者在动手搭流程的过程中理解各工序之间的材料、热预算与先后约束。

![screenshot](docs/screenshot.png)

## 核心功能

- **101 项工艺、14 大类别**：覆盖衬底制备、早期器件、清洗、氧化、掺杂、退火、薄膜沉积、光刻、刻蚀、平坦化、金属化、器件模块、封装测试，以及 **13 项尚未量产的前沿研究工艺**（超透镜、CFET、二维半导体、碳纳米管 CMOS 等，均附 Science / Nature 系列原始文献）。每项工艺均包含动画演示及 9 项文字讲解：简介、原理、关键步骤、优点、缺点、历史沿革、应用场景、典型参数与学习提示。
- **双引擎动画系统**：
  - **元胞剖面模拟器**：驱动绝大多数晶圆工艺，模拟带台阶覆盖率的薄膜沉积、各向同性/各向异性刻蚀、类 Deal–Grove 热氧化（含鸟嘴效应）、离子注入射程与扩散、CMP 平坦化及光刻曝光显影。
  - **18 个独立矢量场景**：专门演示拉晶生长、晶圆制备、早期分立器件、后段封装测试，以及 STM 原子级光刻和双光子 3D 打印。
- **交互式工艺链编排与规则检查**：自由挑选工艺组成流水线、拖拽调整顺序并设置工艺参数（材料、掺杂类型、掩模图形）；内置规则引擎实时校验流程，按错误 / 警告 / 提示分级指出物理原因并给出具体修改建议。整条工艺链在同一累积晶圆剖面上连续动画演示，并生成逐步缩略图。
- **14 套内置教学预设**：包含 8 套历史代表流程（1959 平面工艺双极晶体管、1971 硅栅 MOS、1985 1.2 µm CMOS、1995 0.35 µm CMOS、2001 130 nm 铜双大马士革、2011 22 nm FinFET + HKMG、2025 2 nm GAA + 背面供电、MEMS）、3 套刻意埋设错误的纠错教学预设，以及 3 套前沿研究流程（二维 MoS₂ 晶体管 + 铋半金属接触、晶圆级可见光超透镜、铜互连上单片堆叠 CNT CMOS）。
- **双语与零依赖离线运行**：界面支持中文 / English 一键切换（也可通过 `?lang=en` 直接打开英文版）。纯静态 HTML/JS，无需构建步骤、无外部依赖，双击 `index.html` 即可离线运行。

## 快速开始

### 直接离线运行

克隆或下载本仓库后，直接双击打开根目录下的 `index.html` 即可使用。若希望直接以英文界面启动，在地址栏追加 `?lang=en`。

### 本地开发服务与测试

开发或调试时，可使用内置无缓存静态服务器：

```bash
python dev/serve.py
```

如需单独预览所有工艺动画，可在浏览器中打开 `dev/gallery.html`。

运行自动化测试（需 Node.js 18+）：

```bash
node tests/engine.test.js
node tests/anim.smoke.js
```

## 工艺链编排器使用指南

1. **选择或搭建流程**：从顶部加载 8 套历史流程、3 套纠错预设或 3 套前沿研究流程之一，或从左侧工艺目录将任意工序加入右侧工艺链。
2. **在流程框图上拖放**：页首的工艺流程框图以带箭头的方框显示整条链；把左侧工艺库中的工艺直接拖到框图上（可插在任意两步之间），拖动方框即可重排，拖回工艺库即可删除；也可用方框上的 ← → ＋ ✕ 按钮或键盘操作。在方框上切换参数（如沉积材料、掺杂类型 `p`/`n`、曝光掩模图形等）。出错的步骤会以红/黄/蓝边框和徽标直接标在框图上。
3. **实时查看规则诊断与累积动画**：规则引擎会即时检查整个流水线，并在下方以累积剖面动画和逐步缩略图呈现每一步对晶圆结构的影响。

常见校验示例（涵盖无 TaN/Ta 阻挡层直接镀铜、离子注入未激活退火、晶圆带胶进高温炉管、镀铝后执行高温步骤、化学放大胶漏做 PEB、KOH 仅用光刻胶作掩模、先划片后背面减薄等）：

- **错误 — 铜互连缺少阻挡层**
  - 原因：铜会扩散进入 Si/SiO₂，形成深能级陷阱并增加漏电。籽晶层和镀铜都需要连续的扩散阻挡层。
  - 建议：在 Cu 籽晶层之前插入 TaN/Ta 溅射或 TaN ALD。
- **错误 — 带光刻胶进入高温工艺**
  - 原因：该步骤的代表温度高于约 200 °C，普通光刻胶会软化、碳化或放气，污染晶圆和设备。
  - 建议：在高温工艺前去胶。需要保留图案时，先将其转移到无机硬掩模。
- **错误 — 铝金属化后超出热预算**
  - 原因：铝金属化后超过约 450 °C 会加剧硅向铝中溶解，铝填入空洞形成尖刺并穿透浅结；Al–Si 共晶熔点约 577 °C（纯铝约 660 °C）。
  - 建议：把高温工艺移到镀铝之前，或换成已验证的低温工艺。

## 前沿研究工艺（未量产）

“前沿研究工艺”类别收录已在顶刊发表、但**尚未进入大规模量产**的工艺。每项都有动画、9 项讲解、成熟度标签和可点击的 DOI 文献链接；工艺链规则引擎也为它们加入了专门的物理约束（如铋熔点 271 °C、超透镜衬底在可见光下需透明、外延石墨烯必须从 SiC 衬底开始等），并附带研究型预设流程。文中数字均以所引论文报道为准。

| 工艺 | 年份 | 成熟度 | 参考文献 |
|---|---|---|---|
| 超透镜：ALD 反向填充 TiO₂ 纳米柱 | 2016 | 实验室 / 小批量 | M. Khorasaninejad, W. T. Chen, R. C. Devlin, J. Oh, A. Y. Zhu, F. Capasso *Metalenses at visible wavelengths: Diffraction-limited focusing and subwavelength resolution imaging*. Science 352, 1190–1194 (2016). [doi:10.1126/science.aaf6644](https://doi.org/10.1126/science.aaf6644) |
| 晶圆级纳米压印超透镜 | 2023 | 中试（消费电子导入中） | J. Kim, J. Seong, W. Kim, et al., J. Rho *Scalable manufacturing of high-index atomic layer–polymer hybrid metasurfaces for metaphotonics in the visible*. Nature Materials 22, 474–481 (2023). [doi:10.1038/s41563-023-01485-5](https://doi.org/10.1038/s41563-023-01485-5) |
| 嵌段共聚物定向自组装 (DSA) | 2012 | 研发 / 先导线评估 | C. M. Bates, T. Seshimo, M. J. Maher, et al., C. G. Willson *Polarity-switching top coats enable orientation of sub-10-nm block copolymer domains*. Science 338, 775–779 (2012). [doi:10.1126/science.1226046](https://doi.org/10.1126/science.1226046) |
| 区域选择性原子层沉积 (AS-ALD) | 2019 | 研发 / 早期导入 | A. J. M. Mackus, M. J. M. Merkx, W. M. M. Kessels *From the bottom-up: toward area-selective atomic layer deposition with high selectivity*. Chemistry of Materials 31, 2–12 (2019). [doi:10.1021/acs.chemmater.8b03454](https://doi.org/10.1021/acs.chemmater.8b03454) |
| 互补场效应晶体管堆叠 (CFET) | 2022 | 研发（预计 A5 节点以后） | L. Tong, J. Wan, et al., W. Bao, P. Zhou *Heterogeneous complementary field-effect transistors based on silicon and molybdenum disulfide*. Nature Electronics (2022). [doi:10.1038/s41928-022-00881-0](https://doi.org/10.1038/s41928-022-00881-0) |
| 晶圆级单晶二维 MoS₂ 生长 | 2025 | 研究阶段 | D. Moon, W. Lee, C. Lim, et al., G.-H. Lee *Hypotaxy of wafer-scale single-crystal transition metal dichalcogenides*. Nature 638, 957–964 (2025). [doi:10.1038/s41586-024-08492-9](https://doi.org/10.1038/s41586-024-08492-9)<br>M. Ao, X. Zhou, et al., P. Zhou, W. Bao *A RISC-V 32-bit microprocessor based on two-dimensional semiconductors*. Nature 640, 654–661 (2025). [doi:10.1038/s41586-025-08759-9](https://doi.org/10.1038/s41586-025-08759-9) |
| 半金属铋接触二维沟道 | 2021 | 研究阶段 | P.-C. Shen, C. Su, Y. Lin, et al., J. Kong *Ultralow contact resistance between semimetal and monolayer semiconductors*. Nature 593, 211–217 (2021). [doi:10.1038/s41586-021-03472-9](https://doi.org/10.1038/s41586-021-03472-9) |
| 碳纳米管 CMOS | 2019 | 研究 / 代工厂试产 | G. Hills, C. Lau, A. Wright, et al., M. M. Shulaker *Modern microprocessor built from complementary carbon nanotube transistors*. Nature 572, 595–602 (2019). [doi:10.1038/s41586-019-1493-8](https://doi.org/10.1038/s41586-019-1493-8) |
| 石墨烯远程外延与层转移 | 2017 | 研究阶段 | Y. Kim, S. S. Cruz, K. Lee, et al., J. Kim *Remote epitaxy through graphene enables two-dimensional material-based layer transfer*. Nature 544, 340–343 (2017). [doi:10.1038/nature22053](https://doi.org/10.1038/nature22053) |
| SiC 上半导体外延石墨烯 | 2024 | 研究阶段 | J. Zhao, P. Ji, Y. Li, et al., W. A. de Heer, L. Ma *Ultrahigh-mobility semiconducting epitaxial graphene on silicon carbide*. Nature 625, 60–65 (2024). [doi:10.1038/s41586-023-06811-0](https://doi.org/10.1038/s41586-023-06811-0) |
| 薄膜铌酸锂光子芯片 | 2018 | 小批量 / 快速产业化 | C. Wang, M. Zhang, X. Chen, et al., M. Lončar *Integrated lithium niobate electro-optic modulators operating at CMOS-compatible voltages*. Nature 562, 101–104 (2018). [doi:10.1038/s41586-018-0551-y](https://doi.org/10.1038/s41586-018-0551-y) |
| STM 氢脱附原子级光刻 | 2012 | 研究（量子器件） | M. Fuechsle, J. A. Miwa, S. Mahapatra, et al., M. Y. Simmons *A single-atom transistor*. Nature Nanotechnology 7, 242–246 (2012). [doi:10.1038/nnano.2012.21](https://doi.org/10.1038/nnano.2012.21)<br>M. Kiczynski, S. K. Gorman, H. Geng, et al., M. Y. Simmons *Engineering topological states in atom-based semiconductor quantum dots*. Nature 606, 694–699 (2022). [doi:10.1038/s41586-022-04706-0](https://doi.org/10.1038/s41586-022-04706-0) |
| 双光子 / 双色光片 3D 纳米打印 | 2022 | 小批量（微光学、超材料） | V. Hahn, P. Rietz, F. Hermann, et al., M. Wegener *Light-sheet 3D microprinting via two-colour two-step absorption*. Nature Photonics 16, 784–791 (2022). [doi:10.1038/s41566-022-01081-0](https://doi.org/10.1038/s41566-022-01081-0) |

## 工艺列表（按类别）

共 101 项工艺，类别 ID 定义见 [`data/catalog.js`](data/catalog.js)：

- **衬底制备 (`wafer`, 4)**：直拉法单晶生长 (CZ) · 区熔法单晶生长 (FZ) · 切片、研磨与抛光 · SOI 智能剥离 (Smart Cut)
- **早期器件工艺 (`historic`, 5)**：点接触晶体管 · 生长结工艺 · 合金结工艺 · 台面晶体管工艺 · 平面工艺 (Hoerni)
- **清洗 (`clean`, 4)**：RCA 标准清洗 · SPM 食人鱼清洗 · HF 稀释漂洗去自然氧化层 · 单片兆声/喷淋清洗
- **氧化 (`oxid`, 3)**：干氧热氧化 · 湿氧热氧化 · 快速热氧化 / 原位水汽生成 (ISSG)
- **掺杂 (`doping`, 3)**：热扩散掺杂（预淀积+推进） · 离子注入 · 等离子体浸没掺杂 (PLAD)
- **退火 (`anneal`, 3)**：炉管退火 · 快速热退火 (RTA/尖峰退火) · 激光/毫秒退火
- **薄膜沉积 (`depo`, 14)**：热蒸发镀膜 · 电子束蒸发 · 硅气相外延 (VPE) · 常压化学气相沉积 (APCVD) · 低压化学气相沉积 (LPCVD) · 磁控溅射 (PVD) · 等离子体增强 CVD (PECVD) · 分子束外延 (MBE) · 金属有机化学气相沉积 (MOCVD) · 旋涂玻璃/旋涂介质 (SOG/SOD) · 高密度等离子体 CVD (HDP-CVD) · 原子层沉积 (ALD) · CVD 钨填充 · 电化学镀铜 (ECP)
- **光刻 (`litho`, 19)**：HMDS 增粘处理 · 旋涂光刻胶 · 前烘（软烘） · 接触/接近式曝光 · 1:1 投影扫描曝光 · g 线步进曝光 (436 nm) · i 线步进曝光 (365 nm) · KrF 深紫外扫描 (248 nm) · ArF 干式扫描 (193 nm) · ArF 浸没式 (193i) · 极紫外光刻 (EUV 13.5 nm) · 高数值孔径 EUV (0.55 NA) · 电子束直写 · 纳米压印光刻 · 曝光后烘 (PEB) · 显影 · 坚膜（后烘） · 自对准双重图形 (SADP/SAQP) · 去胶（等离子灰化/湿法）
- **刻蚀 (`etch`, 7)**：湿法各向同性刻蚀 (BOE/HF) · KOH 各向异性湿法刻蚀 · 桶式等离子体刻蚀 · 反应离子刻蚀 (RIE) · 高密度等离子体刻蚀 (ICP) · 深反应离子刻蚀 (Bosch) · 原子层刻蚀 (ALE)
- **平坦化 (`planar`, 3)**：BPSG 高温回流 · SOG 回刻平坦化 · 化学机械抛光 (CMP)
- **金属化 (`metal`, 2)**：自对准硅化物 (Salicide) · 合金化烧结 (Forming-gas)
- **器件模块 (`module`, 10)**：局部氧化隔离 (LOCOS) · 浅沟槽隔离 (STI) · 自对准多晶硅栅 · LDD 与侧墙 · 应变硅：SiGe 源漏 · 高k金属栅（后栅/替代栅） · FinFET 鳍形成 · GAA 纳米片环栅 · 铜双大马士革互连 · 背面供电 (BSPDN)
- **前沿研究工艺 (`frontier`, 13)**：超透镜：ALD 反向填充 TiO₂ 纳米柱 · 晶圆级纳米压印超透镜 · 嵌段共聚物定向自组装 (DSA) · 区域选择性原子层沉积 (AS-ALD) · 互补场效应晶体管堆叠 (CFET) · 晶圆级单晶二维 MoS₂ 生长 · 半金属铋接触二维沟道 · 碳纳米管 CMOS · 石墨烯远程外延与层转移 · SiC 上半导体外延石墨烯 · 薄膜铌酸锂光子芯片 · STM 氢脱附原子级光刻 · 双光子 / 双色光片 3D 纳米打印
- **封装与测试 (`backend`, 11)**：晶圆针测 (CP) · 背面减薄 · 砂轮划片 · 激光隐形切割 · 装片（芯片粘接） · 引线键合 · 倒装焊 (C4 凸点) · 硅通孔 (TSV) · 混合键合 · 塑封 · 成品测试 (FT)

## 项目结构

```text
.
├── index.html                  # 应用入口（可双击离线打开）
├── css/
│   └── style.css               # 全局与组件样式
├── js/
│   ├── app.js                  # 交互界面与工艺链编排器
│   ├── engine.js               # 工艺链状态机、物理规则引擎与教学预设
│   ├── ui-strings.js           # 中英文界面文案
│   └── anim/
│       ├── sim.js              # 元胞剖面物理模拟器
│       ├── render.js           # 剖面渲染器
│       ├── processes.js        # 各工艺在剖面模拟器中的动作定义
│       ├── scenes.js           # 16 个独立矢量动画场景
│       └── player.js           # 动画播放器与时间轴控制
├── data/
│   ├── catalog.js              # 101 项工艺目录、14 个类别与材料定义
│   ├── text.zh.js              # 中文工艺讲解文本
│   └── text.en.js              # 英文工艺讲解文本
├── tests/
│   ├── engine.test.js          # 规则引擎单元测试（Node 18+）
│   └── anim.smoke.js           # 动画冒烟测试（Node 18+）
├── docs/
│   ├── ARCHITECTURE.md         # 架构说明文档
│   ├── REVIEW-codex.md         # Codex 对引擎与动画代码的交叉审查
│   ├── REVIEW-agy.md           # Antigravity 对技术内容与双语文字的交叉审查
│   └── briefs/                 # 三方协作的任务简报与辅助脚本
└── dev/
    ├── gallery.html            # 全部动画预览画廊
    ├── sheet.html              # 动画缩略图总览
    └── serve.py                # 本地无缓存开发服务器
```

## 如何新增一项工艺

1. **注册目录条目**：在 `data/catalog.js` 的 `PROCESSES` 中添加条目（包含唯一 `id`、所属 `cat`、`year`、中英文 `name`、`view` 为 `'xsec'` 或 `'scene'` 以及可选 `params`）。
2. **编写双语讲解**：在 `data/text.zh.js` 和 `data/text.en.js` 中按相同 `id` 补充简介、原理、关键步骤、优缺点、历史、应用、典型参数与学习提示。
3. **实现动画定义**：剖面类工艺（`'xsec'`）在 `js/anim/processes.js` 中添加步骤操作；独立场景类工艺（`'scene'`）在 `js/anim/scenes.js` 中实现矢量场景。
4. **补充规则检查（可选）**：如该工艺引入新的温度、材料或顺序约束，在 `js/engine.js` 中添加状态更新与诊断规则，并在 `tests/engine.test.js` 中补充对应测试；最后运行 `node tests/engine.test.js` 和 `node tests/anim.smoke.js` 验证。

## 致谢

本项目由三位 AI 协作者分工构建并互相交叉审查完成：

- **Claude (Anthropic)**：动画系统、元胞剖面模拟器与整体集成
- **Codex (OpenAI)**：工艺规则引擎、用户界面与测试套件
- **Antigravity (Google Gemini)**：全部 101 项工艺的双语教学讲解文本与技术审校

交叉审查记录见 [`docs/REVIEW-codex.md`](docs/REVIEW-codex.md) 与 [`docs/REVIEW-agy.md`](docs/REVIEW-agy.md)。

## 免责声明

本项目中的晶圆剖面动画均为教学示意模型，不按真实几何比例绘制，亦非 TCAD 物理仿真工具；工艺链规则引擎采用简化后的教学规则。如需从事实际工艺研发、流片或工程决策，请务必对照专业教材、工艺规范与实测数据核验。

## 许可证

本项目基于 MIT 许可证开源。
