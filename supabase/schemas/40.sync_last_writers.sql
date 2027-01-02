/** Last authenticated writer of each field, without any field content. */
create table private.sync_last_writers (
  table_id text not null,
  row_id uuid not null,
  field_name text not null,
  user_id uuid references auth.users (id) on delete set null,
  operation_id uuid not null,
  -- Identifies the value that this person stored. Null proves nothing, so the
  -- entry then names no writer
  value_digest text,
  primary key (table_id, row_id, field_name)
);

alter table private.sync_last_writers enable row level security;

/**
 * Identifies a stored value without keeping it. Values that differ only by an
 * empty name inside a JSON value are equal, as in the comparisons of
 * `sync_apply`. The same number written with another scale, such as 1 and 1.0,
 * gives another digest. A missing value has no digest, so it proves nothing.
 */
create or replace function private.sync_last_writers__digest (p_value jsonb) returns text language sql stable
set
  search_path = '' as $$
  select encode(sha256(convert_to(jsonb_strip_nulls(p_value)::text,'UTF8')),'hex');
$$;

revoke all on function private.sync_last_writers__digest (jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Records a field writer and returns its predecessor to the apply transaction.
 *
 * @param p_replaced The value that this save replaces.
 * @param p_stored The value that the record holds after this save.
 * @returns The earlier writer if `p_replaced` is the value that they stored,
 *   otherwise null.
 */
create or replace function private.sync_last_writers__record (
  p_table_id text,
  p_row_id uuid,
  p_field_name text,
  p_operation_id uuid,
  p_replaced jsonb,
  p_stored jsonb
) returns uuid language plpgsql security definer
set
  search_path = '' as $$
declare
  v_stack text;
  v_previous uuid;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid() is null or split_part(v_stack,E'\n',2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted' using errcode='42501';
  end if;
  select user_id into v_previous from private.sync_last_writers
  where table_id=p_table_id and row_id=p_row_id and field_name=p_field_name
    and value_digest=private.sync_last_writers__digest(p_replaced);
  insert into private.sync_last_writers(table_id,row_id,field_name,user_id,operation_id,value_digest)
  values(p_table_id,p_row_id,p_field_name,auth.uid(),p_operation_id,private.sync_last_writers__digest(p_stored))
  on conflict(table_id,row_id,field_name) do update
  set user_id=excluded.user_id,operation_id=excluded.operation_id,value_digest=excluded.value_digest;
  return v_previous;
end;
$$;

revoke all on function private.sync_last_writers__record (text, uuid, text, uuid, jsonb, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_last_writers__record (text, uuid, text, uuid, jsonb, jsonb) to authenticated;

/**
 * Reads the previous field writer for a pending checked deletion.
 *
 * @param p_current The value that the record holds now.
 * @returns The writer if `p_current` is the value that they stored, otherwise
 *   null.
 */
create or replace function private.sync_last_writers__get (
  p_table_id text,
  p_row_id uuid,
  p_field_name text,
  p_current jsonb
) returns uuid language plpgsql security definer
set
  search_path = '' as $$
declare v_stack text; v_previous uuid;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid() is null or split_part(v_stack,E'\n',2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted' using errcode='42501';
  end if;
  select user_id into v_previous from private.sync_last_writers
  where table_id=p_table_id and row_id=p_row_id and field_name=p_field_name
    and value_digest=private.sync_last_writers__digest(p_current);
  return v_previous;
end;
$$;

revoke all on function private.sync_last_writers__get (text, uuid, text, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_last_writers__get (text, uuid, text, jsonb) to authenticated;
