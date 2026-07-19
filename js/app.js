import { ATTRACTIONS, CONTENT_TYPES, DEFAULT_CATEGORIES, ROUTE_META, ROUTES, SCHEMA_VERSION } from './constants.js';
import { ContentFormController } from './content-form.js';
import { DataTransferController } from './data-transfer.js';
import { LibraryController } from './library-view.js';
import { getDueContents, getRecord, masteryLabel } from './progress.js';
import { buildSession, compatibleModes } from './review-engine.js';
import { SessionRunner } from './session-runner.js';
import { StorageService } from './storage.js';
import { attractionFor, downloadJson, el, formatDate, formatRelative, plural, replaceChildren } from './utils.js';

const storage = new StorageService();

function toast(message, isError = false) {
  const region = document.querySelector('#toast-region');
  const node = el('div', { className: `toast${isError ? ' is-error' : ''}`, text: message, role: 'status' });
  region.append(node);
  setTimeout(() => node.remove(), 4200);
}

storage.addEventListener('storageerror', (event) => {
  const quota = event.detail.error?.name === 'QuotaExceededError';
  toast(quota ? 'Stockage local plein. Exporte une sauvegarde avant de libérer de l’espace.' : 'Impossible d’enregistrer les données localement.', true);
});

const confirmAction = createConfirmController(toast);
const libraryController = new LibraryController({
  storage,
  confirm: confirmAction,
  toast,
  onEdit: (content) => { navigate('add'); formController.load(content, 'edit'); },
  onDuplicate: (content) => { navigate('add'); formController.load(content, 'duplicate'); },
});

const formController = new ContentFormController({
  storage,
  toast,
  onCancel: () => navigate('library'),
  onSaved: ({ id, test }) => {
    refreshAll();
    if (test) startSingleContent(id);
  },
});

const dataController = new DataTransferController({ storage, confirm: confirmAction, toast, onImported: () => refreshAll() });
const runner = new SessionRunner({ storage, toast, onExit: (route) => { navigate(route); refreshAll(); } });

initialize();

function initialize() {
  renderAttractionControls();
  bindNavigation();
  bindGlobalActions();
  applyTheme(storage.get('preferences').theme ?? 'system');
  showStorageCorruption();
  refreshAll();
  const active = storage.get('session').active;
  const initial = routeFromHash();
  if (initial === 'session' && active && !active.completed) {
    navigate('session', false);
    runner.resume(active);
  } else {
    navigate(initial === 'session' ? 'home' : initial, false);
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function bindNavigation() {
  document.querySelectorAll('[data-route]').forEach((link) => link.addEventListener('click', (event) => {
    event.preventDefault();
    navigate(link.dataset.route);
  }));
  document.querySelectorAll('[data-route-button]').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.routeButton)));
  document.querySelectorAll('[data-go-add]').forEach((button) => button.addEventListener('click', () => { formController.reset(); navigate('add'); }));
  addEventListener('hashchange', () => {
    const route = routeFromHash();
    if (route !== currentRoute()) navigate(route, false);
  });
}

function bindGlobalActions() {
  document.querySelector('#start-express').addEventListener('click', startExpress);
  document.querySelector('#resume-session').addEventListener('click', () => {
    const active = storage.get('session').active;
    if (!active) return;
    navigate('session');
    runner.resume(active);
  });
  document.querySelector('#review-builder').addEventListener('change', updateBuilderSummary);
  document.querySelector('#review-builder').addEventListener('submit', startTargeted);
  document.querySelectorAll('#open-data-dialog, #library-data-button').forEach((button) => button.addEventListener('click', () => document.querySelector('#data-dialog').showModal()));
  document.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  }));
  document.querySelector('#theme-toggle').addEventListener('click', cycleTheme);
  document.querySelector('#download-corrupt-data').addEventListener('click', () => downloadJson(storage.exportRawCorruption(), `balise-donnees-brutes-${new Date().toISOString().slice(0, 10)}.json`));
  document.querySelector('#reset-corrupt-data').addEventListener('click', resetCorruptStorage);
}

