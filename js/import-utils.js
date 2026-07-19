import { normalizeContent } from './models.js';

export function mergeImportedContents(current, imported, conflictPolicy = 'keep') {
  const map = new Map(current.map((item) => [item.id, item]));
  const summary = { added: 0, replaced: 0, skipped: 0 };
  imported.forEach((item) => {
    if (!map.has(item.id)) {
      map.set(item.id, item);
      summary.added += 1;
      return;
    }
    if (conflictPolicy === 'replace') {
      map.set(item.id, item);
      summary.replaced += 1;
      return;
    }
    if (conflictPolicy === 'duplicate') {
      const now = new Date().toISOString();
      const duplicate = normalizeContent({ ...item, id: undefined, createdAt: now, updatedAt: now, title: `${item.title} — copie importée` }, { preserveId: false });
      map.set(duplicate.id, duplicate);
      summary.added += 1;
      return;
    }
    summary.skipped += 1;
  });
  return { items: [...map.values()], summary };
}

export function sanitizeImportedProgress(raw, items) {
  const ids = new Set(items.map((item) => item.id));
  const records = {};
  if (raw?.records && typeof raw.records === 'object' && !Array.isArray(raw.records)) {
    Object.entries(raw.records).forEach(([id, record]) => {
      if (ids.has(id) && record && typeof record === 'object') records[id] = { ...record, contentId: id };
    });
  }
  const history = Array.isArray(raw?.history) ? raw.history.filter((entry) => entry && ids.has(entry.contentId)).slice(0, 500) : [];
  return { schemaVersion: 1, records, history };
}
