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
        records.find((item) => item.id === task.project_id)?.title, task.progress + '% complete',
        task.depends_on?.some((id) => records.find((item) => item.id === id)?.state !== 'completed') && 'Prerequisite pending'].filter(Boolean).join(' · '))) : <p>No tasks in this view.</p>}</section>;
    })}</div>
  </>;
}

export function ConflictPanel({ conflicts, openRecord }) {
  if (!conflicts.length) return null;
  return <section className="card"><h2>Scheduling conflicts</h2>
    {conflicts.map(({ first, second, overlap, bufferShortfall, dependencyDelay }) => <article className="conflict" key={first.id + second.id + Boolean(dependencyDelay)}>
      <p><strong>{first.title} and {second.title}</strong> · {Math.ceil((dependencyDelay || overlap || bufferShortfall) / 60000)} min {dependencyDelay ? 'prerequisite delay' : overlap ? 'overlap' : 'buffer shortfall'}</p>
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

function saveText(filename, content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LibraryView({ page, records, row, create }) {
  const business = page === 'Business';
  const categories = business
    ? [['Overview', ''], ['Master Business Copy', 'business'], ['Clients', 'client'], ['Proposals', 'proposal'], ['Email drafts', 'draft']]
    : [['All', ''], ['Notes', 'note'], ['Documents', 'document']];
  const [category, setCategory] = useState(categories[0][0]);
  const [query, setQuery] = useState('');
  const [context, setContext] = useState('');
  const kind = categories.find(([name]) => name === category)?.[1];
  const scoped = records.filter((record) => !context || record.project_id === context);
  const visible = scoped.filter((record) => categories.some(([, type]) => type === record.kind) &&
    (!kind || record.kind === kind) &&
    [record.title, record.body].some((field) => field?.toLowerCase().includes(query.trim().toLowerCase())));
  const groups = kind ? categories.filter(([, type]) => kind === type) : categories.filter(([, type]) => type);
  const space = records.find((record) => record.id === context)?.space_id;
  const [actionStatus, setActionStatus] = useState('');
  return <>
    <section className="card">
      <div className="tabs" aria-label={page + ' sections'}>{categories.map(([name]) =>
        <button key={name} aria-pressed={category === name} onClick={() => { setCategory(name); setActionStatus(''); }}>{name}</button>)}</div>
      <div className="toolbar">
        <label>Search {page.toLowerCase()}<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label>Project<select value={context} onChange={(event) => setContext(event.target.value)}><option value="">All projects</option>
          {records.filter((item) => item.kind === 'project').map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
      </div>
    </section>
    <div className="grid">{groups.map(([name, type]) => {
      const items = visible.filter((record) => record.kind === type);
      return <section className="card" key={type}><h2>{name}</h2>
        {!items.length && <p>No matching records.</p>}
        {items.map((item) => <article className="library-record" key={item.id}>
          {row(item)}
          {['business', 'note', 'document', 'draft'].includes(type) && item.body && <details><summary>Preview</summary><p className="preserve-lines">{item.body}</p></details>}
          <div className="toolbar">
            {['business', 'note', 'document', 'draft'].includes(type) && <button onClick={() => saveText(
              item.title.replace(/[^a-z0-9_-]+/gi, '-').slice(0, 80) + '.txt', item.title + '\n\n' + item.body)}>Export text</button>}
            {['business', 'draft'].includes(type) && <button onClick={async () => {
              try { await navigator.clipboard.writeText(item.body); setActionStatus('Copied to clipboard.'); }
              catch { setActionStatus('Clipboard access is unavailable.'); }
            }}>Copy content</button>}
            {type === 'draft' && <button onClick={() => create({
              kind: 'draft', title: item.title + ' (copy)', body: item.body, space_id: item.space_id, project_id: item.project_id,
            })}>Duplicate draft</button>}
            {['note', 'client', 'proposal'].includes(type) && <button onClick={() => create({
              kind: 'task', title: type === 'note' ? 'Review ' + item.title : 'Follow up with ' + item.title,
              body: item.body, space_id: item.space_id, project_id: item.project_id,
            })}>Create {type === 'note' ? 'task' : 'follow-up'}</button>}
          </div>
        </article>)}
        <button onClick={() => create({ kind: type, space_id: space, project_id: context || null })}>Add {type}</button>
      </section>;
    })}</div>
    {actionStatus && <p role="status">{actionStatus}</p>}
  </>;
}
