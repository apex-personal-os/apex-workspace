import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apexLink, briefing } from '../supabase/functions/_shared/briefing.mjs';
const base = 'https://apex-personal-os.github.io/apex-workspace/';
const id = '1bb166c6-82b3-44d7-822b-df6230e66e72';

test('briefing escapes task titles and retains an authenticated-editor deep link', () => {
  const message = briefing({ base, mode: 'planning', timestamp: '2026-12-05T22:30:00Z', events: [], momentum: '0 units',
    tasks: [{ id, title: '<img onerror=alert(1)>', progress: 80 }] });
  assert.match(message.htmlBody, /&lt;img/);
  assert.doesNotMatch(message.htmlBody, /<img/);
  assert.ok(message.htmlBody.includes(base + '#/tasks/' + id));
  assert.ok(message.body.includes('80% complete'));
});

test('deep link generator restricts origins, routes and identifiers', () => {
  assert.throws(() => apexLink('https://example.org/', 'task', id));
  assert.throws(() => apexLink(base, 'constructor'));
  assert.throws(() => apexLink(base, 'task', '../settings'));
});

test('HTML renders task progress and a canonical Project link', () => {
  const projectId = '2bb166c6-82b3-44d7-822b-df6230e66e72';
  const message = briefing({base,mode:'execution',timestamp:'2026-12-06T03:00:00Z',momentum:'1 unit',events:[],
    tasks:[{id,title:'Prepare notes',progress:45,projectId,project:'Semester'}]});
  assert.ok(message.htmlBody.includes('width="45%"'));
  assert.ok(message.htmlBody.includes(base + '#/projects/' + projectId));
  assert.ok(message.htmlBody.includes(base + '#/momentum'));
});
