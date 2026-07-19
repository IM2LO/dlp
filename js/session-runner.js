import { ATTRACTIONS, CONTENT_TYPES, REVIEW_MODES } from './constants.js';
import { recordReview } from './progress.js';
import { getQuizChoices } from './review-engine.js';
import { el, replaceChildren, shuffled } from './utils.js';

export class SessionRunner {
  constructor({ storage, onExit, toast }) {
    this.storage = storage;
    this.onExit = onExit;
    this.toast = toast;
    this.stage = document.querySelector('#session-stage');
    this.session = null;
    this.exerciseState = {};
    document.querySelector('#leave-session').addEventListener('click', () => this.exit());
    document.querySelector('#flag-content').addEventListener('click', () => this.flagCurrent());
  }

  start(session) {
    this.session = structuredClone(session);
    this.exerciseState = {};
    this.persist();
    this.render();
  }

  resume(session) {
    this.session = structuredClone(session);
    this.exerciseState = {};
    this.render();
  }

  current() {
    const exercise = this.session?.exercises?.[this.session.currentIndex];
    const contents = this.storage.get('library').items;
    const content = contents.find((item) => item.id === exercise?.contentId);
    return { exercise, content, contents };
  }

  render() {
    if (!this.session?.exercises?.length) {
      replaceChildren(this.stage, emptySession(() => this.exit()));
      this.updateTopbar();
      return;
    }
    if (this.session.completed || this.session.currentIndex >= this.session.exercises.length) {
      this.complete();
      return;
    }
    const { exercise, content, contents } = this.current();
    if (!content) {
      this.session.currentIndex += 1;
      this.persist();
      this.render();
      return;
    }
    this.exerciseState = { attempts: 0, answered: false };
    this.updateTopbar(content);
    if (exercise.mode === 'flashcard') this.renderFlashcard(content);
    else if (exercise.mode === 'quiz') this.renderQuiz(content, contents);
    else if (exercise.mode === 'procedure') this.renderProcedure(content);
    else if (exercise.mode === 'classification') this.renderClassification(content);
    else if (exercise.mode === 'reflex') this.renderReflex(content);
  }

  updateTopbar(content) {
    const current = Math.min((this.session?.currentIndex ?? 0) + 1, this.session?.exercises?.length ?? 0);
    const total = this.session?.exercises?.length ?? 0;
    document.querySelector('#session-counter').textContent = total ? `${current} / ${total}` : '0 / 0';
    document.querySelector('#session-progress-bar').style.width = total ? `${((current - 1) / total) * 100}%` : '0%';
    document.querySelector('#flag-content').hidden = !content;
    document.querySelector('#flag-content').textContent = content?.flagged ? 'Signalé à revérifier' : 'À revérifier';
  }

  shell(content, mode) {
    const attraction = ATTRACTIONS.find(({ id }) => id === content.attractionIds[0]);
    const card = el('article', { className: 'exercise-card' });
    card.append(el('div', { className: 'exercise-card__meta' }, [
      el('span', { className: 'type-badge', text: REVIEW_MODES[mode] ?? mode }),
      el('span', { className: 'tag', text: `${attraction?.name ?? 'Discoveryland'} · ${content.category}` }),
    ]));
    return card;
  }

