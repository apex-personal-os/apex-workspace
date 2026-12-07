create table public.apex_workspace_push_devices (
  owner_id uuid not null references auth.users(id),
  endpoint text not null check (length(endpoint) between 1 and 2048),
  subscription jsonb not null check (jsonb_typeof(subscription) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (owner_id, endpoint)
);
alter table public.apex_workspace_push_devices enable row level security;
revoke all on public.apex_workspace_push_devices from anon, authenticated;
grant select, delete on public.apex_workspace_push_devices to service_role;
grant select, insert, update, delete on public.apex_workspace_push_devices to authenticated;
create policy apex_workspace_push_devices_owner on public.apex_workspace_push_devices to authenticated
using (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()))
with check (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()));
