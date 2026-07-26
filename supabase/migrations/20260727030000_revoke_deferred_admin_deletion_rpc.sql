-- Revoke deferred admin-assisted deletion RPC from all API roles.
-- Forward-only. Do not auto-push.
--
-- Root cause (remote): CREATE FUNCTION applied schema-public default privileges
-- that grant EXECUTE on new functions to service_role (and often anon/
-- authenticated). Migration 20260727020000 revoked PUBLIC/anon/authenticated
-- but never revoked service_role, so service_role retained EXECUTE remotely.
-- Local postgres defaults only grant the owner, which is why local pgTAP passed.
--
-- Signature (only overload):
--   public.admin_begin_account_deletion_assist(p_target_user_id uuid, p_request_id text)

revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from public;
revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from anon;
revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from authenticated;
revoke all on function public.admin_begin_account_deletion_assist(uuid, text)
  from service_role;

-- Ensure EXECUTE remains unavailable even if a future default-privilege grant
-- is reapplied by recreating the function without an explicit revoke.
revoke execute on function public.admin_begin_account_deletion_assist(uuid, text)
  from public;
revoke execute on function public.admin_begin_account_deletion_assist(uuid, text)
  from anon;
revoke execute on function public.admin_begin_account_deletion_assist(uuid, text)
  from authenticated;
revoke execute on function public.admin_begin_account_deletion_assist(uuid, text)
  from service_role;

-- Preserve SECURITY DEFINER + locked empty search_path without changing body.
-- Owner stays postgres (not anon/authenticated/service_role).
do $$
declare
  v_config text[];
begin
  select p.proconfig into v_config
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'admin_begin_account_deletion_assist'
    and pg_catalog.pg_get_function_identity_arguments(p.oid)
      = 'p_target_user_id uuid, p_request_id text';

  if v_config is null
     or not exists (
       select 1
       from pg_catalog.unnest(v_config) as cfg(value)
       where cfg.value = 'search_path='
          or cfg.value = 'search_path=""'
     )
  then
    execute $sql$
      alter function public.admin_begin_account_deletion_assist(uuid, text)
        set search_path = ''
    $sql$;
  end if;
end;
$$;

comment on function public.admin_begin_account_deletion_assist(uuid, text) is
  'Deferred admin-assisted deletion marker. SECURITY DEFINER with locked search_path. EXECUTE revoked from PUBLIC, anon, authenticated, and service_role until an explicit controlled workflow is implemented.';
