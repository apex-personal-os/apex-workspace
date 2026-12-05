const UNIT = 1_000_000_000;

export function baseUnits(completed, total) {
  if (![completed, total].every(Number.isFinite) || total <= 0 || completed < 0 || completed > total) {
    throw new RangeError('Completion must be between zero and the required quantity');
  }
  if (completed === total) return UNIT;
  return Math.min(-1, Math.round((completed / total - 1) * UNIT));
}

export function delayDelta({deadline, evaluation, completedAt = Infinity, posted = 0, policy}) {
  if (!Number.isFinite(deadline)) return 0;
  const elapsed = Math.max(0, Math.min(evaluation, completedAt) - deadline) / 3_600_000;
  const hours = policy === 'whole-hours' ? Math.floor(elapsed) : elapsed;
  if (!['whole-hours', 'continuous'].includes(policy)) throw new Error('Delay policy requires approval');
  return Math.min(0, -Math.round(hours * 50_000_000) - posted) || 0;
}

export function scheduleConflict(first, second, buffer = 0) {
  if (![first.start, first.end, second.start, second.end, buffer].every(Number.isFinite) ||
      first.start >= first.end || second.start >= second.end || buffer < 0) {
    throw new RangeError('Intervals must have a positive duration and buffer must be nonnegative');
  }
  const overlap = Math.max(0, Math.min(first.end, second.end) - Math.max(first.start, second.start));
  const gap = Math.max(first.start, second.start) - Math.min(first.end, second.end);
  return { overlap, bufferShortfall: overlap ? 0 : Math.max(0, buffer - gap) };
}
