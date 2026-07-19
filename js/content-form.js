import { ATTRACTIONS } from './constants.js';
import { normalizeContent, validateContent } from './models.js';
import { cleanLines, cleanText, createId, el, nowIso, replaceChildren, unique } from './utils.js';

export class ContentFormController {
  constructor({ storage, onSaved, onCancel, toast }) {
    this.storage = storage;
    this.onSaved = onSaved;
    this.onCancel = onCancel;
    this.toast = toast;
    this.form = document.querySelector('#content-form');
    this.stepEditor = document.querySelector('#procedure-step-editor');
    this.lastSavedId = '';
    this.bind();
    this.renderAttractions();
    this.updateTypeFields('information');
  }

  bind() {
    this.form.addEventListener('submit', (event) => this.save(event));
    this.form.querySelectorAll('[name="content-type"]').forEach((input) => input.addEventListener('change', () => this.updateTypeFields(input.value)));
    document.querySelector('#parse-procedure').addEventListener('click', () => this.parseProcedureLines(true));
    document.querySelector('#procedure-lines').addEventListener('blur', () => this.parseProcedureLines(false));
    document.querySelector('#cancel-form').addEventListener('click', () => { this.reset(); this.onCancel?.(); });
    document.querySelector('#add-similar').addEventListener('click', () => this.prepareSimilar());
    document.querySelector('#test-now').addEventListener('click', () => this.onSaved?.({ id: this.lastSavedId, test: true }));
  }

  renderAttractions() {
    const labels = ATTRACTIONS.map((attraction) => el('label', {}, [
      el('input', { type: 'checkbox', name: 'content-attraction', value: attraction.id }),
      el('span', { text: attraction.name }),
    ]));
    replaceChildren(document.querySelector('#form-attractions'), labels);
  }

  updateTypeFields(type) {
    this.form.querySelectorAll('[data-type-fields]').forEach((section) => { section.hidden = section.dataset.typeFields !== type; });
  }

  parseProcedureLines(force = false) {
    const lines = cleanLines(document.querySelector('#procedure-lines').value, 200, 2000);
    if (!force && !lines.length) return;
    const existing = this.collectStepEditor();
    const steps = lines.map((text, index) => {
      const match = existing.find((step) => step.text === text) ?? existing[index];
      return { id: match?.id ?? createId('step'), text, explanation: match?.explanation ?? '', hint: match?.hint ?? '', critical: match?.critical ?? false, importance: match?.importance ?? 'normal' };
    });
    this.renderStepEditor(steps);
    if (force) this.toast(`${steps.length} étape${steps.length > 1 ? 's' : ''} prête${steps.length > 1 ? 's' : ''} à être modifiée${steps.length > 1 ? 's' : ''}.`);
  }

  renderStepEditor(steps) {
    const rows = steps.map((step, index) => {
      const row = el('div', { className: 'step-row', dataset: { stepId: step.id } });
      row.append(el('div', { className: 'step-row__index', text: String(index + 1).padStart(2, '0') }));
      const fields = el('div', { className: 'step-row__fields' });
      const main = el('div', { className: 'step-row__main' });
      main.append(
        el('input', { type: 'text', value: step.text, ariaLabel: `Texte de l’étape ${index + 1}`, className: 'step-text', maxLength: 2000 }),
        el('select', { className: 'step-importance', ariaLabel: `Importance de l’étape ${index + 1}` }, [
          option('normal', 'Normale', step.importance), option('important', 'Importante', step.importance), option('critical', 'Critique', step.importance),
        ]),
        el('label', { className: 'mini-toggle' }, [el('input', { type: 'checkbox', checked: step.critical, className: 'step-critical' }), ' Critique']),
      );
      fields.append(main,
        el('input', { type: 'text', value: step.hint, ariaLabel: `Indice de l’étape ${index + 1}`, className: 'step-hint', maxLength: 1000, placeholder: 'Indice facultatif' }),
        el('input', { type: 'text', value: step.explanation, ariaLabel: `Explication de l’étape ${index + 1}`, className: 'step-explanation', maxLength: 3000, placeholder: 'Explication facultative' }),
      );
      row.append(fields);
      return row;
    });
    replaceChildren(this.stepEditor, rows);
  }

  collectStepEditor() {
    return [...this.stepEditor.querySelectorAll('.step-row')].map((row, order) => ({
      id: row.dataset.stepId || createId('step'),
      text: cleanText(row.querySelector('.step-text')?.value, 2000),
      importance: row.querySelector('.step-importance')?.value ?? 'normal',
      critical: row.querySelector('.step-critical')?.checked ?? false,
      hint: cleanText(row.querySelector('.step-hint')?.value, 1000),
      explanation: cleanText(row.querySelector('.step-explanation')?.value, 3000),
      order,
    })).filter((step) => step.text);
  }

