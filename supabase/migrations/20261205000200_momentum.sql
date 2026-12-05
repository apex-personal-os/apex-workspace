create table public.apex_workspace_momentum (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id),
  project_id uuid not null,
  task_id uuid,
  event_key text not null,
  event_type text not null check (event_type in ('completion','deadline','adjustment')),
  value numeric not null,
  explanation text not null,
  occurred_at timestamptz not null,
  unique (owner_id, event_key),
  foreign key (owner_id, project_id) references public.apex_workspace_records(owner_id, id),
  foreign key (owner_id, task_id) references public.apex_workspace_records(owner_id, id)
);
create index apex_workspace_momentum_history on public.apex_workspace_momentum(owner_id, project_id, occurred_at, id);
alter table public.apex_workspace_momentum enable row level security;
revoke all on public.apex_workspace_momentum from anon, authenticated;
grant select on public.apex_workspace_momentum to authenticated;
create policy apex_workspace_momentum_read on public.apex_workspace_momentum for select to authenticated
using (owner_id = (select auth.uid()) and (select apex_workspace_private.is_workspace_owner()));

create function apex_workspace_private.record_completion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'task' and new.project_id is not null and new.state = 'completed'
    and new.progress = 100 and (new.due_at is null or statement_timestamp() <= new.due_at) then
    if tg_op = 'UPDATE' then
      if old.state in ('completed', 'cancelled') or
        (old.due_at is not null and statement_timestamp() > old.due_at) then
        return new;
      end if;
    end if;
    insert into public.apex_workspace_momentum(owner_id, project_id, task_id, event_key, event_type, value, explanation, occurred_at)
    values (new.owner_id, new.project_id, new.id, 'completion:' || new.id, 'completion', 1, 'Task completed by its deadline', statement_timestamp())
    on conflict (owner_id, event_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function apex_workspace_private.record_completion() from public;
create trigger apex_record_completion after insert or update of state, progress
on public.apex_workspace_records for each row execute function apex_workspace_private.record_completion();

create function public.apex_workspace_adjust_momentum(project uuid, amount numeric, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
begin
  if not apex_workspace_private.is_workspace_owner() then
    raise exception 'Workspace access required';
  end if;
  if amount is null or not (amount < 0 and amount > '-Infinity'::numeric)
    or reason is null or length(trim(reason)) not between 1 and 1000 then
    raise exception 'A finite negative value and a reason are required';
  end if;
  if not exists (
    select 1 from public.apex_workspace_records where id = project and owner_id = owner and kind = 'project' and archived_at is null
  ) then
    raise exception 'Select an active workspace Project';
  end if;
  insert into public.apex_workspace_momentum(owner_id, project_id, event_key, event_type, value, explanation, occurred_at)
  values (owner, project, 'adjustment:' || gen_random_uuid(), 'adjustment', amount, trim(reason), statement_timestamp());
end;
$$;
revoke all on function public.apex_workspace_adjust_momentum(uuid, numeric, text) from public;
grant execute on function public.apex_workspace_adjust_momentum(uuid, numeric, text) to authenticated;
