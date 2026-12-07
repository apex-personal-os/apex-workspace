create function public.apex_workspace_can_access()
returns boolean language sql stable set search_path = ''
as $$ select apex_workspace_private.is_workspace_owner(); $$;

revoke all on function public.apex_workspace_can_access() from public;
grant execute on function public.apex_workspace_can_access() to authenticated;