  collect() {
    const type = this.form.querySelector('[name="content-type"]:checked')?.value ?? 'information';
    const id = document.querySelector('#content-id').value;
    const mode = document.querySelector('#form-mode').value;
    const existing = id ? this.storage.get('library').items.find((item) => item.id === id) : null;
    const common = {
      id: mode === 'edit' && id ? id : createId(),
      type,
      attractionIds: [...this.form.querySelectorAll('[name="content-attraction"]:checked')].map((input) => input.value),
      category: document.querySelector('#content-category').value,
      tags: document.querySelector('#content-tags').value.split(',').map((tag) => tag.trim()).filter(Boolean),
      enabled: existing?.enabled ?? true,
      flagged: existing?.flagged ?? false,
      createdAt: mode === 'edit' && existing ? existing.createdAt : nowIso(),
      updatedAt: nowIso(),
      source: document.querySelector('#content-source').value,
      verifiedAt: document.querySelector('#content-verified-at').value,
      importance: document.querySelector('#content-importance').value,
      difficulty: document.querySelector('#content-difficulty').value,
      note: document.querySelector('#content-note').value,
    };

    if (type === 'information') Object.assign(common, {
      title: document.querySelector('#information-question').value,
      question: document.querySelector('#information-question').value,
      answer: document.querySelector('#information-answer').value,
      explanation: document.querySelector('#information-explanation').value,
      alternatives: cleanLines(document.querySelector('#information-alternatives').value, 50, 1000),
    });
    if (type === 'procedure') {
      if (!this.stepEditor.children.length) this.parseProcedureLines(false);
      Object.assign(common, {
        title: document.querySelector('#procedure-title').value,
        steps: this.collectStepEditor(),
        decoys: cleanLines(document.querySelector('#procedure-decoys').value, 50, 1000),
        variants: existing?.variants ?? [],
        conditions: existing?.conditions ?? [],
        flowVersion: existing?.flowVersion ?? 1,
      });
    }
    if (type === 'classification') {
      const groups = cleanLines(document.querySelector('#classification-groups').value, 20, 100);
      const items = cleanLines(document.querySelector('#classification-items').value, 300, 4000).map((line) => {
        const [text, group, ...explanation] = line.split('|').map((value) => value.trim());
        return { id: createId('item'), text, group, explanation: explanation.join(' | ') };
      });
      Object.assign(common, { title: document.querySelector('#classification-title').value, groups, items, shuffle: document.querySelector('#classification-shuffle').checked });
    }
    if (type === 'situation') Object.assign(common, {
      title: document.querySelector('#situation-title').value,
      context: document.querySelector('#situation-context').value,
      expectedAction: document.querySelector('#situation-answer').value,
      firstAction: document.querySelector('#situation-first-action').value,
      errorsToAvoid: cleanLines(document.querySelector('#situation-errors').value, 100, 1000),
      explanation: document.querySelector('#situation-explanation').value,
    });
    if (type === 'visual') Object.assign(common, { title: document.querySelector('#visual-title').value, description: document.querySelector('#visual-description').value, asset: null, zones: [] });
    return normalizeContent(common);
  }

  save(event) {
    event.preventDefault();
    let content;
    try {
      content = this.collect();
    } catch (error) {
      this.showErrors([error.message]);
      return;
    }
    const errors = validateContent(content);
    if (errors.length) {
      this.showErrors(errors);
      return;
    }
    const mode = document.querySelector('#form-mode').value;
    const success = this.storage.update('library', (library) => {
      const items = [...library.items];
      const index = items.findIndex((item) => item.id === content.id);
      if (mode === 'edit' && index >= 0) items[index] = content;
      else items.unshift(content);
      return { ...library, items };
    });
    if (!success) return;
    this.lastSavedId = content.id;
    this.hideErrors();
    document.querySelector('#save-success').hidden = false;
    document.querySelector('#save-success').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    this.toast(mode === 'edit' ? 'Modifications enregistrées.' : 'Contenu enregistré dans la bibliothèque.');
    this.onSaved?.({ id: content.id, content, test: false });
  }

  showErrors(errors) {
    const box = document.querySelector('#form-errors');
    replaceChildren(box, [el('strong', { text: 'Vérifie les informations suivantes :' }), el('ul', {}, errors.map((error) => el('li', { text: error })))]);
    box.hidden = false;
    box.focus();
  }

  hideErrors() {
    document.querySelector('#form-errors').hidden = true;
  }

