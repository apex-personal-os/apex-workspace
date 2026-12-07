import { createClient } from 'npm:@supabase/supabase-js@2';
import { briefing } from '../_shared/briefing.mjs';

const BASE = 'https://apex-personal-os.github.io/apex-workspace/';
const token = Deno.env.get('APEX_WORKER_TOKEN');
const sender = Deno.env.get('APEX_SENDER')?.toLowerCase();
const recipient = Deno.env.get('APEX_RECIPIENT')?.toLowerCase();
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const json = (body: unknown, status = 200) => Response.json(body, { status });

async function sameSecret(actual: string, expected: string) {
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([actual, expected].map((value) => crypto.subtle.digest('SHA-256', encoder.encode(value))));
  return new Uint8Array(left).reduce((diff, byte, i) => diff | (byte ^ new Uint8Array(right)[i]), 0) === 0;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!token || token.length < 32 || !sender || !recipient || sender === recipient) return json({ error: 'Email unavailable' }, 503);
  if (!await sameSecret(request.headers.get('Authorization') || '', 'Bearer ' + token)) return json({ error: 'Unauthorized' }, 401);
  try {
    const input = await request.json();
    if (input.sender !== sender) return json({ error: 'Sender not permitted' }, 403);

    if (input.action !== 'claim') {
      if (!['begin', 'finish', 'reject'].includes(input.action)) return json({ error: 'Unknown operation' }, 400);
      const { data, error } = await db.rpc('apex_workspace_email_transition', {
        job_id: input.id, job_lease: input.lease, action: input.action, outcome: input.outcome ?? null,
      });
      if (error) throw error;
      return json(input.action === 'begin' ? { send: data } : { accepted: data });
    }

    if (!Number.isInteger(input.count) || input.count < 0 || input.count > 3) return json({ error: 'Invalid count' }, 400);
    const { data: owner, error: ownerError } = await db.rpc('apex_workspace_email_owner');
    if (ownerError || !owner) return json({ error: 'Workspace owner unavailable' }, 503);
    const { data: account, error: accountError } = await db.auth.admin.getUserById(owner);
    if (accountError || account.user?.email?.toLowerCase() !== recipient) return json({ error: 'Recipient not permitted' }, 403);
    const { data: jobs, error: jobError } = await db.rpc('apex_workspace_claim_email', { job_count: input.count });
    if (jobError) throw jobError;
    if (!jobs.length) return json({ jobs: [] });

    const tomorrow = new Date();
    tomorrow.setUTCHours(18, 30, 0, 0);
    if (tomorrow.getTime() <= Date.now()) tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const today = new Date(tomorrow.getTime() - 86_400_000).toISOString();
    const end = tomorrow.toISOString();
    const [tasks, events, projects, ledger] = await Promise.all([
      db.from('apex_workspace_records').select('id,title,progress,due_at,project_id,starts_at').eq('owner_id', owner).eq('kind', 'task').eq('state', 'active').is('archived_at', null).or(`due_at.lt.${end},and(starts_at.gte.${today},starts_at.lt.${end})`).order('due_at'),
      db.from('apex_workspace_records').select('id,title,starts_at').eq('owner_id', owner).eq('kind', 'event').eq('state', 'active').is('archived_at', null).gte('starts_at', today).lt('starts_at', end).order('starts_at'),
      db.from('apex_workspace_records').select('id,title').eq('owner_id', owner).eq('kind', 'project'),
      db.from('apex_workspace_momentum').select('value').eq('owner_id', owner).gte('occurred_at', today),
    ]);
    for (const result of [tasks, events, projects, ledger]) if (result.error) throw result.error;
    const projectNames = new Map(projects.data!.map((item) => [item.id, item.title]));
    const taskRows = tasks.data!.map((item) => ({
      ...item, project: projectNames.get(item.project_id), projectId: item.project_id,
      priorityReason: item.due_at && Date.parse(item.due_at) < Date.now() ? 'Overdue' : '',
    }));
    const change = ledger.data!.reduce((sum, item) => sum + Number(item.value), 0);
    return json({ jobs: jobs.map((job: { id: string; lease: string; mode: string }) => ({
      id: job.id, lease: job.lease, to: recipient,
      ...briefing({ base: BASE, mode: job.mode, timestamp: new Date(), tasks: taskRows, events: events.data!, momentum: change.toFixed(2) + ' units today' }),
    })) });
  } catch {
    return json({ error: 'Email worker could not complete the operation' }, 500);
  }
});
