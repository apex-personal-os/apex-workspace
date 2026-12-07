import React, { useEffect, useState } from 'react';
import { acknowledge, listAcknowledgements } from './backend';
import { acknowledgementQueue } from './engines.mjs';

export default function Acknowledgements({ records, openRecord, pendingOnly = false }) {
  const [responses, setResponses] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      listAcknowledgements().then((rows) => { if (active) setResponses(rows); })
        .catch((reason) => { if (active) setError(reason.message); });
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  async function respond(item, response) {
    setBusy(true);
    setError('');
    try {
      await acknowledge(item.record.id, item.commitment, response);
      setResponses(await listAcknowledgements());
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  const queue = acknowledgementQueue(records, responses)
    .filter((item) => !pendingOnly || item.state === 'pending');
  return <section className="card">
    <h2>Acknowledgements</h2>
    {error && <p role="alert">{error}</p>}
    {!queue.length && <p>No acknowledgements in this view.</p>}
    {queue.map((item) => <article className="library-record" key={item.record.id + item.commitment}>
      <p><strong>{item.record.title}</strong> · {item.state} · {new Date(item.commitment).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
      <div className="toolbar">
        {item.canRespond && item.state !== 'confirmed' && <button disabled={busy} onClick={() => respond(item, 'confirmed')}>Confirm</button>}
        {item.state === 'pending' && <button disabled={busy} onClick={() => respond(item, 'snoozed')}>Snooze 10 min</button>}
        {item.canRespond && item.state !== 'declined' && <button disabled={busy} onClick={() => respond(item, 'declined')}>Decline</button>}
        <button onClick={() => openRecord(item.record)}>Open commitment</button>
      </div>
    </article>)}
  </section>;
}
