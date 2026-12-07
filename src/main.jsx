import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUpRight, Bell, CalendarDays, CircleDot, Folder, Home, Layers, ListTodo, Menu, Notebook, Plus, Search, Settings, TrendingUp, Briefcase } from 'lucide-react';
import { backend, signIn, listRecords, saveRecord, archiveRecord, listMomentum } from './backend';
import PushSettings from './PushSettings';
import Momentum from './Momentum';
import Acknowledgements from './Acknowledgements';
import EmailSettings from './EmailSettings';
import { CalendarView, ConflictPanel, LibraryView, RecordDetail, TaskView } from './WorkspaceViews';
import { dayKey, findConflicts, rankAttention } from './engines.mjs';
import './style.css';

const pages = [
  ['Home', Home], ['Spaces', Layers, 'space'], ['Projects', Folder, 'project'],
  ['Tasks', ListTodo, 'task'], ['Calendar', CalendarDays, 'event'], ['Momentum', TrendingUp],
  ['Business', Briefcase, 'client'], ['Knowledge', Notebook, 'note'], ['Notifications', Bell], ['Settings', Settings],
];
const descriptions = {
  Home: 'See what needs your attention today.', Spaces: 'Organize your work into areas of life.',
  Projects: 'Manage your active and long-term work.', Tasks: 'Plan responsibilities and update progress.',
  Calendar: 'Review commitments, work blocks and deadlines.', Momentum: 'Inspect your execution history.',
  Business: 'Keep clients, proposals and drafts together.', Knowledge: 'Find notes and documents.',
  Notifications: 'Review reminders and commitments.', Settings: 'Manage your workspace and account.',
};
const kinds = ['space', 'project', 'task', 'event', 'milestone', 'client', 'proposal', 'draft', 'business', 'note', 'document'];
const time = (value) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value));
const readRoute = () => {
  const match = /^#\/([a-z]+)(?:\/([0-9a-f-]{36}))?$/.exec(location.hash);
  return { page: pages.find(([name]) => name.toLowerCase() === match?.[1])?.[0] ?? 'Home', id: match?.[2] };
};

function SignIn({ message }) {
  const [error, setError] = useState('');
  return <main className="welcome">
    <div className="welcome-inner"><span className="brand">APEX<span>.</span></span>
      <h1>Your personal<br />operating system.</h1>
      <p>Manage projects, commitments and the work that moves them forward.</p>
      {backend && <button className="primary" onClick={async () => {
        const { error } = await signIn();
        if (error) setError(error.message);
      }}>Continue with Google <ArrowUpRight size={16} /></button>}
      <p role="status">{error || message}</p>
    </div>
    <div className="welcome-art" aria-hidden="true"><div /><div /><div /></div>
  </main>;
}

