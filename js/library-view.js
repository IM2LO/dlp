import { ATTRACTIONS, CONTENT_TYPES } from './constants.js';
import { contentSearchText, el, formatDate, normalizeSearch, plural, replaceChildren } from './utils.js';

export class LibraryController {
  constructor({ storage, onEdit, onDuplicate, confirm, toast }) {
    this.storage = storage;
    this.onEdit = onEdit;
    this.onDuplicate = onDuplicate;
    this.confirm = confirm;
    this.toast = toast;
    this.currentId = '';
    this.results = document.querySelector('#library-results');
    this.dialog = document.querySelector('#content-dialog');
    this.bind();
  }

  bind() {
    ['#library-search', '#library-attraction', '#library-type', '#library-category', '#library-tag'].forEach((selector) => {
      document.querySelector(selector).addEventListener('input', () => this.render());
    });
    document.querySelector('#edit-content').addEventListener('click', () => this.withCurrent((content) => { this.dialog.close(); this.onEdit(content); }));
    document.querySelector('#duplicate-content').addEventListener('click', () => this.withCurrent((content) => { this.dialog.close(); this.onDuplicate(content); }));
    document.querySelector('#toggle-content').addEventListener('click', () => this.toggleCurrent());
    document.querySelector('#delete-content').addEventListener('click', () => this.deleteCurrent());
  }