  renderFlashcard(content) {
    const exercise = this.session.exercises[this.session.currentIndex];
    const previousResult = this.session.results.find((result) => result.exerciseId === exercise.id)
      ?? this.session.results.find((result) => !result.exerciseId && result.contentId === content.id && result.mode === exercise.mode);
    const card = this.shell(content, 'flashcard');
    card.append(el('p', { className: 'exercise-prompt', text: content.question }));
    const reveal = el('button', { type: 'button', className: 'button button--primary button--large', text: 'Révéler la réponse' });
    const actions = el('div', { className: 'exercise-actions' }, reveal);
    if (this.session.currentIndex > 0) actions.prepend(el('button', { type: 'button', className: 'button button--quiet', text: 'Carte précédente', onclick: () => this.previous() }));
    card.append(actions);
    reveal.addEventListener('click', () => {
      const answer = el('div', { className: 'answer-panel' }, [el('strong', { text: 'Réponse' }), el('p', { text: content.answer }), content.explanation ? el('p', { className: 'muted-copy', text: content.explanation }) : null]);
      const choices = previousResult
        ? el('div', { className: 'exercise-actions' }, [
          el('span', { className: 'mastery-badge', text: `Réponse précédente : ${{ success: 'je savais', partial: 'hésitation', fail: 'à revoir' }[previousResult.outcome] ?? previousResult.outcome}` }),
          el('button', { type: 'button', className: 'button button--primary', text: 'Retour à la carte suivante', onclick: () => { this.session.currentIndex += 1; this.persist(); this.render(); } }),
        ])
        : el('div', { className: 'confidence-actions' }, [
          el('button', { type: 'button', className: 'button button--quiet', text: 'Je ne savais pas', onclick: () => this.answer({ outcome: 'fail', confidence: 'low' }) }),
          el('button', { type: 'button', className: 'button button--quiet', text: 'J’ai hésité', onclick: () => this.answer({ outcome: 'partial', confidence: 'medium' }) }),
          el('button', { type: 'button', className: 'button button--primary', text: 'Je savais', onclick: () => this.answer({ outcome: 'success', confidence: 'high' }) }),
        ]);
      actions.replaceWith(answer, choices);
      if (!previousResult) enableSwipe(card, {
          onLeft: () => this.answer({ outcome: 'fail', confidence: 'low' }),
          onRight: () => this.answer({ outcome: 'success', confidence: 'high' }),
        });
    }, { once: true });
    replaceChildren(this.stage, card);
  }

  renderQuiz(content, allContents) {
    const card = this.shell(content, 'quiz');
    card.append(el('p', { className: 'exercise-prompt', text: content.question }));
    const choices = getQuizChoices(content, allContents);
    if (choices.length < 3) {
      this.renderFlashcard(content);
      return;
    }
    const options = el('fieldset', { className: 'quiz-options' });
    options.append(el('legend', { className: 'sr-only', text: 'Choisis une réponse' }));
    choices.forEach((choice) => options.append(el('label', { className: 'quiz-option' }, [
      el('input', { type: 'radio', name: 'quiz-answer', value: choice }),
      el('span', { text: choice }),
    ])));
    const validate = el('button', { type: 'button', className: 'button button--primary', text: 'Valider la réponse' });
    validate.addEventListener('click', () => {
      const selected = options.querySelector('input:checked');
      if (!selected) { this.toast('Choisis une réponse avant de valider.', true); return; }
      options.querySelectorAll('.quiz-option').forEach((label) => {
        const input = label.querySelector('input');
        input.disabled = true;
        if (input.value === content.answer) label.classList.add('is-correct');
        else if (input.checked) label.classList.add('is-wrong');
      });
      const correct = selected.value === content.answer;
      const feedback = el('div', { className: `exercise-feedback${correct ? ' is-success' : ''}` }, [
        el('strong', { text: correct ? 'Bonne réponse.' : 'Ce n’était pas la bonne réponse.' }),
        el('p', { text: `Réponse correcte : ${content.answer}` }),
        content.explanation ? el('p', { text: content.explanation }) : null,
      ]);
      validate.replaceWith(feedback, this.resultControls(correct ? 'success' : 'fail', 'quiz'));
    }, { once: true });
    card.append(options, el('div', { className: 'exercise-actions' }, validate));
    replaceChildren(this.stage, card);
  }

