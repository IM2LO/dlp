import { MASTERY } from './constants.js';
import { nowIso } from './utils.js';

const INTERVALS = {
  fail: 4 * 60 * 60 * 1000,
  partial: 24 * 60 * 60 * 1000,
  success: [2, 4, 7, 14, 30, 60].map((days) => days * 24 * 60 * 60 * 1000),
};

export function emptyRecord(contentId) {
  return {
    contentId,
    presentations: 0,
    successes: 0,
    failures: 0,
    lastReviewedAt: '',
    recentResult: '',
    confidence: '',
    lastErrorType: '',
    nextReviewAt: '',
    mastery: 'new',
    highConfidenceError: false,
  };
}

export function recordReview(progressState, contentId, result) {
  const records = { ...progressState.records };
  const previous = { ...emptyRecord(contentId), ...(records[contentId] ?? {}) };
  const now = new Date();
  const success = result.outcome === 'success';
  const partial = result.outcome === 'partial';
  const presentations = previous.presentations + 1;
  const successes = previous.successes + (success ? 1 : 0);
  const failures = previous.failures + (!success ? 1 : 0);
  let interval = INTERVALS.fail;
  if (partial) interval = INTERVALS.partial;
  if (success) interval = INTERVALS.success[Math.min(successes - 1, INTERVALS.success.length - 1)];

  const mastery = calculateMastery({ presentations, successes, failures, outcome: result.outcome });
  records[contentId] = {
    ...previous,
    presentations,
    successes,
    failures,
    lastReviewedAt: now.toISOString(),
    recentResult: result.outcome,
    confidence: result.confidence ?? '',
    lastErrorType: result.errorType ?? '',
    nextReviewAt: new Date(now.getTime() + interval).toISOString(),
    mastery,
    highConfidenceError: !success && result.confidence === 'high',
  };

  const history = [{
    id: `${contentId}_${Date.now()}`,
    contentId,
    reviewedAt: nowIso(),
    outcome: result.outcome,
    confidence: result.confidence ?? '',
    errorType: result.errorType ?? '',
    mode: result.mode ?? '',
  }, ...(progressState.history ?? [])].slice(0, 500);

  return { ...progressState, records, history };
}

export function calculateMastery(record) {
  if (!record.presentations) return 'new';
  if (record.outcome === 'fail' || record.failures > record.successes) return 'fragile';
  if (record.successes >= 4 && record.successes / record.presentations >= .8) return 'solid';
  return 'learning';
}

export function getRecord(progressState, contentId) {
  return { ...emptyRecord(contentId), ...(progressState.records?.[contentId] ?? {}) };
}

export function isDue(record, now = Date.now()) {
  return !record.presentations || !record.nextReviewAt || new Date(record.nextReviewAt).getTime() <= now;
}

export function getDueContents(contents, progressState) {
  return contents.filter((content) => content.enabled && isDue(getRecord(progressState, content.id)))
    .sort((left, right) => {
      const a = getRecord(progressState, left.id);
      const b = getRecord(progressState, right.id);
      if (a.mastery === 'fragile' && b.mastery !== 'fragile') return -1;
      if (b.mastery === 'fragile' && a.mastery !== 'fragile') return 1;
      return (a.nextReviewAt || '').localeCompare(b.nextReviewAt || '');
    });
}

export function masteryLabel(record) {
  return MASTERY[record.mastery] ?? MASTERY.new;
}