  reset({ keepClassification = false } = {}) {
    const preserved = keepClassification ? {
      type: this.form.querySelector('[name="content-type"]:checked')?.value,
      attractions: [...this.form.querySelectorAll('[name="content-attraction"]:checked')].map((input) => input.value),
      category: document.querySelector('#content-category').value,
      tags: document.querySelector('#content-tags').value,
    } : null;
    this.form.reset();
    document.querySelector('#content-id').value = '';
    document.querySelector('#form-mode').value = 'create';
    document.querySelector('#form-eyebrow').textContent = 'Nouveau contenu';
    document.querySelector('#add-heading').textContent = 'Ajouter à la bibliothèque';
    document.querySelector('#save-content').textContent = 'Enregistrer le contenu';
    document.querySelector('#cancel-form').hidden = true;
    document.querySelector('#save-success').hidden = true;
    this.stepEditor.replaceChildren();
    this.hideErrors();
    if (preserved) {
      const typeInput = this.form.querySelector(`[name="content-type"][value="${preserved.type}"]`);
      if (typeInput) typeInput.checked = true;
      this.form.querySelectorAll('[name="content-attraction"]').forEach((input) => { input.checked = preserved.attractions.includes(input.value); });
      document.querySelector('#content-category').value = preserved.category;
      document.querySelector('#content-tags').value = preserved.tags;
      this.updateTypeFields(preserved.type);
    } else {
      this.updateTypeFields('information');
    }
  }

  prepareSimilar() {
    this.reset({ keepClassification: true });
    document.querySelector('#add-heading').scrollIntoView({ behavior: 'smooth' });
    this.toast('Le format et le classement ont été conservés.');
  }

  load(content, mode = 'edit') {
    this.reset();
    const effectiveMode = mode === 'duplicate' ? 'duplicate' : 'edit';
    document.querySelector('#content-id').value = effectiveMode === 'edit' ? content.id : '';
    document.querySelector('#form-mode').value = effectiveMode;
    const typeInput = this.form.querySelector(`[name="content-type"][value="${content.type}"]`);
    if (typeInput) typeInput.checked = true;
    this.updateTypeFields(content.type);
    this.form.querySelectorAll('[name="content-attraction"]').forEach((input) => { input.checked = content.attractionIds.includes(input.value); });
    setValue('#content-category', content.category);
    setValue('#content-tags', content.tags.join(', '));
    setValue('#content-source', content.source);
    setValue('#content-verified-at', content.verifiedAt?.slice(0, 10));
    setValue('#content-importance', content.importance);
    setValue('#content-difficulty', content.difficulty);
    setValue('#content-note', content.note);
    if (content.type === 'information') {
      setValue('#information-question', content.question); setValue('#information-answer', content.answer); setValue('#information-explanation', content.explanation); setValue('#information-alternatives', content.alternatives.join('\n'));
    }
    if (content.type === 'procedure') {
      setValue('#procedure-title', content.title); setValue('#procedure-lines', content.steps.map((step) => step.text).join('\n')); setValue('#procedure-decoys', content.decoys.join('\n')); this.renderStepEditor(content.steps);
    }
    if (content.type === 'classification') {
      setValue('#classification-title', content.title); setValue('#classification-groups', content.groups.join('\n')); setValue('#classification-items', content.items.map((item) => [item.text, item.group, item.explanation].filter(Boolean).join(' | ')).join('\n')); document.querySelector('#classification-shuffle').checked = content.shuffle;
    }
    if (content.type === 'situation') {
      setValue('#situation-title', content.title); setValue('#situation-context', content.context); setValue('#situation-answer', content.expectedAction); setValue('#situation-first-action', content.firstAction); setValue('#situation-errors', content.errorsToAvoid.join('\n')); setValue('#situation-explanation', content.explanation);
    }
    if (content.type === 'visual') { setValue('#visual-title', content.title); setValue('#visual-description', content.description); }
    document.querySelector('#form-eyebrow').textContent = effectiveMode === 'edit' ? 'Modification' : 'Duplication';
    document.querySelector('#add-heading').textContent = effectiveMode === 'edit' ? 'Modifier le contenu' : 'Dupliquer le contenu';
    document.querySelector('#save-content').textContent = effectiveMode === 'edit' ? 'Enregistrer les modifications' : 'Créer la copie';
    document.querySelector('#cancel-form').hidden = false;
  }
}

function option(value, label, selected) {
  return el('option', { value, text: label, selected: value === selected });
}

function setValue(selector, value = '') {
  const input = document.querySelector(selector);
  if (input) input.value = value ?? '';
}
