'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const catalog = require('../data/catalog.js');
const engine = require('../js/engine.js');

const withParam = (id, key, value) => ({ id, params: { [key]: value } });
const mat = (id, material) => withParam(id, 'material', material);
const mask = (id, pattern) => withParam(id, 'mask', pattern);
const wafer = ['cz_growth', 'wafer_prep'];
const cleanWafer = [...wafer, 'rca_clean'];
const resist = ['spin_coat', 'soft_bake'];
const pattern = [...resist, 'contact_aligner', 'develop'];
const oxideMask = ['wet_oxidation', ...pattern, 'wet_etch', 'resist_strip'];
const liner = mat('sputtering', 'tan');
const seed = mat('sputtering', 'cuseed');
const copper = [liner, seed, 'electroplating'];
const al = mat('sputtering', 'al');
const padCap = mat('pecvd', 'si3n4');
const padOpening = [...resist, mask('i_line_stepper', 'holes'), 'develop', 'rie', 'resist_strip'];
const rmg = [...cleanWafer, 'poly_gate', 'pecvd', 'cmp', 'hkmg_rmg'];
const packaged = ['wafer_probe', 'backgrinding', 'blade_dicing', 'die_attach',
  'wire_bonding', 'molding', 'final_test'];
const researchPreset = preset => preset.steps.some(step => catalog.byId[step.id].frontier);

function validate(steps, lang = 'en') {
  return engine.validate(steps.map(step => typeof step === 'string' ? { id: step } : step), lang);
}

function expectIssue(steps, code, severity, index) {
  const en = validate(steps);
  const zh = validate(steps, 'zh');
  const matches = issue => issue.code === code && (index === undefined || issue.index === index);
  const found = en.issues.find(matches);
  const localized = zh.issues.find(matches);
  assert.ok(found, `Expected ${code}, received ${en.issues.map(issue => issue.code).join(', ')}`);
  assert.ok(localized);
  assert.equal(found.severity, severity);
  assert.equal(localized.severity, severity);
  assert.match(localized.message, /[\u3400-\u9fff]/);
  assert.match(localized.hint, /[\u3400-\u9fff]/);
  assert.match(found.message, /[a-zA-Z]/);
  assert.match(found.hint, /[a-zA-Z]/);
}

function absent(steps, ...codes) {
  const result = validate(steps);
  for (const code of codes) assert.ok(!result.issues.some(issue => issue.code === code), `Unexpected ${code}`);
  return result;
}