function navigate(route, updateHash = true) {
  const next = ROUTE_META[route] ? route : 'home';
  document.querySelectorAll('[data-page]').forEach((page) => page.classList.toggle('is-active', page.dataset.page === next));
  document.querySelectorAll('[data-route]').forEach((link) => {
    const active = link.dataset.route === next;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  const meta = ROUTE_META[next];
  document.querySelector('#page-eyebrow').textContent = meta.eyebrow;
  document.querySelector('#page-title').textContent = meta.title;
  document.title = `${meta.title} — Balise`;
  if (updateHash) history.pushState(null, '', `#${meta.hash}`);
  document.querySelector('#main-content').focus({ preventScroll: true });
  scrollTo({ top: 0, behavior: 'smooth' });
  if (next === 'library') libraryController.render();
  if (next === 'progress') renderProgress();
  if (next === 'review') updateBuilderSummary();
}

function currentRoute() {
  return document.querySelector('[data-page].is-active')?.dataset.page ?? 'home';
}

function routeFromHash() {
  const hash = location.hash.replace('#', '');
  if (hash === 'session') return 'session';
  return ROUTES[hash] ?? 'home';
}

function renderAttractionControls() {
  const selectOptions = ATTRACTIONS.map((attraction) => el('option', { value: attraction.id, text: attraction.name }));
  ['#express-attraction', '#library-attraction'].forEach((selector) => document.querySelector(selector).append(...selectOptions.map((option) => option.cloneNode(true))));
  const reviewLabels = ATTRACTIONS.map((attraction) => el('label', {}, [el('input', { type: 'checkbox', name: 'review-attraction', value: attraction.id }), el('span', { text: attraction.name })]));
  replaceChildren(document.querySelector('#review-attractions'), reviewLabels);
}

function refreshAll() {
  const items = storage.get('library').items;
  const categories = [...new Set([...DEFAULT_CATEGORIES, ...items.map((item) => item.category).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'fr'));
  updateSelect('#review-category', 'Toutes les catégories', categories);
  replaceChildren(document.querySelector('#category-suggestions'), categories.map((category) => el('option', { value: category })));
  libraryController.updateFilters();
  libraryController.render();
  renderHome();
  renderProgress();
  updateBuilderSummary();
  updateResumeButton();
}

function renderHome() {
  const items = storage.get('library').items;
  const progress = storage.get('progress');
  const due = getDueContents(items, progress);
  document.querySelector('#due-pill').textContent = `${due.length} à revoir`;
  const signalTitle = document.querySelector('#signal-title');
  const signalCopy = document.querySelector('#signal-copy');
  if (!items.length) {
    signalTitle.textContent = 'Bibliothèque à initialiser';
    signalCopy.textContent = 'Ajoute ton premier contenu pour lancer une session. Aucune procédure réelle n’est préchargée.';
  } else if (due.length) {
    signalTitle.textContent = `${plural(due.length, 'contenu')} prêt${due.length > 1 ? 's' : ''} à réviser`;
    signalCopy.textContent = 'Les contenus nouveaux, fragiles ou arrivés à échéance passent en priorité dans la révision express.';
  } else {
    signalTitle.textContent = 'Rien d’urgent';
    signalCopy.textContent = 'Les prochaines révisions seront proposées au bon moment. Une session ciblée reste disponible.';
  }

  const shortcuts = ATTRACTIONS.filter(({ id }) => id !== 'discoveryland').map((attraction) => {
    const count = items.filter((item) => item.attractionIds.includes(attraction.id)).length;
    return el('button', { type: 'button', className: 'attraction-card', style: { '--card-accent': attraction.color }, onclick: () => focusAttraction(attraction.id) }, [
      el('i', { ariaHidden: 'true' }),
      el('span', {}, [el('strong', { text: attraction.name }), el('small', { text: plural(count, 'contenu') })]),
    ]);
  });
  replaceChildren(document.querySelector('#attraction-shortcuts'), shortcuts);
  renderContentList('#due-list', due.slice(0, 5), 'Rien à revoir pour le moment', 'Les contenus vus reviendront selon leur niveau de maîtrise.');
  const recent = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  renderContentList('#recent-list', recent, 'Aucun ajout récent', 'Utilise l’onglet Ajouter pour créer ta première fiche.');
}

function renderContentList(selector, items, emptyTitle, emptyCopy) {
  const target = document.querySelector(selector);
  if (!items.length) {
    replaceChildren(target, el('div', { className: 'empty-state' }, el('div', {}, [el('strong', { text: emptyTitle }), el('p', { text: emptyCopy })])));
    return;
  }
  replaceChildren(target, items.map((content) => {
    const attraction = attractionFor(content.attractionIds[0], ATTRACTIONS);
    const button = el('button', { type: 'button', className: 'text-button', text: 'Ouvrir', onclick: () => libraryController.open(content.id) });
    return el('div', { className: 'content-list__item', style: { '--item-accent': attraction?.color ?? 'var(--line-strong)' } }, [
      el('i', { className: 'content-list__marker', ariaHidden: 'true' }),
      el('div', {}, [el('strong', { text: content.title }), el('small', { text: `${CONTENT_TYPES[content.type]} · ${content.category}` })]),
      button,
    ]);
  }));
}

function focusAttraction(id) {
  document.querySelectorAll('[name="review-attraction"]').forEach((input) => { input.checked = input.value === id; });
  navigate('review');
  updateBuilderSummary();
}

function updateBuilderSummary() {
  const options = collectBuilderOptions();
  const items = storage.get('library').items;
  const progress = storage.get('progress');
  const candidates = items.filter((content) => {
    if (!content.enabled) return false;
    if (options.attractionIds.length && !content.attractionIds.some((id) => options.attractionIds.includes(id))) return false;
    if (options.types.length && !options.types.includes(content.type)) return false;
    if (options.category && content.category !== options.category) return false;
    if (options.fragileOnly) {
      const record = getRecord(progress, content.id);
      if (record.nextReviewAt && new Date(record.nextReviewAt) > new Date() && record.mastery !== 'fragile') return false;
    }
    return compatibleModes(content, items, options.modes).length > 0;
  });
  document.querySelector('#builder-count').textContent = candidates.length;
  const modeSet = new Set(candidates.flatMap((content) => compatibleModes(content, items, options.modes)));
  document.querySelector('#builder-mode-summary').textContent = modeSet.size ? `Modes disponibles : ${[...modeSet].map((mode) => ({ flashcard: 'flashcards', quiz: 'quiz', procedure: 'puzzles', classification: 'classements', reflex: 'premiers réflexes' })[mode]).join(', ')}.` : 'Aucun exercice disponible avec ces critères.';
}

function collectBuilderOptions() {
  return {
    attractionIds: [...document.querySelectorAll('[name="review-attraction"]:checked')].map((input) => input.value),
    types: [...document.querySelectorAll('[name="review-type"]:checked')].map((input) => input.value),
    modes: [...document.querySelectorAll('[name="review-mode"]:checked')].map((input) => input.value),
    category: document.querySelector('#review-category').value,
    count: Number(document.querySelector('#review-volume').value),
    fragileOnly: document.querySelector('#review-fragile').checked,
  };
}

function startExpress() {
  const duration = Number(document.querySelector('[name="express-duration"]:checked')?.value ?? 5);
  const attraction = document.querySelector('#express-attraction').value;
  const session = buildSession(storage.get('library').items, storage.get('progress'), {
    express: true,
    count: duration * 2,
    attractionIds: attraction ? [attraction] : [],
    modes: ['flashcard', 'quiz', 'procedure', 'classification', 'reflex'],
  });
  launchSession(session);
}

function startTargeted(event) {
  event.preventDefault();
  const options = collectBuilderOptions();
  const session = buildSession(storage.get('library').items, storage.get('progress'), options);
  launchSession(session);
}

function startSingleContent(id) {
  const content = storage.get('library').items.find((item) => item.id === id);
  if (!content) return;
  const session = buildSession([content], storage.get('progress'), { count: 1, modes: ['flashcard', 'quiz', 'procedure', 'classification', 'reflex'] });
  launchSession(session);
}

function launchSession(session) {
  if (!session.exercises.length) {
    toast('Aucun exercice compatible. Ajoute du contenu ou élargis les critères.', true);
    return;
  }
  navigate('session');
  runner.start(session);
}

function updateResumeButton() {
  const active = storage.get('session').active;
  document.querySelector('#resume-session').hidden = !active || active.completed || !active.exercises?.length;
}

function renderProgress() {
  const contents = storage.get('library').items;
  const progress = storage.get('progress');
  const records = contents.map((content) => ({ content, record: getRecord(progress, content.id) }));
  const due = getDueContents(contents, progress);
  const fragile = records.filter(({ record }) => record.mastery === 'fragile').length;
  const solid = records.filter(({ record }) => record.mastery === 'solid').length;
  const reviewed = records.filter(({ record }) => record.presentations > 0).length;
  const highConfidenceErrors = records.filter(({ record }) => record.highConfidenceError).length;
  const metrics = [
    ['À revoir', due.length, 'Nouveaux ou arrivés à échéance'],
    ['Fragiles', fragile, 'À reproposer rapidement'],
    ['Solides', solid, 'Espacement plus long'],
    ['Erreurs confiantes', highConfidenceErrors, 'À contrôler en priorité'],
  ].map(([label, value, copy]) => el('article', { className: 'metric-card' }, [el('p', { className: 'eyebrow', text: label }), el('strong', { text: String(value) }), el('small', { text: copy })]));
  replaceChildren(document.querySelector('#progress-metrics'), metrics);
  renderContentList('#progress-due-list', due.slice(0, 8), 'Rien d’urgent', 'Les contenus à revoir apparaîtront ici.');

  const recentErrors = (progress.history ?? []).filter((entry) => entry.outcome !== 'success').slice(0, 8).map((entry) => contents.find((content) => content.id === entry.contentId)).filter(Boolean);
  renderContentList('#recent-errors', recentErrors, 'Aucune erreur récente', 'Les hésitations et erreurs seront regroupées ici.');

  const rows = ATTRACTIONS.filter(({ id }) => id !== 'discoveryland').map((attraction) => {
    const attractionContents = records.filter(({ content }) => content.attractionIds.includes(attraction.id));
    const solidCount = attractionContents.filter(({ record }) => record.mastery === 'solid').length;
    const ratio = attractionContents.length ? Math.round((solidCount / attractionContents.length) * 100) : 0;
    const last = attractionContents.map(({ record }) => record.lastReviewedAt).filter(Boolean).sort().at(-1);
    return el('div', { className: 'attraction-progress-row', style: { '--item-accent': attraction.color } }, [
      el('div', {}, [el('strong', { text: attraction.name }), el('small', { className: 'muted-copy', text: `Dernière révision : ${last ? formatRelative(last) : 'jamais'}` })]),
      el('div', { className: 'progress-bar', ariaLabel: `${ratio}% de contenus solides` }, el('i', { style: { width: `${ratio}%` } })),
      el('span', { className: 'tag', text: `${solidCount}/${attractionContents.length} solides` }),
    ]);
  });
  replaceChildren(document.querySelector('#progress-by-attraction'), rows);
  if (!reviewed && !contents.length) document.querySelector('#progress-heading').nextElementSibling.textContent = 'Ajoute des contenus puis révise-les pour faire apparaître des repères utiles.';
}

function cycleTheme() {
  const current = storage.get('preferences').theme ?? 'system';
  const next = current === 'system' ? 'light' : current === 'light' ? 'dark' : 'system';
  storage.update('preferences', (preferences) => ({ ...preferences, theme: next }));
  applyTheme(next);
  toast(`Thème : ${{ system: 'système', light: 'clair', dark: 'sombre' }[next]}.`);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('#theme-toggle').title = `Thème actuel : ${{ system: 'système', light: 'clair', dark: 'sombre' }[theme] ?? theme}`;
}

function showStorageCorruption() {
  const report = storage.getCorruptionReport();
  const alert = document.querySelector('#storage-alert');
  alert.hidden = report.length === 0;
  if (report.length) document.querySelector('#storage-alert-detail').textContent = `${plural(report.length, 'zone de stockage')} concernée${report.length > 1 ? 's' : ''}. Les données brutes ont été conservées.`;
}

async function resetCorruptStorage() {
  const report = storage.getCorruptionReport();
  if (!report.length) return;
  const accepted = await confirmAction({ title: 'Réinitialiser les données illisibles ?', message: 'Exporte d’abord les données brutes si tu souhaites tenter une récupération manuelle.', checkboxLabel: 'Je confirme la réinitialisation des zones illisibles' });
  if (!accepted) return;
  report.forEach(({ section }) => storage.reset(section));
  showStorageCorruption();
  refreshAll();
  toast('Zones de stockage illisibles réinitialisées.');
}

function updateSelect(selector, placeholder, values) {
  const select = document.querySelector(selector);
  const current = select.value;
  replaceChildren(select, [el('option', { value: '', text: placeholder }), ...values.map((value) => el('option', { value, text: value }))]);
  select.value = values.includes(current) ? current : '';
}

function createConfirmController(showToast) {
  const dialog = document.querySelector('#confirm-dialog');
  const footer = dialog.querySelector('.dialog__footer');
  return ({ title, message, checkboxLabel = '', extraAction = null }) => new Promise((resolve) => {
    document.querySelector('#confirm-title').textContent = title;
    document.querySelector('#confirm-message').textContent = message;
    const row = document.querySelector('#confirm-checkbox-row');
    const checkbox = document.querySelector('#confirm-checkbox');
    row.hidden = !checkboxLabel;
    checkbox.checked = false;
    document.querySelector('#confirm-checkbox-label').textContent = checkboxLabel || 'Je confirme';
    footer.querySelector('[data-extra-confirm]')?.remove();
    if (extraAction) {
      const extra = el('button', { type: 'button', className: 'button button--quiet', text: extraAction.label, dataset: { extraConfirm: 'true' }, onclick: extraAction.callback });
      footer.prepend(extra);
    }
    const controller = new AbortController();
    document.querySelector('#confirm-action').addEventListener('click', (event) => {
      if (checkboxLabel && !checkbox.checked) {
        event.preventDefault();
        showToast('Coche la case de confirmation pour continuer.', true);
      }
    }, { signal: controller.signal });
    dialog.addEventListener('close', () => {
      controller.abort();
      resolve(dialog.returnValue === 'confirm' && (!checkboxLabel || checkbox.checked));
    }, { once: true });
    dialog.showModal();
  });
}
