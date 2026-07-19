import { SCHEMA_VERSION, STORAGE_KEYS } from './constants.js';

const DEFAULTS = Object.freeze({
  library: () => ({ schemaVersion: SCHEMA_VERSION, items: [] }),
  progress: () => ({ schemaVersion: SCHEMA_VERSION, records: {}, history: [] }),
  preferences: () => ({ schemaVersion: SCHEMA_VERSION, theme: 'system' }),
  session: () => ({ schemaVersion: SCHEMA_VERSION, active: null }),
});

export class StorageService extends EventTarget {
  constructor(storage = globalThis.localStorage) {
    super();
    this.storage = storage;
    this.corrupt = new Map();
    this.state = {};
    Object.keys(DEFAULTS).forEach((section) => { this.state[section] = this.#read(section); });
  }

  #read(section) {
    const fallback = DEFAULTS[section]();
    const key = STORAGE_KEYS[section];
    let raw;
    try {
      raw = this.storage.getItem(key);
      if (raw == null) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
        throw new Error('Version ou structure de stockage non prise en charge.');
      }
      return { ...fallback, ...parsed };
    } catch (error) {
      this.corrupt.set(section, { section, key, raw: raw ?? '', message: error.message });
      return fallback;
    }
  }

  get(section) {
    if (!DEFAULTS[section]) throw new Error(`Section de stockage inconnue : ${section}`);
    return structuredClone(this.state[section]);
  }

  set(section, value) {
    if (!DEFAULTS[section]) throw new Error(`Section de stockage inconnue : ${section}`);
    const next = { ...value, schemaVersion: SCHEMA_VERSION };
    try {
      this.storage.setItem(STORAGE_KEYS[section], JSON.stringify(next));
      this.state[section] = structuredClone(next);
      this.corrupt.delete(section);
      this.dispatchEvent(new CustomEvent('change', { detail: { section, value: this.get(section) } }));
      return true;
    } catch (error) {
      this.dispatchEvent(new CustomEvent('storageerror', { detail: { section, error } }));
      return false;
    }
  }

  update(section, updater) {
    const current = this.get(section);
    const next = updater(current) ?? current;
    return this.set(section, next);
  }

  reset(section) {
    if (!DEFAULTS[section]) return false;
    try {
      this.storage.removeItem(STORAGE_KEYS[section]);
      this.state[section] = DEFAULTS[section]();
      this.corrupt.delete(section);
      this.dispatchEvent(new CustomEvent('change', { detail: { section, value: this.get(section) } }));
      return true;
    } catch (error) {
      this.dispatchEvent(new CustomEvent('storageerror', { detail: { section, error } }));
      return false;
    }
  }

  resetAll() {
    return Object.keys(DEFAULTS).every((section) => this.reset(section));
  }

  getCorruptionReport() {
    return [...this.corrupt.values()].map((entry) => ({ ...entry }));
  }

  exportRawCorruption() {
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      exportType: 'raw-corrupt-storage',
      entries: this.getCorruptionReport(),
    };
  }
}
