/**
 * Replaced values retained until review and for thirty days afterwards.
 *
 * `field_name` is the replaced field, or names a part of a deleted record:
 * `$row` is the record itself and `children:<table>:<part>` an array of its
 * child records, with parts counted from 0. A deleted record has one `$row`
 * for each person whose value the delete did not know, and its child records
 * are kept once for each person who last wrote a value that is still in them.
 * Without a known author `previous_user_id` is null.
 *
 * `deletion_id` is null while the record exists, and names its deletion
 * afterwards. A new record with the same key is another record, so it opens
 * nothing that was kept of the first one.
 */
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
  deletion_id uuid,
  constraint sync_replaced_versions__unique_field unique nulls not distinct (
    replacing_user_id,
    operation_id,
    table_id,
    row_id,
    field_name,
    previous_user_id
  )
);

create index sync_replaced_versions__record on public.sync_replaced_versions (table_id, row_id);

create index sync_replaced_versions__reviewed on public.sync_replaced_versions (reviewed_at)
where
  reviewed_at is not null;

create index sync_replaced_versions__deletion on public.sync_replaced_versions (deletion_id)
where
  deletion_id is not null;

alter table public.sync_replaced_versions enable row level security;

/**
 * The single uuid primary key column of a public table, or null. Kept versions
 * address a record by it: `sync_record__visible` for the read rule, and the
 * functions that keep child records or remove unproven versions.
 */
create or replace function private.sync_record__key (p_table_id text) returns text language sql stable security invoker
set
  search_path = '' as $$
  select a.attname::text
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
  join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
  where n.nspname='public' and c.relname=p_table_id and c.relkind in ('r','p')
    and a.atttypid='uuid'::regtype;
$$;

revoke all on function private.sync_record__key (text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_record__key (text) to authenticated;

/**
 * Whether ordinary reads let the caller see a record now.
 *
 * @param p_workspace_id Also requires this workspace, when given and the
 *   table has a `workspace_id`.
 *
 * `sync_replaced_versions__readable` asks it for a live record, and
 * `sync_apply` to list the records missing from the caller's view.
 */
create or replace function private.sync_record__visible (
  p_table_id text,
  p_row_id uuid,
  p_workspace_id uuid default null
) returns boolean language plpgsql stable security invoker
set
  search_path = '' as $$
declare v_key text := private.sync_record__key(p_table_id); v_scope text := ''; v_visible boolean;
begin
  if v_key is null or p_row_id is null then return false; end if;
  if p_workspace_id is not null and exists(select 1 from pg_catalog.pg_attribute a
    where a.attrelid=format('public.%I',p_table_id)::regclass and a.attname='workspace_id' and not a.attisdropped) then
    v_scope := ' and workspace_id=$2';
  end if;
  execute format('select exists(select 1 from public.%I where %I=$1%s)',p_table_id,v_key,v_scope)
    into v_visible using p_row_id,p_workspace_id;
  return v_visible;
exception when insufficient_privilege then return false;
end;
$$;

revoke all on function private.sync_record__visible (text, uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_record__visible (text, uuid, uuid) to authenticated;

/**
 * Whether the caller may read the source of a retained version.
 *
 * A record that still exists, in the workspace of the version, decides through
 * its ordinary reads. For a deleted record the host's proof of that deletion
 * decides, also when its key is in use again: it names the person who deleted
 * the record and the earlier writers who could still read it. Child records
 * are judged by their own rule as well, because a person can lose them while
 * the record they belonged to stays open. Without proof nobody reads a version
 * of a deleted record.
 *
 * @param p_deletion_id Deletion of the record, or null while it exists.
 */
create or replace function private.sync_replaced_versions__readable (
  p_workspace_id uuid,
  p_table_id text,
  p_row_id uuid,
  p_field_name text,
  p_value jsonb,
  p_deletion_id uuid
) returns boolean language plpgsql stable security invoker
set
  search_path = '' as $$
declare
  v_rel oid := to_regclass(format('public.%I',p_table_id));
  v_child text := case when p_field_name like 'children:%' then split_part(p_field_name,':',2) end;
  v_access text;
begin
  if v_rel is null or p_table_id='sync_replaced_versions' then return false; end if;
  if v_child is not null then
    if to_regclass(format('public.%I',v_child)) is null
      or not has_table_privilege(format('public.%I',v_child),'SELECT') then return false; end if;
  elsif p_field_name='$row' then
    if not has_table_privilege(v_rel,'SELECT') then return false; end if;
  elsif not exists(select 1 from pg_catalog.pg_attribute a
    where a.attrelid=v_rel and a.attname=p_field_name and not a.attisdropped
      and has_column_privilege(v_rel,a.attnum,'SELECT')) then return false; end if;

  -- Only a host can prove a deletion. It also knows the workspace of a record
  -- that has no `workspace_id` of its own.
  if to_regprocedure('private.sync_version_access(uuid,text,uuid,uuid)') is not null then
    v_access := private.sync_version_access(p_workspace_id,p_table_id,p_row_id,p_deletion_id);
  elsif p_deletion_id is null then v_access := 'live';
  end if;
  if p_deletion_id is null then
    -- A whole record and its child records are only kept by a delete.
    return v_access is not distinct from 'live' and v_child is null and p_field_name<>'$row'
      and private.sync_record__visible(p_table_id,p_row_id,p_workspace_id);
  end if;
  if v_access is distinct from 'participant' then return false; end if;
  if v_child is null then return true; end if;

  -- One part holds only records that the same people may read, so the first
  -- one answers for all of them.
  v_access := private.sync_version_access(p_workspace_id,v_child,
    (p_value->0->>private.sync_record__key(v_child))::uuid,p_deletion_id);
  return v_access is not null;
end;
$$;

revoke all on function private.sync_replaced_versions__readable (uuid, text, uuid, text, jsonb, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_replaced_versions__readable (uuid, text, uuid, text, jsonb, uuid) to authenticated;

create policy sync_replaced_versions__select on public.sync_replaced_versions for
select
  to authenticated using (
    (
      reviewed_at is null or
      reviewed_at > now() - interval '30 days'
    ) and
    auth.uid () in (previous_user_id, replacing_user_id) and
    private.sync_replaced_versions__readable (
      workspace_id,
      table_id,
      row_id,
      field_name,
      value,
      deletion_id
    )
  );

create policy sync_replaced_versions__review on public.sync_replaced_versions
for update
  to authenticated using (
    (
      reviewed_at is null or
      reviewed_at > now() - interval '30 days'
    ) and
    auth.uid () in (previous_user_id, replacing_user_id) and
    private.sync_replaced_versions__readable (
      workspace_id,
      table_id,
      row_id,
      field_name,
      value,
      deletion_id
    )
  )
with
  check (
    (
      reviewed_at is null or
      reviewed_at > now() - interval '30 days'
    ) and
    auth.uid () in (previous_user_id, replacing_user_id) and
    private.sync_replaced_versions__readable (
      workspace_id,
      table_id,
      row_id,
      field_name,
      value,
      deletion_id
    )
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
update of reviewed_at on public.sync_replaced_versions for each row
execute function private.sync_replaced_versions__review ();
