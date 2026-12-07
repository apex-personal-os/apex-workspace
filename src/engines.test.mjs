import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarRows, dayKey, findConflicts, momentumSeries } from './engines.mjs';

test('calendar uses IST midnight and keeps deadline markers separate from events', () => {
  const record = { id: 'a', starts_at: '2026-12-06T17:30:00Z', ends_at: '2026-12-06T19:30:00Z', due_at: '2026-12-06T18:30:00Z' };
  assert.equal(dayKey(record.due_at), '2026-12-07');
  assert.deepEqual(calendarRows([record], '2026-12-07', 'Day').map((item) => item.label), ['Scheduled', 'Deadline']);
});

test('conflicts report overlapping blocks and adjacent transition buffers independently', () => {
  const row = (id, start, end) => ({ id, state: 'active', starts_at: '2026-12-07T' + start + ':00Z', ends_at: '2026-12-07T' + end + ':00Z' });
  const result = findConflicts([row('a', '11:00', '12:00'), row('b', '11:30', '12:30'), row('c', '12:30', '13:00')], 10);
  assert.deepEqual(result.map(({overlap,bufferShortfall}) => [overlap,bufferShortfall]), [[1800000,0],[0,600000]]);
});

test('momentum preserves the opening balance and supports crossing zero', () => {
  const entries = [
    { id: 1, occurred_at: '2026-12-01T00:00:00Z', value: -0.2 },
    { id: 2, occurred_at: '2026-12-02T00:00:00Z', value: -0.3 },
    { id: 3, occurred_at: '2026-12-03T00:00:00Z', value: 1 },
  ];
  const result = momentumSeries(entries, Date.parse(entries[1].occurred_at));
  assert.equal(result.opening, -0.2);
  assert.deepEqual(result.points.map((point) => point.balance), [-0.5, 0.5]);
  assert.equal(result.negative, -0.3);
});

test('acknowledgement is due one hour before, snoozes, and rescheduling discards an old response', async () => {
  const { acknowledgementQueue } = await import('./engines.mjs');
  const record = { id: 'a', state: 'active', requires_acknowledgement: true, due_at: '2026-12-07T11:00:00Z' };
  assert.equal(acknowledgementQueue([record], [], Date.parse('2026-12-07T09:59:59Z')).length, 0);
  const response = {record_id:'a', commitment_at:record.due_at,state:'snoozed',snoozed_until:'2026-12-07T10:10:00Z'};
  assert.equal(acknowledgementQueue([record], [response], Date.parse('2026-12-07T10:01:00Z'))[0].state, 'snoozed');
  assert.equal(acknowledgementQueue([record], [response], Date.parse('2026-12-07T10:10:00Z'))[0].state, 'pending');
  const moved = {...record,due_at:'2026-12-07T11:05:00Z'};
  assert.equal(acknowledgementQueue([moved], [response], Date.parse('2026-12-07T10:06:00Z'))[0].state, 'pending');
  assert.equal(acknowledgementQueue([record], [], Date.parse(record.due_at))[0].state, 'expired');
});

test('a dated exam override outranks ordinary preferred work, while overdue work still appears first', async () => {
  const { rankAttention } = await import('./engines.mjs');
  const now = Date.parse('2026-12-07T10:00:00Z');
  const rows = [
    {id:'a',state:'active',space_id:'startup',due_at:'2026-12-07T12:00:00Z'},
    {id:'b',state:'active',space_id:'academics',due_at:'2026-12-07T13:00:00Z'},
    {id:'c',state:'active',space_id:'startup',due_at:'2026-12-07T09:00:00Z'},
  ];
  const prefs = {preferredSpace:'startup',examSpace:'academics',examUntil:'2026-12-07T14:00:00Z'};
  assert.deepEqual(rankAttention(rows,now,prefs).map(({record})=>record.id), ['c','b','a']);
  assert.deepEqual(rankAttention(rows,now,{...prefs,examUntil:'2026-12-07T09:00:00Z'}).map(({record})=>record.id), ['c','a','b']);
});

test('a prerequisite conflict survives even when scheduled blocks do not overlap', () => {
  const rows = [
    {id:'a',state:'active',starts_at:'2026-12-07T13:00:00Z',ends_at:'2026-12-07T14:00:00Z'},
    {id:'b',state:'active',depends_on:['a'],starts_at:'2026-12-07T11:00:00Z',ends_at:'2026-12-07T12:00:00Z'},
  ];
  assert.equal(findConflicts(rows)[0].dependencyDelay, 3 * 3600000);
});
