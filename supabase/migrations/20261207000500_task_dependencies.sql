alter table public.apex_workspace_records
  add column depends_on uuid[] not null default array[]::uuid[],
  add column completed_quantity numeric,
  add column total_quantity numeric,
  add constraint apex_workspace_task_quantities check (
    (completed_quantity is null and total_quantity is null) or
    (kind = 'task' and completed_quantity is not null and total_quantity is not null
      and total_quantity > 0 and total_quantity < 'Infinity'::numeric
      and completed_quantity >= 0 and completed_quantity <= total_quantity)),
  add constraint apex_workspace_task_dependencies check (
    cardinality(depends_on) <= 50 and (kind = 'task' or cardinality(depends_on) = 0));
grant update (depends_on, completed_quantity, total_quantity) on public.apex_workspace_records to authenticated;

create function apex_workspace_private.validate_task_options()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.kind <> 'task' then return new; end if;
  if new.total_quantity is not null then
    if new.completed_quantity is null or new.total_quantity <= 0 or new.total_quantity >= 'Infinity'::numeric
      or new.completed_quantity < 0 or new.completed_quantity > new.total_quantity then
      raise exception 'Set valid completed and total quantities';
    end if;
    if new.state = 'completed' then new.completed_quantity := new.total_quantity; end if;
    new.progress := case when new.completed_quantity = new.total_quantity then 100
      else least(99.9999999999, new.completed_quantity * 100 / new.total_quantity) end;
    if new.progress = 100 and new.state = 'active' then new.state := 'completed'; end if;
  end if;
  if tg_op = 'UPDATE' then
    if old.depends_on is not distinct from new.depends_on then return new; end if;
  end if;
  if cardinality(new.depends_on) = 0 then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text,0));
  if exists (
    select 1 from unnest(new.depends_on) as d(id)
    where d.id is null or d.id = new.id or not exists (
      select 1 from public.apex_workspace_records t
      where t.id = d.id and t.owner_id = new.owner_id and t.kind = 'task')) then
    raise exception 'Dependencies must be other tasks in this workspace';
  end if;
  if exists (
    with recursive upstream(id) as (
      select unnest(new.depends_on)
      union
      select unnest(t.depends_on) from upstream p
      join public.apex_workspace_records t on t.id = p.id and t.owner_id = new.owner_id
    )
    select 1 from upstream where id = new.id
  ) then
    raise exception 'This dependency would create a cycle';
  end if;
  return new;
end;
$$;
create trigger apex_workspace_validate_task_options before insert or update of depends_on, completed_quantity, total_quantity, state, progress
on public.apex_workspace_records for each row execute function apex_workspace_private.validate_task_options();
