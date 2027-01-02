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
 * The SQL that names the read scope of the child record `r.body` of table `$4`.
 * A host without read scopes gives every child record the same empty one.
 */
create or replace function private.sync_replaced_versions__scope_sql () returns text language sql stable
set
  search_path = '' as $$
  select case
    when to_regprocedure('private.sync_read_scope(text,jsonb)') is not null
      then 'private.sync_read_scope($4,r.body)'
    else '''''::text'
  end;
$$;

revoke all on function private.sync_replaced_versions__scope_sql ()
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Stores the child records that one delete takes with it, only for the active
 * apply caller and only as that caller read them.
 *
 * Everyone who last wrote a value that is still in a record gets that record,
 * also when others wrote the rest of it. The ID counts as a value of the person
 * who added it. A part ends after about 1 MiB, so it fits into a download, and
 * never mixes records that different people may read. Records that the host
 * gives no read scope are not kept, because nobody could read them after the
 * delete.
 *
 * @param p_rows Child records of one table as a JSON array.
 */
create or replace function private.sync_replaced_versions__record_children (
  p_workspace_id uuid,
  p_table_id text,
  p_row_id uuid,
  p_child_table_id text,
  p_rows jsonb,
  p_operation_id uuid
) returns boolean language plpgsql security definer
set
  search_path = '' as $$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid() is null or split_part(v_stack,E'\n',2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted' using errcode='42501';
  end if;
  execute format($insert$
    insert into public.sync_replaced_versions(workspace_id,table_id,row_id,field_name,value,
      previous_user_id,replacing_user_id,operation_id)
    with child as materialized (
      select r.body,r.position,(r.body->>$7)::uuid as id,octet_length(r.body::text)+2 as bytes,
        (%s) collate "C" as scope
      from jsonb_array_elements($5) with ordinality r(body,position)
    ), authored as (
      select c.*,w.user_id,
        sum(c.bytes) over (partition by w.user_id,c.scope order by c.position)-c.bytes as bytes_before
      from child c left join lateral (
        select distinct l.user_id from private.sync_last_writers l
        where l.table_id=$4 and l.row_id=c.id and l.user_id is not null
          and l.value_digest=private.sync_last_writers__digest(c.body->l.field_name)
      ) w on true
      where c.scope is not null
    ), numbered as (
      select a.*,dense_rank() over (
        partition by a.user_id order by a.scope,a.bytes_before/1048576)-1 as part
      from authored a
    )
    select $1,$2,$3,'children:'||$4||':'||n.part,jsonb_agg(n.body order by n.position),n.user_id,auth.uid(),$6
    from numbered n group by n.user_id,n.part
  $insert$,private.sync_replaced_versions__scope_sql()) using p_workspace_id,p_table_id,p_row_id,p_child_table_id,p_rows,p_operation_id,
    private.sync_record__key(p_child_table_id);
  return true;
end;
$$;

revoke all on function private.sync_replaced_versions__record_children (uuid, text, uuid, text, jsonb, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_replaced_versions__record_children (uuid, text, uuid, text, jsonb, uuid) to authenticated;

/**
 * Removes what one save kept of a record, only for the active apply caller. The
 * save then compares the record again and keeps what is true by then.
 */
create or replace function private.sync_replaced_versions__discard (
  p_table_id text,
  p_row_id uuid,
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
  delete from public.sync_replaced_versions
  where table_id=p_table_id and row_id=p_row_id and operation_id=p_operation_id
    and replacing_user_id=auth.uid() and deletion_id is null;
  return true;
end;
$$;

revoke all on function private.sync_replaced_versions__discard (text, uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_replaced_versions__discard (text, uuid, uuid) to authenticated;

/**
 * Removes the versions of an earlier record that went without proof, once a
 * save made a new one with its key. Only for the active apply caller. No
 * deletion claimed these versions by then. The last writers of the earlier
 * record go too, so call this before the writers of the new one are stored.
 */
create or replace function private.sync_replaced_versions__close (p_table_id text, p_row_id uuid) returns boolean language plpgsql security definer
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
  delete from public.sync_replaced_versions
  where table_id=p_table_id and row_id=p_row_id and deletion_id is null;
  delete from private.sync_last_writers
  where table_id=p_table_id and row_id=p_row_id;
  return true;
end;
$$;

revoke all on function private.sync_replaced_versions__close (text, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_replaced_versions__close (text, uuid) to authenticated;

/**
 * Removes the kept versions of records that go without proof of their
 * deletion, because nobody may read those afterwards. Proof is stored before
 * the delete and ties the versions to it, so they stay.
 *
 * A host puts this on every table whose records decide who reads them. It is
 * an AFTER DELETE statement trigger that names its old table `removed`.
 */
create or replace function private.sync_replaced_versions__remove_unproven () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  execute format('delete from public.sync_replaced_versions v using removed r
    where v.table_id=$1 and v.row_id=r.%I and v.deletion_id is null',
    private.sync_record__key(tg_table_name)) using tg_table_name;
  return null;
end;
$$;

revoke all on function private.sync_replaced_versions__remove_unproven ()
from
  public,
  anon,
  authenticated,
  service_role;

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
