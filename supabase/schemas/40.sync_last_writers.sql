/** Last authenticated writer of each field, without any field content. */
create table private.sync_last_writers (
  table_id text not null,
  row_id uuid not null,
  field_name text not null,
  user_id uuid references auth.users (id) on delete set null,
  operation_id uuid not null,
  primary key (table_id, row_id, field_name)
);

alter table private.sync_last_writers enable row level security;

/**
 * Records a field writer and returns its predecessor to the apply transaction.
 */
create or replace function private.sync_last_writers__record (
  p_table_id text,
  p_row_id uuid,
  p_field_name text,
  p_operation_id uuid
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
  where table_id=p_table_id and row_id=p_row_id and field_name=p_field_name;
  insert into private.sync_last_writers(table_id,row_id,field_name,user_id,operation_id)
  values(p_table_id,p_row_id,p_field_name,auth.uid(),p_operation_id)
  on conflict(table_id,row_id,field_name) do update
  set user_id=excluded.user_id,operation_id=excluded.operation_id;
  return v_previous;
end;
$$;

revoke all on function private.sync_last_writers__record (text, uuid, text, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_last_writers__record (text, uuid, text, uuid) to authenticated;

/** Reads the previous field writer for a pending checked deletion. */
create or replace function private.sync_last_writers__get (
  p_table_id text,
  p_row_id uuid,
  p_field_name text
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
  where table_id=p_table_id and row_id=p_row_id and field_name=p_field_name;
  return v_previous;
end;
$$;

revoke all on function private.sync_last_writers__get (text, uuid, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_last_writers__get (text, uuid, text) to authenticated;
