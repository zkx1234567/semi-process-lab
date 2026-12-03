(function (root) {
  'use strict';

  const catalog = typeof module !== 'undefined' && module.exports
    ? require('../data/catalog.js') : root.FabCatalog;

  const MASKS = ['lines', 'wide', 'holes', 'trench'];
  const CRYSTAL = new Set(['cz_growth', 'fz_growth']);
  const DIRECT_DEVICE = new Set(['point_contact', 'grown_junction', 'alloy_junction']);
  const CAR = new Set(['krf_scanner', 'arf_dry', 'arf_immersion', 'euv', 'high_na_euv']);
  const FINE_PATTERN = new Set([...CAR, 'ebeam_litho', 'dsa']);
  const CLEAN = new Set(['rca_clean', 'piranha_clean', 'megasonic_clean']);
  const ANNEAL = new Set(['furnace_anneal', 'rta', 'laser_anneal']);
  const FURNACE = new Set(['dry_oxidation', 'wet_oxidation', 'thermal_diffusion', 'furnace_anneal',
    'apcvd', 'lpcvd', 'si_epitaxy', 'bpsg_reflow', 'locos', 'poly_gate']);
  const PRE_CLEAN = new Set(['dry_oxidation', 'wet_oxidation', 'rto_issg', 'thermal_diffusion',
    'si_epitaxy', 'lpcvd', 'locos', 'poly_gate']);
  const DEPOSITED = { spin_on_glass: 'sog', cvd_tungsten: 'w', electroplating: 'cu' };
  const METALS = new Set(['al', 'cu', 'cuseed', 'w', 'ti', 'tin', 'tan', 'ni', 'co', 'ru', 'au', 'bi']);
  const PADS = new Set(['al', 'cu', 'au']);
  const DIELECTRICS = new Set(['sio2', 'si3n4', 'bpsg', 'lowk', 'hfo2', 'al2o3', 'sog']);
  const HARD_MASKS = new Set(['sio2', 'si3n4', 'hardmask']);
  const WET_TARGETS = new Set(['sio2', 'bpsg', 'lowk', 'sog', 'al']);
  const DEEP_MEMS_ETCH = new Set(['koh_etch', 'drie_bosch']);
  const DIE_STEPS = new Set(['die_attach', 'wire_bonding', 'flip_chip', 'molding', 'final_test']);
  const DICE = new Set(['blade_dicing', 'stealth_dicing']);
  const METALENSES = new Set(['metalens_ald', 'metalens_nil']);
  const FRONTIER_INTERNAL_PATTERN = new Set([...METALENSES, 'dsa', 'cfet', 'semimetal_contact',
    'cnt_cmos', 'remote_epitaxy', 'tfln_photonics', 'stm_hdl', 'tpl_3d']);
  // Representative active-wafer temperatures in °C, not recipe limits or guarantees.
  const TEMPERATURE = {
    dry_oxidation: 1000, wet_oxidation: 1000, rto_issg: 1000, thermal_diffusion: 1050,
    furnace_anneal: 950, rta: 1000, laser_anneal: 1100, si_epitaxy: 850,
    apcvd: 430, lpcvd: 650, pecvd: 350, mbe: 580, mocvd: 900, hdp_cvd: 400, spin_on_glass: 400,
    ald: 250, cvd_tungsten: 380, bpsg_reflow: 850, salicide: 700, sintering: 400,
    locos: 1000, sti: 950, poly_gate: 650, ldd_spacer: 450, strained_sige: 650,
    hkmg_rmg: 425, finfet: 450, gaa_nanosheet: 650, damascene: 350, backside_power: 350,
    metalens_ald: 90, metalens_nil: 120, dsa: 250, area_selective: 250, cfet: 1000,
    tmd_growth: 400, semimetal_contact: 80, cnt_cmos: 300, remote_epitaxy: 650,
    epigraphene: 1600, tfln_photonics: 300, stm_hdl: 350, tpl_3d: 25
  };

  function paramOptions(id) {
    return Object.fromEntries(Object.entries(catalog.byId[id]?.params || {}).map(([key, values]) =>
      [key, values === true ? MASKS.slice() : values.slice()]));
  }

  function defaultParams(id) {
    return Object.fromEntries(Object.entries(paramOptions(id)).map(([key, values]) => [key, values[0]]));
  }

  function initialState() {
    return {
      substrate: 'none', substrateMaterial: null, soi: false, deviceStarted: false,
      surface: 'native-oxide', surfaceFlat: true, atomicDopants: false,
      needsClean: false, hfLast: false, films: [], primed: false, resist: null,
      fineExposure: false, coarseExposure: false, advancedChannels: false,
      gaaIndex: null, doped: false, pendingImplant: null, implantReported: false, silicide: null,
      metals: [], padMetal: false, passivated: false, gate: false, spacer: false,
      ild: false, gateOpened: false, metalGate: false, contacts: false,
      depositedSinceCmp: false, freshCmp: false, copperOverburden: null,
      frontInterconnect: false, backsidePower: false, deepMems: false, thinned: false, probed: false, diced: false,
      attached: false, bonded: false, molded: false, tested: false
    };
  }

  function deposit(state, material, patterned = false, extra = {}) {
    state.films.unshift({ material, patterned, ...extra });
    state.depositedSinceCmp = true;
    state.hfLast = false;
    state.surface = 'film';
    if (patterned) state.surfaceFlat = false;
    if (METALS.has(material)) {
      if (!state.metals.includes(material)) state.metals.push(material);
      state.passivated = false;
      if (PADS.has(material)) state.padMetal = true;
    }
  }

  // A patterned dielectric or metal can expose layers below it through openings.
  function exposedLayers(state) {
    const exposed = [];
    for (const film of state.films) {
      exposed.push(film);
      if (!film.patterned) return exposed;
    }
    if (state.substrate === 'wafer') exposed.push({ material: state.substrateMaterial, bulk: true });
    return exposed;
  }

  function isDielectric(material) {
    return DIELECTRICS.has(material) || material === 'glass' || material === 'tio2';
  }

  function dirty(state) {
    state.needsClean = true;
    state.hfLast = false;
    state.surface = 'process-residue';
  }

  function snapshot(state) {
    return { ...state, films: state.films.map(film => ({ ...film })), metals: state.metals.slice(),
      resist: state.resist && { ...state.resist } };
  }

  function checkSubstrate(state, process, previousId, report) {
    const { id, cat } = process;
    if (state.substrate === 'historic-device' && cat !== 'backend') report('historic_finished');
    if (state.diced && !DIE_STEPS.has(id) && id !== 'tpl_3d') report('after_dicing');
    if (id === 'wafer_prep' && state.substrate !== 'ingot') report('need_ingot');
    if (id === 'grown_junction' && previousId !== 'cz_growth' && previousId !== undefined) report('grown_junction_order');
    const suppliesWafer = previousId === undefined && (METALENSES.has(id) || id === 'epigraphene');
    const needsWafer = !suppliesWafer && id !== 'epigraphene' && !CRYSTAL.has(id) && !DIRECT_DEVICE.has(id) && id !== 'wafer_prep'
      && !DIE_STEPS.has(id) && !(cat === 'backend' && state.substrate === 'historic-device');
    if (needsWafer && state.substrate !== 'wafer' && state.substrate !== 'historic-device') report('need_wafer');
    if (id === 'soi_smartcut' && (state.deviceStarted || state.soi)) report('soi_before_device');
  }

  function checkThermal(state, id, material, report) {
    // Remote epitaxy heats the donor; the host only receives the released membrane.
    const temperature = id === 'remote_epitaxy' ? 0 : id === 'salicide' && material === 'ni' ? 450 : TEMPERATURE[id] || 0;
    const hasCopper = state.metals.includes('cu') || state.metals.includes('cuseed');
    const resistBlocked = temperature > 200 && Boolean(state.resist);
    const alBlocked = temperature > 450 && state.metals.includes('al');
    const cuBlocked = temperature > 400 && hasCopper;
    const furnaceBlocked = FURNACE.has(id) && Boolean(state.metals.length || state.silicide || state.metalGate);
    const biBlocked = temperature > 250 && state.films.some(film => film.material === 'bi');
    if (resistBlocked) report('hot_with_resist');
    if (alBlocked) report('al_thermal_budget');
    if (cuBlocked) report('cu_thermal_budget');
    if (biBlocked) report('bi_thermal_budget');
    if (state.silicide === 'ni' && temperature > 550) report('nisi_thermal_budget');
    if (furnaceBlocked) report('metal_in_furnace');
    if (PRE_CLEAN.has(id) && state.needsClean) report('pre_furnace_clean');
    if (id === 'si_epitaxy' && !state.hfLast) report('epi_hf_last');
    if (id === 'si_epitaxy' && !exposedLayers(state).some(film => film.material === 'si')) report('epi_silicon');
    if (temperature > 200 && state.films.some(film => film.organicOptics)) report('polymer_optics_thermal');
    if (temperature > 800 && state.films.some(film => film.material === 'linbo3')) report('tfln_thermal_budget');
    if (temperature > 500 && state.atomicDopants) report('stm_dopant_diffusion');
    // A qualifying hot step can activate implants, unless the step itself is blocked.
    const validReflow = id !== 'bpsg_reflow' || state.films[0]?.material === 'bpsg';
    if (!resistBlocked && !alBlocked && !cuBlocked && !furnaceBlocked && !biBlocked &&
      (ANNEAL.has(id) || (temperature >= 800 && validReflow))) state.pendingImplant = null;
  }

  function handleLithography(state, id, options, exposed, report) {
    const resist = state.resist;
    if (id === 'hmds_prime') {
      if (resist) report('hmds_over_resist');
      else state.primed = true;
    } else if (id === 'spin_coat') {
      if (resist) report('resist_recoat');
      state.resist = { coated: true, primed: state.primed, softBaked: false, exposed: null,
        mask: null, pebDone: false, developed: false, hardBaked: false, transferTool: null };
      state.primed = false;
    } else if (id === 'soft_bake') {
      if (!resist) report('bake_without_resist');
      else if (resist.exposed) report('soft_bake_late');
      else resist.softBaked = true;
    } else if (options.mask) {
      if (id === 'contact_aligner') state.coarseExposure = true;
      if (!resist) report(id === 'nanoimprint' ? 'imprint_without_resist' : 'expose_without_resist');
      else {
        if (!resist.softBaked && id !== 'nanoimprint') report('expose_without_soft_bake');
        if (resist.exposed && !resist.developed) report('double_exposure');
        if (resist.developed) report('expose_after_develop');
        resist.exposed = id;
        resist.mask = options.mask;
        resist.pebDone = false;
        resist.developed = id === 'nanoimprint';
        resist.hardBaked = false;
      }
    } else if (id === 'peb') {
      if (!resist?.exposed || resist.developed) report('peb_order');
      else resist.pebDone = true;
    } else if (id === 'develop') {
      if (!resist?.exposed) report('develop_without_exposure');
      else if (resist.exposed === 'nanoimprint') report('imprint_develop');
      else {
        if (CAR.has(resist.exposed) && !resist.pebDone) report('missing_peb');
        resist.developed = true;
      }
    } else if (id === 'hard_bake') {
      if (!resist?.developed) report('hard_bake_order');
      else resist.hardBaked = true;
    } else if (id === 'sadp') {
      if (!resist?.developed) report('sadp_mandrel');
      else {
        deposit(state, 'hardmask', true, { patternTool: resist.exposed });
        state.resist = null;
      }
    } else if (id === 'resist_strip') {
      if (!resist) report('strip_without_resist');
      const solventLiftOff = state.films[0]?.liftOff && resist?.transferTool === 'lift-off';
      if (solventLiftOff) {
        for (const film of state.films) {
          if (!film.liftOff) break;
          film.patterned = true;
          film.liftOff = false;
          if (PADS.has(film.material)) state.frontInterconnect = true;
        }
      } else if (exposed.some(film => ['lowk', 'cu', 'cuseed'].includes(film.material))) {
        report('o2_ash_on_lowk_or_cu');
      }
      if (!solventLiftOff && exposed.some(film => film.organicOptics)) report('polymer_optics_ash');
      state.resist = null;
      dirty(state);
    }
  }

  function handleEtch(state, id, exposed, report) {
    const developed = state.resist?.developed;
    const mask = exposed.find(film => film.patterned && HARD_MASKS.has(film.material) &&
      (id !== 'koh_etch' || film.material !== 'hardmask'));
    const tool = (developed && state.resist.exposed) || mask?.patternTool;
    if (id === 'barrel_plasma' && (CAR.has(tool) || tool === 'dsa' || (!tool && state.fineExposure))) report('isotropic_fine_etch');
    if (id === 'koh_etch' && !mask) report('koh_hard_mask');
    const gateOxide = id === 'wet_etch' && !state.resist && exposed[0]?.material === 'poly' &&
      exposed[1]?.gateOxide && !exposed[1].patterned;
    if (!developed && !mask && !gateOxide) report('blanket_etch');
    const accessible = mask && !developed && !gateOxide ? exposed.slice(exposed.indexOf(mask) + 1) : exposed;
    const target = accessible.find(film => {
      if (id === 'wet_etch') return WET_TARGETS.has(film.material);
      if (DEEP_MEMS_ETCH.has(id)) return film.material === 'si';
      return true;
    });
    if (id === 'wet_etch') {
      if (FINE_PATTERN.has(tool)) report('wet_etch_fine_pattern');
      // Patterning a blanket Al film selects the Al etchant, as in the animation.
      const subtractiveAl = developed && target?.material === 'al' && !target.patterned;
      if (!subtractiveAl && exposed.some(film => film.material === 'al')) report('hf_on_al');
    }
    if (!target) report(id === 'koh_etch' ? 'koh_silicon' : 'nothing_to_etch');
    else if (id !== 'wet_etch' && ['cu', 'cuseed'].includes(target.material)) report('copper_dry_etch');
    else if (!target.bulk) {
      if (developed || mask || gateOxide) {
        target.patterned = true;
        state.surfaceFlat = false;
        target.patternTool = tool;
        if (target.ild) state.contacts = true;
        if (target.passivation && state.resist?.mask === 'holes') target.padOpening = true;
        if (PADS.has(target.material)) state.frontInterconnect = true;
      } else {
        state.films.splice(state.films.indexOf(target), 1);
        if (target.passivation) state.passivated = false;
        if (PADS.has(target.material)) state.padMetal = state.films.some(film => PADS.has(film.material));
      }
    }
    if (target && (developed || mask)) state.surfaceFlat = false;
    if (state.resist?.exposed === 'dsa' && target && (id === 'wet_etch' || !['cu', 'cuseed'].includes(target.material))) {
      state.resist.etched = true;
    }
    if (target && DEEP_MEMS_ETCH.has(id) && (mask || id === 'drie_bosch')) state.deepMems = true;
    if (developed) state.fineExposure = CAR.has(state.resist.exposed);
    dirty(state);
  }

  function handleDeposition(state, id, material, exposed, report) {
    const top = state.films[0];
    if (material === 'au' && ['thermal_evaporation', 'ebeam_evaporation', 'sputtering'].includes(id) &&
      ['si', 'sio2', 'si3n4'].includes(exposed[0]?.material ?? (state.substrate === 'wafer' ? 'si' : null))) {
      report('au_missing_adhesion');
    }
    if (state.resist?.developed && ['sputtering', 'cvd_tungsten'].includes(id)) report('liftoff_process_mismatch');
    if (state.resist?.developed && ['thermal_evaporation', 'ebeam_evaporation'].includes(id) && METALS.has(material)) {
      state.resist.transferTool = 'lift-off';
      deposit(state, material, false, { liftOff: true });
      return;
    }
    if (material === 'cuseed' && top?.material !== 'tan') report('copper_barrier');
    if (id === 'electroplating') {
      if (top?.material !== 'cuseed') report('copper_seed');
      const liner = top?.material === 'cuseed' ? state.films[1] : top;
      if (liner?.material !== 'tan') report('copper_barrier');
    }
    if (id === 'cvd_tungsten' && !['ti', 'tin'].includes(top?.material)) report('tungsten_barrier');
    const ild = DIELECTRICS.has(material) && state.gate && !state.contacts;
    const rmgCap = state.metalGate && DIELECTRICS.has(material);
    const passivation = id === 'pecvd' && state.metals.length > 0 && !ild && ['sio2', 'si3n4'].includes(material);
    deposit(state, material, false, { ild, rmgCap, passivation });
    if (ild) {
      state.ild = true;
      state.gateOpened = false;
    }
    if (passivation) state.passivated = true;
    if (id === 'cvd_tungsten') state.contacts = true;
  }

  function handlePlanarization(state, id, report) {
    if (id === 'cmp') {
      if (!state.depositedSinceCmp) report('cmp_without_film');
      else state.surfaceFlat = true;
      state.freshCmp = true;
      state.depositedSinceCmp = false;
      if (state.gate && state.ild && !state.metalGate && state.films[0]?.ild) state.gateOpened = true;
      if (state.copperOverburden !== null && state.films[0]?.material === 'cu') {
        // Remove the polish-field seed and liner. Copper stays in the dielectric openings.
        while (['cu', 'cuseed', 'tan'].includes(state.films[0]?.material)) state.films.shift();
        if (state.films[0]?.patterned && DIELECTRICS.has(state.films[0].material)) {
          deposit(state, 'cu', true);
          state.surfaceFlat = true;
          state.frontInterconnect = true;
        } else state.padMetal = state.films.some(film => PADS.has(film.material));
        state.depositedSinceCmp = false;
        state.copperOverburden = null;
      } else if (state.films[0]?.material === 'w') {
        // Plug CMP removes W and the surface liner from the field dielectric.
        const plug = state.films.shift();
        while (['ti', 'tin'].includes(state.films[0]?.material)) state.films.shift();
        state.films.unshift({ ...plug, patterned: true });
      }
      dirty(state);
    } else if (id === 'bpsg_reflow') {
      if (state.films[0]?.material !== 'bpsg') report('reflow_bpsg');
      if (state.metals.length || state.silicide || state.metalGate) report('reflow_after_metal');
    } else if (id === 'sog_etchback') {
      if (state.films[0]?.material !== 'sog') report('etchback_sog');
      else state.films.shift();
      dirty(state);
    }
  }

  function handleModules(state, id, report) {
    if (id === 'locos' || id === 'sti') {
      if (state.gate) report('isolation_after_gate');
      const flat = state.surfaceFlat;
      deposit(state, 'sio2', true);
      if (id === 'sti') state.surfaceFlat = flat;
    } else if (id === 'poly_gate') {
      state.gate = true;
      deposit(state, 'sio2', false, { gateOxide: true });
      deposit(state, 'poly', true);
    } else if (id === 'ldd_spacer') {
      if (!state.gate) report('spacer_gate');
      state.spacer = true;
      deposit(state, 'sio2', true);
    } else if (id === 'strained_sige') {
      if (!state.gate || !state.spacer) report('sige_gate_spacer');
      deposit(state, 'sige', true);
    } else if (id === 'hkmg_rmg') {
      if (!state.gate || !state.ild || !state.gateOpened || state.metalGate) report('rmg_prerequisites');
      state.metalGate = true;
      state.gateOpened = false;
      state.films = state.films.filter(film => !film.sacrificialSiGe);
    } else if (id === 'finfet' || id === 'gaa_nanosheet') {
      if (state.gate) report(id === 'finfet' ? 'fin_after_gate' : 'gaa_after_gate');
      state.advancedChannels = true;
      deposit(state, 'sio2', true);
      if (id === 'gaa_nanosheet') deposit(state, 'sige', true, { sacrificialSiGe: true });
    } else if (id === 'damascene') {
      if (!DIELECTRICS.has(state.films[0]?.material)) report('damascene_dielectric');
      if (!state.gate && !state.doped && !state.contacts) report('damascene_front_end');
      else if (state.gate && !state.contacts && !state.frontInterconnect) report('damascene_contacts');
      const flat = state.surfaceFlat;
      deposit(state, 'cu', true);
      state.surfaceFlat = flat;
      state.frontInterconnect = true;
    } else if (id === 'backside_power') {
      if (!state.frontInterconnect) report('backside_front_interconnect');
      state.backsidePower = true;
      state.thinned = true;
    }
  }

  function handleFrontier(state, id, first, exposed, report) {
    const top = exposed[0]?.material;
    const dielectricSurface = exposed.length > 0 && exposed.every(film => isDielectric(film.material));
    const hasMetal = state.metals.length || state.silicide || state.metalGate;
    const hasCopper = state.metals.includes('cu') || state.metals.includes('cuseed');
    const flat = state.surfaceFlat && !state.deepMems && !state.resist;

    if (state.resist && FRONTIER_INTERNAL_PATTERN.has(id)) report('frontier_existing_resist');
    if (METALENSES.has(id)) {
      if (!flat) report('metalens_flat_wafer');
      if (first) {
        state.substrate = 'wafer';
        state.substrateMaterial = 'glass';
      }
      if (state.substrateMaterial === 'si') report('metalens_silicon_optics');
      deposit(state, 'tio2', true, { organicOptics: id === 'metalens_nil' });
    } else if (id === 'dsa') {
      state.resist = { coated: true, exposed: 'dsa', mask: 'lines', developed: true, etched: false };
      state.hfLast = false;
    } else if (id === 'area_selective') {
      const hasDielectric = exposed.some(film => isDielectric(film.material));
      const hasExposedMetal = exposed.some(film => METALS.has(film.material));
      if (!hasDielectric || !hasExposedMetal || state.resist) report('as_ald_surface');
      if (hasDielectric && !state.resist) deposit(state, 'al2o3', hasExposedMetal);
    } else if (id === 'cfet') {
      if (hasMetal) report('cfet_before_metal');
      else if (state.gate) report('cfet_existing_gate');
      state.advancedChannels = true;
      state.doped = true;
      state.gate = true;
      state.metalGate = true;
      state.gateOpened = false;
      deposit(state, 'sio2', true);
      deposit(state, 'hfo2', true);
    } else if (id === 'tmd_growth') {
      if (!dielectricSurface || state.resist) report('tmd_dielectric');
      if (hasCopper) report('tmd_copper_route');
      deposit(state, 'mos2');
    } else if (id === 'semimetal_contact') {
      if (!exposed.some(film => film.material === 'mos2')) report('bi_needs_tmd');
      deposit(state, 'bi', true);
      deposit(state, 'au', true);
    } else if (id === 'cnt_cmos') {
      if (!dielectricSurface) report('cnt_dielectric');
      deposit(state, 'cnt', true);
      deposit(state, 'au', true);
    } else if (id === 'remote_epitaxy') {
      if (!flat) report('remote_epi_flat_host');
      deposit(state, 'gaas');
    } else if (id === 'epigraphene' && first) {
      state.substrate = 'wafer';
      state.substrateMaterial = 'sic';
      deposit(state, 'graphene');
    } else if (id === 'epigraphene') {
      report('epigraphene_sic_start');
    } else if (id === 'tfln_photonics') {
      if (!exposed.length || exposed.some(film => !['sio2', 'glass'].includes(film.material)) || !flat) report('tfln_oxide');
      deposit(state, 'linbo3', true);
      deposit(state, 'sio2');
      deposit(state, 'au', true);
    } else if (id === 'stm_hdl') {
      if (hasMetal) report('stm_metal');
      if (top !== 'si' || !exposed[0].bulk || state.films.length || !flat) report('stm_bare_silicon');
      else if (!state.hfLast && state.needsClean) report('stm_surface_clean');
      state.atomicDopants = true;
      state.doped = true;
      deposit(state, 'si');
    } else if (id === 'tpl_3d') {
      report('tpl_last');
      deposit(state, 'photoresin', true, { organicOptics: true });
    }
  }

  function handleBackend(state, id, exposed, report) {
    if (state.metals.length && !state.passivated && state.substrate !== 'historic-device' &&
      (DICE.has(id) || id === 'hybrid_bonding' || (DIE_STEPS.has(id) && !state.diced))) report('missing_passivation');
    if (state.passivated && ['wafer_probe', 'wire_bonding', 'flip_chip'].includes(id) &&
      exposed.some(film => film.passivation && !film.padOpening)) report('missing_pad_opening');
    if (id === 'backgrinding' && state.backsidePower) report('backgrinding_after_bspdn');
    if (state.deepMems && ['backgrinding', 'blade_dicing', 'molding'].includes(id)) report('mems_mechanical_package_damage');
    if (id === 'wafer_probe') {
      if (!state.metals.length) report('probe_no_metal');
      state.probed = true;
    } else if (id === 'backgrinding') state.thinned = true;
    else if (DICE.has(id)) state.diced = true;
    else if (id === 'die_attach') {
      if (!state.diced) report('attach_before_dice');
      state.attached = true;
    } else if (id === 'wire_bonding') {
      if (!state.attached) report('bond_before_attach');
      if (!state.padMetal && state.substrate !== 'historic-device') report('bond_no_pads');
      state.bonded = true;
    } else if (id === 'flip_chip') {
      if (!state.diced) report('flip_before_dice');
      if (!state.metals.length && state.substrate !== 'historic-device') report('flip_no_metal');
      state.bonded = true;
    } else if (id === 'hybrid_bonding') {
      if (!state.freshCmp) report('hybrid_fresh_cmp');
      state.freshCmp = false;
    } else if (id === 'molding') {
      if (!state.bonded) report('mold_before_bond');
      state.molded = true;
    } else if (id === 'final_test') {
      if (!state.molded) report('test_before_mold');
      state.tested = true;
    }
  }

  function validate(steps, lang = 'zh') {
    const language = lang === 'en' ? 1 : 0;
    const issues = [];
    const states = [];
    let state = initialState();
    const emit = (index, code) => {
      const [severity, zhMessage, zhHint, enMessage, enHint] = RULES[code];
      issues.push({ index, severity, code, message: language ? enMessage : zhMessage,
        hint: language ? enHint : zhHint });
    };
    let previous = '';
    let eraReported = false;

    for (const [index, step] of steps.entries()) {
      const report = code => emit(index, code);
      const id = step?.id;
      const process = typeof id === 'string' && Object.hasOwn(catalog.byId, id) && catalog.byId[id];
      if (!process) {
        report('unknown_step');
        states.push(snapshot(state));
        previous = '';
        continue;
      }
      const params = defaultParams(id);
      const options = paramOptions(id);
      if (step.params !== undefined) {
        if (!step.params || typeof step.params !== 'object' || Array.isArray(step.params)) report('invalid_param');
        else for (const [key, value] of Object.entries(step.params)) {
          if (Object.hasOwn(options, key) && options[key].includes(value)) params[key] = value;
          else report('invalid_param');
        }
      }
      const signature = JSON.stringify([id, params]);
      const { cat } = process;
      const { material = DEPOSITED[id] } = params;
      const exposed = exposedLayers(state);
      if (signature === previous) report('duplicate_step');

      checkSubstrate(state, process, index === 0 ? undefined : steps[index - 1]?.id ?? '', report);
      if (state.resist?.exposed === 'dsa' && (state.resist.etched ? id !== 'resist_strip' : cat !== 'etch')) {
        report(state.resist.etched ? 'dsa_needs_strip' : 'dsa_needs_etch');
      }
      const startsMetal = (cat === 'depo' && METALS.has(material)) ||
        ['salicide', 'sintering', 'hkmg_rmg', 'damascene', 'backside_power', 'cfet',
          'semimetal_contact', 'cnt_cmos', 'tfln_photonics'].includes(id);
      if (startsMetal && state.pendingImplant !== null && !state.implantReported) {
        report('implant_before_metal');
        state.implantReported = true;
      }
      const contactStep = ['rie', 'wet_etch', 'cvd_tungsten'].includes(id) ||
        (id === 'sputtering' && ['ti', 'tin'].includes(material));
      if (state.metalGate && contactStep && !state.films.some(film => film.rmgCap)) report('missing_ild_after_rmg');
      checkThermal(state, id, material, report);

      if (cat !== 'backend' && !['hmds_prime', 'spin_coat'].includes(id)) state.primed = false;
      if (cat !== 'backend' && !['cmp', 'megasonic_clean'].includes(id)) state.freshCmp = false;
      if (cat === 'backend' && ['backgrinding', 'tsv'].includes(id)) state.freshCmp = false;

      if (CRYSTAL.has(id) || id === 'wafer_prep') {
        if (!state.diced && state.substrate !== 'historic-device') {
          state = initialState();
          state.substrate = id === 'wafer_prep' ? 'wafer' : 'ingot';
          if (id === 'wafer_prep') {
            state.substrateMaterial = 'si';
            dirty(state);
          }
        }
      } else if (cat === 'historic') {
        state.substrate = 'historic-device';
        state.padMetal = true;
      } else if (id === 'soi_smartcut') state.soi = true;
      else if (CLEAN.has(id)) {
        if (id !== 'megasonic_clean' && exposed.some(film => ['cu', 'cuseed', 'al'].includes(film.material))) report('clean_exposed_metal');
        state.needsClean = false;
        state.hfLast = false;
        state.surface = 'native-oxide';
      } else if (id === 'hf_dip') {
        if (exposed.some(film => film.material === 'al')) report('hf_on_al');
        state.hfLast = true;
        state.surface = 'h-terminated';
      } else if (cat === 'oxid') deposit(state, 'sio2');
      else if (cat === 'doping') {
        if (state.resist && !state.resist.developed) report('doping_undeveloped_resist');
        if (id === 'thermal_diffusion' && !exposed.some(film => film.material === 'sio2' && film.patterned)) report('blanket_diffusion');
        if (id !== 'thermal_diffusion') {
          if (state.pendingImplant === null) {
            state.pendingImplant = index;
            state.implantReported = false;
          }
          dirty(state);
        }
        state.doped = true;
      } else if (cat === 'depo') {
        handleDeposition(state, id, material, exposed, report);
        if (id === 'electroplating') state.copperOverburden = index;
      } else if (cat === 'litho') {
        handleLithography(state, id, params, exposed, report);
        if (id === 'spin_coat') state.hfLast = false;
      } else if (cat === 'etch') handleEtch(state, id, exposed, report);
      else if (cat === 'planar') handlePlanarization(state, id, report);
      else if (id === 'salicide') {
        if (!exposed.some(film => ['si', 'poly'].includes(film.material))) report('salicide_silicon');
        if (state.gate && !state.spacer) report('salicide_bridge');
        state.silicide = material;
        deposit(state, 'silicide', true);
      } else if (id === 'sintering') {
        if (!state.metals.length) report('sinter_no_metal');
      } else if (cat === 'module') {
        handleModules(state, id, report);
        if (id === 'gaa_nanosheet') state.gaaIndex = index;
      } else if (cat === 'backend') handleBackend(state, id, exposed, report);
      else if (cat === 'frontier') handleFrontier(state, id, index === 0, exposed, report);

      if (!['wafer', 'clean', 'backend'].includes(cat)) state.deviceStarted = true;
      if (!eraReported && state.coarseExposure && state.advancedChannels) {
        report('era_resolution');
        eraReported = true;
      }
      states.push(snapshot(state));
      previous = signature;
    }

    if (!steps.length) emit(-1, 'empty_chain');
    if (state.resist?.exposed === 'dsa') emit(steps.length - 1, state.resist.etched ? 'dsa_needs_strip' : 'dsa_needs_etch');
    else if (state.resist) emit(steps.length - 1, 'resist_at_end');
    if (state.pendingImplant !== null && !state.implantReported) emit(state.pendingImplant, 'implant_at_end');
    if (state.copperOverburden !== null) emit(state.copperOverburden, 'copper_cmp_at_end');
    if (state.gaaIndex !== null && !state.metalGate) emit(state.gaaIndex, 'gaa_missing_gate');
    return { ok: !issues.some(issue => issue.severity === 'error'), issues, states };
  }

  const RULES = {
    metalens_flat_wafer: ['error', '超透镜的模板或印模需要平坦的工作面，已有的台阶会造成纳米柱高度或复制深度不均。', '在器件图形形成前制作超透镜，或使用已平坦化的衬底。',
      'The metalens template or stamp needs a flat surface. Existing relief can vary the nanopillar height or imprint depth.', 'Fabricate the metalens before patterning devices, or use a planarized substrate.'],
    metalens_silicon_optics: ['info', '硅会吸收可见光。这种透射式可见光超透镜通常采用熔石英或透明光学玻璃，硅可用于适当的近红外波段。', '为透射式可见光设计选用透明衬底。以超透镜模块作为首步时，本模型使用预制熔石英晶圆。',
      'Silicon absorbs visible light. Transmissive visible metalenses typically use fused silica or transparent optical glass. Silicon can work at suitable near-infrared wavelengths.', 'Use a transparent substrate for visible transmission. When a metalens module starts the chain, the model uses a prepared fused-silica wafer.'],
    frontier_existing_resist: ['error', '该研究模块需要直接接触工作面，并自行完成所需的图形定义。已有光刻胶会遮挡界面。', '完成上一层的图形转移并去胶，再加入该模块。',
      'This research module needs direct access to the work surface and handles any patterning it requires. Existing resist covers the interface.', 'Finish pattern transfer and strip the existing resist before this module.'],
    polymer_optics_thermal: ['warning', '这一步超过 200 °C，可能使杂化压印树脂或打印聚合物变形、降解或放气。', '先做高温工艺，再制作聚合物光学结构。按材料数据核定后续热预算。',
      'This step exceeds 200 °C and can deform, degrade, or outgas the hybrid imprint resin or printed polymer.', 'Complete hot steps before making the polymer optics. Check the cured material data for the allowable thermal budget.'],
    polymer_optics_ash: ['warning', '氧等离子体灰化可能侵蚀暴露的有机光学结构，包括杂化压印树脂。', '在制作聚合物光学结构前完成灰化，或选用经验证兼容的去胶方法。',
      'Oxygen plasma ashing can attack exposed organic optics, including the hybrid imprint resin.', 'Finish ashing before forming the polymer optics, or use a qualified compatible resist strip.'],
    dsa_needs_etch: ['error', '选择性去除 PMMA 后，剩余的 PS 线条是临时刻蚀掩模，需要先把图形转移到下层。', '在 DSA 后紧接图形转移刻蚀，再去除 PS。',
      'Selective PMMA removal leaves PS lines as a temporary etch mask. Transfer the pattern into the underlying layer while the mask is in place.', 'Follow DSA immediately with a pattern-transfer etch, then strip the PS.'],
    dsa_needs_strip: ['error', '图形转移后仍留有 PS 掩模。后续加工会受残胶或热分解产物影响。', '刻蚀后立即加入去胶，再进行下一道工艺。',
      'The PS mask remains after pattern transfer. Residue or thermal decomposition products can interfere with further processing.', 'Strip the PS immediately after etching, then continue fabrication.'],
    as_ald_surface: ['warning', '该示例依赖同时露出的金属与介质。连续介质上等同于整面 ALD，连续金属上则缺少可供生长的介质区域。', '在铜大马士革抛光后等金属和介质共平面裸露的位置使用区域选择性 ALD。',
      'This example needs exposed metal and dielectric. A continuous dielectric receives blanket ALD, while a continuous metal field has no exposed dielectric for growth.', 'Use area-selective ALD on a mixed surface, such as exposed Cu and dielectric after damascene CMP.'],
    cfet_before_metal: ['error', '该 CFET 模块在制造堆叠纳米片时采用前道高温工艺，必须先于已有金属化或金属栅。', '把 CFET 放在隔离之后、接触和互连之前。',
      'This CFET module uses high-temperature front-end steps to build stacked nanosheets. It must precede existing metallization or metal gates.', 'Place the CFET after isolation and before contacts and interconnects.'],
    cfet_existing_gate: ['error', '该 CFET 模块自行形成上下晶体管的沟道和环绕金属栅。已有栅结构会妨碍堆叠。', '在隔离后的晶圆上直接使用 CFET 模块。',
      'This CFET module builds both transistor channels and their wraparound metal gates. Existing gates obstruct the stack.', 'Apply the CFET module directly after isolation.'],
    tmd_dielectric: ['warning', '该 MoS₂ 沟道集成流程需要连续的绝缘工作面。在裸硅、裸金属或光刻胶上直接沉积会偏离该器件结构。', '先制备干净的连续介质，再生长 MoS₂。',
      'This MoS₂ channel integration flow needs a continuous insulating surface. Deposition directly on bare silicon, metal, or resist would change the device stack.', 'Prepare a clean, continuous dielectric before growing MoS₂.'],
    tmd_copper_route: ['info', '铜互连后的 MoS₂ 生长在本模型中采用约 400 °C 的低温路线。部分晶圆级 MOCVD 工艺约需 700–1000 °C，会超出铜互连的热预算。', '核定低温生长的时间和衬层限制。高温路线应在铜金属化之前完成，或在供体上生长后转移。',
      'This model uses a MoS₂ growth route of about 400 °C after copper wiring. Some wafer-scale MOCVD routes run at about 700–1,000 °C and exceed the copper interconnect thermal budget.', 'Qualify the low-temperature growth time and liner limits. Run a high-temperature recipe before copper metallization or grow on a donor and transfer.'],
    bi_needs_tmd: ['error', '铋接触需要与二维半导体直接接触。此时表面没有露出的 MoS₂ 沟道。', '先完成 MoS₂ 生长。若有覆盖层，先开出接触窗口。',
      'The bismuth contacts need direct access to the two-dimensional semiconductor. There is no exposed MoS₂ channel at the surface.', 'Grow MoS₂ first. If it is capped, open contact windows before depositing Bi.'],
    bi_thermal_budget: ['error', '该步骤超过模型为铋接触预留的 250 °C 热预算，接近铋约 271 °C 的熔点。薄膜还可能在熔化前失稳。', '在沉积铋之前完成高温步骤，并为后续工艺选用低温路线。',
      'This step exceeds the model’s 250 °C budget for Bi contacts, close to bismuth’s melting point of about 271 °C. The thin film can become unstable before melting.', 'Complete hotter processing before depositing Bi and keep later steps within the qualified low-temperature budget.'],
    cnt_dielectric: ['warning', '该碳纳米管 CMOS 模块假定网络下方已有连续的背栅介质。', '先形成或沉积连续介质。如果在铜互连上堆叠，先覆盖并平坦化介质。',
      'This carbon-nanotube CMOS module assumes a continuous back-gate dielectric under the network.', 'Form a continuous dielectric first. For stacking over Cu wiring, cap and planarize the interconnect dielectric.'],
    remote_epi_flat_host: ['error', '剥离的 GaAs 薄膜需要与接收晶圆充分贴合，工作面起伏会引入空隙、褶皱或断裂。', '在器件起伏形成之前转移薄膜，或先平坦化接收面。',
      'The released GaAs membrane needs uniform contact with the receiver wafer. Surface relief can cause voids, wrinkles, or tears.', 'Transfer the membrane before creating device relief, or planarize the receiver first.'],
    epigraphene_sic_start: ['error', '约 1600 °C 的外延石墨烯生长直接消耗块体 SiC 表面，本模块自带 SiC 晶圆。', '将外延石墨烯模块放在流程首步，随后再制作其他薄膜或器件。',
      'Epigraphene growth at about 1,600 °C consumes the surface of bulk SiC. This module supplies its own SiC wafer.', 'Start the chain with epigraphene growth, then fabricate additional films or devices.'],
    tfln_oxide: ['warning', '薄膜铌酸锂键合需要平坦、连续的二氧化硅接收面。表面起伏或未覆盖的异质材料会妨碍键合。', '先制备洁净的氧化硅接收面，必要时进行 CMP。',
      'Thin-film lithium niobate bonding needs a flat, continuous silica surface. Relief or exposed dissimilar materials can interfere with bonding.', 'Prepare a clean silica bonding surface and use CMP if needed.'],
    tfln_thermal_budget: ['warning', '超过约 800 °C 的后续加工可能使铌酸锂中的锂向外扩散，改变薄膜组成与光学性能。', '先完成高温步骤，再键合铌酸锂并制作波导和电极。',
      'Processing above about 800 °C can drive lithium out of the lithium niobate film, changing its composition and optical properties.', 'Complete hot processing before bonding lithium niobate and forming waveguides and electrodes.'],
    stm_metal: ['error', '金属化后难以获得 STM 氢脱附所需的原子级洁净晶面。金属污染或现有器件结构会干扰表面制备。', '在沉积金属之前，以洁净的 Si(100) 晶圆开展 STM 光刻。',
      'Metallization interferes with preparing the atomically clean surface needed for STM hydrogen depassivation. Existing device structures or metal contamination can disrupt surface preparation.', 'Perform STM lithography on clean Si(100) before metallization.'],
    stm_bare_silicon: ['error', 'STM 氢脱附需要平坦、无遮盖的 Si(100) 晶面，才能制备氢钝化表面并识别晶格。', '选择裸 Si(100) 晶圆，在形成其他膜层或器件图形之前加工。',
      'STM hydrogen depassivation requires a flat, uncovered Si(100) crystal surface for hydrogen termination and lattice imaging.', 'Use a bare Si(100) wafer before depositing films or patterning devices.'],
    stm_surface_clean: ['warning', '晶圆制备后尚未安排清洗或 HF 去氧化层，残留物会影响原子级平整和氢钝化。', '安排清洗或 HF 去氧化层，并在 STM 光刻前完成超高真空表面制备和氢钝化。',
      'The prepared wafer has no recorded clean or HF dip. Residue can interfere with atomic-scale flatness and hydrogen termination.', 'Add a clean or HF dip, then prepare and hydrogen-terminate the surface in ultrahigh vacuum before STM lithography.'],
    stm_dopant_diffusion: ['warning', '超过约 500 °C 的热处理可能使已定位的磷原子扩散，降低原子级定位精度。', '在原子级掺杂前完成高温步骤，之后使用低温封帽和互连。',
      'Hot processing above about 500 °C can redistribute the positioned phosphorus atoms and degrade atomic placement accuracy.', 'Complete hot processing before atomic doping, then use low-temperature caps and interconnects.'],
    tpl_last: ['info', '双光子或光片打印的聚合物微光学结构通常在制程末端制作，例如直接打印在成品芯片或光纤端面上。', '在打印之前完成高温步骤和可能损坏聚合物的前道工艺。',
      'Two-photon or light-sheet printed polymer micro-optics are usually made at the end of fabrication, for example on a finished chip or fiber facet.', 'Finish hot steps and any front-end processing that could damage the polymer before printing.'],
    need_wafer: ['error', '该工艺要在平整晶圆上形成可控的膜层或图形，晶锭和空载台都无法提供这样的工作面。', '先加入 CZ 或 FZ 单晶生长，再加入切片、研磨与抛光。',
      'This process needs a flat wafer for controlled films or patterns. An ingot or empty chuck cannot provide that surface.', 'Add CZ or FZ crystal growth, followed by wafer slicing, lapping and polishing.'],
    need_ingot: ['error', '切片需要整段单晶作为原料，已抛光的薄晶圆无法再按晶锭切片。', '在晶圆制备之前加入 CZ 或 FZ 单晶生长。',
      'Slicing requires a bulk single-crystal ingot. A polished wafer is already a thin slice.', 'Place CZ or FZ crystal growth before wafer preparation.'],
    soi_before_device: ['error', 'Smart Cut 要键合并剥离供体硅层，已有器件起伏会妨碍全片键合。', '把 Smart Cut 移到晶圆制备之后、器件加工之前，并只保留一次。',
      'Smart Cut bonds and splits a donor silicon layer. Existing device topography prevents uniform wafer bonding.', 'Use Smart Cut once, after wafer preparation and before device fabrication.'],
    historic_finished: ['error', '早期器件模块已经形成独立器件，后续晶圆工艺无法在这个成品上继续构建集成电路。', '把这类模块移出晶圆流程，或在它之后只保留封装和测试。',
      'The historic module has already fabricated a discrete device. Subsequent wafer processing cannot use that finished part as an IC substrate.', 'Move the historic module to a separate chain, or follow it only with packaging and test.'],
    grown_junction_order: ['error', '生长结靠拉晶时改变熔体掺杂，冷却或切片后无法将这种结长入原晶体。', '把生长结放在工艺链开头，或紧跟 CZ 直拉单晶生长，表示在拉晶时改变熔体掺杂。',
      'A grown junction forms by changing dopant in the melt during crystal pulling. Once the crystal cools or is sliced, that growth step has passed.', 'Start the chain with the grown-junction module or place it directly after CZ crystal growth to model changing the melt dopant during pulling.'],
    expose_without_resist: ['error', '曝光靠光刻胶的光化学反应记录潜像，裸晶圆上不会留下可显影图案。', '在曝光之前加入旋涂光刻胶和前烘。',
      'Exposure records a latent image through photochemistry in the resist. A bare wafer cannot record a developable image.', 'Add resist spin coating and a soft bake before exposure.'],
    expose_without_soft_bake: ['warning', '胶内残余溶剂会改变感光性和膜厚，导致尺寸不均或图形变形。', '在旋涂与曝光之间加入前烘。',
      'Residual solvent changes resist sensitivity and film thickness, which can distort features or vary their dimensions.', 'Insert a soft bake between spin coating and exposure.'],
    double_exposure: ['warning', '两次曝光的剂量和潜像会叠加，改变显影后的线宽或图案。', '删去重复曝光，或先显影、转移图形并去胶，再开始下一层。',
      'The two exposure doses and latent images add together, changing the developed dimensions or pattern.', 'Remove the repeated exposure, or develop, transfer the pattern and strip the first coat before the next layer.'],
    expose_after_develop: ['warning', '显影已移除部分光刻胶，在剩余胶上曝光无法重建连续成像层。', '先去胶，再对下一层重新旋涂、前烘和曝光。',
      'Development has removed part of the resist. Exposing the remaining resist cannot rebuild a continuous imaging layer.', 'Strip the resist and apply a fresh coat and soft bake for the next layer.'],
    missing_peb: ['error', '该曝光工具在本模型中使用化学放大胶，曝光生成的光酸需要后烘驱动扩散和化学反应，才能产生足够的显影对比度。', '在最后一次曝光后、显影前加入 PEB。',
      'This tool is modeled with chemically amplified resist. The photoacid formed during exposure needs a post-exposure bake to diffuse and drive the reaction that creates development contrast.', 'Add PEB after the last exposure and before development.'],
    develop_without_exposure: ['error', '未曝光的光刻胶没有掩模定义的溶解度差异，显影液无法选择性形成图案。', '先旋涂并前烘，再选择一种曝光工具，最后显影。',
      'Unexposed resist lacks a mask-defined solubility contrast, so developer cannot form a selective pattern.', 'Coat and soft-bake the resist, expose it with a lithography tool, then develop.'],
    hmds_over_resist: ['warning', 'HMDS 要与基底表面的羟基反应以改善粘附，胶膜覆盖后接触不到这个界面。', '把 HMDS 移到旋涂之前。',
      'HMDS promotes adhesion by reacting with surface hydroxyl groups. Once the surface is coated, HMDS cannot reach that interface.', 'Move HMDS priming before resist spin coating.'],
    resist_recoat: ['warning', '新胶的溶剂可能溶胀或部分溶解旧胶，导致膜厚和成像不均。', '第二次旋涂之前先去胶，或删掉重复旋涂。',
      'Solvent in the new coat can swell or partially dissolve the old coat, producing nonuniform thickness and imaging.', 'Strip the existing resist before recoating, or remove the extra coat.'],
    bake_without_resist: ['warning', '前烘用于挥发胶中的溶剂，裸晶圆上没有胶膜可烘。', '在前烘之前加入旋涂。',
      'A soft bake evaporates solvent from a resist film. There is no resist on the wafer to bake.', 'Add spin coating before the soft bake.'],
    soft_bake_late: ['warning', '前烘应在成像前稳定胶膜，曝光后再烘会改变潜像。', '将前烘移到旋涂与曝光之间。',
      'A soft bake stabilizes the film before imaging. Heating after exposure can change the latent image.', 'Move the soft bake between coating and exposure.'],
    peb_order: ['warning', '后烘需要已经形成的潜像，并须在显影液移除选定区域以前驱动反应。', '把 PEB 移到曝光和显影之间。',
      'PEB acts on the latent image and must drive the reaction before developer removes the selected regions.', 'Move PEB between exposure and development.'],
    hard_bake_order: ['warning', '坚膜会使胶硬化，过早加热改变随后显影时的溶解速率。', '在坚膜之前完成曝光与显影。',
      'Hard bake hardens the resist. Baking too early changes its dissolution rate during subsequent development.', 'Complete exposure and development before hard baking.'],
    imprint_without_resist: ['error', '压印模具要在可流动或可固化的材料中复制浮雕，裸晶圆无法复制该图形。', '在纳米压印之前加入旋涂光刻胶。',
      'The imprint stamp replicates its relief in a flowable or curable material. Bare silicon cannot receive that relief.', 'Add resist spin coating before nanoimprint.'],
    imprint_develop: ['warning', '压印已形成浮雕，没有可继续显影的潜像。凹区底部通常仍留有一层薄残胶。', '移除显影，改用短时 O₂ 等离子体去残胶。',
      'Imprinting already forms the relief, leaving no latent image to develop. A thin residual layer usually remains at the bottoms of the recesses.', 'Remove development and use a brief O₂ plasma descum to clear the residual layer.'],
    sadp_mandrel: ['error', '自对准倍增需要先有图形化芯轴，侧墙才能从芯轴边缘复制更密的图形。', '在 SADP 前先完成一轮光刻（实际产线通常再将图形转移至非晶硅或无定形碳硬芯轴），以提供芯轴图案。',
      'Self-aligned pitch multiplication needs a patterned mandrel whose edges define the denser spacer pattern.', 'Pattern a mandrel before SADP via lithography (production flows typically transfer the resist image into an a-Si or amorphous-carbon mandrel first).'],
    strip_without_resist: ['warning', '灰化或溶剂去胶依赖有机胶膜，当前没有胶可去除。', '删去多余的去胶，或将其移到图形转移之后。',
      'Ashing or solvent stripping removes an organic film. There is no resist film to remove.', 'Remove the extra strip or move it after pattern transfer.'],
    resist_at_end: ['warning', '残留光刻胶会吸湿、放气或在后续加热中形成碳残留。', '在最后一次刻蚀或注入后加入去胶。',
      'Leftover resist can absorb moisture, outgas or leave carbon residue upon later heating.', 'Add a resist strip after the last etch or implantation.'],
    hot_with_resist: ['error', '该步骤的代表温度高于约 200 °C，普通光刻胶会软化、碳化或放气，污染晶圆和设备。', '在高温工艺前去胶。需要保留图案时，先将其转移到无机硬掩模。',
      'This step is modeled above about 200 °C. Ordinary resist can soften, char or outgas and contaminate the wafer and tool.', 'Strip the resist before heating. Transfer the pattern to an inorganic hard mask first if needed.'],
    al_thermal_budget: ['error', '铝金属化后超过约 450 °C 会加剧硅向铝中溶解，铝填入空洞形成尖刺并穿透浅结；Al–Si 共晶熔点约 577 °C（纯铝约 660 °C）。', '把高温工艺移到镀铝之前，或换成已验证的低温工艺。',
      'Above roughly 450 °C after Al metallization, silicon dissolves rapidly into aluminum, and Al fills the resulting pits as spikes that can short shallow junctions. The Al–Si eutectic melts at 577 °C (pure Al at 660 °C).', 'Move the hot step before aluminum deposition or choose a qualified low-temperature process.'],
    cu_thermal_budget: ['error', '铜互连常按约 400 °C 约束后续热预算，更高温度会加速扩散以及阻挡层和低 k 介质退化。', '将高温工艺移到镀铜以前，或采用经验证的低温后段工艺。',
      'Copper interconnects typically limit downstream processing to about 400 °C in this model. Higher temperatures accelerate diffusion and degradation of barriers and low-k dielectrics.', 'Complete hot processing before copper metallization, or use a qualified low-temperature back-end process.'],
    nisi_thermal_budget: ['warning', 'NiSi 在较高热预算下可能团聚或向高电阻的 NiSi₂ 等相演变，温度阈值随时间和膜厚变化。', '把高于约 550 °C 的步骤移到 NiSi 前，或选择经验证的硅化物工艺。',
      'High thermal budgets can agglomerate NiSi or drive it toward higher-resistance phases such as NiSi₂. The threshold depends on time and thickness.', 'Move steps above about 550 °C before NiSi formation or select a qualified silicide process.'],
    metal_in_furnace: ['error', '金属会在前段高温炉内扩散或污染炉管，并在后续晶圆中引入漏电或复合中心。', '把前段炉管工艺移到金属和硅化物形成之前。',
      'Metals can diffuse or contaminate front-end furnace tubes, introducing leakage or recombination centers on later wafers.', 'Move the front-end furnace process before metal or silicide formation.'],
    clean_exposed_metal: ['error', 'RCA 或食人鱼溶液中的氧化剂和酸碱组分会氧化并溶解暴露的铝或铜，破坏导线和焊盘。', '把清洗移到金属沉积前，或为金属层选择经验证的相容清洗。',
      'The oxidizers and acid/base chemistry of RCA or piranha can oxidize and dissolve exposed aluminum or copper, damaging lines and pads.', 'Move the clean before metallization or select a qualified metal-compatible clean.'],
    hf_on_al: ['warning', '稀 HF 会剧烈腐蚀暴露的铝；BOE 对铝的腐蚀较慢，但长时间或未加缓蚀配方仍会破坏氧化铝保护膜并导致侧蚀。', '在镀铝前完成该氧化物刻蚀，或保护铝并验证相容性。',
      'Unbuffered HF attacks exposed aluminum aggressively; NH₄F-buffered BOE etches Al more slowly, but prolonged exposure or uninhibited formulations can still strip its native oxide and corrode it.', 'Etch the oxide before depositing Al, or protect the Al and verify compatibility.'],
    pre_furnace_clean: ['warning', '抛光浆料、刻蚀聚合物、去胶残留或颗粒在高温下可留在界面、形成缺陷或污染炉管。', '在最近一次污染步骤后插入 RCA 清洗（重有机残留可先做 SPM；兆声仅辅助去颗粒，不能单独替代炉前金属去除）。',
      'Slurry, etch polymers, strip residue or particles can persist at hot interfaces, form defects or contaminate the furnace.', 'Insert an RCA clean after the last dirty step (precede with piranha for heavy organics; megasonic cleaning removes particles only and cannot replace metallic-ion removal before a furnace).'],
    epi_hf_last: ['warning', '硅表面的自然氧化层切断晶格连续性，可导致多晶成核或外延缺陷。', '在最后一次清洗后、硅外延前加入 HF dip 去自然氧化层。',
      'Native oxide interrupts silicon lattice continuity and can lead to polycrystalline nucleation or epitaxial defects.', 'Add an HF dip after the final clean and before silicon epitaxy.'],
    epi_silicon: ['error', '连续介质膜或金属隔开了籽晶表面，硅外延层无法延续原有晶格。', '在外延前打开硅窗口或去除盖层，再用 HF dip 处理自然氧化层。',
      'A continuous dielectric or metal film covers the seed surface, so silicon epitaxy cannot inherit its lattice.', 'Open a silicon window or remove the cap before epitaxy, then use an HF dip to remove native oxide.'],
    implant_before_metal: ['error', '注入造成晶格损伤，掺杂原子须经高温退火进入替位才能电激活；金属化后受限于热预算，已无法再做高温激活退火。', '在第一个金属步骤之前加入炉管退火、快速热退火或激光退火。',
      'Implantation damages the lattice, and dopants require high-temperature annealing to reach substitutional sites. After metallization, the thermal budget is too low to perform activation annealing.', 'Add furnace, rapid thermal, or laser annealing before the first metallization step.'],
    implant_at_end: ['warning', '注入损伤仍未修复，掺杂剂没有充分电激活，可能导致高电阻和结漏电。', '在最后一次注入和去胶后、金属化前加入激活退火。',
      'Unrepaired lattice damage and incomplete electrical activation can increase resistance and junction leakage.', 'Add an activation anneal after the final implant and resist strip, before metallization.'],
    blanket_diffusion: ['warning', '没有图形化氧化物阻挡层时，扩散源会在整个暴露的硅区域掺杂，无法限定横向位置。', '如果需要选区扩散，先生长足够厚的 SiO₂，光刻开窗并去胶。',
      'Without a patterned oxide barrier, the diffusion source dopes all exposed silicon and provides no lateral selectivity.', 'For selective diffusion, grow sufficiently thick SiO₂, open lithographic windows and strip the resist.'],
    doping_undeveloped_resist: ['error', '未显影的连续胶膜遮挡选区，阻止或改变到达硅表面的掺杂剂剂量。扩散高温还会破坏胶膜。', '注入前先曝光、显影。热扩散则先把图形转移到氧化物掩模并去胶。',
      'A continuous undeveloped resist film blocks or alters the dopant dose reaching silicon. Thermal diffusion also destroys the film.', 'Expose and develop before implantation. For thermal diffusion, transfer the pattern to an oxide mask and strip the resist.'],
    blanket_etch: ['warning', '没有显影胶图形或图形化硬掩模，刻蚀会作用于整个可接触表面。', '要局域刻蚀，先完成显影或制备硬掩模。若有意去除整面膜，可保留此步骤。',
      'Without developed resist or a patterned hard mask, the etchant acts across the entire accessible surface.', 'Develop a resist pattern or add a hard mask for local etching. Keep the step if blanket removal is intentional.'],
    nothing_to_etch: ['error', '当前没有该工艺能去除的暴露材料，例如 HF/BOE 无法用来深刻蚀裸硅。', '先沉积或暴露匹配的靶层，或改用适合当前表面的刻蚀工艺。',
      'This process has no compatible exposed material to remove. For example, HF/BOE cannot deep-etch bare silicon.', 'Deposit or expose a compatible target layer, or use an etch suited to the exposed surface.'],
    koh_hard_mask: ['error', '热 KOH 会侵蚀或掀起有机光刻胶。高选择比硅刻蚀需要氮化硅或足够厚的氧化物掩模。', '先刻开 Si₃N₄ 或厚 SiO₂ 硬掩模，再去胶并执行 KOH 刻蚀。',
      'Hot KOH attacks or lifts organic resist. Selective silicon etching needs silicon nitride or a sufficiently thick oxide mask.', 'Pattern Si₃N₄ or thick SiO₂, strip the resist and then run the KOH etch.'],
    koh_silicon: ['error', 'KOH 的各向异性来自硅晶面不同的溶解速率，连续薄膜会阻断 KOH 与硅接触。', '在无机硬掩模和下方阻挡层中打开露硅窗口。',
      'KOH anisotropy comes from different dissolution rates of silicon crystal planes. A continuous film prevents access to the silicon.', 'Open a window through the hard mask and any underlying blocking layers to expose silicon.'],
    isotropic_fine_etch: ['warning', '桶式等离子体主要由自由基驱动，容易横向钻蚀并损失 DUV/EUV 图形的细线宽。', '需要保留细线宽时改用有方向性的 RIE 或 ICP 刻蚀。',
      'Radical-driven barrel plasma is largely isotropic and can undercut fine DUV/EUV features.', 'Use directional RIE or ICP when fine linewidth control matters.'],
    cmp_without_film: ['warning', '自上次抛光或晶圆制备以来没有新增可抛的膜层，CMP 可能继续消耗基底并引入划痕。', '删除额外的 CMP，或在待平坦化的膜层沉积后使用它。',
      'No film has been added since the last polish or wafer preparation. CMP may consume the underlying surface and introduce scratches.', 'Remove the extra CMP or place it after the film that needs planarizing.'],
    reflow_bpsg: ['error', 'BPSG 中的硼和磷降低玻璃软化温度。当前表面没有这种可回流的玻璃。', '在回流前加入选择 BPSG 的 APCVD，并保留其表面暴露。',
      'Boron and phosphorus lower the softening temperature of BPSG. There is no exposed flowable glass of that type.', 'Deposit BPSG by APCVD before reflow and keep that film exposed.'],
    reflow_after_metal: ['error', '玻璃回流温度会破坏已形成的金属互连或硅化物，并可能污染炉管。', '把 BPSG 沉积和回流移到金属化之前。',
      'Glass reflow temperatures can damage metals or silicides already on the wafer and contaminate the furnace.', 'Move BPSG deposition and reflow before metallization.'],
    etchback_sog: ['error', 'SOG 回刻靠先填平低洼处的旋涂介质来降低表面起伏，当前没有可回刻的 SOG。', '先加入旋涂玻璃，再做回刻。',
      'SOG etch-back reduces topography by first filling recesses with a spin-coated dielectric. There is no SOG layer to etch back.', 'Add spin-on glass before etch-back.'],
    copper_barrier: ['error', '铜会扩散进入 Si/SiO₂，形成深能级陷阱并增加漏电。籽晶层和镀铜都需要连续的扩散阻挡层。', '在 Cu 籽晶层之前插入 TaN/Ta 溅射或 TaN ALD。',
      'Copper diffuses into Si and SiO₂, creating deep traps and increasing leakage. The seed and plated copper need a continuous diffusion barrier.', 'Insert sputtered TaN/Ta or ALD TaN directly before depositing the Cu seed.'],
    copper_seed: ['error', '电镀需要连续导电的铜籽晶来传递电流并提供均匀成核表面，否则容易形成空洞。', '在 TaN/Ta 之后、电镀前插入 Cu 籽晶层溅射。',
      'Electroplating needs a continuous conductive Cu seed to carry current and provide uniform nucleation. Otherwise the fill can contain voids.', 'Sputter a Cu seed after TaN/Ta and before electroplating.'],
    copper_cmp_at_end: ['warning', '电镀在沟槽上方留下连续的铜覆盖层，会把各条独立线路短接。', '在镀铜后加入 CMP，去除场区的铜和阻挡层。',
      'Plating leaves a continuous copper overburden above the trenches that can short independent lines together.', 'Add CMP after plating to remove copper and liner from the field.'],
    copper_dry_etch: ['error', '常规卤素等离子体刻蚀生成的卤化铜挥发性低，容易再沉积并桥连细线路。', '先在介质中刻槽，再做阻挡、籽晶、镀铜与 CMP，或使用大马士革模块。',
      'Conventional halogen plasma etching produces low-volatility copper halides that can redeposit and bridge fine features.', 'Etch trenches in dielectric first, then add barrier, seed, Cu plating and CMP, or use the damascene module.'],
    tungsten_barrier: ['error', 'WF₆ 会侵蚀裸硅，且直接在氧化物上形成的钨附着力不足。Ti/TiN 提供粘附和扩散阻挡。', '在 CVD 钨前溅射 Ti/TiN，或沉积 ALD TiN。',
      'WF₆ can attack bare silicon, and tungsten adheres poorly directly on oxide. Ti/TiN provides adhesion and a diffusion barrier.', 'Add sputtered Ti/TiN or ALD TiN immediately before CVD tungsten.'],
    salicide_silicon: ['error', '自对准硅化物是金属与暴露硅或多晶硅的固相反应，完整介质膜会挡住反应。', '在源漏或多晶硅栅上去掉盖层并打开反应窗口。',
      'Salicide forms by solid-state reaction between metal and exposed silicon or polysilicon. An intact dielectric blocks the reaction.', 'Remove the cap and expose source/drain silicon or polysilicon before salicide.'],
    salicide_bridge: ['error', '栅边缺少绝缘侧墙，硅化物可能横向形成导电桥，将栅和源漏短接。', '在硅化物形成前，用 LDD 与侧墙模块隔离栅边。',
      'Without an insulating spacer at the gate edge, silicide may form a conductive bridge from gate to source/drain.', 'Use the LDD and sidewall spacer module before silicidation.'],
    sinter_no_metal: ['warning', '接触烧结旨在改善既有金属接触界面，当前没有金属界面可改善。', '把烧结移到接触金属沉积后。',
      'Contact sintering improves an existing metal interface. There is no metallized interface to treat.', 'Move the sinter after contact metallization.'],
    isolation_after_gate: ['error', 'LOCOS 氧化或 STI 刻蚀与填充会消耗或重塑栅附近的表面，破坏现有栅几何结构。', '把 LOCOS 或 STI 移到多晶硅栅之前。',
      'LOCOS oxidation or STI trench etch and fill reshape the surface around the gate and can destroy existing gate geometry.', 'Move LOCOS or STI before the polysilicon gate.'],
    spacer_gate: ['error', '侧墙来自共形膜在栅立壁上的残留，LDD 注入也以现有栅边自对准。', '先加入多晶硅栅，再加入 LDD 与侧墙。',
      'Spacers form where conformal film remains on gate sidewalls, and LDD implantation aligns to the existing gate edge.', 'Add a poly-Si gate before LDD and spacer formation.'],
    sige_gate_spacer: ['error', '嵌入 SiGe 的凹槽依靠栅和侧墙界定，缺失时可能侵蚀沟道或外延到错误区域。', '先形成栅与侧墙，再加入应变 SiGe 源漏模块。',
      'The gate and spacer bound the recess for embedded SiGe. Without them, the recess may consume the channel or grow in unintended areas.', 'Form the gate and spacers before the strained SiGe source/drain module.'],
    rmg_prerequisites: ['error', '后栅工艺靠层间介质支撑轮廓，CMP 露出假栅顶部后才能抽走多晶硅并填入高 k/金属栅。', '依序加入假多晶硅栅、ILD 沉积、露栅 CMP 和 HKMG 后栅。',
      'Gate-last integration relies on the ILD to support the gate trench. CMP must expose dummy poly so it can be removed and replaced with high-k and metal.', 'Use dummy poly gate, ILD deposition, gate-opening CMP and HKMG replacement in that order.'],
    fin_after_gate: ['error', 'FinFET 栅需要包住鳍顶和侧壁，已经完成栅后再刻鳍会破坏栅。', '把鳍形成移到栅形成之前。',
      'A FinFET gate wraps the fin top and sidewalls. Etching fins after gate formation would damage the gate.', 'Move fin formation before gate formation.'],
    gaa_after_gate: ['error', '纳米片堆叠要先定义和释放，栅才能包围沟道。先制栅会阻挡沟道成形。', '先形成 GAA 纳米片，再加工假栅及替代金属栅。',
      'The nanosheet stack must be prepared so the gate can wrap the released channels. An existing gate blocks channel formation.', 'Prepare the GAA nanosheets before dummy and replacement gate formation.'],
    gaa_missing_gate: ['error', '纳米片沟道需要环绕式栅极才能从各侧控制载流子。仅有沟道堆栈无法构成可开关的晶体管。', '在纳米片之后加入多晶硅假栅，并补上 ILD、CMP 与替代金属栅。',
      'A nanosheet channel needs a surrounding gate for electrostatic control. The channel stack alone cannot switch as a transistor.', 'Add a dummy poly gate after the nanosheets, followed by ILD, CMP and replacement metal gate.'],
    damascene_dielectric: ['error', '大马士革把铜填入介质中的通孔和沟槽，缺少顶层介质就无法电隔离线条。', '在大马士革前沉积 SiO₂ 或低 k 介质。',
      'Damascene embeds copper in dielectric vias and trenches. Without a top dielectric there is no insulating mold for the lines.', 'Deposit SiO₂ or a low-k dielectric before damascene.'],
    damascene_front_end: ['warning', '互连的用途是连接器件端点。当前还没有识别到晶体管、已掺杂区域或接触。', '做完整芯片时先形成器件和接触。单独练习互连时可保留警告。',
      'Interconnects are intended to join device terminals. The chain has no tracked transistor, doped region or contact.', 'Build devices and contacts first for a complete chip. Keep the step if this is an interconnect-only exercise.'],
    damascene_contacts: ['warning', '介质会将互连和器件电隔离。当前没有识别到露出的接触孔或下方已完成的布线。', '先刻出接触孔并填入接触金属，再加上层介质及大马士革。',
      'Dielectric isolates the wiring from the device. No opened contact or completed underlying routing is tracked.', 'Open and fill device contacts before depositing the interconnect dielectric and running damascene.'],
    backside_front_interconnect: ['error', '背面供电要在正面器件与互连形成后键合载片、减薄并连接埋置端点。当前缺少已完成的正面布线。', '先完成正面互连，例如刻槽、阻挡、籽晶、电镀和 CMP，再做背面供电。',
      'Backside power uses carrier bonding, thinning and access to buried terminals after front-side devices and wiring are built.', 'Finish front-side interconnect, for example trench etch, liner, seed, plating and CMP, before backside power.'],
    probe_no_metal: ['warning', '针测依靠导电焊盘传输信号和电源，当前没有沉积金属可接触。', '在针测前完成金属化和测试焊盘。',
      'Probing needs conductive pads to deliver signals and power. The chain has no deposited metal to contact.', 'Complete metallization and form probe pads before wafer probing.'],
    after_dicing: ['error', '划片后已失去完整晶圆，单颗芯片无法再按晶圆工艺夹持、对准或全片处理。', '把该晶圆级步骤移到划片之前。划片后保留装片、键合、塑封和测试。',
      'Dicing breaks up the wafer, so individual dies cannot be chucked, aligned or processed as a whole wafer.', 'Move this wafer-level step before dicing. Follow dicing with die assembly, bonding, molding and test.'],
    attach_before_dice: ['error', '装片要搬运和定位单颗芯片，未切开的晶圆无法逐颗装到载体。', '先加入砂轮划片或隐形切割，再装片。',
      'Die attach picks up and positions individual chips. An unsingulated wafer cannot be placed die by die.', 'Add blade or stealth dicing before die attach.'],
    bond_before_attach: ['error', '键合时压力或超声会移动未固定的芯片，导致焊点移位或断裂。', '在引线键合前先划片并固定芯片。',
      'Bonding force or ultrasound can move an unsecured die, causing misplaced or broken bonds.', 'Dice and attach the die before wire bonding.'],
    bond_no_pads: ['error', '引线需要可塑的 Al/Au/Cu 焊盘形成金属互接，绝缘膜或仅有阻挡层无法形成可靠焊点。', '先在晶圆上制备 Al、Au 或 Cu 焊盘并预留开窗，再装片和键合。',
      'Wire bonds need ductile Al, Au or Cu pads to form a metallurgical connection. An insulator or liner alone cannot form a reliable bond.', 'Form Al, Au or Cu pads with openings at wafer level before die attach and bonding.'],
    flip_before_dice: ['error', '本流程的倒装焊定位并翻转单颗芯片，因此需要已分离的芯片。', '把倒装焊移到划片之后。',
      'This flip-chip flow aligns and flips individual dies, so the dies must first be singulated.', 'Move flip-chip bonding after dicing.'],
    flip_no_metal: ['error', '倒装焊的凸点必须接触金属焊盘才能连通电路并保持接合。', '在划片之前制备金属焊盘和适合的凸点结构。',
      'Flip-chip bumps need metallized landing pads for electrical continuity and a stable joint.', 'Form metal pads and suitable bump structures before dicing.'],
    mold_before_bond: ['error', '塑封胶固化后会封住互连位置，无法再对焊盘施压或接合。', '先执行引线键合或倒装焊，再塑封。',
      'Cured mold compound covers interconnect sites, preventing later access for bonding.', 'Wire-bond or flip-chip the die before molding.'],
    test_before_mold: ['warning', '成品测试要覆盖封装造成的开路、应力和热路径变化，过早测试无法发现这些失效。', '把成品测试移到塑封后。晶圆裸测请用晶圆针测。',
      'Final test is intended to catch packaging-induced opens, stress and changes in thermal behavior. Earlier test misses those failures.', 'Move final test after molding. Use wafer probing for bare-wafer test.'],
    hybrid_fresh_cmp: ['warning', '混合键合需要共面的铜/介质表面，额外的刻蚀、沉积或污染会形成空洞或接触开路。', '在混合键合前对键合面做 CMP，并紧接经验证的清洗与活化。',
      'Hybrid bonding needs coplanar copper and dielectric surfaces. Further etch, deposition or contamination can create voids or opens.', 'Polish the bond surface by CMP before bonding, followed by qualified surface cleaning and activation.'],
    missing_passivation: ['warning', '最后金属上缺少 PECVD 保护层，湿气和搬运划痕可能腐蚀或损伤铝与铜线路。', '在最后金属层上沉积 PECVD Si₃N₄ 或 SiO₂，并为焊盘保留开窗。',
      'The last metallization lacks a PECVD protective film. Moisture and handling scratches can corrode or damage Al and Cu wiring.', 'Deposit PECVD Si₃N₄ or SiO₂ after the last metal and provide pad openings.'],
    missing_pad_opening: ['error', '末层金属已被钝化介质完全覆盖，未开焊盘窗口时探针或键合线无法与金属电接触。', '在钝化层沉积后增加光刻与刻蚀（并去胶）打开焊盘窗口，再进行针测或键合。',
      'Passivation completely covers the top metal. Without etched pad openings, probes or bonds cannot make electrical contact.', 'Pattern and etch pad openings through the passivation (and strip resist) before probing or bonding.'],
    missing_ild_after_rmg: ['error', '替代金属栅完成后栅顶金属处于暴露状态，直接开接触孔或沉积接触金属会将栅极与源漏短接。', '在 HKMG 后栅之后先沉积层间介质/自对准接触盖层，再光刻刻蚀接触孔并填充钨。',
      'The replacement metal gate top is exposed after gate-last fill. Etching contacts or depositing contact metal directly can short the gate to source/drain.', 'Deposit an ILD or self-aligned contact cap after HKMG replacement before patterning and filling contacts.'],
    backgrinding_after_bspdn: ['error', '背面供电流程已经完成晶圆减薄并构筑了背面电源网络，后续再做背面研磨会磨毁背面金属或器件层。', '删除背面供电之后的背面研磨步骤。',
      'Backside power already thins the silicon to a few hundred nm and builds the backside power grid. Backgrinding afterward would grind away that network.', 'Remove backgrinding after backside power delivery.'],
    au_missing_adhesion: ['warning', '金与硅、氧化硅和氮化硅的附着力很差，直接沉积易在剥离或键合时脱落；且金会污染前段硅器件载流子寿命。', '在蒸镀金之前先沉积薄 Ti（或 Cr）粘附层，并避免将金带入前段 CMOS 产线。',
      'Gold adheres poorly to Si, SiO₂, and Si₃N₄ and readily peels during lift-off or bonding; Au also degrades carrier lifetime in front-end silicon.', 'Deposit a thin Ti (or Cr) adhesion layer before gold evaporation, and keep Au out of front-end CMOS lines.'],
    wet_etch_fine_pattern: ['warning', '湿法腐蚀为各向同性，横向钻蚀量接近刻蚀深度，会严重破坏亚微米或 DUV/EUV 细图形线宽。', '精细图形转移改用各向异性的 RIE、ICP 或 ALE 刻蚀。',
      'Wet etching is isotropic, undercutting laterally by roughly the etch depth and destroying sub-micron or DUV/EUV fine features.', 'Use directional RIE, ICP, or ALE for fine pattern transfer.'],
    o2_ash_on_lowk_or_cu: ['warning', 'O₂ 等离子灰化会剥离低 k 介质中的甲基导致 k 值升高和吸湿，并氧化暴露的铜表面。', '在低 k 或露铜后段工艺中，实际产线需改用 H₂/N₂ 还原性等离子体或相容湿法去胶。',
      'O₂ plasma ashing strips methyl groups from low-k dielectrics (raising k and moisture uptake) and oxidizes exposed copper.', 'In BEOL low-k or exposed-Cu flows, production fabs replace O₂ ash with reducing H₂/N₂ plasma or Cu-compatible wet strippers.'],
    mems_mechanical_package_damage: ['warning', 'MEMS 释放空腔或深槽结构非常脆弱：背面研磨与水冲砂轮划片易致薄膜碎裂粘连，环氧塑封会直接封死活动结构。', '优先改用隐形切割 (stealth dicing)，并采用带光学窗或压力孔的腔体封装替代环氧塑封。',
      'Released MEMS cavities and membranes are fragile: backgrinding and water-jet blade dicing can fracture or cause stiction, and epoxy transfer molding locks moving parts shut.', 'Use stealth dicing instead of blade dicing, and use an open-cavity/window package rather than solid epoxy molding.'],
    liftoff_process_mismatch: ['warning', '在光刻胶图形上直接沉积金属属于剥离 (lift-off) 工艺，需要视线蒸发与有机溶剂浸泡剥离；溅射易包覆侧壁且 O₂ 等离子灰化无法带走顶层金属。', '工业铝互连请先整面沉积金属，再光刻、刻蚀并去胶；若刻意做剥离，请用电子束蒸发并配合溶剂剥离。',
      'Depositing metal onto patterned resist is a lift-off flow, which requires line-of-sight evaporation and solvent lift-off; conformal sputtering coats sidewalls and O₂ plasma ashing cannot remove the metal overburden.', 'For standard subtractive Al wiring, deposit blanket metal first, then pattern, etch, and strip; for intentional lift-off, use e-beam evaporation with solvent lift-off.'],
    era_resolution: ['warning', '年代与分辨率提示：早期接触式曝光约 2–5 µm，可用于粗图形，但无法定义约 20 nm 的先进沟道特征。', '把接触式曝光限于粗图形。先进沟道图形使用相应的 DUV 多重图形或 EUV 工艺。',
      'Era and resolution check: early contact printing at around 2–5 µm can define coarse features but cannot resolve advanced channel features of around 20 nm.', 'Use contact printing for coarse levels. Use appropriate DUV multiple patterning or EUV for advanced channel features.'],
    duplicate_step: ['info', '连续两步工艺和参数完全相同，重复处理会累加剂量、膜厚或刻蚀量。', '若并非刻意重复处理，删除第二个步骤。',
      'Adjacent steps use the same process and parameters, so dose, thickness or removal can accumulate.', 'Remove the second step unless repeated processing is intentional.'],
    empty_chain: ['info', '工艺链还没有步骤，也就没有可跟踪的晶圆或器件状态。', '选择一个预设，或先加入晶体生长和晶圆制备。',
      'The chain is empty, so there is no wafer or device state to track.', 'Choose a preset or start with crystal growth and wafer preparation.'],
    unknown_step: ['error', '目录中没有这个工艺，无法确定它对材料或结构的影响。', '删除该步骤，或从当前目录选择相应工艺。',
      'The catalog has no matching process, so its effect on materials and structure is undefined.', 'Remove the step or choose the corresponding process from the current catalog.'],
    invalid_param: ['error', '参数超出该工艺的目录范围，无法确定材料或图案的物理行为。模型暂用默认值继续。', '把参数改为工艺卡片中提供的选项。',
      'The parameter is outside the process’s catalog options, so its material or pattern behavior is undefined. The simulation continues using the default.', 'Choose one of the parameter values listed for this process.']
  };

  const step = (id, params) => params ? { id, params } : { id };
  const material = (id, value) => step(id, { material: value });
  const dope = (id, value) => step(id, { dopant: value });
  const wafer = () => [step('cz_growth'), step('wafer_prep'), step('rca_clean')];
  const strip = () => step('resist_strip');
  const clean = () => step('rca_clean');
  const packageDie = () => ['wafer_probe', 'backgrinding', 'blade_dicing', 'die_attach',
    'wire_bonding', 'molding', 'final_test'].map(id => step(id));
  const packageFlip = (...waferSteps) => ['wafer_probe', ...waferSteps,
    'flip_chip', 'molding', 'final_test'].map(id => step(id));
  const litho = (tool, mask, hard = !CAR.has(tool)) => [
    ...(tool === 'contact_aligner' ? [] : [step('hmds_prime')]),
    step('spin_coat'), step('soft_bake'), step(tool, { mask }),
    ...(CAR.has(tool) ? [step('peb')] : []), step('develop'),
    ...(hard ? [step('hard_bake')] : [])
  ];
  const openOxide = (tool, mask = 'holes') => [...litho(tool, mask), step('wet_etch'), strip()];
  const passivate = tool => [material('pecvd', 'si3n4'), ...litho(tool, 'holes'), step('rie'), strip()];
  const evaporateAl = tool => [material('thermal_evaporation', 'al'), ...litho(tool, 'lines'),
    step('wet_etch'), strip(), step('sintering')];
  const sputterAl = tool => [material('sputtering', 'al'), ...litho(tool, 'lines'),
    step('rie'), strip(), step('sintering')];
  const copperFill = () => [material('sputtering', 'tan'), material('sputtering', 'cuseed'),
    step('electroplating'), step('cmp')];
  const implant = (tool, value, mask = 'wide') => [...litho(tool, mask),
    dope('ion_implant', value), strip()];
  const tungstenContacts = tool => [...litho(tool, 'holes'), step('rie'), strip(),
    material('sputtering', 'ti'), material('sputtering', 'tin'), step('cvd_tungsten'), step('cmp')];
  const preset = (id, zh, en, zhDesc, enDesc, steps, broken = false) =>
    ({ id, name: { zh, en }, desc: { zh: zhDesc, en: enDesc }, steps, broken });

  const PRESETS = [
    preset('planar-bipolar', '1959 平面工艺双极晶体管', '1959 Planar Bipolar Transistor',
      '在 n 型起始晶圆上通过氧化掩模依次扩散 p 型基区和 n 型发射极，再蒸镀铝。目录中的清洗、去胶和封测步骤用来表示当时的同类操作。保留保护性热氧化层，因此末金属上没有模型要求的现代 PECVD 钝化层。',
      'Diffuse the p-type base and n-type emitter through oxide masks on an n-type wafer, then evaporate Al. Catalog cleaning, stripping and packaging steps stand in for period equivalents. The retained thermal oxide predates the model’s final PECVD passivation check.',
      [...wafer(), step('wet_oxidation'), ...openOxide('contact_aligner', 'wide'), clean(),
        dope('thermal_diffusion', 'p'), step('wet_oxidation'), ...openOxide('contact_aligner'), clean(),
        dope('thermal_diffusion', 'n'), step('dry_oxidation'), ...openOxide('contact_aligner'),
        ...evaporateAl('contact_aligner'), ...packageDie()]),
    preset('silicon-gate', '1971 PMOS/NMOS 硅栅工艺', '1971 PMOS/NMOS Silicon-Gate Process',
      '以单极性 MOS 流程展示 LOCOS、硅栅与自对准扩散。整片去除暴露的薄氧化层后，由硅栅直接掩蔽 n 型源漏扩散，在 p 型衬底上形成 NMOS。反转掺杂极性可示意 PMOS。末金属使用当时常见的氧化物保护。',
      'A single-polarity MOS flow illustrates LOCOS, a silicon gate, and self-aligned diffusion. After a blanket thin-oxide dip, the gate masks n-type source/drain diffusion on p-type silicon. Reverse the polarities to illustrate PMOS. The flow uses period oxide protection.',
      [...wafer(), step('locos'), step('poly_gate'), step('wet_etch'), clean(), dope('thermal_diffusion', 'n'),
        material('apcvd', 'sio2'), ...openOxide('contact_aligner'),
        ...evaporateAl('contact_aligner'), ...packageDie()]),
    preset('cmos-12um', '1985 1.2 µm CMOS', '1985 1.2 µm CMOS',
      '以选区注入示意阱和互补源漏，采用 LOCOS 隔离与 LDD 侧墙。BPSG 回流兼作源漏激活，随后用 RIE 开接触孔并制作铝互连。',
      'Selective implants represent the well and complementary junctions. After LOCOS and LDD spacer formation, BPSG reflow doubles as source/drain activation. RIE opens contacts before aluminum wiring.',
      [...wafer(), ...implant('g_line_stepper', 'n'), step('furnace_anneal'), clean(), step('locos'),
        step('poly_gate'), step('ldd_spacer'), ...implant('g_line_stepper', 'n'),
        ...implant('g_line_stepper', 'p'), material('apcvd', 'bpsg'), step('bpsg_reflow'),
        ...litho('g_line_stepper', 'holes'), step('rie'), strip(),
        ...sputterAl('g_line_stepper'), ...passivate('g_line_stepper'), ...packageDie()]),
    preset('cmos-035um', '1995 0.35 µm CMOS', '1995 0.35 µm CMOS',
      '炉管推进阱区并沿用 LOCOS 隔离。形成钛硅化物并以 CMP 平坦化层间介质后，用 i 线曝光开接触孔，再制作钨塞和铝布线。',
      'A furnace drives in the well, and LOCOS provides isolation. After titanium silicide formation and ILD CMP, i-line lithography defines contacts for tungsten plugs and aluminum wiring.',
      [...wafer(), ...implant('i_line_stepper', 'n'), step('furnace_anneal'), clean(), step('locos'), step('poly_gate'),
        step('ldd_spacer'), ...implant('i_line_stepper', 'n'), ...implant('i_line_stepper', 'p'),
        step('rta'), material('salicide', 'ti'), material('pecvd', 'sio2'), step('cmp'), ...tungstenContacts('i_line_stepper'),
        ...sputterAl('i_line_stepper'), ...passivate('i_line_stepper'), ...packageDie()]),
    preset('cu-130nm', '2001 130 nm 铜双大马士革', '2001 130 nm Cu Dual Damascene',
      'STI 后注入并推进阱区，形成 Co 硅化物、平坦化层间介质后制作钨接触。将通孔和沟槽两轮图形转移到低 k 介质，再衬 TaN、溅射铜籽晶、电镀并 CMP，最后倒装焊。',
      'Implant and drive in the well after STI, then form Co silicide, planarize the ILD, and build tungsten contacts. Transfer via and trench patterns into low-k dielectric, add TaN and Cu seed, electroplate and polish, then finish with flip-chip packaging.',
      [...wafer(), step('sti'), ...implant('krf_scanner', 'n'), step('furnace_anneal'), clean(),
        step('poly_gate'), step('ldd_spacer'), ...implant('krf_scanner', 'n'),
        ...implant('krf_scanner', 'p'), step('rta'), material('salicide', 'co'),
        material('pecvd', 'sio2'), step('cmp'), ...tungstenContacts('krf_scanner'), material('pecvd', 'lowk'),
        ...litho('krf_scanner', 'holes'), step('rie'), strip(),
        ...litho('krf_scanner', 'trench'), step('rie'), strip(), ...copperFill(),
        ...passivate('krf_scanner'), ...packageFlip('backgrinding', 'blade_dicing')]),
    preset('finfet-22nm', '2011 22 nm FinFET + HKMG', '2011 22 nm FinFET + HKMG',
      '先形成鳍与鳍间浅槽隔离，再制作假栅、侧墙及原位硼掺杂 SiGe 源漏（PMOS）与 n 型源漏注入（NMOS）。ILD CMP 露出假栅后完成替代金属栅并补沉积层间介质，接着制作钨接触、铜布线与倒装焊封装。',
      'Form fins with inter-fin isolation, then dummy gate, spacers, in-situ B-doped SiGe S/D (PMOS), and n-type S/D implant (NMOS). After ILD CMP and replacement metal gate, deposit an upper ILD cap, build tungsten contacts and copper wiring, and finish with flip-chip packaging.',
      [...wafer(), step('finfet'), step('poly_gate'), step('ldd_spacer'), step('strained_sige'),
        ...implant('i_line_stepper', 'n'), step('rta'), material('pecvd', 'sio2'), step('cmp'),
        step('hkmg_rmg'), material('pecvd', 'sio2'), ...tungstenContacts('arf_immersion'), material('pecvd', 'lowk'),
        step('damascene'), ...passivate('i_line_stepper'), ...packageFlip('backgrinding', 'blade_dicing')]),
    preset('gaa-2nm', '2025 2 nm GAA + 背面供电', '2025 2 nm GAA + Backside Power',
      '教学示意流程：准备纳米片沟道（含隔离），形成假栅、侧墙与替代金属栅，补沉积层间介质后完成正面接触、铜互连与背面供电，最后采用隐形切割与倒装焊/先进封装。目录中的注入与钨塞分别示意 2 nm 的外延源漏与 Co/Ru/Mo 局部接触。',
      'An illustrative flow prepares nanosheet channels (with isolation), builds a dummy and replacement gate, caps with ILD, completes front-side contacts, Cu wiring, and backside power, and finishes with stealth dicing and flip-chip packaging. Catalog implant and W plugs stand in for 2 nm epitaxial S/D and Co/Ru/Mo local contacts.',
      [...wafer(), step('gaa_nanosheet'), step('poly_gate'), step('ldd_spacer'), step('strained_sige'),
        ...implant('i_line_stepper', 'n'), step('laser_anneal'), material('pecvd', 'sio2'), step('cmp'),
        step('hkmg_rmg'), material('pecvd', 'sio2'), ...tungstenContacts('euv'), material('pecvd', 'lowk'), step('damascene'),
        step('backside_power'), ...passivate('i_line_stepper'), ...packageFlip('stealth_dicing')]),
    preset('mems', 'MEMS 微镜 / 压力传感器', 'MEMS Micromirror / Pressure Sensor',
      '先用氮化硅硬掩模定义背面 KOH 体硅空腔，在正面制作 Ti/Au 电极（Ti 作粘附层），再用 Bosch DRIE 释放深槽结构，并以无水隐形切割分离芯片。活动微镜/膜片需采用带窗口或通气孔的腔体封装而非环氧塑封，且为避免膜应力保留无末层 PECVD 钝化的提示。',
      'A nitride mask defines a backside KOH bulk-silicon cavity, front-side Ti/Au electrodes (Ti for adhesion) are formed, and Bosch DRIE releases the deep trenches before dry stealth dicing. Moving micromirrors/diaphragms require cavity/window packaging rather than epoxy molding, and the final PECVD passivation warning is kept visible because cap stress affects moving membranes.',
      [...wafer(), material('lpcvd', 'si3n4'), ...litho('i_line_stepper', 'wide'), step('rie'),
        strip(), step('koh_etch'), ...litho('i_line_stepper', 'lines', false),
        material('ebeam_evaporation', 'ti'), material('ebeam_evaporation', 'au'), strip(),
        ...litho('i_line_stepper', 'trench'), step('drie_bosch'), strip(), step('wafer_probe'), step('stealth_dicing')]),
    preset('research-mos2-bi', '二维 MoS₂ 晶体管与半金属接触（研究）', '2D MoS₂ Transistor with Semimetal Contacts (Research)',
      '以掺杂硅衬底作背栅，在二氧化硅上低温生长单层 MoS₂，最后形成带金盖层的铋源漏接触。',
      'Use doped silicon as the back gate, grow monolayer MoS₂ on silicon dioxide at low temperature, then form Bi source and drain contacts with an Au cap.',
      [...wafer(), step('dry_oxidation'), step('tmd_growth'), step('semimetal_contact')]),
    preset('research-visible-metalens', '晶圆级可见光超透镜（研究）', 'Wafer-Scale Visible Metalens (Research)',
      '从预制熔石英晶圆开始，用纳米压印复制杂化树脂纳米柱，经紫外固化和脱模后沉积薄 TiO₂ 壳层。',
      'Start with a prepared fused-silica wafer, imprint hybrid-resin nanopillars, UV cure and demold, and add a thin TiO₂ shell.',
      [step('metalens_nil')]),
    preset('research-cnt-beol', '铜互连上单片堆叠 CNT CMOS（研究）', 'Monolithic CNT CMOS over Copper Interconnects (Research)',
      '在硅 CMOS 底层完成钨接触与铜互连，覆盖并平坦化层间介质，再沉积薄背栅介质，以约 300 °C 的研究工艺构建碳纳米管 CMOS 上层。',
      'Finish the lower silicon CMOS tier with W contacts and Cu wiring. Cap and planarize the interconnect dielectric, add a thin back-gate dielectric, then build the CNT CMOS tier with a research process around 300 °C.',
      [...wafer(), step('sti'), step('cfet'), material('pecvd', 'sio2'), ...tungstenContacts('euv'),
        material('pecvd', 'sio2'), step('damascene'), material('pecvd', 'sio2'), step('cmp'),
        material('ald', 'hfo2'), step('cnt_cmos')]),
    preset('broken-cu', '错误示范：铜缺阻挡层', 'Broken: Cu without a diffusion barrier',
      '已镀铜但没有 TaN/Ta。检查为什么 Cu 籽晶和镀铜都会触发阻挡层错误。',
      'The Cu seed and plating were added without TaN/Ta. Inspect why both copper steps flag the missing liner.',
      [...wafer(), material('pecvd', 'sio2'), ...litho('krf_scanner', 'trench'), step('rie'),
        strip(), material('sputtering', 'cuseed'), step('electroplating'), step('cmp')], true),
    preset('broken-implant', '错误示范：注入后未退火', 'Broken: Implant without annealing',
      '离子注入之后直接蒸镀铝。规则将金属化前未激活掺杂报告为错误。',
      'Al follows implantation directly. The engine flags missing dopant activation before metallization as an error.',
      [...wafer(), ...implant('i_line_stepper', 'n'), ...evaporateAl('i_line_stepper')], true),
    preset('broken-resist', '错误示范：带胶热氧化', 'Broken: Thermal oxidation with resist',
      '显影后直接进行高温干氧氧化。观察胶在氧化炉中的热失效，并检查如何保留掩模图形。',
      'Dry oxidation follows development. Inspect how heat affects the resist and how to retain the mask pattern.',
      [...wafer(), ...litho('contact_aligner', 'holes'), step('dry_oxidation'), strip()], true)
  ];

  const api = { validate, PRESETS, defaultParams, paramOptions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FabEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
