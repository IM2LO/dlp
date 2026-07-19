import { ATTRACTIONS, SCHEMA_VERSION } from './constants.js';
import { validateImportPayload } from './models.js';
import { mergeImportedContents, sanitizeImportedProgress } from './import-utils.js';
import { downloadJson, el, plural, replaceChildren } from './utils.js';

export class DataTransferController {
  constructor({ storage, confirm, toast, onImported }) {
    this.storage = storage;
    this.confirm = confirm;
    this.toast = toast;
    this.onImported = onImported;
    this.preview = document.querySelector('#import-preview');
    this.pending = null;
    this.bind();
  }

  bind() {
    document.querySelector('#export-all').addEventListener('click', () => this.export('complete'));
    document.querySelector('#export-library').addEventListener('click', () => this.export('library'));
    document.querySelector('#import-file').addEventListener('change', (event) => this.readFile(event.target.files?.[0]));
  }

  export(type = 'complete') {
    const library = this.storage.get('library');
    const payload = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      exportType: type,
      contents: library.items,
    };
    if (type === 'complete') {
      payload.progress = this.storage.get('progress');
      payload.preferences = this.storage.get('preferences');
    }
    const date = new Date().toISOString().slice(0, 10);
    downloadJson(payload, `balise-${type === 'complete' ? 'sauvegarde' : 'bibliotheque'}-${date}.json`);
    this.toast('Fichier JSON préparé.');
  }

  async readFile(file) {
    this.pending = null;
    this.preview.replaceChildren();
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      this.showInvalid(['Le fichier dépasse la limite locale de 10 Mo.']);
      return;
    }
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const validation = validateImportPayload(payload);
      if (!validation.valid) {
        this.showInvalid(validation.errors);
        return;
      }
      this.pending = { payload, items: validation.items, fileName: file.name };
      this.renderPreview();
    } catch (error) {
      this.showInvalid([error instanceof SyntaxError ? 'Le fichier ne contient pas un JSON valide.' : error.message]);
    }
  }

  showInvalid(errors) {
    replaceChildren(this.preview, el('div', { className: 'form-errors' }, [
      el('strong', { text: 'Import refusé — aucune donnée n’a été modifiée.' }),
      el('ul', {}, errors.slice(0, 12).map((error) => el('li', { text: error }))),
      errors.length > 12 ? el('p', { text: `${errors.length - 12} autre(s) erreur(s).` }) : null,
    ]));
  }

  renderPreview() {
    const { payload, items, fileName } = this.pending;
    const existingIds = new Set(this.storage.get('library').items.map((item) => item.id));
    const conflicts = items.filter((item) => existingIds.has(item.id));
    const attractions = [...new Set(items.flatMap((item) => item.attractionIds))].map((id) => ATTRACTIONS.find((attraction) => attraction.id === id)?.name ?? id);
    const summary = el('div', { className: 'import-summary' }, [
      el('strong', { text: fileName }),
      el('p', { text: `${plural(items.length, 'contenu')} · ${plural(attractions.length, 'attraction')} détectée${attractions.length > 1 ? 's' : ''}` }),
      el('p', { className: 'muted-copy', text: attractions.join(', ') || 'Aucune attraction' }),
      conflicts.length ? el('p', { text: `${plural(conflicts.length, 'conflit d’identifiant')} à résoudre.` }) : el('p', { text: 'Aucun conflit d’identifiant.' }),
      payload.progress ? el('p', { text: 'La sauvegarde contient aussi une progression.' }) : null,
    ]);
    const mode = el('div', { className: 'stack' }, [
      el('label', { className: 'field' }, [el('span', { text: 'Mode d’import' }), el('select', { id: 'import-mode' }, [el('option', { value: 'merge', text: 'Fusionner avec l’existant' }), el('option', { value: 'replace', text: 'Remplacer toutes les données' })])]),
      conflicts.length ? el('label', { className: 'field', id: 'conflict-policy-field' }, [el('span', { text: 'En cas de conflit' }), el('select', { id: 'conflict-policy' }, [el('option', { value: 'keep', text: 'Conserver l’existant' }), el('option', { value: 'replace', text: 'Remplacer par l’import' }), el('option', { value: 'duplicate', text: 'Créer une copie' })])]) : null,
      el('button', { type: 'button', className: 'button button--primary', text: 'Importer maintenant', onclick: () => this.applyImport() }),
    ]);
    replaceChildren(this.preview, [summary, mode]);
    document.querySelector('#import-mode').addEventListener('change', (event) => {
      const conflictField = document.querySelector('#conflict-policy-field');
      if (conflictField) conflictField.hidden = event.target.value === 'replace';
    });
  }

  async applyImport() {
    if (!this.pending) return;
    const mode = document.querySelector('#import-mode')?.value ?? 'merge';
    const conflictPolicy = document.querySelector('#conflict-policy')?.value ?? 'keep';
    if (mode === 'replace') {
      const accepted = await this.confirm({
        title: 'Remplacer toutes les données ?',
        message: 'La bibliothèque et, si le fichier en contient une, la progression actuelle seront remplacées. Exporte une sauvegarde complète avant de continuer.',
        checkboxLabel: 'Je comprends que les données actuelles seront remplacées',
        extraAction: { label: 'Exporter d’abord', callback: () => this.export('complete') },
      });
      if (!accepted) return;
      this.replace();
    } else {
      this.merge(conflictPolicy);
    }
    document.querySelector('#import-file').value = '';
    this.pending = null;
    this.preview.replaceChildren();
    this.onImported?.();
  }

  replace() {
    const { payload, items } = this.pending;
    this.storage.set('library', { schemaVersion: SCHEMA_VERSION, items });
    if (payload.progress && typeof payload.progress === 'object') {
      this.storage.set('progress', sanitizeImportedProgress(payload.progress, items));
    } else {
      this.storage.set('progress', { schemaVersion: SCHEMA_VERSION, records: {}, history: [] });
    }
    if (payload.preferences && typeof payload.preferences === 'object') {
      this.storage.set('preferences', { ...this.storage.get('preferences'), theme: ['system', 'light', 'dark'].includes(payload.preferences.theme) ? payload.preferences.theme : 'system' });
    }
    this.storage.set('session', { schemaVersion: SCHEMA_VERSION, active: null });
    this.toast(`${plural(items.length, 'contenu')} importé${items.length > 1 ? 's' : ''}. Données remplacées.`);
  }

  merge(conflictPolicy) {
    const { items } = this.pending;
    const current = this.storage.get('library').items;
    const result = mergeImportedContents(current, items, conflictPolicy);
    this.storage.set('library', { schemaVersion: SCHEMA_VERSION, items: result.items });
    const { added, replaced, skipped } = result.summary;
    this.toast(`Fusion terminée : ${added} ajouté${added > 1 ? 's' : ''}, ${replaced} remplacé${replaced > 1 ? 's' : ''}, ${skipped} conservé${skipped > 1 ? 's' : ''}.`);
  }
}
