alter table public.apex_workspace_records
  add column requires_acknowledgement boolean not null default false,
  add constraint apex_acknowledgement_requires_time
    check (not requires_acknowledgement or
      (kind in ('task','event') and coalesce(due_at, starts_at) is not null));

grant update (requires_acknowledgement) on public.apex_workspace_records to authenticated;

create table public.apex_workspace_acknowledgements (
  owner_id uuid not null,
  record_id uuid not null,
  commitment_at timestamptz not null,
  state text not null check (state in ('confirmed','snoozed','declined')),
  snoozed_until timestamptz,
  responded_at timestamptz not null default now(),
  primary key (owner_id, record_id, commitment_at),
  foreign key (owner_id, record_id) references public.apex_workspace_records(owner_id,id)
);
alter table public.apex_workspace_acknowledgements enable row level security;
revoke all on public.apex_workspace_acknowledgements from anon, authenticated;
grant select on public.apex_workspace_acknowledgements to authenticated;
create policy apex_acknowledgement_owner on public.apex_workspace_acknowledgements to authenticated
using (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()));

create function public.apex_workspace_acknowledge(record uuid, commitment timestamptz, response text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  subject public.apex_workspace_records;
  owner uuid := auth.uid();
  observed_at timestamptz := statement_timestamp();
begin
  if not apex_workspace_private.is_workspace_owner() then raise exception 'Workspace access required'; end if;
  if response is null or response not in ('confirmed','snoozed','declined') then raise exception 'Invalid response'; end if;
  select * into subject from public.apex_workspace_records
  where id = record and owner_id = owner and archived_at is null and state = 'active'
  for update;
  if not found or not subject.requires_acknowledgement
    or coalesce(subject.due_at,subject.starts_at) is distinct from commitment
    or observed_at < commitment - interval '60 minutes' or observed_at >= commitment then
    raise exception 'This acknowledgement window is no longer available';
  end if;
  insert into public.apex_workspace_acknowledgements(owner_id,record_id,commitment_at,state,snoozed_until,responded_at)
  values(owner,record,commitment,response,
    case when response='snoozed' then least(commitment,observed_at + interval '10 minutes') end,observed_at)
  on conflict (owner_id,record_id,commitment_at) do update
  set state=excluded.state,snoozed_until=excluded.snoozed_until,responded_at=excluded.responded_at;
end;
$$;
revoke all on function public.apex_workspace_acknowledge(uuid,timestamptz,text) from public, anon;
grant execute on function public.apex_workspace_acknowledge(uuid,timestamptz,text) to authenticated;