  renderProcedure(content) {
    const card = this.shell(content, 'procedure');
    const variants = ['complete'];
    if (content.steps.length >= 3) variants.push('swapped');
    if (content.decoys?.length) variants.push('intruder');
    const variant = shuffled(variants)[0];
    let rows = content.steps.map((step) => ({ ...step, isDecoy: false }));
    if (variant === 'complete') rows = shuffled(rows);
    if (variant === 'swapped') {
      const position = Math.floor(Math.random() * (rows.length - 1));
      [rows[position], rows[position + 1]] = [rows[position + 1], rows[position]];
    }
    if (variant === 'intruder') rows = shuffled([...rows, { id: `decoy_${Date.now()}`, text: shuffled(content.decoys)[0], isDecoy: true }]);
    const prompt = variant === 'intruder' ? 'Remets les étapes dans l’ordre et place l’intrus à la fin.' : variant === 'swapped' ? 'Deux étapes voisines sont inversées. Corrige la séquence.' : 'Remets toutes les étapes dans l’ordre.';
    card.append(el('h3', { text: content.title }), el('p', { className: 'muted-copy', text: prompt }));
    const list = el('ol', { className: 'sortable-list', ariaLabel: 'Étapes à ordonner' });
    rows.forEach((step) => list.append(this.sortableStep(step, list)));
    enableListDrag(list);
    const feedbackZone = el('div');
    const validate = el('button', { type: 'button', className: 'button button--primary', text: 'Vérifier l’ordre', onclick: () => this.validateProcedure(content, list, feedbackZone, validate) });
    card.append(list, feedbackZone, el('div', { className: 'exercise-actions' }, validate));
    replaceChildren(this.stage, card);
  }

  sortableStep(step, list) {
    const row = el('li', { className: 'sortable-step', draggable: true, tabIndex: 0, dataset: { stepId: step.id, decoy: String(step.isDecoy) } });
    row.append(el('span', { className: 'sortable-step__handle', text: '⠿', ariaHidden: 'true' }), el('span', { text: step.text }));
    const buttons = el('div', { className: 'move-buttons' });
    buttons.append(
      el('button', { type: 'button', text: '↑', ariaLabel: `Monter : ${step.text}`, onclick: () => moveItem(row, -1) }),
      el('button', { type: 'button', text: '↓', ariaLabel: `Descendre : ${step.text}`, onclick: () => moveItem(row, 1) }),
    );
    row.append(buttons);
    row.addEventListener('keydown', (event) => {
      if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      moveItem(row, event.key === 'ArrowUp' ? -1 : 1);
      row.focus();
    });
    return row;
  }

  validateProcedure(content, list, feedbackZone, validateButton) {
    this.exerciseState.attempts += 1;
    const rows = [...list.children];
    const actualIds = rows.filter((row) => row.dataset.decoy !== 'true').map((row) => row.dataset.stepId);
    const expectedIds = content.steps.map((step) => step.id);
    const correctPositions = actualIds.filter((id, index) => id === expectedIds[index]).length;
    const intruderIndex = rows.findIndex((row) => row.dataset.decoy === 'true');
    const intruderCorrect = intruderIndex < 0 || intruderIndex === rows.length - 1;
    const correct = correctPositions === expectedIds.length && intruderCorrect;
    if (correct) {
      replaceChildren(feedbackZone, [el('div', { className: 'exercise-feedback is-success' }, [el('strong', { text: 'Séquence correcte.' }), el('p', { text: `${expectedIds.length} étapes bien placées.` })]), this.resultControls('success', 'procedure')]);
      validateButton.hidden = true;
      return;
    }
    const messages = [`${correctPositions} étape${correctPositions > 1 ? 's' : ''} sur ${expectedIds.length} bien placée${correctPositions > 1 ? 's' : ''}.`];
    if (!intruderCorrect) messages.push('L’intrus est encore mêlé aux étapes de la procédure.');
    const firstBroken = actualIds.findIndex((id, index) => id !== expectedIds[index]);
    if (firstBroken > 0) messages.push(`La liaison après l’étape ${firstBroken} mérite d’être revue.`);
    const feedback = el('div', { className: 'exercise-feedback' }, [el('strong', { text: 'Pas encore.' }), ...messages.map((message) => el('p', { text: message }))]);
    const actions = el('div', { className: 'exercise-actions' }, [
      el('button', { type: 'button', className: 'button button--quiet', text: 'Nouvelle tentative', onclick: () => { feedbackZone.replaceChildren(); validateButton.hidden = false; } }),
      el('button', { type: 'button', className: 'button button--quiet', text: 'Afficher la solution', onclick: () => this.showProcedureSolution(content, feedbackZone, validateButton) }),
    ]);
    replaceChildren(feedbackZone, [feedback, actions]);
    validateButton.hidden = true;
  }

