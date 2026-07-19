import assert from 'node:assert/strict';
import { SCHEMA_VERSION } from '../js/constants.js';
import { mergeImportedContents, sanitizeImportedProgress } from '../js/import-utils.js';
import { normalizeContent, validateContent, validateImportPayload } from '../js/models.js';
import { recordReview } from '../js/progress.js';
import { buildSession } from '../js/review-engine.js';
import { StorageService } from '../js/storage.js';

const timestamp = '2026-07-19T12:00:00.000Z';
const base = {
  attractionIds: ['star-tours'], category: 'Exemple fictif', tags: ['fictif'], enabled: true,
  createdAt: timestamp, updatedAt: timestamp,
};

const contents = [
  normalizeContent({ ...base, id: 'info_1', type: 'information', title: 'Question fictive 1', question: 'Question fictive 1', answer: 'Réponse A' }),
  normalizeContent({ ...base, id: 'info_2', type: 'information', title: 'Question fictive 2', question: 'Question fictive 2', answer: 'Réponse B' }),
  normalizeContent({ ...base, id: 'info_3', type: 'information', title: 'Question fictive 3', question: 'Question fictive 3', answer: 'Réponse C' }),
  normalizeContent({ ...base, id: 'proc_1', type: 'procedure', title: 'Procédure fictive', steps: [{ text: 'Étape A' }, { text: 'Étape B' }] }),
  normalizeContent({ ...base, id: 'class_1', type: 'classification', title: 'Classement fictif', groups: ['A', 'B'], items: [{ text: 'Élément', group: 'A' }] }),
  normalizeContent({ ...base, id: 'sit_1', type: 'situation', title: 'Situation fictive', context: 'Contexte fictif', expectedAction: 'Action fictive' }),
];

contents.forEach((content) => assert.deepEqual(validateContent(content), []));

const exported = { schemaVersion: SCHEMA_VERSION, exportedAt: timestamp, exportType: 'complete', contents };
const validImport = validateImportPayload(JSON.parse(JSON.stringify(exported)));
assert.equal(validImport.valid, true);
assert.equal(validImport.items.length, contents.length);

const invalidImport = validateImportPayload({ schemaVersion: SCHEMA_VERSION, contents: 'incorrect' });
assert.equal(invalidImport.valid, false);
assert.match(invalidImport.errors.join(' '), /contents/);

const replacement = { ...contents[0], answer: 'Réponse mise à jour' };
const kept = mergeImportedContents(contents, [replacement], 'keep');
assert.equal(kept.items.find((item) => item.id === replacement.id).answer, 'Réponse A');
assert.equal(kept.summary.skipped, 1);

const replaced = mergeImportedContents(contents, [replacement], 'replace');
assert.equal(replaced.items.find((item) => item.id === replacement.id).answer, 'Réponse mise à jour');
assert.equal(replaced.summary.replaced, 1);

const duplicated = mergeImportedContents(contents, [replacement], 'duplicate');
assert.equal(duplicated.items.length, contents.length + 1);
assert.equal(new Set(duplicated.items.map((item) => item.id)).size, duplicated.items.length);

const cleanProgress = sanitizeImportedProgress({ records: { info_1: { presentations: 2 }, missing: { presentations: 8 } }, history: [{ contentId: 'info_1' }, { contentId: 'missing' }] }, contents);
assert.deepEqual(Object.keys(cleanProgress.records), ['info_1']);
assert.equal(cleanProgress.history.length, 1);

const initialProgress = { schemaVersion: 1, records: {}, history: [] };
const reviewed = recordReview(initialProgress, 'info_1', { outcome: 'fail', confidence: 'high', mode: 'quiz' });
assert.equal(reviewed.records.info_1.mastery, 'fragile');
assert.equal(reviewed.records.info_1.highConfidenceError, true);
assert.ok(Date.parse(reviewed.records.info_1.nextReviewAt) > Date.now());

const session = buildSession(contents, initialProgress, { count: 10, modes: ['flashcard', 'quiz', 'procedure', 'classification', 'reflex'] });
assert.equal(session.exercises.length, contents.length);
assert.ok(session.exercises.some((exercise) => exercise.mode === 'quiz'));
assert.ok(session.exercises.some((exercise) => exercise.mode === 'procedure'));

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

const memory = new MemoryStorage();
const storage = new StorageService(memory);
assert.equal(storage.get('library').items.length, 0);
assert.equal(storage.set('library', { schemaVersion: 1, items: contents }), true);
assert.equal(new StorageService(memory).get('library').items.length, contents.length);

memory.setItem('balise:library:v1', '{JSON cassé');
const recovered = new StorageService(memory);
assert.equal(recovered.get('library').items.length, 0);
assert.equal(recovered.getCorruptionReport().length, 1);
assert.equal(memory.getItem('balise:library:v1'), '{JSON cassé');

console.log('Core tests: OK');
