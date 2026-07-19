import { ATTRACTIONS, CONTENT_TYPES, SCHEMA_VERSION } from './constants.js';
import { cleanLines, cleanText, createId, nowIso, unique } from './utils.js';

const ALLOWED_ATTRACTIONS = new Set(ATTRACTIONS.map(({ id }) => id));
const ALLOWED_TYPES = new Set(Object.keys(CONTENT_TYPES));

export function normalizeContent(input, { preserveId = true } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Le contenu doit être un objet.');
  const now = nowIso();
  const type = cleanText(input.type, 30);
  const base = {
    id: preserveId && cleanText(input.id, 120) ? cleanText(input.id, 120) : createId(),
    type,
    title: cleanText(input.title, 300),
    attractionIds: unique(Array.isArray(input.attractionIds) ? input.attractionIds.map((id) => cleanText(id, 80)).filter((id) => ALLOWED_ATTRACTIONS.has(id)) : []),
    category: cleanText(input.category, 100),
    tags: unique(Array.isArray(input.tags) ? input.tags.map((tag) => cleanText(tag, 60)) : cleanLines(input.tags, 30, 60)),
    enabled: input.enabled !== false,
    flagged: input.flagged === true,
    createdAt: validDate(input.createdAt) ? input.createdAt : now,
    updatedAt: validDate(input.updatedAt) ? input.updatedAt : now,
    source: cleanText(input.source, 500),
    verifiedAt: validDate(input.verifiedAt) ? input.verifiedAt : '',
    importance: ['normal', 'important', 'critical'].includes(input.importance) ? input.importance : 'normal',
    difficulty: ['easy', 'standard', 'hard'].includes(input.difficulty) ? input.difficulty : 'standard',
    note: cleanText(input.note, 5000),
  };

  if (type === 'information') {
    Object.assign(base, {
      question: cleanText(input.question, 3000),
      answer: cleanText(input.answer, 5000),
      explanation: cleanText(input.explanation, 5000),
      alternatives: Array.isArray(input.alternatives) ? input.alternatives.map((value) => cleanText(value, 1000)).filter(Boolean).slice(0, 50) : cleanLines(input.alternatives, 50, 1000),
    });
  } else if (type === 'procedure') {
    Object.assign(base, {
      steps: normalizeSteps(input.steps),
      decoys: Array.isArray(input.decoys) ? input.decoys.map((value) => cleanText(value, 1000)).filter(Boolean).slice(0, 50) : cleanLines(input.decoys, 50, 1000),
      variants: Array.isArray(input.variants) ? input.variants.slice(0, 50) : [],
      conditions: Array.isArray(input.conditions) ? input.conditions.slice(0, 50) : [],
      flowVersion: Number.isInteger(input.flowVersion) ? input.flowVersion : 1,
    });
  } else if (type === 'classification') {
    Object.assign(base, {
      groups: unique((Array.isArray(input.groups) ? input.groups : cleanLines(input.groups)).map((value) => cleanText(value, 100))).slice(0, 20),
      items: normalizeClassificationItems(input.items),
      shuffle: input.shuffle !== false,
    });
  } else if (type === 'situation') {
    Object.assign(base, {
      context: cleanText(input.context, 8000),
      expectedAction: cleanText(input.expectedAction, 5000),
      firstAction: cleanText(input.firstAction, 3000),
      importantInformation: cleanLines(input.importantInformation, 100, 1000),
      distractorInformation: cleanLines(input.distractorInformation, 100, 1000),
      errorsToAvoid: Array.isArray(input.errorsToAvoid) ? input.errorsToAvoid.map((value) => cleanText(value, 1000)).filter(Boolean).slice(0, 100) : cleanLines(input.errorsToAvoid, 100, 1000),
      explanation: cleanText(input.explanation, 5000),
      phases: Array.isArray(input.phases) ? input.phases.slice(0, 30) : [],
    });
  } else if (type === 'visual') {
    Object.assign(base, {
      description: cleanText(input.description, 5000),
      asset: null,
      zones: Array.isArray(input.zones) ? input.zones.slice(0, 200) : [],
    });
  }
  return base;
}

function normalizeSteps(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 200).map((step, index) => {
    const value = typeof step === 'string' ? { text: step } : step;
    return {
      id: cleanText(value?.id, 120) || createId('step'),
      text: cleanText(value?.text, 2000),
      explanation: cleanText(value?.explanation, 3000),
      importance: ['normal', 'important', 'critical'].includes(value?.importance) ? value.importance : 'normal',
      critical: value?.critical === true,
      hint: cleanText(value?.hint, 1000),
      order: index,
    };
  }).filter((step) => step.text);
}

function normalizeClassificationItems(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 300).map((item) => ({
    id: cleanText(item?.id, 120) || createId('item'),
    text: cleanText(item?.text, 2000),
    group: cleanText(item?.group, 100),
    explanation: cleanText(item?.explanation, 3000),
  })).filter((item) => item.text && item.group);
}

function validDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

export function validateContent(content) {
  const errors = [];
  if (!ALLOWED_TYPES.has(content.type)) errors.push('Le type de contenu est inconnu.');
  if (!content.title) errors.push('Le titre ou la question est nécessaire.');
  if (!content.attractionIds?.length) errors.push('Sélectionne au moins une attraction ou la portée Discoveryland.');
  if (!content.category) errors.push('La catégorie est nécessaire.');
  if (content.type === 'information' && (!content.question || !content.answer)) errors.push('La question et la réponse sont nécessaires.');
  if (content.type === 'procedure' && content.steps?.length < 2) errors.push('Une procédure doit contenir au moins deux étapes.');
  if (content.type === 'classification') {
    if (content.groups?.length < 2) errors.push('Un classement doit contenir au moins deux catégories.');
    if (!content.items?.length) errors.push('Ajoute au moins un élément à classer.');
    const unknown = content.items?.filter((item) => !content.groups.includes(item.group));
    if (unknown?.length) errors.push(`Catégorie inconnue pour : ${unknown.map((item) => item.text).slice(0, 3).join(', ')}.`);
  }
  if (content.type === 'situation' && (!content.context || !content.expectedAction)) errors.push('Le contexte et la réponse attendue sont nécessaires.');
  if (content.type === 'visual' && !content.description) errors.push('La description textuelle est nécessaire.');
  return errors;
}

export function validateImportPayload(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { valid: false, errors: ['Le fichier JSON doit contenir un objet.'], items: [] };
  if (payload.schemaVersion !== SCHEMA_VERSION) errors.push(`Version de schéma non prise en charge (${String(payload.schemaVersion ?? 'absente')}).`);
  if (!Array.isArray(payload.contents)) errors.push('La liste « contents » est absente.');
  const seen = new Set();
  const items = [];
  if (Array.isArray(payload.contents)) {
    payload.contents.slice(0, 10000).forEach((raw, index) => {
      try {
        const normalized = normalizeContent(raw);
        const itemErrors = validateContent(normalized);
        if (itemErrors.length) errors.push(`Contenu ${index + 1} : ${itemErrors.join(' ')}`);
        if (seen.has(normalized.id)) errors.push(`Identifiant en double dans le fichier : ${normalized.id}.`);
        seen.add(normalized.id);
        items.push(normalized);
      } catch (error) {
        errors.push(`Contenu ${index + 1} illisible : ${error.message}`);
      }
    });
  }
  return { valid: errors.length === 0, errors, items };
}