  showProcedureSolution(content, feedbackZone, validateButton) {
    const list = el('ol');
    content.steps.forEach((step) => list.append(el('li', {}, [el('strong', { text: step.text }), step.explanation ? el('p', { text: step.explanation }) : null])));
    replaceChildren(feedbackZone, [el('div', { className: 'answer-panel' }, [el('strong', { text: 'Ordre attendu' }), list]), this.resultControls('fail', 'procedure')]);
    validateButton.hidden = true;
  }

  renderClassification(content) {
    const card = this.shell(content, 'classification');
    card.append(el('h3', { text: content.title }), el('p', { className: 'muted-copy', text: 'Sélectionne un élément puis sa destination, ou fais-le glisser dans une catégorie.' }));
    const assignments = new Map();
    let selectedId = '';
    const workspace = el('div', { className: 'classification-workspace' });
    const itemsArea = el('div', { className: 'classification-items', ariaLabel: 'Éléments non classés' });
    const buckets = el('div', { className: 'classification-buckets' });
    const destinationButtons = el('div', { className: 'destination-buttons' });
    const itemNodes = new Map();
    const assign = (id, group) => {
      const node = itemNodes.get(id);
      const bucket = buckets.querySelector(`[data-group-index="${content.groups.indexOf(group)}"]`);
      if (!node || !bucket) return;
      assignments.set(id, group);
      bucket.append(node);
      node.classList.remove('is-selected');
      selectedId = '';
    };
    const select = (id) => {
      itemNodes.forEach((node, itemId) => node.classList.toggle('is-selected', itemId === id));
      selectedId = id;
    };
    const orderedItems = content.shuffle ? shuffled(content.items) : content.items;
    orderedItems.forEach((item) => {
      const node = el('button', { type: 'button', className: 'classification-item', draggable: true, dataset: { itemId: item.id }, text: item.text, onclick: () => select(item.id) });
      node.addEventListener('dragstart', (event) => { event.dataTransfer.setData('text/plain', item.id); });
      itemNodes.set(item.id, node);
      itemsArea.append(node);
    });
    content.groups.forEach((group, index) => {
      const bucket = el('section', { className: 'classification-bucket', dataset: { groupIndex: String(index) } }, el('h4', { text: group }));
      bucket.addEventListener('dragover', (event) => event.preventDefault());
      bucket.addEventListener('drop', (event) => { event.preventDefault(); assign(event.dataTransfer.getData('text/plain'), group); });
      buckets.append(bucket);
      destinationButtons.append(el('button', { type: 'button', className: 'button button--quiet', text: group, onclick: () => { if (selectedId) assign(selectedId, group); else this.toast('Sélectionne d’abord un élément.', true); } }));
    });
    const feedback = el('div');
    const validate = el('button', { type: 'button', className: 'button button--primary', text: 'Vérifier le classement', onclick: () => {
      if (assignments.size < content.items.length) { this.toast('Classe tous les éléments avant de valider.', true); return; }
      const wrong = content.items.filter((item) => assignments.get(item.id) !== item.group);
      const result = el('div', { className: `exercise-feedback${wrong.length ? '' : ' is-success'}` }, [el('strong', { text: wrong.length ? `${wrong.length} élément${wrong.length > 1 ? 's' : ''} à corriger.` : 'Tout est bien classé.' })]);
      wrong.forEach((item) => result.append(el('p', { text: `${item.text} → ${item.group}${item.explanation ? ` — ${item.explanation}` : ''}` })));
      replaceChildren(feedback, [result, this.resultControls(wrong.length ? 'fail' : 'success', 'classification')]);
      validate.hidden = true;
      itemNodes.forEach((node) => { node.disabled = true; });
    } });
    workspace.append(itemsArea, destinationButtons, buckets, feedback, el('div', { className: 'exercise-actions' }, validate));
    card.append(workspace);
    replaceChildren(this.stage, card);
  }

