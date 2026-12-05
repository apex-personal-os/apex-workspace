import {test} from 'node:test';
import assert from 'node:assert/strict';
import {baseUnits, delayDelta, scheduleConflict} from './momentum.mjs';

test('only exact completion earns one unit', () => {
  assert.equal(baseUnits(4, 5), -200_000_000);
  assert.equal(baseUnits(0, 5), -1_000_000_000);
  assert.equal(baseUnits(5, 5), 1_000_000_000);
  assert.ok(baseUnits(99.999999999, 100) < 0);
  assert.throws(() => baseUnits(5, 0));
});

test('six hours late at eighty percent and repeated evaluation', () => {
  const options = {deadline: 0, evaluation: 21_600_000, policy: 'continuous'};
  const delta = delayDelta(options);
  assert.equal(baseUnits(4, 5) + delta, -500_000_000);
  assert.equal(delayDelta({...options, posted: delta}), 0);
  assert.equal(delayDelta({...options, completedAt: 3_600_000}), -50_000_000);
  assert.throws(() => delayDelta({...options, policy: undefined}));
});

test('overlap and transition shortfall are separate', () => {
  const first = {start: 0, end: 60};
  assert.deepEqual(scheduleConflict(first, {start: 30, end: 90}, 30), {overlap: 30, bufferShortfall: 0});
  assert.deepEqual(scheduleConflict(first, {start: 70, end: 90}, 30), {overlap: 0, bufferShortfall: 20});
  assert.deepEqual(scheduleConflict(first, {start: 60, end: 90}), {overlap: 0, bufferShortfall: 0});
});
