export function createId(prefix = 'cnt') {
  const uuid = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${uuid}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

export function cleanText(value, maxLength = 12000) {
  return String(value ?? '').replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim().slice(0, maxLength);
}

export function cleanLines(value, maxItems = 200, maxLength = 5000) {
  return unique(cleanText(value, maxLength * 2).split('\n').map((line) => cleanText(line, maxLength))).slice(0, maxItems);
}

export function normalizeSearch(value) {
  return cleanText(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
}

export function shuffled(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function formatDate(value, options = { dateStyle: 'medium' }) {
  if (!value) return 'Jamais';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date inconnue' : new Intl.DateTimeFormat('fr-FR', options).format(date);
}

export function formatRelative(value) {
  if (!value) return 'jamais';
  const difference = new Date(value).getTime() - Date.now();
  const abs = Math.abs(difference);
  const formatter = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
  if (abs < 60 * 60 * 1000) return formatter.format(Math.round(difference / (60 * 1000)), 'minute');
  if (abs < 24 * 60 * 60 * 1000) return formatter.format(Math.round(difference / (60 * 60 * 1000)), 'hour');
  return formatter.format(Math.round(difference / (24 * 60 * 60 * 1000)), 'day');
}

export function debounce(callback, delay = 180) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => callback(...args), delay);
  };
}

export function el(tagName, options = {}, children = []) {
  const node = document.createElement(tagName);
  Object.entries(options).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === 'className') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.entries(value).forEach(([dataKey, dataValue]) => { node.dataset[dataKey] = dataValue; });
    else if (key === 'style') Object.entries(value).forEach(([styleKey, styleValue]) => { node.style.setProperty(styleKey, styleValue); });
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, String(value));
  });
  const values = Array.isArray(children) ? children : [children];
  values.flat().forEach((child) => {
    if (child == null) return;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  });
  return node;
}

export function replaceChildren(target, children) {
  target.replaceChildren(...(Array.isArray(children) ? children : [children]).filter(Boolean));
}

export function downloadJson(payload, fileName) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function attractionFor(id, attractions) {
  return attractions.find((attraction) => attraction.id === id);
}

export function contentSearchText(content) {
  const specifics = [
    content.question, content.answer, content.explanation, content.context,
    content.expectedAction, content.firstAction, content.description,
    ...(content.steps ?? []).flatMap((step) => [step.text, step.explanation, step.hint]),
    ...(content.items ?? []).flatMap((item) => [item.text, item.group, item.explanation]),
  ];
  return normalizeSearch([content.title, content.category, ...(content.tags ?? []), ...specifics].join(' '));
}

export function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function sameSet(left, right) {
  return left.length === right.length && left.every((value) => right.includes(value));
}