  renderReflex(content) {
    const card = this.shell(content, 'reflex');
    card.append(el('h3', { text: content.title }), el('p', { className: 'exercise-prompt', text: content.context }));
    const field = el('label', { className: 'field' }, [el('span', { text: 'Quel serait ton premier réflexe ?' }), el('textarea', { rows: 4, maxLength: 3000, placeholder: 'Note ta réponse avant de révéler la référence…' })]);
    const reveal = el('button', { type: 'button', className: 'button button--primary', text: 'Comparer avec la réponse attendue' });
    reveal.addEventListener('click', () => {
      const answer = el('div', { className: 'answer-panel' }, [
        el('strong', { text: 'Premier réflexe attendu' }),
        el('p', { text: content.firstAction || content.expectedAction }),
        content.firstAction && content.expectedAction !== content.firstAction ? el('p', { text: `Suite attendue : ${content.expectedAction}` }) : null,
        content.explanation ? el('p', { className: 'muted-copy', text: content.explanation }) : null,
      ]);
      reveal.replaceWith(answer, el('div', { className: 'confidence-actions' }, [
        el('button', { type: 'button', className: 'button button--quiet', text: 'À revoir', onclick: () => this.answer({ outcome: 'fail', confidence: 'low' }) }),
        el('button', { type: 'button', className: 'button button--quiet', text: 'Partiel', onclick: () => this.answer({ outcome: 'partial', confidence: 'medium' }) }),
        el('button', { type: 'button', className: 'button button--primary', text: 'Conforme', onclick: () => this.answer({ outcome: 'success', confidence: 'high' }) }),
      ]));
    }, { once: true });
    card.append(field, el('div', { className: 'exercise-actions' }, reveal));
    replaceChildren(this.stage, card);
  }

  resultControls(outcome, mode) {
    const wrapper = el('div', { className: 'answer-panel' });
    const confidence = el('select', { ariaLabel: 'Niveau de confiance' }, [
      el('option', { value: 'medium', text: 'Confiance moyenne' }),
      el('option', { value: 'high', text: 'Forte confiance' }),
      el('option', { value: 'low', text: 'Faible confiance' }),
    ]);
    const errorType = el('select', { ariaLabel: 'Type d’erreur' }, [
      el('option', { value: '', text: 'Préciser l’erreur (facultatif)' }),
      el('option', { value: 'unknown', text: 'Je ne savais pas' }),
      el('option', { value: 'hesitated', text: 'J’ai hésité' }),
      el('option', { value: 'rushed', text: 'Je me suis précipité' }),
      el('option', { value: 'confused-attraction', text: 'J’ai confondu avec une autre attraction' }),
    ]);
    if (outcome === 'success') errorType.hidden = true;
    const continueButton = el('button', { type: 'button', className: 'button button--primary', text: 'Continuer', onclick: () => this.answer({ outcome, confidence: confidence.value, errorType: errorType.value, mode }) });
    wrapper.append(el('div', { className: 'form-grid form-grid--2' }, [el('label', { className: 'field' }, [el('span', { text: 'Confiance' }), confidence]), el('label', { className: 'field' }, [el('span', { text: 'Retour personnel' }), errorType])]), el('div', { className: 'exercise-actions' }, continueButton));
    return wrapper;
  }

  answer(result) {
    if (this.exerciseState.answered) return;
    this.exerciseState.answered = true;
    const { exercise } = this.current();
    const answer = { ...result, exerciseId: exercise.id, mode: result.mode ?? exercise.mode, contentId: exercise.contentId, answeredAt: new Date().toISOString() };
    this.storage.update('progress', (progress) => recordReview(progress, exercise.contentId, answer));
    this.session.results.push(answer);
    this.session.currentIndex += 1;
    this.session.updatedAt = new Date().toISOString();
    this.persist();
    this.render();
  }