function App() {
  const [session, setSession] = useState(undefined);
  const [records, setRecords] = useState([]);
  const [access, setAccess] = useState(null);
  const mutationVersion = React.useRef(0);
  const [route, setRoute] = useState(readRoute);
  const [edit, setEdit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState(localStorage.getItem('apex:theme') || 'light');
  const [buffer, setBuffer] = useState(() => Number(localStorage.getItem('apex:buffer')) || 0);
  const [motion, setMotion] = useState(() => localStorage.getItem('apex:motion') === 'reduced');
  const [projectState, setProjectState] = useState('all');
  const [preferredSpace, setPreferredSpace] = useState(localStorage.getItem('apex:preferred-space') || '');
  const [examSpace, setExamSpace] = useState(localStorage.getItem('apex:exam-space') || '');
  const [examDate, setExamDate] = useState(localStorage.getItem('apex:exam-date') || '');

  useEffect(() => {
    localStorage.setItem('apex:preferred-space', preferredSpace);
    localStorage.setItem('apex:exam-space', examSpace);
    localStorage.setItem('apex:exam-date', examDate);
  }, [preferredSpace, examSpace, examDate]);

  useEffect(() => {
    localStorage.setItem('apex:buffer', String(buffer));
    localStorage.setItem('apex:motion', motion ? 'reduced' : 'system');
    document.documentElement.dataset.motion = motion ? 'reduced' : 'system';
  }, [buffer, motion]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('apex:theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!backend) return;
    const { data } = backend.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_IN') {
        const path = sessionStorage.getItem('apex:return');
        sessionStorage.removeItem('apex:return');
        if (/^#\/[a-z]+(?:\/[0-9a-f-]{36})?$/.test(path || '')) location.hash = path;
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); setEdit(null); setMenu(false); };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const owner = session?.user.id;
  useEffect(() => {
    let current = true;
    setRecords([]);
    setAccess(null);
    if (!owner) return;
    setLoading(true);
    setError('');
    (async () => {
      const { data, error } = await backend.rpc('apex_workspace_can_access');
      if (error) throw error;
      if (!current) return;
      setAccess(data ? owner : false);
      if (!data) return;
      const rows = await listRecords();
      if (current) setRecords(rows);
    })()
      .catch((reason) => { if (current) setError(reason.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [owner]);

  useEffect(() => {
    if (!owner || access !== owner) return;
    let active = true;
    let request = 0;
    async function refresh() {
      if (document.hidden) return;
      const sequence = ++request;
      const version = mutationVersion.current;
      try {
        const rows = await listRecords();
        if (active && sequence === request && version === mutationVersion.current) setRecords((current) =>
          JSON.stringify(current) === JSON.stringify(rows) ? current : rows);
      } catch (reason) {
        if (active && sequence === request) setError(reason.message);
      }
    }
    const timer = setInterval(refresh, 15000);
    addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [owner, access]);

  const page = route.page;
  const kind = pages.find(([name]) => name === page)?.[2];
  const selected = records.find(({ id }) => id === route.id);
  const spaces = records.filter((record) => record.kind === 'space');
  const allProjects = records.filter((record) => record.kind === 'project');
  const projects = allProjects.filter((record) => record.state === 'active');
  const conflicts = findConflicts(records, buffer);
  const selectedDetail = selected && ['space', 'project'].includes(selected.kind) ? selected : null;
  const attention = rankAttention(records, Date.now(), { preferredSpace, examSpace, examUntil: examDate && examDate + 'T23:59:59.999+05:30' });
  const today = dayKey(Date.now());

  function openRecord(record) {
    const target = ['proposal', 'draft', 'business', 'client'].includes(record.kind) ? 'business'
      : record.kind === 'document' ? 'knowledge' : pages.find(([, , type]) => type === record.kind)?.[0].toLowerCase() || 'projects';
    const path = '#/' + target + '/' + record.id;
    if (location.hash === path && !['space', 'project'].includes(record.kind)) setEdit(record);
    else location.hash = path;
  }

  function closeEditor() {
    setEdit(null);
    if (route.id && !selectedDetail) location.hash = '#/' + page.toLowerCase();
  }

  if (!backend) return <SignIn message="Workspace connection is pending." />;
  if (session === undefined) return <main className="status" role="status">Checking your session…</main>;
  if (!session) return <SignIn />;
  if (access !== owner) return <main className="status">
    <h1>APEX access</h1>
    <p role="status">{error || (access === false ? 'This Google account is outside the workspace allowlist.' : 'Checking workspace access…')}</p>
    <button onClick={() => backend.auth.signOut()}>Sign out</button>
  </main>;

  let visible = records.filter((record) => record.kind === kind);
  if (page === 'Knowledge') visible = records.filter(({ kind }) => ['note', 'document'].includes(kind));
  if (page === 'Business') visible = records.filter(({ kind }) => ['client', 'proposal', 'draft', 'business'].includes(kind));
  if (page === 'Calendar') visible = records.filter((record) => record.starts_at || record.due_at)
    .sort((a, b) => (a.starts_at || a.due_at).localeCompare(b.starts_at || b.due_at));

  const row = (record, subtitle, key = record.id) => <button key={key} className="record" onClick={() => openRecord(record)}>
    <CircleDot size={16} /><span><strong>{record.title}</strong><small>{subtitle || (record.starts_at ? time(record.starts_at) : record.due_at ? time(record.due_at) : record.kind)}</small></span>
    <ArrowUpRight size={16} />
  </button>;
  const projectCard = (project) => {
    const linked = records.filter((item) => item.project_id === project.id);
    const issue = conflicts.find(({ first, second }) => linked.includes(first) || linked.includes(second));
    const overdue = linked.find((item) => item.state === 'active' && item.due_at && Date.parse(item.due_at) < Date.now());
    const next = linked.filter((item) => item.state === 'active' && item.due_at)
      .sort((a, b) => a.due_at.localeCompare(b.due_at))[0];
    const status = project.state !== 'active' ? project.state : issue ? 'Conflict' : overdue ? 'Overdue' : next ? 'Upcoming' : 'Clear';
    return <article className="project-card" key={project.id}>{row(project, linked.filter((item) => item.kind === 'task').length + ' tasks')}
      <details><summary className={'project-status ' + status.toLowerCase()}>{status}</summary>
        {issue ? <ConflictPanel conflicts={[issue]} openRecord={openRecord} /> : (overdue || next) ? row(overdue || next) : <p>No action needed.</p>}
      </details>
    </article>;
  };
  const group = (title, items, empty) => <section className="card"><h2>{title}</h2>{items.length ? items.map((item) => row(item)) : <p>{empty}</p>}</section>;

  return <div className="app">
    <aside className={menu ? 'sidebar expanded' : 'sidebar'}>
      <a className="brand" href="#/home">APEX<span>.</span></a>
      <nav aria-label="Main navigation">{pages.map(([name, Icon]) => <a key={name} href={'#/' + name.toLowerCase()} aria-current={name === page ? 'page' : undefined}><Icon size={18} />{name}</a>)}</nav>
    </aside>
    <main className="workspace">
      <header><button className="icon mobile" aria-label="Navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={20} /></button>
        <button className="icon" aria-label="Search workspace" onClick={() => { setQuery(''); setSearch(true); }}><Search size={18} /></button>
        <button className="primary" onClick={() => setEdit({ kind: kind || 'task' })}><Plus size={18} /> Create</button>
      </header>
      <h1>{page}</h1><p className="intro">{descriptions[page]}</p>
      {loading && <p role="status">Loading workspace…</p>}
      {error && <p role="alert">{error}</p>}
      {route.id && !selected && !loading && !error && <p role="status">This record is unavailable.</p>}
      {page === 'Home' && <div className="grid">
        <section className="card"><h2>Priority attention</h2>{attention.length
          ? attention.slice(0, 6).map(({ record, reason, at }) => row(record, reason + ' · ' + time(at)))
          : <p>No upcoming deadlines or scheduled work.</p>}</section>
        <ConflictPanel conflicts={conflicts.slice(0, 3)} openRecord={openRecord} />
        <Acknowledgements records={records} openRecord={openRecord} pendingOnly />
        <section className="card"><h2>Active projects</h2>{projects.length ? projects.map(projectCard) : <p>Create a Project to organize related work.</p>}</section>
        {group('Today’s schedule', records.filter((item) => [item.starts_at, item.due_at].some((date) => date && dayKey(date) === today)), 'No commitments today.')}
        {group('Spaces', spaces, 'Create a Space to organize an area of life.')}
      </div>}
      {selectedDetail ? <RecordDetail key={selectedDetail.id} record={selectedDetail} records={records} row={row} create={setEdit}
        edit={setEdit} conflicts={conflicts} openRecord={openRecord} revision={records} /> : <>
        {['Business', 'Knowledge'].includes(page) && <LibraryView key={page} page={page} records={records} row={row} create={setEdit} />}
        {page === 'Projects' && <section className="card"><label>Status<select value={projectState} onChange={(event) => setProjectState(event.target.value)}>
          <option value="all">All statuses</option>{['active', 'paused', 'completed', 'cancelled'].map((state) => <option key={state}>{state}</option>)}
        </select></label>{allProjects.filter((item) => projectState === 'all' || item.state === projectState).map(projectCard)}
          {!allProjects.some((item) => projectState === 'all' || item.state === projectState) && <p>No projects in this view.</p>}
        </section>}
        {kind && !['Projects', 'Business', 'Knowledge', 'Calendar', 'Tasks'].includes(page) && group(page + ' directory', visible, 'There are no records here yet.')}
        {page === 'Tasks' && <TaskView records={records} tasks={visible} row={row} />}
        {page === 'Calendar' && <CalendarView records={visible} row={row} conflicts={conflicts} openRecord={openRecord} create={setEdit} />}
      </>}
      {page === 'Momentum' && <Momentum projects={allProjects} revision={records} />}
      {page === 'Notifications' && <><Acknowledgements records={records} openRecord={openRecord} />
        <ConflictPanel conflicts={conflicts} openRecord={openRecord} /></>}
      {page === 'Settings' && <div className="grid"><section className="card"><h2>Appearance and account</h2>
        <label>Theme<select value={theme} onChange={(event) => setTheme(event.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <p>{session.user.email}</p><button onClick={() => backend.auth.signOut()}>Sign out</button></section>
        <section className="card"><h2>Scheduling and accessibility</h2>
          <label>Transition buffer (minutes)<input type="number" min="0" max="180" value={buffer}
            onChange={(event) => setBuffer(Math.min(180, Math.max(0, Number(event.target.value))))} /></label>
          <label className="inline-control"><input type="checkbox" checked={motion} onChange={(event) => setMotion(event.target.checked)} /> Reduce motion</label>
          <button onClick={async () => {
            try {
              const history = await listMomentum();
              const url = URL.createObjectURL(new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), records, momentum: history }, null, 2)], { type: 'application/json' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = 'apex-workspace-export.json';
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch (reason) { setError(reason.message); }
          }}>Export active workspace</button>
        </section>
        <section className="card"><h2>Attention priorities</h2>
          <label>Preferred Space<select value={preferredSpace} onChange={(event) => setPreferredSpace(event.target.value)}>
            <option value="">No preference</option>{spaces.map((space) => <option key={space.id} value={space.id}>{space.title}</option>)}
          </select></label>
          <label>Exam Space<select value={examSpace} onChange={(event) => setExamSpace(event.target.value)}>
            <option value="">No exam override</option>{spaces.map((space) => <option key={space.id} value={space.id}>{space.title}</option>)}
          </select></label>
          <label>Exam priority through (IST)<input type="date" value={examDate} onChange={(event) => setExamDate(event.target.value)} /></label>
          <p>Overdue work appears first. A dated exam override raises its Space above the ordinary preference until that day ends.</p>
        </section><EmailSettings records={records} recipient={session.user.email} /><PushSettings owner={owner} /></div>}
    </main>
    <nav className="bottom-nav" aria-label="Mobile navigation">
      {pages.filter(([name]) => ['Home', 'Tasks', 'Calendar', 'Projects'].includes(name)).map(([name, Icon]) =>
        <a key={name} href={'#/' + name.toLowerCase()} aria-current={name === page ? 'page' : undefined}><Icon size={17} />{name}</a>)}
      <button onClick={() => setMenu(!menu)} aria-expanded={menu}><Menu size={17} />More</button>
    </nav>
    {(edit || (selected && !selectedDetail)) && <Editor key={edit?.id || selected?.id || 'new'} record={edit || selected}
      records={records} onClose={closeEditor} onSave={async (fields) => {
        const saved = await saveRecord(fields, owner);
        mutationVersion.current++;
        setRecords((existing) => existing.some(({ id }) => id === saved.id) ? existing.map((item) => item.id === saved.id ? saved : item) : [...existing, saved]);
        closeEditor();
      }} onArchive={async (id) => {
        await archiveRecord(id);
        mutationVersion.current++;
        setRecords((existing) => existing.filter((record) => record.id !== id));
        closeEditor();
      }} />}
    {search && <Dialog title="Search workspace" onClose={() => setSearch(false)}>
      <input aria-label="Search records" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} />
      {query.trim() && records.filter((record) => (record.title + ' ' + record.body).toLowerCase().includes(query.trim().toLowerCase())).map((record) =>
        <button className="record" key={record.id} onClick={() => { setSearch(false); openRecord(record); }}>{record.title} <small>{record.kind}</small></button>)}
    </Dialog>}
  </div>;
}

function Dialog({ title, onClose, children }) {
  const ref = React.useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} onCancel={(event) => { event.preventDefault(); onClose(); }} aria-labelledby="dialog-title">
    <div className="dialog-heading"><h2 id="dialog-title">{title}</h2><button onClick={onClose}>Close</button></div>
    {children}
  </dialog>;
}

function Editor({ record, records, onClose, onSave, onArchive }) {
  const [kind, setKind] = useState(record.kind);
  const [space, setSpace] = useState(record.space_id || '');
  const [project, setProject] = useState(record.project_id || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const related = kind !== 'space';
  function dateValue(value) {
    if (!value) return '';
    return new Date(new Date(value).getTime() + 330 * 60000).toISOString().slice(0, 16);
  }
  async function operate(action) {
    setBusy(true);
    setError('');
    try { await action(); } catch (reason) { setError(reason.message); setBusy(false); }
  }
  return <Dialog title={record.id ? 'Edit ' + kind : 'Create a record'} onClose={onClose}>
    <form onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const date = (key) => data.get(key) ? new Date(data.get(key) + ':00+05:30').toISOString() : null;
      const fields = {
        title: String(data.get('title')).trim(), body: data.get('body'), state: data.get('state'),
        progress: data.has('progress') ? Number(data.get('progress')) : 0,
        space_id: related ? space || null : null, project_id: related && kind !== 'project' ? project || null : null,
        due_at: date('due_at'), starts_at: date('starts_at'), ends_at: date('ends_at'),
        requires_acknowledgement: data.get('requires_acknowledgement') === 'on',
        depends_on: data.getAll('depends_on'),
        completed_quantity: data.get('completed_quantity') ? Number(data.get('completed_quantity')) : null,
        total_quantity: data.get('total_quantity') ? Number(data.get('total_quantity')) : null,
      };
      if (kind === 'task') {
        if ((fields.completed_quantity === null) !== (fields.total_quantity === null)) {
          setError('Enter both quantities or clear both to use the completion estimate.');
          return;
        }
        if (fields.state === 'completed') fields.progress = 100;
        if (fields.total_quantity === null && fields.progress === 100 && fields.state !== 'cancelled') fields.state = 'completed';
      }
      operate(() => onSave(record.id ? { ...fields, id: record.id } : { ...fields, kind }));
    }}>
      {!record.id && <label>Type<select value={kind} onChange={(event) => { setKind(event.target.value); setSpace(''); setProject(''); }}>{kinds.map((item) => <option key={item}>{item}</option>)}</select></label>}
      <label>Title<input name="title" required maxLength={160} defaultValue={record.title} /></label>
      <label>Details<textarea name="body" rows={4} defaultValue={record.body} /></label>
      <label>Status<select name="state" defaultValue={record.state || 'active'}>{['active', 'paused', 'completed', 'cancelled'].map((state) => <option key={state}>{state}</option>)}</select></label>
      {related && <label>Space<select value={space} onChange={(event) => { setSpace(event.target.value); setProject(''); }}><option value="">No Space</option>{records.filter(({ kind }) => kind === 'space').map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      {related && kind !== 'project' && <label>Project<select value={project} onChange={(event) => setProject(event.target.value)}><option value="">No Project</option>{records.filter((item) => item.kind === 'project' && (item.space_id || '') === space).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      {kind === 'task' && <>
        <label>Task completion estimate (%)<input type="number" name="progress" min="0" max="100" step="any" defaultValue={record.progress || 0} /></label>
        <fieldset><legend>Completion by quantity</legend>
          <label>Completed quantity<input type="number" name="completed_quantity" min="0" step="any" defaultValue={record.completed_quantity ?? ''} /></label>
          <label>Total quantity<input type="number" name="total_quantity" min="0.000000001" step="any" defaultValue={record.total_quantity ?? ''} /></label>
        </fieldset>
        <label>Prerequisite tasks<select name="depends_on" multiple defaultValue={record.depends_on || []}>
          {records.filter((item) => item.kind === 'task' && item.id !== record.id).map((item) =>
            <option value={item.id} key={item.id}>{item.title}</option>)}
        </select></label>
      </>}
      {['task', 'event', 'milestone'].includes(kind) && <fieldset><legend>Schedule (IST)</legend>
        <label>Start<input type="datetime-local" name="starts_at" required={kind === 'event'} defaultValue={dateValue(record.starts_at)} /></label>
        <label>End<input type="datetime-local" name="ends_at" required={kind === 'event'} defaultValue={dateValue(record.ends_at)} /></label>
        {kind !== 'event' && <label>Deadline<input type="datetime-local" name="due_at" defaultValue={dateValue(record.due_at)} /></label>}
      </fieldset>}
      {['task', 'event'].includes(kind) && <label className="inline-control">
        <input name="requires_acknowledgement" type="checkbox" defaultChecked={record.requires_acknowledgement} /> Request acknowledgement one hour before
      </label>}
      {error && <p role="alert">{error}</p>}
      <div className="actions"><button className="primary" disabled={busy} type="submit">Save</button>
        {record.id && <button type="button" disabled={busy} onClick={() => confirm ? operate(() => onArchive(record.id)) : setConfirm(true)}>{confirm ? 'Confirm archive' : 'Archive'}</button>}
      </div>
    </form>
  </Dialog>;
}

createRoot(document.getElementById('root')).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch(console.error);
}
