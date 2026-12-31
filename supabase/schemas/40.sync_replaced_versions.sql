/** Replaced values retained until review and for thirty days afterwards. */
create table public.sync_replaced_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid,
  table_id text not null,
  row_id uuid not null,
  field_name text not null,
  value jsonb not null,
  previous_user_id uuid references auth.users (id) on delete cascade,
  replacing_user_id uuid not null references auth.users (id) on delete cascade,
  operation_id uuid not null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint sync_replaced_versions__unique_field unique (
    replacing_user_id,
    operation_id,
    table_id,
    row_id,
    field_name
  )
);

create index sync_replaced_versions__record on public.sync_replaced_versions (table_id, row_id);

create index sync_replaced_versions__reviewed on public.sync_replaced_versions (reviewed_at)
where
  reviewed_at is not null;

alter table public.sync_replaced_versions enable row level security;

/**
 * Checks whether ordinary reads allow the caller to see the live source row
 * and the source data represented by the retained version.
 */
create or replace function private.sync_replaced_versions__readable (
  p_table_id text,
  p_row_id uuid,
  p_field_name text
) returns boolean language plpgsql stable security invoker
set
  search_path = '' as $$
declare v_readable boolean; v_key text; v_rel oid;
begin
  select a.attname,c.oid into v_key,v_rel from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
  join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
  where n.nspname='public' and c.relname=p_table_id and c.relkind in ('r','p')
    and a.atttypid='uuid'::regtype and c.relname<>'sync_replaced_versions'
    and has_column_privilege(c.oid,a.attnum,'SELECT');
  if v_key is null then return false; end if;
  if p_field_name='$row' and not has_table_privilege(v_rel,'SELECT') then return false; end if;
  if p_field_name like 'children:%' then
    if not has_table_privilege(format('public.%I',substr(p_field_name,10)),'SELECT') then return false; end if;
  elsif p_field_name<>'$row' and not exists(select 1 from pg_catalog.pg_attribute a
    where a.attrelid=v_rel and a.attname=p_field_name and not a.attisdropped
      and has_column_privilege(v_rel,a.attnum,'SELECT')) then return false; end if;
  execute format('select exists(select 1 from public.%I where %I=$1)',p_table_id,v_key)
    into v_readable using p_row_id;
  return v_readable;
exception when insufficient_privilege then return false;
end;
$$;

revoke all on function private.sync_replaced_versions__readable (text, uuid, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_replaced_versions__readable (text, uuid, text) to authenticated;

create policy sync_replaced_versions__select on public.sync_replaced_versions for
select
  to authenticated using (
    (
      reviewed_at is null or
      reviewed_at > now() - interval '30 days'
    ) and
    auth.uid () in (previous_user_id, replacing_user_id) and
    private.sync_replaced_versions__readable (table_id, row_id, field_name)
  );

create policy sync_replaced_versions__review on public.sync_replaced_versions
for update
  to authenticated using (
    (
      reviewed_at is null or
      reviewed_at > now() - interval '30 days'
    ) and
    auth.uid () in (previous_user_id, replacing_user_id) and
    private.sync_replaced_versions__readable (table_id, row_id, field_name)
  )
with
  check (
    (
      reviewed_at is null or
      reviewed_at > now() - interval '30 days'
    ) and
    auth.uid () in (previous_user_id, replacing_user_id) and
    private.sync_replaced_versions__readable (table_id, row_id, field_name)
  );

grant
select
  on public.sync_replaced_versions to authenticated;

grant
update (reviewed_at) on public.sync_replaced_versions to authenticated;

grant
select
,
  insert,
update,
delete on public.sync_replaced_versions to service_role;

/** Records the first review using the server clock and protects retention. */
create or replace function private.sync_replaced_versions__review () returns trigger language plpgsql
set
  search_path = '' as $$
begin
  new.reviewed_at := coalesce(old.reviewed_at,clock_timestamp());
  return new;
end;
$$;

revoke all on function private.sync_replaced_versions__review ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__sync_replaced_versions__review before
update on public.sync_replaced_versions for each row
execute function private.sync_replaced_versions__review ();

/** Stores one replaced field only for the active apply caller. */
create or replace function private.sync_replaced_versions__record (
  p_workspace_id uuid,
  p_table_id text,
  p_row_id uuid,
  p_field_name text,
  p_value jsonb,
  p_previous_user_id uuid,
  p_operation_id uuid
) returns boolean language plpgsql security definer
set
  search_path = '' as $$
declare v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid() is null or split_part(v_stack,E'\n',2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted' using errcode='42501';
  end if;
  insert into public.sync_replaced_versions(workspace_id,table_id,row_id,field_name,value,previous_user_id,replacing_user_id,operation_id)
  values(p_workspace_id,p_table_id,p_row_id,p_field_name,p_value,p_previous_user_id,auth.uid(),p_operation_id);
  return true;
end;
$$;

revoke all on function private.sync_replaced_versions__record (
  uuid,
  text,
  uuid,
  text,
  jsonb,
  uuid,
  uuid
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_replaced_versions__record (
  uuid,
  text,
  uuid,
  text,
  jsonb,
  uuid,
  uuid
) to authenticated;

/**
 * Removes versions reviewed at least thirty days ago by the server clock.
 * Claiming a new receipt triggers cleanup. Cleanup skips versions another
 * save is removing so edits to unrelated records can proceed. A version
 * removed after the snapshot began leaves nothing to do.
 *
 * @returns How many versions this call removed.
 */
create or replace function private.sync_replaced_versions__cleanup () returns bigint language plpgsql security definer
set
  search_path = '' as $$
declare v_deleted bigint;
begin
  delete from public.sync_replaced_versions
  where id in (
    select v.id from public.sync_replaced_versions v
    where v.reviewed_at is not null and v.reviewed_at <= clock_timestamp()-interval '30 days'
    for update skip locked
  );
  get diagnostics v_deleted = row_count;
  return v_deleted;
exception when serialization_failure then return 0;
end;
$$;

revoke all on function private.sync_replaced_versions__cleanup ()
from
  public,
  anon,
  authenticated,
  service_role;
