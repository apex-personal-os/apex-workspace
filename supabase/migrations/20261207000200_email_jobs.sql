create table public.apex_workspace_email_jobs (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('planning', 'execution')),
  due_at timestamptz not null,
  lease uuid,
  expires_at timestamptz,
  state text not null default 'queued' check (state in ('queued', 'leased', 'sending', 'sent', 'ambiguous', 'rejected')),
  unique (mode, due_at)
);
alter table public.apex_workspace_email_jobs enable row level security;
revoke all on public.apex_workspace_email_jobs from anon, authenticated;

create function public.apex_workspace_claim_email(job_count integer)
returns table (id uuid, lease uuid, mode text, due_at timestamptz)
language plpgsql set search_path = '' as $$
begin
  insert into public.apex_workspace_email_jobs(mode, due_at)
  select schedule.mode, ((now() at time zone 'Asia/Kolkata')::date + schedule.local_time) at time zone 'Asia/Kolkata'
  from (values ('planning', time '04:00'), ('execution', time '08:00')) as schedule(mode, local_time)
  on conflict do nothing;

  update public.apex_workspace_email_jobs j
  set state = 'ambiguous'
  where j.state = 'sending' and j.expires_at <= now();

  return query
  with eligible as (
    select j.id from public.apex_workspace_email_jobs j
    where j.due_at between now() - interval '90 minutes' and now()
      and (j.state = 'queued' or (j.state = 'leased' and j.expires_at <= now()))
    order by j.due_at
    limit greatest(0, least(job_count, 3))
    for update skip locked
  )
  update public.apex_workspace_email_jobs j
  set state = 'leased', lease = gen_random_uuid(), expires_at = now() + interval '5 minutes'
  from eligible where j.id = eligible.id
  returning j.id, j.lease, j.mode, j.due_at;
end;
$$;
revoke all on function public.apex_workspace_claim_email(integer) from public;
grant execute on function public.apex_workspace_claim_email(integer) to service_role;

create function public.apex_workspace_email_transition(job_id uuid, job_lease uuid, action text, outcome text)
returns boolean language plpgsql set search_path = '' as $$
declare
  matched integer;
begin
  update public.apex_workspace_email_jobs j
  set state = case action when 'begin' then 'sending' when 'reject' then 'rejected' else outcome end,
      expires_at = case when action = 'begin' then now() + interval '10 minutes' else j.expires_at end
  where j.id = job_id and j.lease = job_lease and j.expires_at > now()
    and ((j.state = 'leased' and action in ('begin', 'reject'))
      or (j.state = 'sending' and action = 'finish' and outcome in ('sent', 'ambiguous')));
  get diagnostics matched = row_count;
  return matched = 1;
end;
$$;
revoke all on function public.apex_workspace_email_transition(uuid,uuid,text,text) from public;
grant execute on function public.apex_workspace_email_transition(uuid,uuid,text,text) to service_role;

create function public.apex_workspace_email_owner()
returns uuid language sql stable security definer set search_path = ''
as $$ select user_id from apex_workspace_private.workspace_account; $$;
revoke all on function public.apex_workspace_email_owner() from public;
grant execute on function public.apex_workspace_email_owner() to service_role;

grant select, insert, update on public.apex_workspace_email_jobs to service_role;
grant select on public.apex_workspace_records, public.apex_workspace_momentum to service_role;
