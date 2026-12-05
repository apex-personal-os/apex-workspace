create schema if not exists apex_workspace_private;
revoke all on schema apex_workspace_private from public;
grant usage on schema apex_workspace_private to authenticated;

create table apex_workspace_private.workspace_account (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users (id)
);

create function apex_workspace_private.is_workspace_owner()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from apex_workspace_private.workspace_account
    where user_id = auth.uid()
  ) and coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'google';
$$;
revoke all on function apex_workspace_private.is_workspace_owner() from public;
grant execute on function apex_workspace_private.is_workspace_owner() to authenticated;

create table public.apex_workspace_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id),
  kind text not null check (kind in ('space','project','task','event','milestone','note','document','client','proposal','draft','business')),
  title text not null check (length(trim(title)) between 1 and 160),
  body text not null default '',
  state text not null default 'active' check (state in ('active','paused','completed','cancelled')),
  progress numeric not null default 0 check (progress between 0 and 100),
  space_id uuid,
  project_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  due_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  foreign key (owner_id, space_id) references public.apex_workspace_records (owner_id, id),
  foreign key (owner_id, project_id) references public.apex_workspace_records (owner_id, id),
  check (ends_at is null or (starts_at is not null and ends_at > starts_at)),
  check (kind <> 'event' or (starts_at is not null and ends_at is not null))
);
create index apex_workspace_records_owner_active on public.apex_workspace_records (owner_id, kind) where archived_at is null;
alter table public.apex_workspace_records enable row level security;
revoke all on public.apex_workspace_records from anon, authenticated;
grant select, insert on public.apex_workspace_records to authenticated;
grant update (title, body, state, progress, space_id, project_id, starts_at, ends_at, due_at, archived_at) on public.apex_workspace_records to authenticated;

create policy apex_workspace_records_read on public.apex_workspace_records for select to authenticated
using (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()));
create policy apex_workspace_records_create on public.apex_workspace_records for insert to authenticated
with check (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()));
create policy apex_workspace_records_update on public.apex_workspace_records for update to authenticated
using (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()))
with check (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()));

create function apex_workspace_private.validate_relationships()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.space_id is not null and not exists (
    select 1 from public.apex_workspace_records
    where id = new.space_id and owner_id = new.owner_id and kind = 'space'
  ) then
    raise exception 'Select a valid Space';
  end if;
  if new.project_id is not null and not exists (
    select 1 from public.apex_workspace_records
    where id = new.project_id and owner_id = new.owner_id and kind = 'project'
      and space_id is not distinct from new.space_id
  ) then
    raise exception 'The Project must belong to the selected Space';
  end if;
  if tg_op = 'UPDATE' then
    if old.kind = 'project' and old.space_id is distinct from new.space_id and exists (
      select 1 from public.apex_workspace_records where project_id = new.id
    ) then
      raise exception 'Move or unlink the Project records before changing its Space';
    end if;
  end if;
  return new;
end;
$$;
create trigger apex_validate_relationships
before insert or update of space_id, project_id on public.apex_workspace_records
for each row execute function apex_workspace_private.validate_relationships();