  previous() {
    if (this.session.currentIndex <= 0) return;
    this.session.currentIndex -= 1;
    this.persist();
    this.render();
  }

  persist() {
    this.storage.set('session', { schemaVersion: 1, active: this.session });
  }

  complete() {
    this.session.completed = true;
    this.session.completedAt = new Date().toISOString();
    const successes = this.session.results.filter((result) => result.outcome === 'success').length;
    const total = this.session.results.length;
    this.persist();
    this.updateTopbar();
    const card = el('article', { className: 'panel session-complete' }, [
      el('p', { className: 'eyebrow', text: 'Session terminée' }),
      el('h2', { text: 'Révision enregistrée' }),
      el('div', { className: 'session-complete__ring', text: `${successes}/${total}` }),
      el('p', { text: `${successes} réponse${successes > 1 ? 's' : ''} solide${successes > 1 ? 's' : ''}. Les contenus hésitants ou manqués reviendront plus tôt.` }),
      el('div', { className: 'exercise-actions' }, [
        el('button', { type: 'button', className: 'button button--quiet', text: 'Voir la progression', onclick: () => this.exit('progress') }),
        el('button', { type: 'button', className: 'button button--primary', text: 'Retour à l’accueil', onclick: () => this.exit('home') }),
      ]),
    ]);
    replaceChildren(this.stage, card);
    this.storage.set('session', { schemaVersion: 1, active: null });
  }

  exit(route = 'home') {
    if (this.session && !this.session.completed) this.persist();
    this.onExit?.(route);
  }

  flagCurrent() {
    const { content } = this.current();
    if (!content) return;
    this.storage.update('library', (library) => ({ ...library, items: library.items.map((item) => item.id === content.id ? { ...item, flagged: !item.flagged, updatedAt: new Date().toISOString() } : item) }));
    content.flagged = !content.flagged;
    document.querySelector('#flag-content').textContent = content.flagged ? 'Signalé à revérifier' : 'À revérifier';
    this.toast(content.flagged ? 'Contenu marqué à revérifier.' : 'Marqueur retiré.');
  }
}

function moveItem(row, direction) {
  if (direction < 0 && row.previousElementSibling) row.parentElement.insertBefore(row, row.previousElementSibling);
  if (direction > 0 && row.nextElementSibling) row.parentElement.insertBefore(row.nextElementSibling, row);
}

function enableListDrag(list) {
  let dragged = null;
  list.addEventListener('dragstart', (event) => {
    dragged = event.target.closest('.sortable-step');
    if (dragged) dragged.classList.add('is-dragging');
  });
  list.addEventListener('dragend', () => { dragged?.classList.remove('is-dragging'); dragged = null; });
  list.addEventListener('dragover', (event) => {
    event.preventDefault();
    if (!dragged) return;
    const target = event.target.closest('.sortable-step');
    if (!target || target === dragged) return;
    const box = target.getBoundingClientRect();
    target.parentElement.insertBefore(dragged, event.clientY < box.top + box.height / 2 ? target : target.nextElementSibling);
  });
}

function enableSwipe(node, { onLeft, onRight }) {
  let startX = null;
  node.addEventListener('pointerdown', (event) => { if (event.pointerType === 'touch') startX = event.clientX; });
  node.addEventListener('pointerup', (event) => {
    if (startX == null || event.pointerType !== 'touch') return;
    const distance = event.clientX - startX;
    startX = null;
    if (distance > 90) onRight();
    if (distance < -90) onLeft();
  });
}

function emptySession(onExit) {
  return el('div', { className: 'empty-state' }, el('div', {}, [el('strong', { text: 'Aucun exercice compatible' }), el('p', { text: 'Ajoute des contenus ou élargis les critères de la session.' }), el('button', { type: 'button', className: 'button button--primary', text: 'Retour', onclick: onExit })]));
}