let passed = 0;
function test(name, run) {
  try {
    run();
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

test('exports match the catalog and work in a browser without CommonJS', () => {
  const directory = path.resolve(__dirname, '..');
  const context = vm.createContext({ window: {} });
  for (const file of ['data/catalog.js', 'js/ui-strings.js', 'js/engine.js']) {
    vm.runInContext(fs.readFileSync(path.join(directory, file), 'utf8'), context, { filename: file });
  }
  assert.ok(context.window.FabEngine.validate([], 'en').ok);
  assert.equal(context.window.FabCatalog.PROCESSES.length, catalog.PROCESSES.length);
  assert.deepEqual(Object.keys(context.window.FabUIStrings.en).sort(), Object.keys(context.window.FabUIStrings.zh).sort());
  for (const process of catalog.PROCESSES) {
    const defaults = engine.defaultParams(process.id);
    for (const [key, values] of Object.entries(engine.paramOptions(process.id))) assert.equal(defaults[key], values[0]);
  }
  assert.deepEqual(engine.defaultParams('euv'), { mask: 'lines' });
  assert.deepEqual(engine.paramOptions('euv').mask, ['lines', 'wide', 'holes', 'trench']);
  assert.deepEqual(engine.defaultParams('thermal_diffusion'), { dopant: 'p' });
  assert.deepEqual(engine.defaultParams('sputtering'), { material: 'al' });
  assert.deepEqual(engine.defaultParams('cmp'), {});
});

test('empty, bad and duplicate steps still return an aligned best-effort trace', () => {
  expectIssue([], 'empty_chain', 'info', -1);
  expectIssue(['toString', 'wafer_prep'], 'unknown_step', 'error', 0);
  expectIssue([...wafer, mat('sputtering', 'unknown')], 'invalid_param', 'error');
  expectIssue([...wafer, withParam('sputtering', 'mask', 'wide')], 'invalid_param', 'error');
  expectIssue([...wafer, 'ion_implant', withParam('ion_implant', 'dopant', 'n')], 'duplicate_step', 'info', 3);
  absent([...wafer, mask('euv', 'lines'), mask('euv', 'holes')], 'duplicate_step');
  const result = validate(['unknown', 'wafer_prep', 'spin_coat', 'develop', 'resist_strip']);
  assert.equal(result.states.length, 5);
  assert.equal(result.ok, false);
  assert.equal(result.states[1].substrate, 'wafer');
  assert.equal(result.states[2].resist.coated, true);
  assert.equal(result.states[4].resist, null);
  assert.ok(result.issues.some(issue => issue.index === 3 && issue.code === 'develop_without_exposure'));
});

test('wafer preparation, substrate availability and Smart Cut order', () => {
  for (const id of ['dry_oxidation', 'soi_smartcut', 'mesa', 'planar_process', 'gaa_nanosheet', 'tsv']) {
    expectIssue([id], 'need_wafer', 'error', 0);
  }
  expectIssue(['wafer_prep'], 'need_ingot', 'error');
  expectIssue([...wafer, 'wet_oxidation', 'soi_smartcut'], 'soi_before_device', 'error');
  expectIssue([...wafer, 'soi_smartcut', 'soi_smartcut'], 'soi_before_device', 'error');
  const legal = validate(['fz_growth', 'wafer_prep', 'rca_clean', 'soi_smartcut', 'wet_oxidation']);
  assert.ok(legal.ok);
  assert.equal(legal.states[0].substrate, 'ingot');
  assert.equal(legal.states[3].soi, true);
});

test('historic device macros are terminal for wafer processing', () => {
  for (const id of ['point_contact', 'grown_junction', 'alloy_junction', 'mesa', 'planar_process']) {
    const start = ['mesa', 'planar_process'].includes(id) ? [...wafer, id] : [id];
    assert.equal(validate(start).ok, true);
    expectIssue([...start, 'wet_oxidation'], 'historic_finished', 'error');
    expectIssue([...start, 'cz_growth', 'wafer_prep', 'wet_oxidation'], 'historic_finished', 'error', start.length + 2);
  }
  assert.ok(validate(['cz_growth', 'grown_junction', 'final_test']).ok);
  expectIssue(['fz_growth', 'grown_junction'], 'grown_junction_order', 'error', 1);
  expectIssue([{}, 'grown_junction'], 'grown_junction_order', 'error', 1);
  expectIssue([...wafer, 'grown_junction'], 'grown_junction_order', 'error');
});

test('resist coating, bakes, exposure and stripping', () => {
  expectIssue([...wafer, 'hmds_prime', 'soft_bake'], 'bake_without_resist', 'warning');
  expectIssue([...wafer, 'spin_coat', 'hmds_prime'], 'hmds_over_resist', 'warning');
  expectIssue([...wafer, 'spin_coat', 'spin_coat'], 'resist_recoat', 'warning');
  expectIssue([...wafer, 'projection_1x'], 'expose_without_resist', 'error');
  expectIssue([...wafer, 'spin_coat', 'g_line_stepper'], 'expose_without_soft_bake', 'warning');
  expectIssue([...wafer, ...resist, 'g_line_stepper', 'i_line_stepper'], 'double_exposure', 'warning');
  expectIssue([...wafer, ...resist, 'g_line_stepper', 'soft_bake'], 'soft_bake_late', 'warning');
  expectIssue([...wafer, ...pattern, 'i_line_stepper'], 'expose_after_develop', 'warning');
  expectIssue([...wafer, ...resist, 'develop'], 'develop_without_exposure', 'error');
  expectIssue([...wafer, ...resist, 'hard_bake'], 'hard_bake_order', 'warning');
  expectIssue([...wafer, 'resist_strip'], 'strip_without_resist', 'warning');
  expectIssue([...wafer, ...resist], 'resist_at_end', 'warning', 3);
  const good = validate([...wafer, 'hmds_prime', ...pattern, 'hard_bake', 'resist_strip']);
  assert.deepEqual(good.issues, []);
  assert.equal(good.states[3].resist.primed, true);
  assert.equal(good.states[7].resist.hardBaked, true);
});

test('PEB is required after the last CAR exposure but optional for conventional resist', () => {
  for (const tool of ['krf_scanner', 'arf_dry', 'arf_immersion', 'euv', 'high_na_euv']) {
    expectIssue([...wafer, ...resist, tool, 'develop'], 'missing_peb', 'error');
    absent([...wafer, ...resist, tool, 'peb', 'develop'], 'missing_peb');
    expectIssue([...wafer, ...resist, tool, 'peb', tool, 'develop'], 'missing_peb', 'error');
  }
  for (const tool of ['contact_aligner', 'projection_1x', 'g_line_stepper', 'i_line_stepper', 'ebeam_litho']) {
    expectIssue([...wafer, tool], 'expose_without_resist', 'error');
    absent([...wafer, ...resist, tool, 'develop'], 'missing_peb');
  }
  expectIssue([...wafer, ...resist, 'peb', 'euv'], 'peb_order', 'warning');
});

test('nanoimprint and SADP transfer pattern without a duplicate develop', () => {
  expectIssue([...wafer, 'nanoimprint'], 'imprint_without_resist', 'error');
  expectIssue([...wafer, 'spin_coat', 'nanoimprint', 'develop'], 'imprint_develop', 'warning');
  expectIssue([...wafer, ...resist, 'sadp'], 'sadp_mandrel', 'error');
  absent([...wafer, 'spin_coat', 'nanoimprint', 'rie'], 'blanket_etch');
  const transferred = absent([...wafer, ...pattern, 'sadp', 'icp_etch'], 'sadp_mandrel', 'blanket_etch', 'resist_at_end');
  assert.equal(transferred.states.at(-1).films[0].material, 'hardmask');
});

test('resist cannot survive representative high-temperature processes', () => {
  for (const id of ['dry_oxidation', 'rto_issg', 'thermal_diffusion', 'furnace_anneal', 'rta',
    'laser_anneal', 'lpcvd', 'apcvd', 'pecvd', 'si_epitaxy', 'hdp_cvd', 'mbe', 'mocvd', 'spin_on_glass',
    'bpsg_reflow', 'locos', 'hkmg_rmg', 'gaa_nanosheet']) {
    expectIssue([...wafer, 'spin_coat', id], 'hot_with_resist', 'error');
  }
  absent([...wafer, ...pattern, 'resist_strip', 'wet_oxidation'], 'hot_with_resist');
});

test('aluminum, copper, NiSi and front-end furnace budgets', () => {
  expectIssue([...cleanWafer, al, 'dry_oxidation'], 'al_thermal_budget', 'error');
  expectIssue([...cleanWafer, ...copper, 'cmp', 'rta'], 'cu_thermal_budget', 'error');
  expectIssue([...cleanWafer, mat('salicide', 'ni'), 'rta'], 'nisi_thermal_budget', 'warning');
  expectIssue([...cleanWafer, mat('sputtering', 'ti'), 'lpcvd'], 'metal_in_furnace', 'error');
  expectIssue([...cleanWafer, liner, seed, 'apcvd'], 'cu_thermal_budget', 'error');
  expectIssue([...cleanWafer, 'sintering'], 'sinter_no_metal', 'warning');
  absent([...cleanWafer, al, 'sintering', 'pecvd'], 'al_thermal_budget', 'metal_in_furnace');
  absent([...cleanWafer, ...copper, 'cmp', 'hdp_cvd'], 'cu_thermal_budget');
  absent([...cleanWafer, mat('salicide', 'co'), 'rta'], 'nisi_thermal_budget');
});

test('wet chemistry checks exposed metal and ignores buried layers', () => {
  expectIssue([...cleanWafer, al, 'rca_clean'], 'clean_exposed_metal', 'error');
  expectIssue([...cleanWafer, ...copper, 'piranha_clean'], 'clean_exposed_metal', 'error');
  expectIssue([...cleanWafer, al, 'wet_etch'], 'hf_on_al', 'warning');
  expectIssue([...cleanWafer, al, 'hf_dip'], 'hf_on_al', 'warning');
  absent([...cleanWafer, al, ...pattern, 'wet_etch', 'resist_strip'], 'hf_on_al');
  absent([...cleanWafer, al, padCap, 'piranha_clean'], 'clean_exposed_metal');
  expectIssue([...cleanWafer, al, padCap, ...pattern, 'rie', 'resist_strip', 'rca_clean'], 'clean_exposed_metal', 'error');
  absent([...cleanWafer, al, 'megasonic_clean'], 'clean_exposed_metal');
});

test('front-end cleans and HF-last use the surface history', () => {
  for (const contaminant of [wafer, [...cleanWafer, ...pattern, 'resist_strip'], [...cleanWafer, 'cmp'],
    [...cleanWafer, 'rie'], [...cleanWafer, 'ion_implant']]) {
    expectIssue([...contaminant, 'lpcvd'], 'pre_furnace_clean', 'warning');
    absent([...contaminant, 'megasonic_clean', 'lpcvd'], 'pre_furnace_clean');
  }
  expectIssue([...cleanWafer, 'si_epitaxy'], 'epi_hf_last', 'warning');
  expectIssue([...cleanWafer, 'hf_dip', 'piranha_clean', 'si_epitaxy'], 'epi_hf_last', 'warning');
  expectIssue([...cleanWafer, 'dry_oxidation', 'hf_dip', 'si_epitaxy'], 'epi_silicon', 'error');
  absent([...cleanWafer, 'hf_dip', 'si_epitaxy'], 'pre_furnace_clean', 'epi_hf_last', 'epi_silicon');
});

test('implant and PLAD activation, patterned diffusion and resist blocking', () => {
  for (const id of ['ion_implant', 'plasma_doping']) {
    expectIssue([...cleanWafer, id], 'implant_at_end', 'warning', 3);
    expectIssue([...cleanWafer, id, al], 'implant_before_metal', 'error', 4);
    absent([...cleanWafer, id, al], 'implant_at_end');
    for (const anneal of ['furnace_anneal', 'rta', 'laser_anneal', 'dry_oxidation']) {
      absent([...cleanWafer, id, 'rca_clean', anneal, al], 'implant_before_metal', 'implant_at_end');
    }
    expectIssue([...cleanWafer, 'spin_coat', id], 'doping_undeveloped_resist', 'error');
  }
  expectIssue([...wafer, 'spin_coat', 'thermal_diffusion'], 'doping_undeveloped_resist', 'error');
  expectIssue([...cleanWafer, 'thermal_diffusion'], 'blanket_diffusion', 'warning');
  absent([...cleanWafer, ...oxideMask, 'rca_clean', 'thermal_diffusion'], 'blanket_diffusion');
  expectIssue([...wafer, ...pattern, 'ion_implant', 'rta'], 'implant_at_end', 'warning');
  expectIssue([...cleanWafer, 'ion_implant', 'bpsg_reflow'], 'implant_at_end', 'warning');
  absent([...cleanWafer, 'ion_implant', mat('apcvd', 'bpsg'), 'bpsg_reflow', al],
    'implant_before_metal', 'implant_at_end');
});

test('etch targeting, hard masks and isotropic fine-pattern transfer', () => {
  expectIssue([...cleanWafer, 'rie'], 'blanket_etch', 'warning');
  expectIssue([...cleanWafer, 'wet_etch'], 'nothing_to_etch', 'error');
  expectIssue(['rie'], 'nothing_to_etch', 'error');
  expectIssue([...cleanWafer, ...pattern, 'koh_etch'], 'koh_hard_mask', 'error');
  expectIssue([...cleanWafer, 'wet_oxidation', ...pattern, 'koh_etch'], 'koh_silicon', 'error');
  absent([...cleanWafer, ...oxideMask, 'koh_etch', 'drie_bosch'], 'blanket_etch', 'koh_hard_mask', 'koh_silicon', 'nothing_to_etch');
  expectIssue([...cleanWafer, 'dry_oxidation', ...resist, 'euv', 'peb', 'develop', 'barrel_plasma'],
    'isotropic_fine_etch', 'warning');
  absent([...cleanWafer, ...pattern, 'barrel_plasma'], 'isotropic_fine_etch');
});

test('CMP, BPSG reflow and SOG etch-back require appropriate deposited surfaces', () => {
  expectIssue([...cleanWafer, 'cmp'], 'cmp_without_film', 'warning');
  expectIssue([...cleanWafer, 'pecvd', 'cmp', 'cmp'], 'cmp_without_film', 'warning');
  absent([...cleanWafer, 'pecvd', 'cmp'], 'cmp_without_film');
  expectIssue([...cleanWafer, 'apcvd', 'bpsg_reflow'], 'reflow_bpsg', 'error');
  expectIssue([...cleanWafer, al, mat('apcvd', 'bpsg'), 'bpsg_reflow'], 'reflow_after_metal', 'error');
  absent([...cleanWafer, mat('apcvd', 'bpsg'), 'bpsg_reflow'], 'reflow_bpsg', 'reflow_after_metal');
  expectIssue([...cleanWafer, 'sog_etchback'], 'etchback_sog', 'error');
  absent([...cleanWafer, 'spin_on_glass', 'sog_etchback'], 'etchback_sog');
});

test('copper has a liner and seed sequence, overburden removal, and an etch restriction', () => {
  expectIssue([...cleanWafer, seed], 'copper_barrier', 'error');
  expectIssue([...cleanWafer, seed, 'electroplating'], 'copper_barrier', 'error', 4);
  expectIssue([...cleanWafer, liner, 'electroplating'], 'copper_seed', 'error');
  expectIssue([...cleanWafer, liner, padCap, seed], 'copper_barrier', 'error');
  expectIssue([...cleanWafer, ...copper], 'copper_cmp_at_end', 'warning');
  expectIssue([...cleanWafer, ...copper, padCap, 'cmp'], 'copper_cmp_at_end', 'warning');
  expectIssue([...cleanWafer, ...copper, ...pattern, 'rie'], 'copper_dry_etch', 'error');
  expectIssue([...cleanWafer, ...copper, 'icp_etch'], 'copper_dry_etch', 'error');
  for (const barrier of [liner, mat('ald', 'tan')]) {
    const polished = absent([...cleanWafer, ...oxideMask, barrier, seed, 'electroplating', 'cmp'],
      'copper_barrier', 'copper_seed', 'copper_cmp_at_end');
    assert.equal(polished.states.at(-2).films[0].patterned, false);
    assert.equal(polished.states.at(-1).films[0].material, 'cu');
    assert.equal(polished.states.at(-1).films[0].patterned, true);
  }
});

test('tungsten and salicide check liner, exposed silicon and sidewalls', () => {
  expectIssue([...cleanWafer, 'cvd_tungsten'], 'tungsten_barrier', 'error');
  absent([...cleanWafer, mat('sputtering', 'ti'), 'cvd_tungsten'], 'tungsten_barrier');
  absent([...cleanWafer, mat('ald', 'tin'), 'cvd_tungsten'], 'tungsten_barrier');
  expectIssue([...cleanWafer, 'dry_oxidation', 'salicide'], 'salicide_silicon', 'error');
  expectIssue([...cleanWafer, 'poly_gate', 'salicide'], 'salicide_bridge', 'error');
  absent([...cleanWafer, 'salicide'], 'salicide_bridge');
  absent([...cleanWafer, 'poly_gate', 'ldd_spacer', 'salicide'], 'salicide_silicon', 'salicide_bridge');
});

test('front-end macros use gate, spacer, ILD and CMP prerequisites', () => {
  expectIssue([...cleanWafer, 'ldd_spacer'], 'spacer_gate', 'error');
  expectIssue([...cleanWafer, 'poly_gate', 'strained_sige'], 'sige_gate_spacer', 'error');
  absent([...cleanWafer, 'poly_gate', 'ldd_spacer', 'strained_sige'], 'sige_gate_spacer');
  expectIssue([...cleanWafer, 'poly_gate', 'cmp', 'hkmg_rmg'], 'rmg_prerequisites', 'error');
  expectIssue([...cleanWafer, 'poly_gate', 'pecvd', 'hkmg_rmg'], 'rmg_prerequisites', 'error');
  expectIssue([...cleanWafer, 'poly_gate', 'pecvd', 'cmp', 'pecvd', 'hkmg_rmg'], 'rmg_prerequisites', 'error');
  absent([...cleanWafer, 'poly_gate', 'pecvd', 'cmp', 'hkmg_rmg'], 'rmg_prerequisites');
  expectIssue([...cleanWafer, 'poly_gate', 'finfet'], 'fin_after_gate', 'error');
  expectIssue([...cleanWafer, 'poly_gate', 'gaa_nanosheet'], 'gaa_after_gate', 'error');
  expectIssue([...cleanWafer, 'gaa_nanosheet'], 'gaa_missing_gate', 'error');
  expectIssue([...cleanWafer, 'gaa_nanosheet', 'poly_gate'], 'gaa_missing_gate', 'error');
  absent([...cleanWafer, 'gaa_nanosheet', 'poly_gate', 'pecvd', 'cmp', 'hkmg_rmg'], 'gaa_missing_gate', 'gaa_after_gate');
  for (const id of ['locos', 'sti']) expectIssue([...cleanWafer, 'poly_gate', id], 'isolation_after_gate', 'error');
});

test('damascene and backside power check device and interconnect order', () => {
  expectIssue([...cleanWafer, 'damascene'], 'damascene_dielectric', 'error');
  expectIssue([...cleanWafer, 'pecvd', 'damascene'], 'damascene_front_end', 'warning');
  expectIssue([...cleanWafer, 'poly_gate', 'pecvd', 'damascene'], 'damascene_contacts', 'warning');
  expectIssue([...cleanWafer, al, 'backside_power'], 'backside_front_interconnect', 'error');
  expectIssue([...cleanWafer, ...copper, 'backside_power'], 'backside_front_interconnect', 'error');
  expectIssue([...cleanWafer, ...copper, 'cmp', 'backside_power'], 'backside_front_interconnect', 'error');
  absent([...cleanWafer, ...oxideMask, ...copper, 'cmp', 'backside_power'], 'backside_front_interconnect');
  absent([...cleanWafer, 'poly_gate', 'pecvd', ...pattern, 'rie', 'resist_strip', 'pecvd',
    'damascene', 'backside_power'], 'damascene_dielectric', 'damascene_front_end', 'damascene_contacts', 'backside_front_interconnect');
});

test('packaging guards enforce wafer versus die sequencing and metal pads', () => {
  expectIssue([...cleanWafer, 'wafer_probe'], 'probe_no_metal', 'warning');
  expectIssue([...cleanWafer, 'die_attach'], 'attach_before_dice', 'error');
  expectIssue([...cleanWafer, 'wire_bonding'], 'bond_before_attach', 'error');
  expectIssue([...cleanWafer, 'blade_dicing', 'die_attach', 'wire_bonding'], 'bond_no_pads', 'error');
  expectIssue([...cleanWafer, al, 'flip_chip'], 'flip_before_dice', 'error');
  expectIssue([...cleanWafer, 'blade_dicing', 'flip_chip'], 'flip_no_metal', 'error');
  expectIssue([...cleanWafer, 'molding'], 'mold_before_bond', 'error');
  expectIssue([...cleanWafer, 'final_test'], 'test_before_mold', 'warning');
  for (const id of ['backgrinding', 'tsv', 'hybrid_bonding', 'rca_clean', 'wafer_probe', 'sti', 'blade_dicing']) {
    expectIssue([...cleanWafer, 'stealth_dicing', id], 'after_dicing', 'error');
  }
  expectIssue([...cleanWafer, 'stealth_dicing', 'wafer_prep', 'tsv'], 'after_dicing', 'error', 5);
  const complete = validate([...cleanWafer, al, padCap, ...padOpening, ...packaged]);
  assert.deepEqual(complete.issues, []);
  for (const flag of ['probed', 'thinned', 'diced', 'attached', 'bonded', 'molded', 'tested']) {
    assert.equal(complete.states.at(-1)[flag], true);
  }
  assert.ok(validate([...cleanWafer, al, padCap, ...padOpening, 'tsv', 'stealth_dicing', 'flip_chip', 'molding']).ok);
});

test('hybrid bonding uses fresh pre-dicing CMP and final passivation follows the last metal', () => {
  expectIssue([...cleanWafer, 'hybrid_bonding'], 'hybrid_fresh_cmp', 'warning');
  expectIssue([...cleanWafer, 'pecvd', 'cmp', 'rie', 'hybrid_bonding'], 'hybrid_fresh_cmp', 'warning');
  absent([...cleanWafer, 'pecvd', 'cmp', 'megasonic_clean', 'hybrid_bonding'], 'hybrid_fresh_cmp', 'after_dicing');
  expectIssue([...cleanWafer, 'pecvd', al, ...packaged], 'missing_passivation', 'warning');
  expectIssue([...cleanWafer, al, padCap, mat('sputtering', 'al'), ...packaged], 'missing_passivation', 'warning');
  expectIssue([...cleanWafer, al, mat('pecvd', 'lowk'), ...packaged], 'missing_passivation', 'warning');
  absent([...cleanWafer, al, padCap, ...pattern, 'rie', 'resist_strip', ...packaged], 'missing_passivation');
});

test('resolution anachronism warns only once', () => {
  const result = validate([...cleanWafer, 'finfet', 'poly_gate', ...pattern,
    'resist_strip', ...pattern, 'resist_strip']);
  assert.equal(result.ok, true);
  assert.equal(result.issues.filter(issue => issue.code === 'era_resolution').length, 1);
  expectIssue([...cleanWafer, ...pattern, 'resist_strip', 'finfet'], 'era_resolution', 'warning');
});

test('probing and bonding require etched pad windows through final passivation', () => {
  const capped = [...cleanWafer, al, padCap];
  for (const operation of [['wafer_probe'], ['stealth_dicing', 'flip_chip'],
    ['stealth_dicing', 'die_attach', 'wire_bonding']]) {
    expectIssue([...capped, ...operation], 'missing_pad_opening', 'error');
    absent([...capped, ...padOpening, ...operation], 'missing_pad_opening');
  }
  expectIssue([...capped, ...padOpening, padCap, 'wafer_probe'], 'missing_pad_opening', 'error');
  expectIssue([...capped, ...pattern, 'rie', 'resist_strip', 'wafer_probe'], 'missing_pad_opening', 'error');
  absent([...cleanWafer, al, 'wafer_probe'], 'missing_pad_opening');
});

test('contact etch and fill require a new ILD cap after gate replacement', () => {
  const litho = padOpening.slice(0, -2);
  for (const contact of [[...litho, 'rie'], [...litho, 'wet_etch'],
    [mat('sputtering', 'ti')], [mat('sputtering', 'tin')], ['cvd_tungsten']]) {
    const steps = [...rmg, ...contact];
    expectIssue(steps, 'missing_ild_after_rmg', 'error', steps.length - 1);
    absent([...rmg, mat('pecvd', 'sio2'), ...contact], 'missing_ild_after_rmg');
  }
});

test('backside power includes thinning and precludes later backgrinding', () => {
  const wired = [...cleanWafer, ...oxideMask, ...copper, 'cmp'];
  expectIssue([...wired, 'backside_power', 'wafer_probe', 'backgrinding'], 'backgrinding_after_bspdn', 'error');
  const result = absent([...wired, 'backgrinding', 'backside_power', 'stealth_dicing'], 'backgrinding_after_bspdn');
  assert.equal(result.states.at(-2).thinned, true);
});

test('gold needs a surface adhesion layer on Si, oxide, and nitride', () => {
  const gold = mat('ebeam_evaporation', 'au');
  const titanium = mat('sputtering', 'ti');
  for (const surface of [[], ['dry_oxidation'], [mat('lpcvd', 'si3n4')]]) {
    expectIssue([...cleanWafer, ...surface, gold], 'au_missing_adhesion', 'warning');
    absent([...cleanWafer, ...surface, titanium, gold], 'au_missing_adhesion');
  }
  expectIssue([...cleanWafer, titanium, padCap, gold], 'au_missing_adhesion', 'warning');
});

test('wet etch warns when transferring a DUV, EUV, or e-beam pattern', () => {
  for (const tool of ['krf_scanner', 'arf_dry', 'arf_immersion', 'euv', 'high_na_euv', 'ebeam_litho']) {
    const film = [...cleanWafer, 'dry_oxidation', ...resist, tool,
      ...(tool === 'ebeam_litho' ? [] : ['peb']), 'develop'];
    expectIssue([...film, 'wet_etch'], 'wet_etch_fine_pattern', 'warning');
    absent([...film, 'rie'], 'wet_etch_fine_pattern');
  }
  absent([...cleanWafer, ...oxideMask], 'wet_etch_fine_pattern');
});

test('O₂ resist ash checks exposure of low-k dielectric and copper', () => {
  for (const stack of [[mat('pecvd', 'lowk')], [...copper]]) {
    expectIssue([...cleanWafer, ...stack, ...pattern, 'resist_strip'], 'o2_ash_on_lowk_or_cu', 'warning');
    absent([...cleanWafer, ...stack, padCap, ...pattern, 'resist_strip'], 'o2_ash_on_lowk_or_cu');
  }
  expectIssue([...cleanWafer, ...copper, padCap, ...padOpening], 'o2_ash_on_lowk_or_cu', 'warning');
});

test('deep MEMS micromachining warns against destructive packaging steps', () => {
  for (const etch of ['koh_etch', 'drie_bosch']) {
    const prepared = [...cleanWafer, ...oxideMask, etch];
    for (const operation of ['backgrinding', 'blade_dicing', 'molding']) {
      expectIssue([...prepared, operation], 'mems_mechanical_package_damage', 'warning');
    }
    absent([...prepared, 'stealth_dicing'], 'mems_mechanical_package_damage');
  }
  absent([...cleanWafer, 'backgrinding', 'blade_dicing'], 'mems_mechanical_package_damage');
});

test('lift-off warns on conformal deposition and accepts directional Ti/Au evaporation', () => {
  for (const deposition of [al, 'cvd_tungsten']) {
    expectIssue([...cleanWafer, ...pattern, deposition], 'liftoff_process_mismatch', 'warning');
    absent([...cleanWafer, deposition, ...pattern], 'liftoff_process_mismatch');
  }
  const result = absent([...cleanWafer, ...pattern, mat('ebeam_evaporation', 'ti'),
    mat('ebeam_evaporation', 'au'), 'resist_strip'], 'liftoff_process_mismatch', 'au_missing_adhesion');
  assert.deepEqual(result.states.at(-1).films.map(film => [film.material, film.patterned]), [['au', true], ['ti', true]]);
});

test('metalenses need a flat wafer and flag silicon for visible transmission', () => {
  for (const id of ['metalens_ald', 'metalens_nil']) {
    expectIssue([...cleanWafer, id], 'metalens_silicon_optics', 'info');
    expectIssue([...cleanWafer, 'poly_gate', id], 'metalens_flat_wafer', 'error');
    expectIssue([...cleanWafer, 'spin_coat', id], 'frontier_existing_resist', 'error');
    expectIssue(['cz_growth', id], 'need_wafer', 'error');
    const glass = absent([id], 'metalens_silicon_optics', 'metalens_flat_wafer', 'need_wafer');
    assert.equal(glass.states[0].substrateMaterial, 'glass');
    assert.equal(glass.states[0].films[0].material, 'tio2');
    assert.equal(glass.states[0].resist, null);
    absent([...cleanWafer, 'poly_gate', 'pecvd', 'cmp', id], 'metalens_flat_wafer');
  }
});

test('NIL hybrid resin and printed polymer optics have thermal and ash limits', () => {
  for (const base of [['metalens_nil'], [...cleanWafer, 'tpl_3d']]) {
    expectIssue([...base, 'ald'], 'polymer_optics_thermal', 'warning');
    expectIssue([...base, 'resist_strip'], 'polymer_optics_ash', 'warning');
    absent([...base, 'megasonic_clean'], 'polymer_optics_thermal', 'polymer_optics_ash');
    absent([...base, mat('sputtering', 'ti'), 'resist_strip'], 'polymer_optics_ash');
    absent([...base, ...pattern, mat('ebeam_evaporation', 'ti'), 'resist_strip'], 'polymer_optics_ash');
  }
  absent(['metalens_ald', 'ald', 'resist_strip'], 'polymer_optics_thermal', 'polymer_optics_ash');
  expectIssue([...cleanWafer, 'stealth_dicing', 'tpl_3d'], 'tpl_last', 'info');
  absent([...cleanWafer, 'stealth_dicing', 'tpl_3d'], 'after_dicing');
});

test('DSA outputs a temporary PS mask and requires etching and then stripping', () => {
  const dsa = [...cleanWafer, 'dry_oxidation', 'dsa'];
  expectIssue(dsa, 'dsa_needs_etch', 'error');
  expectIssue([...dsa, 'resist_strip'], 'dsa_needs_etch', 'error');
  expectIssue([...dsa, 'rie'], 'dsa_needs_strip', 'error');
  expectIssue([...dsa, 'rie', 'megasonic_clean', 'resist_strip'], 'dsa_needs_strip', 'error', dsa.length + 1);
  expectIssue([...dsa, 'rta'], 'hot_with_resist', 'error');
  expectIssue([...cleanWafer, 'spin_coat', 'dsa'], 'hot_with_resist', 'error');
  expectIssue([...dsa, 'wet_etch', 'resist_strip'], 'wet_etch_fine_pattern', 'warning');
  const valid = validate([...dsa, 'rie', 'resist_strip', 'rta']);
  assert.deepEqual(valid.issues, []);
  assert.equal(valid.states[dsa.length - 1].resist.exposed, 'dsa');
  assert.equal(valid.states[dsa.length].films[0].patternTool, 'dsa');
  assert.equal(valid.states.at(-1).resist, null);
});

test('area-selective ALD distinguishes mixed, dielectric and metal fields', () => {
  const dielectric = [...cleanWafer, 'pecvd'];
  const patternedCu = [...dielectric, 'damascene'];
  const selective = absent([...patternedCu, 'area_selective'], 'as_ald_surface');
  assert.deepEqual(selective.states.at(-1).films[0], { material: 'al2o3', patterned: true });
  absent([...cleanWafer, ...oxideMask, ...copper, 'cmp', 'area_selective'], 'as_ald_surface');
  expectIssue([...dielectric, 'area_selective'], 'as_ald_surface', 'warning');
  assert.equal(validate([...dielectric, 'area_selective']).states.at(-1).films[0].patterned, false);
  for (const base of [[...dielectric, ...copper], [...patternedCu, 'pecvd'], [...patternedCu, 'spin_coat']]) {
    expectIssue([...base, 'area_selective'], 'as_ald_surface', 'warning');
  }
  assert.equal(validate([...dielectric, ...copper, 'area_selective']).states.at(-1).films[0].material, 'cu');
});

test('CFET completes a front-end metal gate before contacts and wiring', () => {
  const cfet = [...cleanWafer, 'sti', 'cfet'];
  expectIssue(['cfet'], 'need_wafer', 'error');
  expectIssue([...cleanWafer, 'poly_gate', 'cfet'], 'cfet_existing_gate', 'error');
  expectIssue([...cleanWafer, al, 'cfet'], 'cfet_before_metal', 'error');
  expectIssue([...rmg, 'cfet'], 'cfet_before_metal', 'error');
  for (const isolation of ['sti', 'locos']) expectIssue([...cfet, isolation], 'isolation_after_gate', 'error');
  expectIssue([...cfet, ...padOpening], 'missing_ild_after_rmg', 'error');
  const contacts = validate([...cfet, 'pecvd', ...padOpening]);
  assert.deepEqual(contacts.issues, []);
  const state = contacts.states.at(-1);
  assert.ok(state.gate && state.metalGate && state.contacts);
});

test('MoS₂ and CNT tiers need a dielectric, with low-temperature options above Cu', () => {
  const bare = [...cleanWafer, 'pecvd', 'damascene'];
  const capped = [...bare, 'pecvd', 'cmp'];
  for (const [id, code] of [['tmd_growth', 'tmd_dielectric'], ['cnt_cmos', 'cnt_dielectric']]) {
    expectIssue([...cleanWafer, id], code, 'warning');
    expectIssue([...bare, id], code, 'warning');
    absent([...cleanWafer, 'dry_oxidation', id], code, 'tmd_copper_route');
    absent([...capped, id], code, 'cu_thermal_budget');
    expectIssue([...capped, 'spin_coat', id], 'hot_with_resist', 'error');
  }
  expectIssue([...capped, 'tmd_growth'], 'tmd_copper_route', 'info');
  expectIssue([...capped, 'mocvd'], 'cu_thermal_budget', 'error');
});

test('bismuth requires an exposed MoS₂ channel and limits later steps to 250 °C', () => {
  const channel = [...cleanWafer, 'dry_oxidation', 'tmd_growth'];
  expectIssue([...cleanWafer, 'semimetal_contact'], 'bi_needs_tmd', 'error');
  expectIssue([...channel, 'ald', 'semimetal_contact'], 'bi_needs_tmd', 'error');
  const bi = [...channel, 'semimetal_contact'];
  const cool = absent([...bi, 'ald'], 'bi_needs_tmd', 'bi_thermal_budget');
  assert.deepEqual(cool.states[bi.length - 1].films.slice(0, 3).map(film => film.material), ['au', 'bi', 'mos2']);
  expectIssue([...bi, 'pecvd'], 'bi_thermal_budget', 'error');
  expectIssue([...bi, 'rta'], 'bi_thermal_budget', 'error');
  absent([...bi, 'cz_growth', 'wafer_prep', 'pecvd'], 'bi_thermal_budget');
});

test('remote epitaxy transfers a membrane onto a flat host and heats only the donor', () => {
  expectIssue(['remote_epitaxy'], 'need_wafer', 'error');
  expectIssue([...cleanWafer, 'poly_gate', 'remote_epitaxy'], 'remote_epi_flat_host', 'error');
  expectIssue([...cleanWafer, 'drie_bosch', 'pecvd', 'cmp', 'remote_epitaxy'], 'remote_epi_flat_host', 'error');
  const host = validate([...cleanWafer, al, 'pecvd', 'cmp', 'remote_epitaxy']);
  assert.deepEqual(host.issues, []);
  assert.equal(host.states.at(-1).films[0].material, 'gaas');
});

test('epigraphene brings its own SiC substrate and runs only at chain start', () => {
  const good = validate(['epigraphene', 'ald']);
  assert.deepEqual(good.issues, []);
  assert.equal(good.states[0].substrateMaterial, 'sic');
  assert.equal(good.states[0].films[0].material, 'graphene');
  expectIssue([...cleanWafer, 'epigraphene'], 'epigraphene_sic_start', 'error');
  expectIssue([...cleanWafer, 'pecvd', 'epigraphene'], 'epigraphene_sic_start', 'error');
  expectIssue(['epigraphene', 'epigraphene'], 'epigraphene_sic_start', 'error', 1);
});

test('thin-film lithium niobate bonds to planar silica and has a later heat limit', () => {
  expectIssue([...cleanWafer, 'tfln_photonics'], 'tfln_oxide', 'warning');
  expectIssue([...cleanWafer, 'poly_gate', 'pecvd', 'tfln_photonics'], 'tfln_oxide', 'warning');
  const tfln = [...cleanWafer, 'dry_oxidation', 'tfln_photonics'];
  const cooled = absent([...tfln, 'ald'], 'tfln_oxide', 'tfln_thermal_budget');
  assert.ok(cooled.states.at(-1).films.some(film => film.material === 'linbo3'));
  expectIssue([...tfln, 'rta'], 'tfln_thermal_budget', 'warning');
});

test('STM hydrogen depassivation needs clean bare Si and preserves dopants at low heat', () => {
  expectIssue([...wafer, 'stm_hdl'], 'stm_surface_clean', 'warning');
  expectIssue([...cleanWafer, 'dry_oxidation', 'stm_hdl'], 'stm_bare_silicon', 'error');
  expectIssue([...cleanWafer, al, 'stm_hdl'], 'stm_metal', 'error');
  expectIssue([...rmg, 'stm_hdl'], 'stm_metal', 'error');
  expectIssue(['epigraphene', 'stm_hdl'], 'stm_bare_silicon', 'error');
  for (const prep of [[...wafer, 'hf_dip'], cleanWafer]) {
    const stm = [...prep, 'stm_hdl'];
    const valid = validate([...stm, 'pecvd']);
    assert.deepEqual(valid.issues, []);
    assert.equal(valid.states[stm.length - 1].atomicDopants, true);
    expectIssue([...stm, 'rta'], 'stm_dopant_diffusion', 'warning');
  }
});

test('research presets validate in both languages and preserve their intended stacks', () => {
  const research = engine.PRESETS.filter(researchPreset);
  assert.equal(research.length, 3);
  for (const preset of research) {
    assert.match(preset.name.zh, /（研究）$/);
    assert.match(preset.name.en, /\(Research\)$/);
    for (const lang of ['zh', 'en']) {
      const result = engine.validate(preset.steps, lang);
      assert.equal(result.ok, true, preset.id);
      assert.deepEqual(result.issues.filter(issue => issue.severity !== 'info'), [], preset.id);
      assert.equal(result.states.length, preset.steps.length);
    }
  }
  const final = id => validate(research.find(preset => preset.id === id).steps).states.at(-1);
  assert.ok(final('research-mos2-bi').films.some(film => film.material === 'bi'));
  assert.equal(final('research-visible-metalens').substrateMaterial, 'glass');
  const stacked = final('research-cnt-beol');
  assert.ok(stacked.metalGate && stacked.contacts && stacked.frontInterconnect);
  assert.ok(stacked.metals.includes('cu') && stacked.films.some(film => film.material === 'cnt'));
});

test('all eight normal presets have no errors and only documented warnings in both languages', () => {
  const ash = 'o2_ash_on_lowk_or_cu';
  const allowed = {
    'planar-bipolar': ['missing_passivation'],
    'silicon-gate': ['missing_passivation'],
    'cu-130nm': [ash, ash, ash], // Two low-k masks, then the exposed Cu pad.
    'finfet-22nm': [ash],
    'gaa-2nm': [ash],
    mems: ['missing_passivation']
  };
  const normal = engine.PRESETS.filter(preset => !preset.broken && !researchPreset(preset));
  assert.equal(normal.length, 8);
  for (const preset of normal) {
    for (const lang of ['zh', 'en']) {
      const result = engine.validate(preset.steps, lang);
      assert.equal(result.ok, true, `${preset.id}: ${JSON.stringify(result.issues)}`);
      assert.equal(result.states.length, preset.steps.length);
      assert.equal(result.states.at(-1).diced, true);
      assert.equal(result.states.at(-1).tested, preset.id !== 'mems');
      assert.deepEqual(result.issues.filter(issue => issue.severity === 'warning').map(issue => issue.code),
        allowed[preset.id] ?? [], preset.id);
      assert.ok(preset.name[lang] && preset.desc[lang]);
    }
  }
});

test('the three broken teaching presets trigger their intended diagnostic', () => {
  const expected = {
    'broken-cu': ['copper_barrier', 'copper_barrier'],
    'broken-implant': ['implant_before_metal'],
    'broken-resist': ['hot_with_resist']
  };
  const broken = engine.PRESETS.filter(preset => preset.broken);
  assert.equal(broken.length, 3);
  for (const preset of broken) {
    assert.match(preset.name.zh, /^错误示范/);
    assert.match(preset.name.en, /^Broken:/);
    expectIssue(preset.steps, expected[preset.id][0], 'error');
    for (const lang of ['zh', 'en']) {
      const result = engine.validate(preset.steps, lang);
      assert.equal(result.ok, false);
      assert.deepEqual(result.issues.map(issue => [issue.code, issue.severity]),
        expected[preset.id].map(code => [code, 'error']), preset.id);
    }
  }
});

test('MOS presets explicitly dope the source and drain after the gate or spacers', () => {
  const presets = Object.fromEntries(engine.PRESETS.map(preset => [preset.id, preset.steps]));
  const siliconGate = presets['silicon-gate'];
  const gate = siliconGate.findIndex(step => step.id === 'poly_gate');
  assert.deepEqual(siliconGate.slice(gate, gate + 4), [
    { id: 'poly_gate' }, { id: 'wet_etch' }, { id: 'rca_clean' },
    withParam('thermal_diffusion', 'dopant', 'n')
  ]);
  const states = engine.validate(siliconGate).states;
  assert.equal(states[gate].doped, false);
  assert.equal(states[gate + 1].films.find(film => film.gateOxide).patterned, true);
  assert.equal(states[gate + 3].doped, true);

  for (const id of ['cmos-12um', 'cmos-035um', 'cu-130nm', 'finfet-22nm', 'gaa-2nm']) {
    const steps = presets[id];
    const spacer = steps.findIndex(step => step.id === 'ldd_spacer');
    assert.ok(spacer >= 0);
    const implants = steps.slice(spacer + 1).filter(step => step.id === 'ion_implant');
    const advanced = ['finfet-22nm', 'gaa-2nm'].includes(id);
    assert.deepEqual(implants.map(step => step.params.dopant), advanced ? ['n'] : ['n', 'p'], id);
    if (advanced) assert.ok(steps.slice(spacer + 1).some(step => step.id === 'strained_sige'), id);
  }
});

console.log(`${passed} test groups passed.`);
