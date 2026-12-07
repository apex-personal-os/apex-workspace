const pages = { home: 'home', task: 'tasks', project: 'projects', event: 'calendar', momentum: 'momentum', acknowledgement: 'notifications' };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const escape = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function apexLink(base, page, id) {
  const url = new URL(base);
  if (url.origin !== 'https://apex-personal-os.github.io' ||
      url.pathname !== '/apex-workspace/' || url.username || url.password || url.search || url.hash ||
      !Object.hasOwn(pages, page) || (id !== undefined && !uuid.test(id))) {
    throw new Error('Invalid APEX email destination');
  }
  url.hash = '/' + pages[page] + (id ? '/' + id : '');
  return url.href;
}

export function briefing({ base, mode, timestamp, timezone = 'Asia/Kolkata', tasks, events, momentum }) {
  if (!['planning', 'execution'].includes(mode)) throw new Error('Invalid briefing mode');
  const subject = mode === 'planning' ? 'APEX morning plan' : 'APEX execution briefing';
  const format = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
  const snapshot = format.format(new Date(timestamp)) + ' (' + timezone + ')';
  const open = apexLink(base, 'home');
  const sections = [
    { heading: 'Tasks', items: tasks, kind: 'task', summary: (item) => {
      const due = item.due_at ? format.format(new Date(item.due_at)) : 'No deadline';
      return [item.project, String(item.progress) + '% complete', due, item.priorityReason].filter(Boolean).join(' · ');
    } },
    { heading: 'Schedule', items: events, kind: 'event', summary: (item) => {
      if (!item.starts_at) return '';
      return [format.format(new Date(item.starts_at)), item.needsConfirmation ? 'Confirmation requested' : '', item.conflict].filter(Boolean).join(' · ');
    } },
  ];
  const htmlSections = sections.map(({ heading, items, kind, summary }) => {
    const rows = items.map((item) => {
      const href = apexLink(base, kind, item.id);
      const progress = kind === 'task' ? Math.min(100, Math.max(0, Number(item.progress) || 0)) : 0;
      const bar = kind === 'task' ? '<table role="presentation" width="100%" style="margin-top:8px"><tr><td style="background:#d9ddd1">' +
        (progress > 0 ? '<table role="presentation" width="' + progress + '%"><tr><td height="5" style="background:#2e6417;font-size:0">&nbsp;</td></tr></table>' : '&nbsp;') +
        '</td></tr></table>' : '';
      const linkedProject = item.projectId && uuid.test(item.projectId)
        ? ' <a style="color:#2e6417" href="' + escape(apexLink(base, 'project', item.projectId)) + '">View project</a>' : '';
      return '<tr><td style="padding:12px 0;border-bottom:1px solid #d9ddd1"><a style="color:#2e6417;font-weight:bold" href="' +
        escape(href) + '">' + escape(item.title) + '</a><br>' + escape(summary(item)) + linkedProject + bar + '</td></tr>';
    }).join('');
    return '<h2 style="font-size:18px">' + heading + ' (' + items.length + ')</h2><table role="presentation" width="100%">' +
      (rows || '<tr><td>No items</td></tr>') + '</table>';
  }).join('');
  const htmlBody = '<table role="presentation" width="100%" style="background:#f2f0e8;color:#20271e;font:16px Arial,sans-serif"><tr><td align="center" style="padding:16px">' +
    '<table role="presentation" width="100%" style="max-width:620px;background:#fffdf5"><tr><td style="padding:20px"><strong>APEX.</strong>' +
    '<h1 style="font:28px Georgia,serif">' + subject + '</h1><p>' + escape(snapshot) + '</p>' + htmlSections +
    '<h2 style="font-size:18px">Momentum</h2><p>' + escape(momentum) + '</p><p><a href="' + escape(apexLink(base, 'task')) +
    '">View tasks</a> · <a href="' + escape(apexLink(base, 'event')) + '">View schedule</a> · <a href="' +
    escape(apexLink(base, 'momentum')) + '">View Momentum</a></p><a href="' + escape(open) +
    '" style="display:inline-block;background:#2e6417;color:#fff;padding:12px 18px;text-decoration:none">Open APEX</a></td></tr></table></td></tr></table>';
  const textSections = sections.map(({ heading, items, kind, summary }) => heading + '\n' +
    (items.map((item) => item.title + ' — ' + summary(item) + '\n' + apexLink(base, kind, item.id)).join('\n') || 'No items'));
  return { subject, htmlBody, body: [subject, snapshot, ...textSections, 'Momentum: ' + momentum, open].join('\n\n') };
}
