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
  let frontierOnly = false;
  let loadedPreset = null;
  let insertIndex = null;
  let targeted = null;
  let current = null;
  let notice = null;
  let drag = null;
  let suppressDragClick = false;
  let tooltipBadge = null;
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

  function dragGrip() {
    const grip = element('span', 'drag-grip', '⠿');
    grip.setAttribute('aria-hidden', 'true');
    grip.title = t('dragHandle');
    return grip;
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
    node.dataset.error = String(isError);
    node.textContent = notice ? t(notice.key, notice.index) : '';
  }

  function renderLibrary() {
    const panel = ui['library-list'];
    const scrollTop = panel.scrollTop;
    const query = ui.search.value.trim().toLocaleLowerCase();
    const visible = catalog.PROCESSES.filter(process => (!frontierOnly || process.frontier) &&
      [process.name.zh, process.name.en, process.id].some(name => name.toLocaleLowerCase().includes(query)));
    ui['result-count'].textContent = t('resultCount', visible.length);
    ui['sort-category'].setAttribute('aria-pressed', String(sort === 'category'));
    ui['sort-year'].setAttribute('aria-pressed', String(sort === 'year'));
    ui['frontier-only'].setAttribute('aria-pressed', String(frontierOnly));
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
        button.append(dragGrip(), processTitle(process), year);
        button.addEventListener('click', () => {
          setTargeted(null);
          if (selected !== process.id) showProcess(process.id);
        });
        button.addEventListener('pointerdown', event => startDrag(event, button, { id: process.id }));
        item.append(button);
        list.append(item);
      }
      group.append(list);
      panel.append(group);
    }
    panel.scrollTop = scrollTop;
  }

  function showProcess(id, params) {
    selected = id;
    detailParams = { ...engine.defaultParams(id), ...params };
    const panel = ui['library-list'];
    panel.querySelector('[aria-current="true"]')?.removeAttribute('aria-current');
    panel.querySelector(`[data-process="${id}"]`)?.setAttribute('aria-current', 'true');
    renderDetail();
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

  function processTitle(process, className) {
    const title = element('span', className, process.name[lang]);
    if (process.frontier) title.append(' ', element('span', 'frontier-badge', t('frontier')));
    return title;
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

  function referenceSection(refs) {
    const section = element('section', 'references');
    const list = element('ol');
    section.append(element('h3', '', t('references')), list);
    for (const ref of refs) {
      const item = element('li');
      const link = element('a', '', ref.title);
      link.href = `https://doi.org/${ref.doi}`;
      link.target = '_blank';
      link.rel = 'noopener';
      item.append(`${ref.au}. `, link, ` ${ref.journal} (${ref.year}).`);
      list.append(item);
    }
    return section;
  }

  function renderDetail() {
    const process = catalog.byId[selected];
    const category = categories.get(process.cat);
    const date = element('time', '', `${process.year}${t('yearSuffix')}`);
    date.dateTime = String(process.year);
    ui['detail-meta'].replaceChildren(categoryDot(category), element('span', '', category.name[lang]), date);
    if (process.frontier && process.status?.[lang]) {
      ui['detail-meta'].append(element('span', 'frontier-badge frontier-status', process.status[lang]));
    }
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
    if (process.refs?.length) text.append(referenceSection(process.refs));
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
          selectStep(issue.index);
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

  function setTargeted(index) {
    const list = ui['chain-steps'];
    const previous = list.querySelector('.is-targeted');
    previous?.classList.remove('is-targeted');
    previous?.querySelector('.step-picker').setAttribute('aria-pressed', 'false');
    targeted = index;
    const card = list.children[index];
    card?.classList.add('is-targeted');
    card?.querySelector('.step-picker').setAttribute('aria-pressed', 'true');
  }

  function selectStep(index) {
    const step = steps[index];
    setTargeted(index);
    showProcess(step.id, step.params);
    jumpToCrossStep(index);
  }

  function focusStep(index, bringIntoView = false, control = '.step-picker') {
    const card = ui['chain-steps'].children[index];
    if (bringIntoView) card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const intended = card.querySelector(control);
    (intended && !intended.disabled ? intended : card.querySelector('.step-picker')).focus({ preventScroll: true });
  }

  function layoutFlow() {
    const list = ui['chain-steps'];
    if (list.hidden) return;
    const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
    list.toggleAttribute('data-vertical', columns === 1);
    for (const [index, card] of Array.from(list.children).entries()) {
      card.classList.toggle('wraps-flow', columns > 1 && (index + 1) % columns === 0);
    }
  }

  function startDrag(event, source, data) {
    if (drag || !event.isPrimary || event.button !== 0) return;
    if (event.pointerType === 'touch' && !event.target.closest('.drag-grip')) return;
    drag = {
      ...data, source, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      startX: event.clientX, startY: event.clientY, frame: 0, slot: null, remove: false
    };
  }

  function resetDrag() {
    if (!drag) return;
    const { source, pointerId, frame, ghost, slot } = drag;
    drag = null;
    cancelAnimationFrame(frame);
    source.classList.remove('is-dragged');
    if (source.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId);
    ghost?.remove();
    slot?.card?.removeAttribute('data-drop');
    ui['flow-board'].removeAttribute('data-drop-active');
    ui['library-panel'].removeAttribute('data-drop-remove');
    document.body.classList.remove('is-flow-dragging');
  }

  function flowSlot(x, y) {
    const list = ui['chain-steps'];
    const cards = list.children;
    if (!cards.length) return { index: 0 };
    const area = ui['flow-scroll'].getBoundingClientRect();
    if (y >= area.top && y <= area.bottom) {
      const vertical = list.hasAttribute('data-vertical');
      for (const [index, card] of Array.from(cards).entries()) {
        const bounds = card.getBoundingClientRect();
        if (y > bounds.bottom) continue;
        if (y < bounds.top || (vertical ? y < bounds.top + bounds.height / 2 : x < bounds.left + bounds.width / 2)) {
          return { index, card, side: 'before' };
        }
        if (vertical || card.classList.contains('wraps-flow')) return { index: index + 1, card, side: 'after' };
      }
    }
    return { index: cards.length, card: list.lastElementChild, side: 'after' };
  }

  function updateDropTarget() {
    const { x, y, from, slot: previous } = drag;
    const hit = document.elementFromPoint(x, y);
    const slot = ui['flow-board'].contains(hit) ? flowSlot(x, y) : null;
    if (previous?.card !== slot?.card || previous?.side !== slot?.side) {
      previous?.card?.removeAttribute('data-drop');
      if (slot?.card) slot.card.dataset.drop = slot.side;
    }
    drag.slot = slot;
    drag.remove = from !== undefined && ui['library-panel'].contains(hit);
    ui['flow-board'].toggleAttribute('data-drop-active', Boolean(slot));
    ui['library-panel'].toggleAttribute('data-drop-remove', drag.remove);
  }

  function edgeScroll(y, top, bottom) {
    if (y < top || y > bottom) return 0;
    const edge = Math.min(48, (bottom - top) / 3);
    if (y < top + edge) return -Math.ceil((top + edge - y) / 3);
    if (y > bottom - edge) return Math.ceil((y - bottom + edge) / 3);
    return 0;
  }

  function dragFrame() {
    const { x, y } = drag;
    const viewport = ui['flow-scroll'];
    const area = viewport.getBoundingClientRect();
    const before = viewport.scrollTop;
    const pageBefore = window.scrollY;
    if (x >= area.left && x <= area.right && y >= 0 && y <= window.innerHeight) {
      viewport.scrollTop += edgeScroll(y, area.top, area.bottom);
    }
    const pageDelta = edgeScroll(y, 0, window.innerHeight);
    if (pageDelta) window.scrollBy(0, pageDelta);
    if (drag.needsTarget || viewport.scrollTop !== before || window.scrollY !== pageBefore) {
      updateDropTarget();
      drag.needsTarget = false;
    }
    drag.frame = requestAnimationFrame(dragFrame);
  }

  document.addEventListener('pointerdown', () => { suppressDragClick = false; }, true);
  document.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
      drag.source.setPointerCapture(event.pointerId);
      drag.source.classList.add('is-dragged');
      document.body.classList.add('is-flow-dragging');
      drag.ghost = element('div', 'flow-ghost', processName(drag.id));
      drag.ghost.style.setProperty('--category-color', categories.get(catalog.byId[drag.id].cat).color);
      drag.ghost.setAttribute('aria-hidden', 'true');
      document.body.append(drag.ghost);
      suppressDragClick = true;
      hideDiagnosticTooltip();
      drag.frame = requestAnimationFrame(dragFrame);
    }
    drag.needsTarget = true;
    drag.ghost.style.left = `${Math.max(0, Math.min(drag.x + 14, document.documentElement.clientWidth - drag.ghost.offsetWidth - 4))}px`;
    drag.ghost.style.top = `${Math.max(0, Math.min(drag.y + 14, window.innerHeight - drag.ghost.offsetHeight - 4))}px`;
    event.preventDefault();
  }, { passive: false });

  document.addEventListener('pointerup', event => {
    if (drag?.pointerId !== event.pointerId) return;
    if (drag.ghost) {
      drag.x = event.clientX;
      drag.y = event.clientY;
      updateDropTarget();
    }
    const { id, from, slot, remove } = drag;
    resetDrag();
    if (remove) removeStep(from);
    else if (slot && from === undefined) insertStep(slot.index, { id });
    else if (slot) moveStep(from, slot.index > from ? slot.index - 1 : slot.index);
  });

  document.addEventListener('pointercancel', event => {
    if (drag?.pointerId === event.pointerId) resetDrag();
  });
  document.addEventListener('lostpointercapture', event => {
    if (drag?.pointerId === event.pointerId && event.target === drag.source) resetDrag();
  });
  document.addEventListener('click', event => {
    if (!suppressDragClick || !event.detail) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressDragClick = false;
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || (!drag && !tooltipBadge)) return;
    event.preventDefault();
    resetDrag();
    hideDiagnosticTooltip();
  });
  document.addEventListener('scroll', () => {
    if (drag?.ghost) drag.needsTarget = true;
    positionDiagnosticTooltip();
  }, true);
  window.addEventListener('resize', positionDiagnosticTooltip);
  window.addEventListener('blur', resetDrag);

  function insertStep(index, step) {
    steps.splice(index, 0, compactStep(step));
    insertIndex = null;
    editChain('added', index + 1);
    selectStep(index);
    scrollWithin(ui['flow-scroll'], ui['chain-steps'].children[index], false);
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
    editChain('moved', to + 1);
    selectStep(to);
    focusStep(to, true, control);
  }

  function removeStep(index) {
    steps.splice(index, 1);
    if (insertIndex === index) insertIndex = null;
    else if (insertIndex !== null && insertIndex > index) insertIndex -= 1;
    targeted = null;
    editChain('removed', index + 1);
    if (steps.length) {
      const next = Math.min(index, steps.length - 1);
      selectStep(next);
      focusStep(next, true, '[data-remove]');
    } else ui['flow-scroll'].focus({ preventScroll: true });
  }

  function hideDiagnosticTooltip() {
    tooltipBadge = null;
    ui['flow-tooltip'].hidden = true;
  }

  function positionDiagnosticTooltip() {
    if (!tooltipBadge) return;
    const tooltip = ui['flow-tooltip'];
    const bounds = tooltipBadge.getBoundingClientRect();
    const area = ui['flow-scroll'].getBoundingClientRect();
    tooltip.hidden = bounds.bottom <= Math.max(area.top, 0) || bounds.top >= Math.min(area.bottom, window.innerHeight);
    if (tooltip.hidden) return;
    tooltip.style.left = `${Math.max(8, Math.min(bounds.left, document.documentElement.clientWidth - tooltip.offsetWidth - 8))}px`;
    const above = bounds.top - tooltip.offsetHeight - 6;
    const top = above >= 8 ? above : Math.max(8, Math.min(bounds.bottom + 6, window.innerHeight - tooltip.offsetHeight - 8));
    tooltip.style.top = `${top}px`;
  }

  function diagnosticBadge(issues, severity) {
    const messages = issues.map(issue => `${t(issue.severity)} · ${issue.message}`).join('\n');
    const badge = action({ error: '✖', warning: '!', info: 'i' }[severity], messages, show);
    badge.removeAttribute('title');
    badge.className = 'step-diagnostic';
    function show() {
      if (drag?.ghost) return;
      tooltipBadge = badge;
      ui['flow-tooltip'].textContent = messages;
      positionDiagnosticTooltip();
    }
    badge.addEventListener('pointerenter', show);
    badge.addEventListener('focus', show);
    badge.addEventListener('pointerleave', () => {
      if (tooltipBadge === badge && document.activeElement !== badge) hideDiagnosticTooltip();
    });
    badge.addEventListener('blur', () => {
      if (tooltipBadge === badge) hideDiagnosticTooltip();
    });
    return badge;
  }

  function renderStep(step, index, diagnostics) {
    const card = element('li', 'chain-step');
    const process = catalog.byId[step.id];
    const category = categories.get(process.cat);
    card.dataset.process = step.id;
    card.style.setProperty('--category-color', category.color);
    if (diagnostics) card.dataset.severity = diagnostics.severity;
    card.classList.toggle('is-targeted', targeted === index);
    card.classList.toggle('is-playing', current === index);
    const order = element('span', 'step-order', String(index + 1).padStart(2, '0'));
    const title = processTitle(process, 'step-title');
    const year = element('time', '', process.year);
    year.dateTime = String(process.year);
    const picker = action('', t('selectStep', index + 1, title.textContent), () => selectStep(index));
    picker.className = 'step-picker';
    picker.setAttribute('aria-pressed', String(targeted === index));
    picker.setAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight Delete');
    picker.append(dragGrip(), order, year, title);
    const fields = parameterFields(step.id, step.params, (key, value) => {
      step.params = { ...step.params, [key]: value };
      editChain();
      selectStep(index);
      focusStep(index, false, `[data-param="${key}"]`);
    });
    const parameters = element('div', 'step-parameters');
    parameters.append(...fields);
    const actions = element('div', 'step-actions');
    const earlier = action('←', t('moveEarlier'), () => moveStep(index, index - 1, '[data-earlier]'));
    const later = action('→', t('moveLater'), () => moveStep(index, index + 1, '[data-later]'));
    earlier.dataset.earlier = '';
    later.dataset.later = '';
    earlier.disabled = index === 0;
    later.disabled = index === steps.length - 1;
    const insert = action('＋', t('insertAfter'), () => {
      insertIndex = insertIndex === index ? null : index;
      renderInsertion();
    });
    insert.dataset.insert = '';
    const remove = action('✕', t('remove'), () => removeStep(index));
    remove.dataset.remove = '';
    actions.append(earlier, later, insert, remove);
    if (diagnostics) actions.append(diagnosticBadge(diagnostics.issues, diagnostics.severity));
    const connector = element('span', 'flow-connector');
    connector.setAttribute('aria-hidden', 'true');
    card.append(picker);
    if (fields.length) card.append(parameters);
    card.append(actions, connector);
    card.addEventListener('click', event => {
      if (!event.target.closest('button, label, select')) selectStep(index);
    });
    card.addEventListener('keydown', event => {
      if (event.target.closest('select') || event.repeat || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Delete' && !event.altKey) {
        event.preventDefault();
        removeStep(index);
      } else if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        moveStep(index, index + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    card.addEventListener('pointerdown', event => {
      if (!event.target.closest('.step-actions, .step-parameters')) {
        startDrag(event, card, { id: step.id, from: index });
      }
    });
    return card;
  }

  function renderChain() {
    resetDrag();
    hideDiagnosticTooltip();
    const { issues, states } = engine.validate(steps, lang);
    const diagnostics = new Map();
    for (const issue of issues) {
      if (issue.index < 0) continue;
      if (!diagnostics.has(issue.index)) diagnostics.set(issue.index, { issues: [], severity: issue.severity });
      const entry = diagnostics.get(issue.index);
      entry.issues.push(issue);
      if (severityRank[issue.severity] > severityRank[entry.severity]) entry.severity = issue.severity;
    }
    const list = ui['chain-steps'];
    const viewport = ui['flow-scroll'];
    const scrollTop = viewport.scrollTop;
    list.hidden = !steps.length;
    list.replaceChildren(...steps.map((step, index) => renderStep(step, index, diagnostics.get(index))));
    layoutFlow();
    viewport.scrollTop = scrollTop;
    ui['step-count'].textContent = t('chainStepCount', steps.length);
    ui['empty-steps'].hidden = Boolean(steps.length);
    ui['clear-chain'].disabled = !steps.length;
    renderPresets();
    renderInsertion();
    renderIssues(issues);
    recreateChainPlayer(states[0]?.substrateMaterial);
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
      if (!drag?.ghost) scrollWithin(ui['flow-scroll'], card, false);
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

  function prepareGlassWafer(step) {
    const definition = window.FabProc?.D[step.id];
    if (!definition?.setup) return;
    // Reuse the standalone setup when the chain starts on a prepared optical wafer.
    // The visual parameter keeps these snapshots separate from metalenses added to silicon chains.
    if (!definition.chain) {
      definition.chain = (params, context) => {
        const phases = definition.phases(params, context);
        if (params.preparedGlass && phases.length) {
          const first = phases[0];
          const init = first.init;
          first.init = (sim, phase) => {
            definition.setup(sim, params);
            init?.(sim, phase);
          };
        }
        return phases;
      };
    }
    step.params.preparedGlass = true;
  }

  function recreateChainPlayer(substrateMaterial) {
    animate(() => chainPlayer?.destroy?.());
    chainPlayer = null;
    const canvas = ui['chain-canvas'];
    const placeholder = ui['cross-placeholder'];
    const visualSteps = steps.map(step => ({
      id: step.id,
      params: { ...engine.defaultParams(step.id), ...step.params }
    }));
    if (substrateMaterial === 'glass') prepareGlassWafer(visualSteps[0]);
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
        if (chainPlayer === player && current !== index) showCrossStep(index, true);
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
    ui['flow-scroll'].scrollTop = 0;
    renderChain();
    showNotice();
    if (updateLink && hashValues().has('chain')) writeUrl(shareUrl());
  }

  function changeLanguage(value) {
    if (value === lang) return;
    const playingStep = current;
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
    if (playingStep > 0) jumpToCrossStep(playingStep);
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
    resetDrag();
    ui['library-list'].scrollTop = 0;
    renderLibrary();
  });
  ui['frontier-only'].addEventListener('click', () => {
    resetDrag();
    frontierOnly = !frontierOnly;
    ui['library-list'].scrollTop = 0;
    renderLibrary();
  });
  for (const key of ['category', 'year']) get(`sort-${key}`).addEventListener('click', () => {
    resetDrag();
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
    insertStep(index, { id: selected, params: detailParams });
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
  new ResizeObserver(layoutFlow).observe(ui['chain-steps']);
  renderLibrary();
  renderDetail();
  renderChain();
  readHashChain();
})();
