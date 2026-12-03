(function () {
  'use strict';

  const catalog = window.FabCatalog;
  const engine = window.FabEngine;
  const strings = window.FabUIStrings;
  const categories = new Map(catalog.CATEGORIES.map(category => [category.id, category]));
  const get = id => document.getElementById(id);
  const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(node => [node.id, node]));
  const severityRank = { info: 1, warning: 2, error: 3 };
  const languageKey = 'fabpath.lang';
  const hashValues = () => new URLSearchParams(window.location.hash.slice(1));
  const validLanguage = value => value === 'en' || value === 'zh';

  function initialLanguage() {
    const query = new URLSearchParams(window.location.search).get('lang');
    const fragment = hashValues().get('lang');
    if (validLanguage(query)) return query;
    if (validLanguage(fragment)) return fragment;
    try {
      const saved = localStorage.getItem(languageKey);
      if (validLanguage(saved)) return saved;
    } catch {
      // Some browsers disable storage for local files.
    }
    return 'zh';
  }

  let lang = initialLanguage();
  let selected = catalog.PROCESSES[0].id;
  let detailParams = engine.defaultParams(selected);
  let steps = [];
  let sort = 'category';
  let loadedPreset = null;
  let insertIndex = null;
  let targeted = null;
  let current = null;
  let notice = null;
  let dragIndex = null;
  let dropCard = null;
  let processPlayer = null;
  let chainPlayer = null;
  let chainSnapshots = [];
  let snapshotObserver = null;

  const t = (key, ...args) => typeof strings[lang][key] === 'function'
    ? strings[lang][key](...args) : strings[lang][key];
  const processName = id => catalog.byId[id].name[lang];

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function label(node, name) {
    node.setAttribute('aria-label', name);
  }

  function action(symbol, description, run) {
    const button = element('button', '', symbol);
    button.type = 'button';
    button.title = description;
    label(button, description);
    button.addEventListener('click', run);
    return button;
  }

  function option(value, caption) {
    const item = element('option', '', caption);
    item.value = value;
    return item;
  }

  function animate(run) {
    try {
      return run(window.FabAnim);
    } catch (error) {
      console.warn('FabPath animation integration', error);
      return undefined;
    }
  }

  function applyLanguage() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('pageTitle');
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
    for (const node of document.querySelectorAll('[data-label]')) label(node, t(node.dataset.label));
    for (const node of document.querySelectorAll('[data-placeholder]')) node.placeholder = t(node.dataset.placeholder);
    for (const button of document.querySelectorAll('[data-language]')) {
      button.setAttribute('aria-pressed', String(button.dataset.language === lang));
    }
    animate(anim => anim?.setLang?.(lang));
  }

  function showNotice(key, index, isError = false) {
    notice = key ? { key, index, isError } : null;
    const node = ui['chain-notice'];
    node.hidden = !notice;
    node.dataset.error = String(isError);
    node.textContent = notice ? t(notice.key, notice.index) : '';
  }

  function renderLibrary() {
    const panel = ui['library-list'];
    const scrollTop = panel.scrollTop;
    const query = ui.search.value.trim().toLocaleLowerCase();
    const visible = catalog.PROCESSES.filter(process => [process.name.zh, process.name.en, process.id]
      .some(name => name.toLocaleLowerCase().includes(query)));
    ui['result-count'].textContent = t('resultCount', visible.length);
    ui['sort-category'].setAttribute('aria-pressed', String(sort === 'category'));
    ui['sort-year'].setAttribute('aria-pressed', String(sort === 'year'));
    panel.replaceChildren();
    if (!visible.length) {
      panel.append(element('p', 'empty-message', t('noResults')));
      return;
    }

    const groups = new Map();
    const ordered = sort === 'category' ? visible : visible.slice().sort((a, b) => a.year - b.year);
    for (const process of ordered) {
      const group = sort === 'category' ? process.cat : Math.floor(process.year / 10) * 10;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(process);
    }
    for (const [key, processes] of groups) {
      const category = categories.get(key);
      const group = element('section', 'library-group');
      const heading = element('h3', '', category?.name[lang] ?? t('decade', key));
      if (category) group.style.setProperty('--group-color', category.color);
      group.append(heading);
      const introduction = category && window.FabText?.[lang]?.cat?.[key];
      if (typeof introduction === 'string' && introduction.trim()) {
        group.append(element('p', 'category-intro', introduction));
      }
      const list = element('ul');
      for (const process of processes) {
        const item = element('li');
        const button = element('button', 'process-entry');
        button.type = 'button';
        button.dataset.process = process.id;
        if (process.id === selected) button.setAttribute('aria-current', 'true');
        const year = element('time', '', process.year);
        year.dateTime = String(process.year);
        button.append(element('span', '', process.name[lang]), year);
        button.addEventListener('click', () => {
          if (selected === process.id) return;
          selected = process.id;
          detailParams = engine.defaultParams(selected);
          panel.querySelector('[aria-current="true"]')?.removeAttribute('aria-current');
          button.setAttribute('aria-current', 'true');
          renderDetail();
        });
        item.append(button);
        list.append(item);
      }
      group.append(list);
      panel.append(group);
    }
    panel.scrollTop = scrollTop;
  }

  function parameterFields(id, params, change) {
    const fields = [];
    const defaults = engine.defaultParams(id);
    for (const [key, possibilities] of Object.entries(engine.paramOptions(id))) {
      const field = element('label');
      const select = element('select');
      for (const value of possibilities) {
        const name = key === 'material' ? catalog.MATERIALS[value]?.[lang] : t(value);
        select.add(option(value, name ?? value));
      }
      select.value = params?.[key] ?? defaults[key];
      select.dataset.param = key;
      select.addEventListener('change', () => change(key, select.value));
      field.append(element('span', '', t(key)), select);
      fields.push(field);
    }
    return fields;
  }

  function categoryDot(category) {
    const dot = element('span', 'category-dot');
    dot.setAttribute('aria-hidden', 'true');
    dot.style.setProperty('--category-color', category.color);
    return dot;
  }

  function textSection(entry, key, tag, className) {
    const section = element('section', className);
    const content = entry[key];
    section.append(element('h3', '', t(key)));
    if (Array.isArray(content) && content.length) {
      const list = element(tag);
      for (const line of content) list.append(element('li', '', line));
      section.append(list);
    } else {
      section.append(element('p', '', typeof content === 'string' && content ? content : t('textPending')));
    }
    return section;
  }

  function renderDetail() {
    const process = catalog.byId[selected];
    const category = categories.get(process.cat);
    const date = element('time', '', `${process.year}${t('yearSuffix')}`);
    date.dateTime = String(process.year);
    ui['detail-meta'].replaceChildren(categoryDot(category), element('span', '', category.name[lang]), date);
    ui['detail-title'].textContent = process.name[lang];
    ui['detail-params'].replaceChildren(...parameterFields(selected, detailParams, (key, value) => {
      detailParams[key] = value;
      recreateProcessPlayer();
    }));
    const caption = window.FabText?.[lang]?.proc?.[selected];
    const text = ui['process-text'];
    text.replaceChildren();
    if (!caption) text.append(element('p', 'empty-message', t('textPending')));
    else {
      const tradeoffs = element('div', 'tradeoffs');
      tradeoffs.append(textSection(caption, 'pros', 'ul', 'text-card'), textSection(caption, 'cons', 'ul', 'text-card'));
      text.append(textSection(caption, 'summary'), textSection(caption, 'principle'),
        textSection(caption, 'steps', 'ol'), tradeoffs, textSection(caption, 'history'),
        textSection(caption, 'applications'), textSection(caption, 'params'), textSection(caption, 'tip'));
    }
    recreateProcessPlayer();
  }

  function enablePlayer(prefix, enabled) {
    for (const command of ['play', 'pause', 'restart']) get(`${prefix}-${command}`).disabled = !enabled;
    if (prefix === 'process') ui['process-speed'].disabled = !enabled;
  }

  function recreateProcessPlayer() {
    animate(() => processPlayer?.destroy?.());
    processPlayer = null;
    const canvas = ui['process-canvas'];
    const caption = ui['process-caption'];
    caption.hidden = true;
    caption.textContent = '';
    canvas.hidden = false;
    processPlayer = animate(anim => anim?.createPlayer?.(canvas, selected, { params: { ...detailParams } })) ?? null;
    canvas.hidden = !processPlayer;
    ui['process-placeholder'].hidden = Boolean(processPlayer);
    enablePlayer('process', Boolean(processPlayer));
    if (processPlayer) {
      const player = processPlayer;
      player.onCaption = text => {
        if (processPlayer !== player) return;
        caption.textContent = text ?? '';
        caption.hidden = !text;
      };
      player.setSpeed?.(Number(ui['process-speed'].value));
    }
  }

  function renderPresets() {
    const control = ui.presets;
    control.replaceChildren(option('', t('presets')));
    for (const preset of engine.PRESETS) control.add(option(preset.id, preset.name[lang]));
    control.value = loadedPreset?.id ?? '';
    ui['preset-description'].textContent = loadedPreset?.desc[lang] ?? '';
    ui['preset-description'].hidden = !loadedPreset;
  }

  function renderInsertion() {
    const active = insertIndex !== null;
    ui['insert-banner'].hidden = !active;
    ui['insert-status'].textContent = active ? t('insertActive', insertIndex + 1) : '';
    ui['add-step'].textContent = active ? t('addAfter', insertIndex + 1) : t('add');
    const buttons = ui['chain-steps'].querySelectorAll('[data-insert]');
    for (const [index, button] of buttons.entries()) button.setAttribute('aria-pressed', String(index === insertIndex));
  }

  function renderIssues(issues) {
    const list = ui.issues;
    const errors = issues.filter(issue => issue.severity === 'error').length;
    ui['chain-badge'].textContent = errors ? t('invalid', errors) : t(steps.length ? 'valid' : 'empty');
    ui['chain-badge'].dataset.state = errors ? 'error' : steps.length ? 'valid' : 'empty';
    list.replaceChildren();
    if (!issues.length) list.append(element('li', 'empty-message', t('noIssues')));
    for (const issue of issues) {
      const item = element('li');
      const card = element(issue.index >= 0 ? 'button' : 'div', 'issue');
      card.dataset.severity = issue.severity;
      if (issue.index >= 0) {
        card.type = 'button';
        card.addEventListener('click', () => {
          jumpToCrossStep(issue.index);
          focusStep(issue.index, true);
        });
      }
      const meta = element('span', 'issue-meta');
      meta.append(element('span', '', t(issue.severity)));
      if (issue.index >= 0) meta.append(element('span', '', t('stepNumber', issue.index + 1)));
      const hint = element('span', 'issue-hint');
      hint.append(element('strong', '', t('hint')), document.createTextNode(issue.hint));
      card.append(meta, element('span', '', issue.message), hint);
      item.append(card);
      list.append(item);
    }
  }

  function focusStep(index, bringIntoView = false, control) {
    const list = ui['chain-steps'];
    const card = list.children[index];
    if (!card) return;
    list.querySelector('.is-targeted')?.classList.remove('is-targeted');
    targeted = index;
    card.classList.add('is-targeted');
    if (bringIntoView) card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const intended = control ? card.querySelector(control) : null;
    (intended && !intended.disabled ? intended : card).focus({ preventScroll: true });
  }

  function resetDrag() {
    ui['chain-steps'].querySelector('.is-dragged')?.classList.remove('is-dragged');
    dropCard?.removeAttribute('data-drop');
    dropCard = null;
    dragIndex = null;
  }

  function configureDrag(card, index) {
    card.draggable = true;
    card.addEventListener('dragstart', event => {
      if (event.target !== card) return;
      dragIndex = index;
      event.dataTransfer.setData('text/plain', String(index + 1));
      event.dataTransfer.effectAllowed = 'move';
      card.classList.add('is-dragged');
    });
    card.addEventListener('dragover', event => {
      if (dragIndex === null) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (dropCard !== card) dropCard?.removeAttribute('data-drop');
      dropCard = card;
      const bounds = card.getBoundingClientRect();
      card.dataset.drop = event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
    });
    card.addEventListener('drop', event => {
      if (dragIndex === null) return;
      event.preventDefault();
      const from = dragIndex;
      const boundary = index + (card.dataset.drop === 'after' ? 1 : 0);
      resetDrag();
      moveStep(from, boundary > from ? boundary - 1 : boundary);
    });
    card.addEventListener('dragend', resetDrag);
  }

  function moveStep(from, to, control) {
    if (to < 0 || to >= steps.length || to === from) return;
    const [moved] = steps.splice(from, 1);
    steps.splice(to, 0, moved);
    if (insertIndex !== null) {
      if (insertIndex === from) insertIndex = to;
      else if (from < insertIndex && to >= insertIndex) insertIndex -= 1;
      else if (from > insertIndex && to <= insertIndex) insertIndex += 1;
    }
    targeted = to;
    editChain('moved', to + 1);
    focusStep(to, true, control);
  }

  function removeStep(index) {
    steps.splice(index, 1);
    if (insertIndex === index) insertIndex = null;
    else if (insertIndex !== null && insertIndex > index) insertIndex -= 1;
    targeted = steps.length ? Math.min(index, steps.length - 1) : null;
    editChain('removed', index + 1);
    if (targeted !== null) focusStep(targeted, true, '[data-remove]');
    else ui['add-step'].focus({ preventScroll: true });
  }

  function renderStep(step, index, severity) {
    const card = element('li', 'chain-step');
    card.tabIndex = -1;
    if (severity) card.dataset.severity = severity;
    card.classList.toggle('is-targeted', targeted === index);
    card.classList.toggle('is-playing', current === index);
    const order = element('span', 'step-order', String(index + 1).padStart(2, '0'));
    const category = categories.get(catalog.byId[step.id].cat);
    const title = element('span', 'step-title', processName(step.id));
    title.title = title.textContent;
    const fields = parameterFields(step.id, step.params, (key, value) => {
      step.params = { ...step.params, [key]: value };
      editChain();
      focusStep(index, false, `[data-param="${key}"]`);
    });
    const parameters = element('div', 'step-parameters');
    parameters.append(...fields);
    const actions = element('div', 'step-actions');
    const up = action('↑', t('moveUp'), () => moveStep(index, index - 1, '[data-up]'));
    const down = action('↓', t('moveDown'), () => moveStep(index, index + 1, '[data-down]'));
    up.dataset.up = '';
    down.dataset.down = '';
    up.disabled = index === 0;
    down.disabled = index === steps.length - 1;
    const insert = action('＋', t('insertAfter'), () => {
      insertIndex = insertIndex === index ? null : index;
      renderInsertion();
    });
    insert.dataset.insert = '';
    const remove = action('✕', t('remove'), () => removeStep(index));
    remove.dataset.remove = '';
    actions.append(up, down, insert, remove);
    card.append(order, categoryDot(category), title, parameters, actions);
    configureDrag(card, index);
    return card;
  }

  function renderChain() {
    const { issues } = engine.validate(steps, lang);
    const severities = new Map();
    for (const { index, severity } of issues) {
      const rank = severityRank[severities.get(index)] ?? 0;
      if (severityRank[severity] > rank) severities.set(index, severity);
    }
    const list = ui['chain-steps'];
    const scrollTop = list.scrollTop;
    list.replaceChildren(...steps.map((step, index) => renderStep(step, index, severities.get(index))));
    list.scrollTop = scrollTop;
    ui['step-count'].textContent = t('chainStepCount', steps.length);
    ui['empty-steps'].hidden = Boolean(steps.length);
    ui['clear-chain'].disabled = !steps.length;
    renderPresets();
    renderInsertion();
    renderIssues(issues);
    recreateChainPlayer();
  }

  function scrollWithin(container, item, horizontal) {
    if (!item) return;
    const area = container.getBoundingClientRect();
    const bounds = item.getBoundingClientRect();
    if (horizontal) {
      if (bounds.left < area.left) container.scrollLeft += bounds.left - area.left;
      else if (bounds.right > area.right) container.scrollLeft += bounds.right - area.right;
    } else {
      if (bounds.top < area.top) container.scrollTop += bounds.top - area.top;
      else if (bounds.bottom > area.bottom) container.scrollTop += bounds.bottom - area.bottom;
    }
  }

  function showCrossStep(index, follow = false) {
    current = steps[index] ? index : null;
    const list = ui['chain-steps'];
    const snapshots = ui.snapshots;
    list.querySelector('.is-playing')?.classList.remove('is-playing');
    snapshots.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const caption = ui['cross-step'];
    caption.hidden = current === null;
    renderLegend(current === null ? undefined : chainSnapshots[current]);
    if (current === null) return;
    caption.textContent = t('currentStep', index + 1, steps.length, processName(steps[index].id));
    const card = list.children[index];
    const thumbnail = snapshots.children[index];
    card?.classList.add('is-playing');
    thumbnail?.setAttribute('aria-current', 'step');
    if (follow) {
      scrollWithin(list, card, false);
      scrollWithin(snapshots, thumbnail, true);
    }
  }

  function jumpToCrossStep(index, resume = false) {
    if (chainPlayer?.gotoStep) {
      chainPlayer.gotoStep(index);
      if (current !== index) showCrossStep(index, true);
      if (resume) chainPlayer.play?.();
    } else if (chainSnapshots[index]) {
      ui['chain-canvas'].hidden = false;
      ui['cross-placeholder'].hidden = true;
      animate(anim => anim.drawSnapshot(ui['chain-canvas'], chainSnapshots[index]));
      showCrossStep(index, true);
    }
  }

  function renderSnapshots(visualSteps) {
    const strip = ui.snapshots;
    snapshotObserver?.disconnect();
    snapshotObserver = null;
    strip.replaceChildren();
    strip.hidden = true;
    chainSnapshots = [];
    const anim = window.FabAnim;
    if (!visualSteps.length || !anim?.simulateChain || !anim.drawSnapshot) return;
    const snapshots = animate(() => anim.simulateChain(visualSteps));
    if (!Array.isArray(snapshots) || snapshots.length !== visualSteps.length) return;
    chainSnapshots = snapshots;
    strip.hidden = false;
    if (typeof IntersectionObserver !== 'undefined') {
      snapshotObserver = new IntersectionObserver((entries, observer) => {
        if (snapshotObserver !== observer) return;
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          animate(() => anim.drawSnapshot(target, snapshots[Number(target.dataset.snapshotIndex)]));
        }
      }, { root: strip, rootMargin: '0px 120px' });
    }
    for (const [index, snapshot] of snapshots.entries()) {
      const name = `${index + 1} · ${processName(steps[index].id)}`;
      const thumbnail = action('', name, () => jumpToCrossStep(index, true));
      thumbnail.className = 'snapshot-button';
      const canvas = element('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      thumbnail.append(canvas, element('span', '', name));
      strip.append(thumbnail);
      if (snapshotObserver) {
        canvas.dataset.snapshotIndex = index;
        snapshotObserver.observe(canvas);
      } else animate(() => anim.drawSnapshot(canvas, snapshot));
    }
  }

  function recreateChainPlayer() {
    animate(() => chainPlayer?.destroy?.());
    chainPlayer = null;
    const canvas = ui['chain-canvas'];
    const placeholder = ui['cross-placeholder'];
    const visualSteps = steps.map(step => ({
      id: step.id,
      params: { ...engine.defaultParams(step.id), ...step.params }
    }));
    canvas.hidden = !steps.length;
    if (steps.length) chainPlayer = animate(anim => anim?.createChainPlayer?.(canvas, visualSteps)) ?? null;
    canvas.hidden = !chainPlayer;
    placeholder.hidden = Boolean(chainPlayer);
    placeholder.textContent = t(steps.length ? 'crossSectionPending' : 'crossSectionEmpty');
    enablePlayer('chain', Boolean(chainPlayer));
    renderSnapshots(visualSteps);
    showCrossStep(chainPlayer ? 0 : null);
    if (chainPlayer) {
      const player = chainPlayer;
      player.onStep = index => {
        if (chainPlayer === player) showCrossStep(index, true);
      };
    }
  }

  function renderLegend(snapshot) {
    const node = ui['material-legend'];
    node.replaceChildren();
    node.hidden = !window.FabAnim?.drawLegend;
    if (!node.hidden) animate(anim => anim.drawLegend(node, snapshot));
    node.hidden = !node.childNodes.length;
  }

  // Store only overrides in JSON so a shared chain uses the same defaults as the library.
  function compactStep(step) {
    const defaults = engine.defaultParams(step.id);
    const params = Object.fromEntries(Object.entries(step.params ?? {}).filter(([key, value]) => defaults[key] !== value));
    return Object.keys(params).length ? { id: step.id, params } : { id: step.id };
  }

  function parseChain(json) {
    const value = JSON.parse(json);
    const input = Array.isArray(value) ? value : value?.steps;
    if (!Array.isArray(input)) throw new Error('Expected a step array');
    return input.map(step => {
      if (!step || typeof step.id !== 'string' || !Object.hasOwn(catalog.byId, step.id)) throw new Error('Invalid step');
      if (step.params === undefined) return { id: step.id };
      if (!step.params || Array.isArray(step.params) || typeof step.params !== 'object') throw new Error('Invalid parameters');
      const available = engine.paramOptions(step.id);
      for (const [key, option] of Object.entries(step.params)) {
        if (!Object.hasOwn(available, key) || !available[key].includes(option)) throw new Error('Unknown parameter option');
      }
      return compactStep(step);
    });
  }

  function encodeChain() {
    // Catalog IDs, keys and option values are restricted to ASCII.
    return btoa(JSON.stringify(steps.map(compactStep))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function readHashChain() {
    const compact = hashValues().get('chain');
    if (compact === null) return;
    try {
      if (!/^[\w-]+$/.test(compact)) throw new Error('Invalid base64url');
      const json = atob(compact.replace(/-/g, '+').replace(/_/g, '/'));
      replaceChain(parseChain(json));
    } catch {
      showNotice('linkInvalid', undefined, true);
    }
  }

  function writeUrl(url) {
    try {
      history.replaceState(history.state, '', url);
    } catch {
      if (location.hash !== url.hash) location.hash = url.hash;
    }
  }

  function shareUrl() {
    const url = new URL(location.href);
    url.hash = new URLSearchParams({ chain: encodeChain(), lang }).toString();
    return url;
  }

  function editChain(key, index) {
    loadedPreset = null;
    renderChain();
    showNotice(key, index);
    if (hashValues().has('chain')) writeUrl(shareUrl());
  }

  function replaceChain(next, preset = null, updateLink = false) {
    steps = next;
    loadedPreset = preset;
    insertIndex = null;
    targeted = null;
    current = null;
    resetDrag();
    ui['chain-steps'].scrollTop = 0;
    renderChain();
    showNotice();
    if (updateLink && hashValues().has('chain')) writeUrl(shareUrl());
  }

  function changeLanguage(value) {
    if (value === lang) return;
    lang = value;
    try {
      localStorage.setItem(languageKey, lang);
    } catch {
      // A storage restriction does not stop the language toggle.
    }
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) url.searchParams.set('lang', lang);
    const fragment = hashValues();
    if (fragment.has('lang') || fragment.has('chain')) {
      fragment.set('lang', lang);
      url.hash = fragment.toString();
    }
    if (url.href !== location.href) writeUrl(url);
    applyLanguage();
    renderLibrary();
    renderDetail();
    renderChain();
    if (notice) showNotice(notice.key, notice.index, notice.isError);
  }

  function exportChain() {
    const json = JSON.stringify(steps.map(compactStep), null, 2);
    const href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const download = element('a');
    download.href = href;
    download.download = 'fabpath-chain.json';
    download.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  for (const button of document.querySelectorAll('[data-language]')) {
    button.addEventListener('click', () => changeLanguage(button.dataset.language));
  }
  ui.search.addEventListener('input', () => {
    ui['library-list'].scrollTop = 0;
    renderLibrary();
  });
  for (const key of ['category', 'year']) get(`sort-${key}`).addEventListener('click', () => {
    sort = key;
    ui['library-list'].scrollTop = 0;
    renderLibrary();
  });
  for (const command of ['play', 'pause']) {
    get(`process-${command}`).addEventListener('click', () => processPlayer?.[command]?.());
    get(`chain-${command}`).addEventListener('click', () => chainPlayer?.[command]?.());
  }
  function restartPlayback(player) {
    player?.restart?.();
    player?.play?.();
  }
  ui['process-restart'].addEventListener('click', () => restartPlayback(processPlayer));
  ui['chain-restart'].addEventListener('click', () => restartPlayback(chainPlayer));
  ui['process-speed'].addEventListener('change', () => processPlayer?.setSpeed?.(Number(ui['process-speed'].value)));
  document.addEventListener('keydown', event => {
    if (event.code !== 'Space' || event.defaultPrevented || event.repeat ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !processPlayer?.toggle) return;
    const target = event.target;
    if (target.isContentEditable || target.closest?.('input, select, textarea, button, a[href], dialog')) return;
    event.preventDefault();
    processPlayer.toggle();
  });
  ui['add-step'].addEventListener('click', () => {
    const index = insertIndex === null ? steps.length : insertIndex + 1;
    steps.splice(index, 0, compactStep({ id: selected, params: detailParams }));
    insertIndex = null;
    targeted = index;
    editChain('added', index + 1);
    scrollWithin(ui['chain-steps'], ui['chain-steps'].children[index], false);
  });
  ui['cancel-insert'].addEventListener('click', () => {
    const index = insertIndex;
    insertIndex = null;
    renderInsertion();
    if (index !== null) focusStep(index, false, '[data-insert]');
  });
  ui.presets.addEventListener('change', () => {
    const preset = engine.PRESETS.find(item => item.id === ui.presets.value);
    if (preset) replaceChain(preset.steps.map(compactStep), preset, true);
    else renderPresets();
  });
  ui['clear-chain'].addEventListener('click', () => replaceChain([], null, true));
  ui['export-chain'].addEventListener('click', exportChain);
  ui['import-chain'].addEventListener('click', () => ui['import-file'].click());
  ui['import-file'].addEventListener('change', async () => {
    const [file] = ui['import-file'].files;
    if (!file) return;
    try {
      replaceChain(parseChain(await file.text()), null, true);
    } catch {
      showNotice('importFailed', undefined, true);
    } finally {
      ui['import-file'].value = '';
    }
  });
  ui['share-chain'].addEventListener('click', () => {
    const url = shareUrl();
    writeUrl(url);
    ui['share-url'].value = url.href;
    ui['copy-status'].hidden = true;
    ui['share-dialog'].showModal();
    ui['share-url'].select();
  });
  ui['copy-link'].addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(ui['share-url'].value);
      ui['copy-status'].textContent = t('copied');
    } catch {
      ui['share-url'].focus();
      ui['share-url'].select();
      ui['copy-status'].textContent = t('copyFailed');
    }
    ui['copy-status'].hidden = false;
  });
  ui['open-about'].addEventListener('click', () => ui['about-dialog'].showModal());
  window.addEventListener('hashchange', () => {
    const queryLanguage = new URLSearchParams(location.search).get('lang');
    const hashLanguage = hashValues().get('lang');
    const explicit = validLanguage(queryLanguage) ? queryLanguage : hashLanguage;
    if (validLanguage(explicit)) changeLanguage(explicit);
    readHashChain();
  });

  applyLanguage();
  renderLibrary();
  renderDetail();
  renderChain();
  readHashChain();
})();