  updateFilters() {
    const items = this.storage.get('library').items;
    const categories = [...new Set(items.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    const tags = [...new Set(items.flatMap((item) => item.tags ?? []))].sort((a, b) => a.localeCompare(b, 'fr'));
    updateSelect('#library-category', 'Toutes les catégories', categories);
    updateSelect('#library-tag', 'Tous les tags', tags);
  }

  filteredItems() {
    const filters = {
      search: normalizeSearch(document.querySelector('#library-search').value),
      attraction: document.querySelector('#library-attraction').value,
      type: document.querySelector('#library-type').value,
      category: document.querySelector('#library-category').value,
      tag: document.querySelector('#library-tag').value,
    };
    return this.storage.get('library').items.filter((content) => {
      if (filters.search && !contentSearchText(content).includes(filters.search)) return false;
      if (filters.attraction && !content.attractionIds.includes(filters.attraction)) return false;
      if (filters.type && content.type !== filters.type) return false;
      if (filters.category && content.category !== filters.category) return false;
      if (filters.tag && !content.tags.includes(filters.tag)) return false;
      return true;
    });
  }

  render() {
    this.updateFilters();
    const allItems = this.storage.get('library').items;
    const items = this.filteredItems();
    document.querySelector('#library-count').textContent = items.length === allItems.length
      ? plural(allItems.length, 'contenu')
      : `${plural(items.length, 'résultat')} sur ${allItems.length}`;

    if (!items.length) {
      const hasLibrary = allItems.length > 0;
      replaceChildren(this.results, el('div', { className: 'empty-state' }, el('div', {}, [
        el('strong', { text: hasLibrary ? 'Aucun résultat' : 'La bibliothèque est vide' }),
        el('p', { text: hasLibrary ? 'Essaie d’élargir les filtres ou la recherche.' : 'Ajoute une information, une procédure, un classement ou une situation.' }),
      ])));
      return;
    }
    replaceChildren(this.results, items.map((content) => this.card(content)));
  }

  card(content) {
    const attraction = ATTRACTIONS.find(({ id }) => id === content.attractionIds[0]);
    const card = el('article', {
      className: `library-card${content.enabled ? '' : ' is-disabled'}${content.flagged ? ' is-flagged' : ''}`,
      style: { '--item-accent': attraction?.color ?? 'var(--line-strong)' },
    });
    card.append(el('div', { className: 'library-card__accent', ariaHidden: 'true' }));
    const body = el('div');
    const meta = el('div', { className: 'library-card__meta' }, [
      el('span', { className: 'type-badge', text: CONTENT_TYPES[content.type] ?? content.type }),
      el('span', { className: 'tag', text: content.category }),
      content.flagged ? el('span', { className: 'status-pill', text: 'À revérifier' }) : null,
      !content.enabled ? el('span', { className: 'tag', text: 'Désactivé' }) : null,
    ]);
    body.append(meta, el('h3', { text: content.title }), el('p', { text: summaryFor(content) }));
    const actions = el('div', { className: 'library-card__actions' });
    actions.append(
      el('button', { type: 'button', text: 'Ouvrir', ariaLabel: `Ouvrir ${content.title}`, onclick: () => this.open(content.id) }),
      el('button', { type: 'button', text: '⋯', ariaLabel: `Dupliquer ${content.title}`, title: 'Dupliquer', onclick: () => this.onDuplicate(content) }),
    );
    card.append(body, actions);
    return card;
  }

  open(id) {
    const content = this.storage.get('library').items.find((item) => item.id === id);
    if (!content) return;
    this.currentId = id;
    document.querySelector('#dialog-type').textContent = CONTENT_TYPES[content.type] ?? content.type;
    document.querySelector('#dialog-title').textContent = content.title;
    document.querySelector('#toggle-content').textContent = content.enabled ? 'Désactiver' : 'Activer';
    replaceChildren(document.querySelector('#dialog-body'), detailContent(content));
    this.dialog.showModal();
  }

  withCurrent(callback) {
    const content = this.storage.get('library').items.find((item) => item.id === this.currentId);
    if (content) callback(content);
  }

  toggleCurrent() {
    this.withCurrent((content) => {
      this.storage.update('library', (library) => ({ ...library, items: library.items.map((item) => item.id === content.id ? { ...item, enabled: !item.enabled, updatedAt: new Date().toISOString() } : item) }));
      this.toast(content.enabled ? 'Contenu désactivé.' : 'Contenu activé.');
      this.dialog.close();
      this.render();
    });
  }

  async deleteCurrent() {
    await this.withCurrent(async (content) => {
      const accepted = await this.confirm({
        title: 'Supprimer ce contenu ?',
        message: `« ${content.title} » et sa progression locale seront supprimés. Cette action est définitive.`,
        checkboxLabel: 'Je confirme la suppression définitive',
      });
      if (!accepted) return;
      this.storage.update('library', (library) => ({ ...library, items: library.items.filter((item) => item.id !== content.id) }));
      this.storage.update('progress', (progress) => {
        const records = { ...progress.records };
        delete records[content.id];
        return { ...progress, records, history: progress.history.filter((entry) => entry.contentId !== content.id) };
      });
      this.dialog.close();
      this.toast('Contenu supprimé.');
      this.render();
    });
  }
}

function updateSelect(selector, placeholder, values) {
  const select = document.querySelector(selector);
  const current = select.value;
  replaceChildren(select, [el('option', { value: '', text: placeholder }), ...values.map((value) => el('option', { value, text: value }))]);
  select.value = values.includes(current) ? current : '';
}

function summaryFor(content) {
  if (content.type === 'information') return content.answer;
  if (content.type === 'procedure') return `${content.steps.length} étapes${content.decoys?.length ? ` · ${content.decoys.length} intrus` : ''}`;
  if (content.type === 'classification') return `${content.items.length} éléments · ${content.groups.length} catégories`;
  if (content.type === 'situation') return content.context;
  return content.description ?? '';
}

function detailContent(content) {
  const fragment = document.createDocumentFragment();
  fragment.append(detailGrid([
    ['Attractions', content.attractionIds.map((id) => ATTRACTIONS.find((attraction) => attraction.id === id)?.name ?? id).join(', ')],
    ['Catégorie', content.category],
    ['Tags', content.tags.join(', ') || 'Aucun'],
    ['État', content.enabled ? 'Actif' : 'Désactivé'],
    ['Modifié', formatDate(content.updatedAt)],
  ]));
  if (content.type === 'information') {
    fragment.append(section('Réponse', content.answer));
    if (content.explanation) fragment.append(section('Explication', content.explanation));
  }
  if (content.type === 'procedure') {
    const list = el('ol');
    content.steps.forEach((step) => list.append(el('li', {}, [el('strong', { text: step.text }), step.critical ? el('span', { className: 'status-pill', text: 'Critique' }) : null, step.explanation ? el('p', { text: step.explanation }) : null])));
    fragment.append(el('section', {}, [el('h3', { text: 'Étapes' }), list]));
  }
  if (content.type === 'classification') {
    const list = el('ul');
    content.items.forEach((item) => list.append(el('li', {}, [el('strong', { text: item.text }), ` → ${item.group}`, item.explanation ? el('p', { text: item.explanation }) : null])));
    fragment.append(el('section', {}, [el('h3', { text: 'Éléments' }), list]));
  }
  if (content.type === 'situation') {
    fragment.append(section('Contexte', content.context), section('Réponse attendue', content.expectedAction));
    if (content.explanation) fragment.append(section('Explication', content.explanation));
  }
  if (content.type === 'visual') fragment.append(section('Description', content.description));
  if (content.note) fragment.append(section('Note personnelle', content.note));
  return fragment;
}

function detailGrid(rows) {
  const dl = el('dl', { className: 'detail-grid' });
  rows.forEach(([label, value]) => dl.append(el('div', {}, [el('dt', { text: label }), el('dd', { text: value })])));
  return dl;
}

function section(title, text) {
  return el('section', {}, [el('h3', { text: title }), el('p', { text })]);
}
