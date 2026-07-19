import { getRecord, isDue } from './progress.js';
import { shuffled, unique } from './utils.js';

export function buildSession(contents, progressState, options = {}) {
  const enabled = contents.filter((content) => content.enabled !== false);
  const attractionIds = options.attractionIds ?? [];
  const types = options.types ?? [];
  const modes = options.modes ?? [];
  let candidates = enabled.filter((content) => {
    if (attractionIds.length && !content.attractionIds.some((id) => attractionIds.includes(id))) return false;
    if (types.length && !types.includes(content.type)) return false;
    if (options.category && content.category !== options.category) return false;
    if (options.fragileOnly && !isDue(getRecord(progressState, content.id))) return false;
    return compatibleModes(content, enabled, modes).length > 0;
  });

  if (options.express) {
    candidates = [...candidates].sort((left, right) => priority(getRecord(progressState, right.id)) - priority(getRecord(progressState, left.id)));
  } else {
    candidates = shuffled(candidates);
  }

  const requestedCount = Math.max(1, Number(options.count) || 10);
  const selected = candidates.slice(0, requestedCount);
  const exercises = [];
  selected.forEach((content, index) => {
    const available = compatibleModes(content, enabled, modes);
    if (!available.length) return;
    const mode = available[index % available.length];
    exercises.push({ id: `${content.id}_${mode}_${index}`, contentId: content.id, mode });
  });

  return {
    id: `session_${Date.now()}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    options,
    exercises,
    currentIndex: 0,
    results: [],
    completed: false,
  };
}

export function compatibleModes(content, allContents, selectedModes = []) {
  const allow = (mode) => !selectedModes.length || selectedModes.includes(mode);
  if (content.type === 'information') {
    const modes = [];
    if (allow('flashcard')) modes.push('flashcard');
    if (allow('quiz') && getQuizChoices(content, allContents).length >= 3) modes.push('quiz');
    return modes.length ? modes : (allow('quiz') ? ['flashcard'] : []);
  }
  if (content.type === 'procedure' && content.steps?.length >= 2 && allow('procedure')) return ['procedure'];
  if (content.type === 'classification' && content.groups?.length >= 2 && content.items?.length && allow('classification')) return ['classification'];
  if (content.type === 'situation' && content.context && content.expectedAction && allow('reflex')) return ['reflex'];
  return [];
}

export function getQuizChoices(content, allContents) {
  const otherInformation = allContents.filter((candidate) => candidate.type === 'information' && candidate.id !== content.id && candidate.enabled !== false && candidate.answer);
  const scored = otherInformation.map((candidate) => ({
    answer: candidate.answer,
    score: Number(candidate.category === content.category) * 2 + Number(candidate.attractionIds.some((id) => content.attractionIds.includes(id))),
  })).sort((a, b) => b.score - a.score);
  return shuffled(unique([content.answer, ...scored.map(({ answer }) => answer).slice(0, 3)])).slice(0, 4);
}

function priority(record) {
  if (!record.presentations) return 4;
  if (record.mastery === 'fragile') return 5;
  if (isDue(record)) return 3;
  if (record.mastery === 'learning') return 2;
  return 1;
}
