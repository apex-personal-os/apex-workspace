import React, { useEffect, useState } from 'react';
import { adjustMomentum, listMomentum } from './backend';
import { DAY, momentumSeries } from './engines.mjs';

const ranges = { '1D': 1, '1W': 7, '1M': 30, '3M': 90, '1Y': 365, All: Infinity };
const units = (value) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(value);

export default function Momentum({ projects, initialProject = '', revision }) {
  const [project, setProject] = useState(initialProject);
  const [range, setRange] = useState('All');
  const [type, setType] = useState('all');
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listMomentum().then((rows) => { if (active) setRecords(rows); })
      .catch((reason) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [revision]);

  const { opening, balance, positive, negative, points } = momentumSeries((records || []).filter(
    (row) => !project || row.project_id === project), Date.now() - ranges[range] * DAY);
  const eventTimes = points.map((point) => Date.parse(point.occurred_at));
  const start = eventTimes[0] ?? Date.now();
  const end = eventTimes.at(-1) ?? start;
  const min = Math.min(0, opening, ...points.map((point) => point.balance));
  const max = Math.max(0, opening, ...points.map((point) => point.balance));
  const y = (value) => 172 - (value - min) / (max - min || 1) * 144;
  const x = (index) => end === start ? 300 : 26 + (eventTimes[index] - start) / (end - start) * 548;
  let line = 'M 26 ' + y(opening);
  points.forEach((point, index) => { line += ' H ' + x(index) + ' V ' + y(point.balance); });
  line += ' H 574';

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const amount = Number(fields.get('amount'));
    const reason = String(fields.get('reason')).trim();
    if (amount >= 0 || !Number.isFinite(amount) || !reason) return;
    setBusy(true);
    setError('');
    try {
      await adjustMomentum(project, amount, reason);
      form.reset();
      setRecords(await listMomentum());
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  return <section className="card">
    <div className="toolbar"><label>Project<select value={project} onChange={(event) => setProject(event.target.value)}>
      <option value="">All projects</option>{projects.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
    </select></label><label>Range<select value={range} onChange={(event) => setRange(event.target.value)}>{Object.keys(ranges).map((item) => <option key={item}>{item}</option>)}</select></label></div>
    {error && <p role="alert">{error}</p>}
    {records === null && !error && <p role="status">Loading Momentum history…</p>}
    {records !== null && <><h2>{units(balance)} units</h2><p>{units(positive)} earned · {units(negative)} deducted in this range</p>
      <svg className="momentum-chart" viewBox="0 0 600 200" role="img" aria-label={'Cumulative Momentum from ' + units(opening) + ' to ' + units(balance) + ' units'}>
        <line x1="26" x2="574" y1={y(0)} y2={y(0)} className="baseline" />
        <path d={line} className="trend" />
        {points.slice(-100).map((point, index, subset) => <circle key={point.id} cx={x(points.length - subset.length + index)} cy={y(point.balance)} r="4">
          <title>{new Date(point.occurred_at).toLocaleString()} · {units(point.balance)} units · {point.explanation}</title>
        </circle>)}
      </svg>
      <label>Ledger entries<select value={type} onChange={(event) => setType(event.target.value)}>
        <option value="all">All contributions</option><option value="completion">Completion</option><option value="deadline">Deadline</option><option value="adjustment">Adjustment</option>
      </select></label>
      <ul className="ledger">{points.filter((point) => type === 'all' || point.event_type === type).toReversed().map((point) =>
        <li key={point.id}><span>{point.explanation}<small>{new Date(point.occurred_at).toLocaleString('en-IN',{ timeZone:'Asia/Kolkata' })}</small></span><strong>{units(Number(point.value))}</strong></li>)}</ul>
      {!points.length && <p>No contributions in this range.</p>}
    </>}
    {project && <details><summary>Record a setback</summary><form onSubmit={submit}>
      <label>Negative adjustment<input name="amount" type="number" step="any" max="-0.000000001" required /></label>
      <label>Reason<input name="reason" maxLength="1000" required /></label>
      <button className="primary" disabled={busy}>Record adjustment</button>
    </form></details>}
  </section>;
}
