import { scheduleConflict } from '../momentum.mjs';

export const DAY = 86_400_000;
const IST = 19_800_000;

export function dayKey(value) {
  return new Date(new Date(value).getTime() + IST).toISOString().slice(0, 10);
}

export function dateBounds(day, view) {
  const start = new Date(day + 'T00:00:00+05:30');
  const end = new Date(start);
  if (view === 'Month') {
    const [year, month] = day.split('-').map(Number);
    return [
      Date.UTC(year, month - 1, 1) - IST,
      Date.UTC(year, month, 1) - IST,
    ];
  }
  end.setTime(start.getTime() + (view === 'Week' ? 7 : 1) * DAY);
  return [start.getTime(), end.getTime()];
}

export function calendarRows(records, day, view) {
  const [start, end] = dateBounds(day, view);
  return records.flatMap((record) => {
    if (record.state === 'cancelled') return [];
    return [['starts_at', 'Scheduled'], ['due_at', 'Deadline']].flatMap(([field, label]) => {
      if (!record[field]) return [];
      const at = Date.parse(record[field]);
      const until = field === 'starts_at' && record.ends_at ? Date.parse(record.ends_at) : at + 1;
      if (!['Agenda', 'Timeline'].includes(view) && (at >= end || until <= start)) return [];
      return [{ record, at, label, key: record.id + field }];
    });
  }).sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
}

export function findConflicts(records, bufferMinutes = 0) {
  const blocks = records.filter((record) => record.starts_at && record.ends_at && record.state === 'active')
    .map((record) => ({ record, start: Date.parse(record.starts_at), end: Date.parse(record.ends_at) }))
    .sort((a, b) => a.start - b.start || a.record.id.localeCompare(b.record.id));
  const buffer = bufferMinutes * 60_000;
  const conflicts = [];
  for (let i = 0; i < blocks.length; i++) {
    const first = blocks[i];
    for (let j = i + 1; j < blocks.length; j++) {
      const second = blocks[j];
      if (second.start >= first.end + buffer) break;
      const { overlap, bufferShortfall } = scheduleConflict(first, second, buffer);
      conflicts.push({ first: first.record, second: second.record, overlap, bufferShortfall });
    }
  }
  const byId = new Map(blocks.map((block) => [block.record.id, block]));
  for (const dependent of blocks) {
    for (const prerequisiteId of new Set(dependent.record.depends_on || [])) {
      const prerequisite = byId.get(prerequisiteId);
      if (!prerequisite || prerequisite.end <= dependent.start) continue;
      conflicts.push({ first: prerequisite.record, second: dependent.record, dependencyDelay: prerequisite.end - dependent.start });
    }
  }
  return conflicts;
}

export function momentumSeries(entries, start = -Infinity) {
  let balance = 0;
  let opening = 0;
  let positive = 0;
  let negative = 0;
  const points = [];
  const ordered = [...entries].sort((a, b) =>
    a.occurred_at.localeCompare(b.occurred_at) || Number(a.id) - Number(b.id));
  for (const event of ordered) {
    const value = Math.round(Number(event.value) * 1e9);
    balance += value;
    if (Date.parse(event.occurred_at) < start) {
      opening = balance;
      continue;
    }
    if (value >= 0) positive += value;
    else negative += value;
    points.push({ ...event, balance: balance / 1e9 });
  }
  return { opening: opening / 1e9, balance: balance / 1e9, positive: positive / 1e9, negative: negative / 1e9, points };
}

export function rankAttention(records, now = Date.now(), preferences = {}) {
  const { examSpace, examUntil, preferredSpace } = preferences;
  const examActive = examSpace && examUntil && Date.parse(examUntil) > now;
  return records.filter((record) => record.state === 'active' && (record.due_at || record.starts_at))
    .map((record) => {
      const at = Date.parse(record.due_at || record.starts_at);
      const overdue = record.due_at && at < now;
      const exam = examActive && record.space_id === examSpace;
      const preferred = preferredSpace && record.space_id === preferredSpace;
      const priority = overdue ? 3 : exam ? 2 : preferred ? 1 : 0;
      const reason = overdue ? 'Overdue' : exam ? 'Exam priority' : preferred ? 'Preferred space' : at < now ? 'Started' : 'Starts or due soon';
      return { record, at, priority, reason };
    })
    .sort((a, b) => b.priority - a.priority || a.at - b.at || a.record.id.localeCompare(b.record.id));
}

export function acknowledgementQueue(records, responses, now = Date.now()) {
  const byCommitment = new Map(responses.map((row) => [row.record_id + '/' + Date.parse(row.commitment_at), row]));
  return records.flatMap((record) => {
    if (!record.requires_acknowledgement || record.state !== 'active') return [];
    const commitment = record.due_at || record.starts_at;
    const at = Date.parse(commitment);
    if (!Number.isFinite(at) || now < at - 3600000) return [];
    const response = byCommitment.get(record.id + '/' + at);
    const state = ['confirmed', 'declined'].includes(response?.state) ? response.state
      : now >= at ? 'expired'
      : response?.state === 'snoozed' && Date.parse(response.snoozed_until) > now ? 'snoozed' : 'pending';
    return [{ record, commitment, state, canRespond: now < at }];
  }).sort((a, b) => Date.parse(a.commitment) - Date.parse(b.commitment) || a.record.id.localeCompare(b.record.id));
}
