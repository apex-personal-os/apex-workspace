import React, { useState } from 'react';
import Momentum from './Momentum';
import { calendarRows, dayKey } from './engines.mjs';

const taskViews = ['All', 'Today', 'Upcoming', 'Overdue', 'Completed'];
const calendarViews = ['Day', 'Week', 'Month', 'Agenda', 'Timeline'];

export function TaskView({ records, tasks, row }) {
  const [view, setView] = useState('All');
  const [layout, setLayout] = useState('List');
  const [space, setSpace] = useState('');
  const [project, setProject] = useState('');
  const today = dayKey(Date.now());
  const visible = tasks.filter((task) => {
    if ((space && task.space_id !== space) || (project && task.project_id !== project)) return false;
    if (view === 'All') return true;
    if (view === 'Completed') return task.state === 'completed';
    if (task.state !== 'active' || !task.due_at) return false;
    if (view === 'Overdue') return Date.parse(task.due_at) < Date.now();
    const due = dayKey(task.due_at);
    return view === 'Today' ? due === today : due > today;
  });
  const groups = layout === 'Board'
    ? [['Ready', 'ready'], ['In progress', 'progress'], ['Completed', 'completed'], ['Paused', 'paused'], ['Cancelled', 'cancelled']]
    : [['Tasks', 'all']];
  const state = (task) => task.state === 'active' ? (Number(task.progress) > 0 ? 'progress' : 'ready') : task.state;
  return <>
    <div className="card toolbar">
      <label>View<select value={view} onChange={(event) => setView(event.target.value)}>{taskViews.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Layout<select value={layout} onChange={(event) => setLayout(event.target.value)}><option>List</option><option>Board</option></select></label>
      <label>Space<select value={space} onChange={(event) => { setSpace(event.target.value); setProject(''); }}><option value="">All spaces</option>
        {records.filter((item) => item.kind === 'space').map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label>Project<select value={project} onChange={(event) => setProject(event.target.value)}><option value="">All projects</option>
        {records.filter((item) => item.kind === 'project' && (!space || item.space_id === space)).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
    </div>
    <div className={layout === 'Board' ? 'grid' : ''}>{groups.map(([label, column]) => {
      const items = visible.filter((task) => column === 'all' || state(task) === column);
      return <section key={column} className="card"><h2>{label}</h2>{items.length ? items.map((task) => row(task,
        [task.due_at && new Date(task.due_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        records.find((item) => item.id === task.project_id)?.title, task.progress + '% complete'].filter(Boolean).join(' · '))) : <p>No tasks in this view.</p>}</section>;
    })}</div>
  </>;
}

export function ConflictPanel({ conflicts, openRecord }) {
  if (!conflicts.length) return null;
  return <section className="card"><h2>Scheduling conflicts</h2>
    {conflicts.map(({ first, second, overlap, bufferShortfall }) => <article className="conflict" key={first.id + second.id}>
      <p><strong>{first.title} and {second.title}</strong> · {Math.ceil((overlap || bufferShortfall) / 60000)} min {overlap ? 'overlap' : 'buffer shortfall'}</p>
      <div className="toolbar"><button onClick={() => openRecord(first)}>Edit {first.title}</button><button onClick={() => openRecord(second)}>Edit {second.title}</button></div>
    </article>)}
  </section>;
}

export function CalendarView({ records, row, conflicts, openRecord, create }) {
  const [view, setView] = useState('Agenda');
  const [day, setDay] = useState(dayKey(Date.now()));
  const rows = calendarRows(records, day, view);
  return <>
    <div className="card toolbar">
      <label>View<select value={view} onChange={(event) => setView(event.target.value)}>{calendarViews.map((item) => <option key={item}>{item}</option>)}</select></label>
      {!['Agenda', 'Timeline'].includes(view) && <label>Date<input type="date" value={day} onChange={(event) => event.target.value && setDay(event.target.value)} /></label>}
      <button onClick={() => create({ kind: 'event' })}>Schedule an event</button>
    </div>
    <ConflictPanel conflicts={conflicts} openRecord={openRecord} />
    <section className="card"><h2>{view}</h2>
      {rows.length ? rows.map(({ record, at, label, key }) => row(record, label + ' · ' + new Date(at).toLocaleString('en-IN',
        { timeZone: 'Asia/Kolkata' }) + (view === 'Timeline' ? ' · ' + record.state : ''), key)) : <p>No commitments in this view.</p>}
    </section>
  </>;
}

const projectTabs = ['Overview', 'Tasks', 'Momentum', 'Calendar', 'Milestones', 'Documents', 'Notes', 'Activity'];
const spaceTabs = ['Overview', 'Projects', 'Tasks', 'Calendar', 'Knowledge'];

export function RecordDetail({ record, records, row, create, edit, conflicts, openRecord, revision }) {
  const [tab, setTab] = useState('Overview');
  const project = record.kind === 'project';
  const children = records.filter((item) => item.id !== record.id &&
    (project ? item.project_id === record.id : item.space_id === record.id));
  const groups = { Projects: ['project'], Tasks: ['task'], Milestones: ['milestone'], Documents: ['document'], Notes: ['note'], Knowledge: ['note', 'document'] };
  const items = children.filter((item) => groups[tab]?.includes(item.kind));
  const context = project ? { space_id: record.space_id, project_id: record.id } : { space_id: record.id };
  const scoped = conflicts.filter(({ first, second }) => children.includes(first) || children.includes(second));
  return <>
    <section className="card">
      <div className="toolbar"><h2>{record.title}</h2><button onClick={() => edit(record)}>Edit {record.kind}</button></div>
      {record.body && <p className="preserve-lines">{record.body}</p>}
      <div className="tabs" aria-label={record.kind + ' views'}>{(project ? projectTabs : spaceTabs).map((item) =>
        <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}</div>
    </section>
    {tab === 'Overview' && <><ConflictPanel conflicts={scoped} openRecord={openRecord} /><section className="card">
      <h2>{project ? 'Responsibilities' : 'Projects and responsibilities'}</h2>
      {children.length ? children.slice(0, 8).map((item) => row(item)) : <p>There are no linked records yet.</p>}
      <button onClick={() => create({ ...context, kind: project ? 'task' : 'project' })}>Add {project ? 'task' : 'project'}</button>
    </section></>}
    {tab === 'Momentum' && <Momentum projects={[record]} initialProject={record.id} revision={revision} />}
    {tab === 'Calendar' && <CalendarView records={children} row={row} conflicts={scoped} openRecord={openRecord}
      create={(fields) => create({ ...context, ...fields })} />}
    {tab === 'Activity' && <section className="card"><h2>Recently created records</h2>{children.toReversed().slice(0, 20).map((item) => row(item, new Date(item.created_at).toLocaleDateString()))}</section>}
    {groups[tab] && <section className="card"><h2>{tab}</h2>{items.length ? items.map((item) => row(item)) : <p>No linked records in this view.</p>}
      <button onClick={() => create({ ...context, kind: groups[tab][0] })}>Add {groups[tab][0]}</button>
    </section>}
  </>;
}
