import React, { useState } from 'react';
import { briefing } from '../supabase/functions/_shared/briefing.mjs';
import { dayKey } from './engines.mjs';

const base = 'https://apex-personal-os.github.io/apex-workspace/';

export default function EmailSettings({ records, recipient }) {
  const [mode, setMode] = useState('planning');
  const [preview, setPreview] = useState(false);
  const now = new Date();
  const today = dayKey(now);
  const projects = new Map(records.filter((record) => record.kind === 'project').map((record) => [record.id, record.title]));
  const tasks = records.filter((record) => record.kind === 'task' && record.state === 'active' &&
    ((record.due_at && dayKey(record.due_at) <= today) || (record.starts_at && dayKey(record.starts_at) === today)))
    .map((task) => ({
      ...task, project: projects.get(task.project_id), projectId: task.project_id,
      priorityReason: task.due_at && Date.parse(task.due_at) < now.getTime() ? 'Overdue' : '',
    }));
  const events = records.filter((record) => record.kind === 'event' && record.state === 'active' &&
    record.starts_at && dayKey(record.starts_at) === today)
    .map((record) => ({ ...record, needsConfirmation: record.requires_acknowledgement }));
  const message = preview ? briefing({ base, mode, timestamp: now, tasks, events, momentum: 'View your execution history in APEX' }) : null;

  return <section className="card">
    <h2>Email briefings</h2>
    <p>Planning at 4:00 AM and execution at 8:00 AM, India Standard Time.</p>
    <p>Recipient: {recipient}</p>
    <div className="toolbar">
      <label>Briefing<select value={mode} onChange={(event) => setMode(event.target.value)}>
        <option value="planning">Planning</option><option value="execution">Execution</option>
      </select></label>
      <button onClick={() => setPreview(!preview)} aria-expanded={preview}>{preview ? 'Hide preview' : 'Preview briefing'}</button>
    </div>
    {message && <iframe className="email-preview" title={message.subject} sandbox="" srcDoc={message.htmlBody} />}
  </section>;
}
