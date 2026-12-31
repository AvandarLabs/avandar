drop function if exists "private"."sync_apply"(p_request jsonb);

  create table "private"."sync_last_writers" (
    "table_id" text not null,
    "row_id" uuid not null,
    "field_name" text not null,
    "user_id" uuid,
    "operation_id" uuid not null
      );


alter table "private"."sync_last_writers" enable row level security;


  create table "public"."sync_replaced_versions" (
    "id" uuid not null default gen_random_uuid(),
    "workspace_id" uuid,
    "table_id" text not null,
    "row_id" uuid not null,
    "field_name" text not null,
    "value" jsonb not null,
    "previous_user_id" uuid,
    "replacing_user_id" uuid not null,
    "operation_id" uuid not null,
    "created_at" timestamp with time zone not null default now(),
    "reviewed_at" timestamp with time zone
      );


alter table "public"."sync_replaced_versions" enable row level security;

CREATE UNIQUE INDEX sync_last_writers_pkey ON private.sync_last_writers USING btree (table_id, row_id, field_name);

CREATE INDEX sync_replaced_versions__record ON public.sync_replaced_versions USING btree (table_id, row_id);

CREATE INDEX sync_replaced_versions__reviewed ON public.sync_replaced_versions USING btree (reviewed_at) WHERE (reviewed_at IS NOT NULL);

CREATE UNIQUE INDEX sync_replaced_versions__unique_field ON public.sync_replaced_versions USING btree (replacing_user_id, operation_id, table_id, row_id, field_name);

CREATE UNIQUE INDEX sync_replaced_versions_pkey ON public.sync_replaced_versions USING btree (id);

alter table "private"."sync_last_writers" add constraint "sync_last_writers_pkey" PRIMARY KEY using index "sync_last_writers_pkey";

alter table "public"."sync_replaced_versions" add constraint "sync_replaced_versions_pkey" PRIMARY KEY using index "sync_replaced_versions_pkey";

alter table "private"."sync_last_writers" add constraint "sync_last_writers_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL not valid;

alter table "private"."sync_last_writers" validate constraint "sync_last_writers_user_id_fkey";

alter table "public"."sync_replaced_versions" add constraint "sync_replaced_versions__unique_field" UNIQUE using index "sync_replaced_versions__unique_field";

alter table "public"."sync_replaced_versions" add constraint "sync_replaced_versions_previous_user_id_fkey" FOREIGN KEY (previous_user_id) REFERENCES auth.users(id) ON DELETE CASCADE not valid;

alter table "public"."sync_replaced_versions" validate constraint "sync_replaced_versions_previous_user_id_fkey";

alter table "public"."sync_replaced_versions" add constraint "sync_replaced_versions_replacing_user_id_fkey" FOREIGN KEY (replacing_user_id) REFERENCES auth.users(id) ON DELETE CASCADE not valid;

alter table "public"."sync_replaced_versions" validate constraint "sync_replaced_versions_replacing_user_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_last_writers__get(p_table_id text, p_row_id uuid, p_field_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_last_writers__record(p_table_id text, p_row_id uuid, p_field_name text, p_operation_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__cleanup()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__readable(p_table_id text, p_row_id uuid, p_field_name text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__record(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_field_name text, p_value jsonb, p_previous_user_id uuid, p_operation_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__review()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.reviewed_at := coalesce(old.reviewed_at,clock_timestamp());
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_apply(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
 SET default_transaction_isolation TO 'repeatable read'
AS $function$
declare
  v_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_operation uuid;
  v_workspace uuid;
  v_digest text;
  v_claim jsonb;
  v_done boolean;
  v_reason text;
  v_change jsonb;
  v_requirement jsonb;
  v_changes jsonb := '[]';
  v_current jsonb;
  v_data jsonb;
  v_from jsonb;
  v_rows jsonb := '{}';
  v_read jsonb;
  v_table text;
  v_kind text;
  v_key uuid;
  v_pk text;
  v_rel oid;
  v_column record;
  v_field text;
  v_projection text;
  v_read_sql text;
  v_wire_projection text;
  v_columns text;
  v_values text;
  v_assignments text;
  v_upsert_assignments text;
  v_insert_columns text;
  v_insert_values text;
  v_count bigint;
  v_previous uuid;
  v_replay boolean;
  v_strict boolean;
  v_has_workspace boolean;
  v_workspace_required boolean;
  v_children jsonb;
  v_child jsonb;
  v_child_rows jsonb;
  v_child_digest text;
  v_child_changed boolean;
  v_child_snapshots jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  -- The setting above does not change a transaction that already started.
  if current_setting('transaction_isolation') not in ('repeatable read','serializable') then
    raise exception 'sync_apply requires repeatable read isolation' using errcode='25000';
  end if;
  if p_request is null or jsonb_typeof(p_request)<>'object' or
    jsonb_typeof(p_request->'operationId') is distinct from 'string' or
    (p_request->>'operationId') !~ v_uuid then
    raise exception 'Invalid sync operation' using errcode='22023';
  end if;
  v_operation := (p_request->>'operationId')::uuid;
  if p_request->'contract' is distinct from '1'::jsonb then
    return jsonb_build_object('operationId',v_operation,'status','update_required');
  end if;
  v_digest := encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
  -- Empty search_path, C lc_messages, and direct assignments are required by
  -- the private receipt helpers' explicit public.sync_apply caller checks.
  v_claim := private.sync_receipts__claim(v_operation,v_digest);
  if not (v_claim->>'digestMatches')::boolean then
    return jsonb_build_object('operationId',v_operation,'status','refused','reason','id_reused');
  end if;
  v_replay := not (v_claim->>'claimed')::boolean;
  if v_replay and v_claim->>'status'='refused' then
    return jsonb_build_object('operationId',v_operation,'status','refused','reason',v_claim->>'reason');
  elsif v_replay and v_claim->>'status'<>'accepted' then
    raise exception 'Operation is already in progress in this transaction' using errcode='55000';
  end if;

  begin
    if octet_length(p_request::text)>4194304 then
      raise exception using errcode='AV001',message='oversized_input';
    end if;
    if exists(select 1 from jsonb_object_keys(p_request) k where k not in
      ('contract','operationId','workspaceId','changes','requires')) then
      raise exception using errcode='AV001',message='unknown_field';
    end if;
    if not (p_request ? 'workspaceId') then
      raise exception using errcode='AV001',message='invalid_request';
    end if;
    if p_request->'workspaceId'<>'null'::jsonb and
      (jsonb_typeof(p_request->'workspaceId')<>'string' or p_request->>'workspaceId' !~ v_uuid) then
      raise exception using errcode='AV001',message='invalid_workspace';
    end if;
    v_workspace := (p_request->>'workspaceId')::uuid;
    if jsonb_typeof(p_request->'changes') is distinct from 'array' or
      jsonb_array_length(p_request->'changes') not between 1 and 1000 then
      raise exception using errcode='AV001',message='invalid_changes';
    end if;
    if p_request ? 'requires' and jsonb_typeof(p_request->'requires')<>'array' then
      raise exception using errcode='AV001',message='invalid_request';
    end if;

    -- Catalog validation precedes execution. Every identifier is quoted and
    -- every value is bound through jsonb_populate_record to its real SQL type.
    for v_change in select value from jsonb_array_elements(p_request->'changes') loop
      if jsonb_typeof(v_change)<>'object' then
        raise exception using errcode='AV001',message='invalid_change';
      end if;
      if exists(select 1 from jsonb_object_keys(v_change) k where k not in
        ('table','key','kind','data','from','onlyIfUnchanged','children')) then
        raise exception using errcode='AV001',message='unknown_field';
      end if;
      if not(v_change ?& array['table','key','kind']) then
        raise exception using errcode='AV001',message='invalid_change';
      end if;
      v_table := v_change->>'table';
      v_kind := v_change->>'kind';
      if v_kind is null or v_kind not in ('insert','update','delete','upsert') then
        raise exception using errcode='AV001',message='unsupported_kind';
      end if;
      if jsonb_typeof(v_change->'key')<>'string' or v_change->>'key' !~ v_uuid then
        raise exception using errcode='AV001',message='invalid_key';
      end if;
      v_key := (v_change->>'key')::uuid;
      select c.oid,a.attname into v_rel,v_pk from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
      join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
      where n.nspname='public' and c.relname=v_table and c.relkind in ('r','p')
        and a.atttypid='uuid'::regtype;
      -- The receipt already proves that these bytes were accepted. Only the
      -- caller's current right to read decides what a replay returns.
      if v_replay then
        if v_rel is not null and has_column_privilege(v_rel,v_pk,'SELECT') then
          v_changes := v_changes || jsonb_build_array(jsonb_build_object('table',v_table,'key',v_key,'pk',v_pk,'rel',v_rel));
        end if;
        continue;
      end if;
      if v_rel is null then raise exception using errcode='AV001',message='unsupported_table'; end if;
      if not has_any_column_privilege(v_rel,'INSERT,UPDATE') and not has_table_privilege(v_rel,'DELETE') then
        raise exception using errcode='AV001',message='table_not_writable';
      end if;
      v_data := coalesce(v_change->'data','{}'::jsonb);
      v_from := coalesce(v_change->'from','{}'::jsonb);
      if jsonb_typeof(v_data)<>'object' or jsonb_typeof(v_from)<>'object' or
        (v_kind in ('insert','update','upsert') and v_data='{}'::jsonb) or
        (v_change ? 'onlyIfUnchanged' and jsonb_typeof(v_change->'onlyIfUnchanged')<>'boolean') then
        raise exception using errcode='AV001',message='invalid_data';
      end if;
      if v_data ? v_pk and (v_data->>v_pk)::uuid is distinct from v_key then
        raise exception using errcode='AV001',message='key_mismatch';
      end if;
      select count(*)>0,coalesce(bool_or(attnotnull),false)
        into v_has_workspace,v_workspace_required
        from pg_catalog.pg_attribute
        where attrelid=v_rel and attname='workspace_id' and not attisdropped;
      if v_workspace_required and v_workspace is null then
        raise exception using errcode='AV001',message='invalid_workspace';
      end if;
      if v_has_workspace and v_workspace is not null then
        if v_kind in ('insert','upsert') and v_data ? 'workspace_id' and v_data->>'workspace_id' is distinct from v_workspace::text then
          raise exception using errcode='AV001',message='workspace_mismatch';
        end if;
        if v_kind in ('insert','upsert') then v_data := v_data || jsonb_build_object('workspace_id',v_workspace); end if;
      end if;
      if v_kind in ('insert','upsert') then v_data := v_data || jsonb_build_object(v_pk,v_key); end if;
      for v_field in select jsonb_object_keys(v_data || v_from) loop
        select a.attnum,a.atttypid,a.attgenerated,a.attidentity into v_column
          from pg_catalog.pg_attribute a where a.attrelid=v_rel and a.attname=v_field and a.attnum>0 and not a.attisdropped;
        if not found or not has_column_privilege(v_rel,v_field,'SELECT') then
          raise exception using errcode='AV001',message='unknown_field';
        end if;
        if v_data ? v_field and (v_column.attgenerated<>'' or v_column.attidentity='a' or
          (v_kind='insert' and not has_column_privilege(v_rel,v_field,'INSERT')) or
          (v_kind='update' and not has_column_privilege(v_rel,v_field,'UPDATE'))) then
          raise exception using errcode='AV001',message='unknown_field';
        end if;
        if v_data ? v_field and v_column.atttypid in ('text'::regtype,'varchar'::regtype,'uuid'::regtype,'timestamptz'::regtype,'timestamp'::regtype,'date'::regtype)
          and jsonb_typeof(v_data->v_field) not in ('string','null') then
          raise exception using errcode='AV001',message='invalid_data';
        end if;
        if v_data ? v_field and v_data->v_field<>'null'::jsonb and v_column.atttypid in ('timestamptz'::regtype,'timestamp'::regtype,'date'::regtype) and
          (not isfinite((v_data->>v_field)::timestamptz) or (v_data->>v_field)::timestamptz<'0001-01-01 UTC'::timestamptz or (v_data->>v_field)::timestamptz>='10000-01-01 UTC'::timestamptz) then
          raise exception using errcode='AV001',message='invalid_data';
        end if;
      end loop;
      if v_kind='update' and v_workspace is not null and v_data ? 'workspace_id'
         and (v_data->>'workspace_id')::uuid is distinct from v_workspace then
        raise exception using errcode='AV001',message='workspace_mismatch';
      end if;
      if exists(select 1 from jsonb_array_elements(v_changes) c where c->>'table'=v_table and c->>'key'=v_key::text) then
        raise exception using errcode='AV001',message='duplicate_key';
      end if;
      v_changes := v_changes || jsonb_build_array(v_change || jsonb_build_object('key',v_key,'data',v_data,'pk',v_pk,'rel',v_rel,'hasWorkspace',v_has_workspace));
    end loop;

    -- Serialize apply requests in canonical table/key order, including
    -- absent keys. Ordinary writes do not take these advisory locks. A row
    -- that changed after this transaction's snapshot raises 40001 here.
    if not v_replay then
      for v_requirement in
        select value from jsonb_array_elements(v_changes || coalesce(p_request->'requires','[]'))
        order by value->>'table' collate "C",value->>'key' collate "C"
      loop
        perform pg_advisory_xact_lock(hashtextextended((v_requirement->>'table')||':'||(v_requirement->>'key'),0));
        select c.oid,a.attname into v_rel,v_pk from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid=c.relnamespace
        join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
        join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
        where n.nspname='public' and c.relname=v_requirement->>'table'
          and c.relkind in ('r','p') and a.atttypid='uuid'::regtype;
        if v_rel is not null and has_any_column_privilege(v_rel,'UPDATE') then
          execute format('select %I from public.%I where %I=$1 for update',v_pk,v_requirement->>'table',v_pk)
            using (v_requirement->>'key')::uuid;
        end if;
      end loop;
      for v_requirement in select value from jsonb_array_elements(coalesce(p_request->'requires','[]')) loop
        if jsonb_typeof(v_requirement)<>'object' or
          exists(select 1 from jsonb_object_keys(v_requirement) k where k not in ('table','key','from')) or
          jsonb_typeof(v_requirement->'key') is distinct from 'string' or v_requirement->>'key' !~ v_uuid then
          raise exception using errcode='AV001',message='invalid_requirement';
        end if;
        v_table := v_requirement->>'table';
        v_key := (v_requirement->>'key')::uuid;
        select c.oid,a.attname into v_rel,v_pk from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid=c.relnamespace
        join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
        join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
        where n.nspname='public' and c.relname=v_table and c.relkind in ('r','p') and a.atttypid='uuid'::regtype;
        if v_rel is null or jsonb_typeof(v_requirement->'from') is distinct from 'object' then
          raise exception using errcode='AV001',message='invalid_requirement';
        end if;
        if v_requirement->'from'='{}'::jsonb or exists(
          select 1 from jsonb_object_keys(v_requirement->'from') k where not exists(
            select 1 from pg_catalog.pg_attribute a where a.attrelid=v_rel and a.attname=k
              and a.attnum>0 and not a.attisdropped and has_column_privilege(v_rel,a.attnum,'SELECT')
          )) then raise exception using errcode='AV001',message='invalid_requirement'; end if;
        select string_agg(format('%I',key),',') into v_projection from jsonb_object_keys(v_requirement->'from') key;
        execute format('select to_jsonb(r) from (select %s from public.%I where %I=$1) r',v_projection,v_table,v_pk)
          into v_current using v_key;
        execute format('select to_jsonb(r) from (select %s from jsonb_populate_record(null::public.%I,$1)) r',v_projection,v_table)
          into v_from using v_requirement->'from';
        if v_current is null or v_current<>v_from then raise exception using errcode='AV001',message='changed'; end if;
      end loop;
    end if;

    for v_change in select value from jsonb_array_elements(v_changes) where not v_replay loop
      v_table := v_change->>'table'; v_key := (v_change->>'key')::uuid;
      v_pk := v_change->>'pk'; v_rel := (v_change->>'rel')::oid;
      v_kind := v_change->>'kind'; v_data := v_change->'data';
      select string_agg(format('t.%I',attname),',' order by attnum) into v_projection
        from pg_catalog.pg_attribute where attrelid=v_rel and attnum>0 and not attisdropped
          and has_column_privilege(v_rel,attnum,'SELECT');
      v_current := null;
      -- The ordered pass already locked all rows the caller can update.
      -- FOR UPDATE applies UPDATE policies as well as SELECT and would hide
      -- rows the caller can read and delete but cannot update.
      v_read_sql := format('select to_jsonb(r) from (select %s from public.%I as t where %I=$1 %s) r',
        v_projection,v_table,v_pk,
        case when (v_change->>'hasWorkspace')::boolean and v_workspace is not null then 'and workspace_id=$2' else '' end);
      execute v_read_sql into v_current using v_key,v_workspace;
      if v_kind='upsert' then
        v_kind := case when v_current is null then 'insert' else 'update' end;
        if v_kind='update' then v_data := v_data-v_pk; end if;
      end if;
      if v_kind in ('update','delete') and v_current is null then
        v_reason := 'unavailable';
        if to_regprocedure('private.sync_missing_reason(text,uuid)') is not null then
          v_reason := private.sync_missing_reason(v_table,v_key);
        end if;
        raise exception using errcode='AV001',message=case when v_reason='deleted' then 'deleted' else 'unavailable' end;
      end if;
      if v_kind='insert' and v_current is not null then raise exception using errcode='AV001',message='conflict'; end if;
      v_from := coalesce(v_change->'from','{}'::jsonb);
      if v_from<>'{}'::jsonb then
        select string_agg(format('%I',key),',') into v_columns from jsonb_object_keys(v_from) key;
        execute format('select to_jsonb(r) from (select %s from jsonb_populate_record(null::public.%I,$1)) r',v_columns,v_table) into v_from using v_from;
      end if;
      v_strict := coalesce((v_change->>'onlyIfUnchanged')::boolean,false);
      if v_strict and (v_from='{}'::jsonb or v_current is distinct from v_from) then
        raise exception using errcode='AV001',message='changed';
      end if;
      v_child_changed := false;
      v_child_snapshots := '{}'::jsonb;
      v_children := coalesce(v_change->'children','[]'::jsonb);
      if jsonb_typeof(v_children)<>'array' then raise exception using errcode='AV001',message='invalid_children'; end if;
      for v_child in select value from jsonb_array_elements(v_children) loop
        if jsonb_typeof(v_child)<>'object' or not v_child ?& array['table','column','digest']
          or v_child-array['table','column','digest']<>'{}'::jsonb
          or jsonb_typeof(v_child->'digest')<>'string'
          or v_child->>'digest' !~ '^[a-f0-9]{64}$'
          or v_child_snapshots ? (v_child->>'table') then
          raise exception using errcode='AV001',message='invalid_children';
        end if;
        if not exists(select 1 from pg_catalog.pg_constraint c
          join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
          join pg_catalog.pg_class t on t.oid=c.conrelid join pg_catalog.pg_namespace n on n.oid=t.relnamespace
          where c.contype='f' and c.confrelid=v_rel and array_length(c.conkey,1)=1
            and n.nspname='public' and t.relname=v_child->>'table' and a.attname=v_child->>'column') then
          raise exception using errcode='AV001',message='invalid_children';
        end if;
        -- Locks can be narrower than reads when the child has different
        -- update and select policies. Compare the caller's full read. The
        -- cascade raises 40001 for any child that changed or arrived later.
        if has_any_column_privilege(format('public.%I',v_child->>'table'),'UPDATE') then
          execute format('select 1 from public.%I where %I=$1 order by ctid for update',
            v_child->>'table',v_child->>'column') using v_key;
        end if;
        execute format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text collate "C"),''[]''::jsonb)
                        from public.%I r where %I=$1',v_child->>'table',v_child->>'column')
          into v_child_rows using v_key;
        v_child_snapshots := v_child_snapshots || jsonb_build_object(v_child->>'table',v_child_rows);
        v_child_digest := encode(sha256(convert_to(v_child_rows::text,'UTF8')),'hex');
        if v_child->>'digest' is distinct from v_child_digest then
          v_child_changed := true;
          if v_strict then raise exception using errcode='AV001',message='changed'; end if;
        end if;
      end loop;
      if v_kind='delete' then
        if not has_table_privilege(v_rel,'DELETE') then
          raise exception using errcode='AV001',message='forbidden';
        end if;
        select k into v_field from jsonb_object_keys(v_from) k
        where v_current->k is distinct from v_from->k order by k collate "C" limit 1;
        if v_child_changed or v_field is not null then
          -- A conflict on any part keeps the parent and all of its children
          -- together, including children whose own digest still matched.
          for v_child in select value from jsonb_array_elements(v_children) loop
            v_done := private.sync_replaced_versions__record(
              v_workspace,v_table,v_key,'children:'||(v_child->>'table'),
              v_child_snapshots->(v_child->>'table'),null,v_operation);
          end loop;
          v_previous := private.sync_last_writers__get(v_table,v_key,coalesce(v_field,v_pk));
          v_done := private.sync_replaced_versions__record(v_workspace,v_table,v_key,'$row',v_current,v_previous,v_operation);
        end if;
        if to_regprocedure('private.sync_before_delete(text,uuid)') is not null then
          perform private.sync_before_delete(v_table,v_key);
        end if;
        -- A caller may delete rows that FOR UPDATE cannot lock. The snapshot
        -- protects those from other writers. This predicate refuses a row that
        -- a deletion hook changed. Compare only columns the caller can read.
        execute format('delete from public.%I as t where %I=$1
          and (select to_jsonb(r) from (select %s) r)=$2',
          v_table,v_pk,v_projection) using v_key,v_current;
        get diagnostics v_count=row_count;
      else
        v_columns := ''; v_values := ''; v_assignments := ''; v_upsert_assignments := '';
        for v_field in select k from jsonb_object_keys(v_data) k order by k collate "C" loop
          if not has_column_privilege(v_rel,v_field,upper(v_kind)) then
            raise exception using errcode='AV001',message='forbidden';
          end if;
          v_columns := concat_ws(',',nullif(v_columns,''),format('%I',v_field));
          v_values := concat_ws(',',nullif(v_values,''),format('r.%I',v_field));
          v_assignments := concat_ws(',',nullif(v_assignments,''),format('%I=r.%I',v_field,v_field));
          if v_field<>v_pk then
            v_upsert_assignments := concat_ws(',',nullif(v_upsert_assignments,''),format('%I=excluded.%I',v_field,v_field));
          end if;
        end loop;
        if v_change->>'kind'='upsert' then
          select string_agg(format('%I',k),',' order by k collate "C"),
            string_agg(format('r.%I',k),',' order by k collate "C")
            into v_insert_columns,v_insert_values from jsonb_object_keys(v_change->'data') k;
          -- Only update the row observed while computing replacement values.
          -- The key can belong to a row the caller cannot read or one in
          -- another workspace. Then the observed row is null and nothing
          -- matches, so the conflict action changes nothing.
          execute format('insert into public.%I as t (%s)
            select %s from jsonb_populate_record(null::public.%I,$1) r
            on conflict(%I) do update set %s
            where (select to_jsonb(r) from (select %s) r)=$3 %s',
            v_table,v_insert_columns,v_insert_values,v_table,v_pk,
            coalesce(nullif(v_upsert_assignments,''),format('%I=excluded.%I',v_pk,v_pk)),
            v_projection,
            case when (v_change->>'hasWorkspace')::boolean and v_workspace is not null
              then 'and t.workspace_id=$2' else '' end)
          using v_change->'data',v_workspace,v_current;
        elsif v_kind='insert' then
          execute format('insert into public.%I(%s) select %s from jsonb_populate_record(null::public.%I,$1) r',v_table,v_columns,v_values,v_table) using v_data;
        else
          execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I,$1) r where t.%I=$2',v_table,v_assignments,v_table,v_pk) using v_data,v_key;
        end if;
        get diagnostics v_count=row_count;
      end if;
      if v_count<>1 then raise exception using errcode='AV001',message='unavailable'; end if;
      if v_kind<>'delete' then
        -- A trigger can keep the stored value, for example the time of a first
        -- review. Only a value that really changed has a new writer, and only
        -- that value was replaced.
        execute v_read_sql into v_read using v_key,v_workspace;
        for v_field in select k from jsonb_object_keys(v_data) k order by k collate "C" loop
          if v_kind='insert' or v_read->v_field is distinct from v_current->v_field then
            v_previous := private.sync_last_writers__record(v_table,v_key,v_field,v_operation);
            if v_kind='update' and v_from ? v_field and v_current->v_field is distinct from v_from->v_field then
              v_done := private.sync_replaced_versions__record(v_workspace,v_table,v_key,v_field,v_current->v_field,v_previous,v_operation);
            end if;
          end if;
        end loop;
      end if;
    end loop;
    -- Deferred FK, uniqueness and constraint triggers must fail inside the
    -- write subtransaction, before an accepted receipt can become durable.
    if not v_replay then set constraints all immediate; end if;

    -- Both first delivery and replay return the final state. A later change
    -- or a deferred trigger may have rewritten or hidden an earlier row.
    for v_change in select value from jsonb_array_elements(v_changes) loop
      v_table := v_change->>'table'; v_key := (v_change->>'key')::uuid;
      v_pk := v_change->>'pk'; v_rel := (v_change->>'rel')::oid;
      select string_agg(case when atttypid in ('int8'::regtype,'numeric'::regtype)
          then format('%I::text as %I',attname,attname) else format('%I',attname) end,',' order by attnum)
        into v_wire_projection from pg_catalog.pg_attribute
        where attrelid=v_rel and attnum>0 and not attisdropped
          and has_column_privilege(v_rel,attnum,'SELECT');
      execute format('select to_jsonb(r) from (select %s from public.%I where %I=$1) r',v_wire_projection,v_table,v_pk) into v_read using v_key;
      v_rows := jsonb_set(v_rows,array[v_table],coalesce(v_rows->v_table,'[]'::jsonb)||case when v_read is null then '[]'::jsonb else jsonb_build_array(v_read) end);
    end loop;
  exception
    when sqlstate 'AV001' then get stacked diagnostics v_reason=message_text;
    when insufficient_privilege then v_reason := 'forbidden';
    when unique_violation then v_reason := 'conflict';
    when foreign_key_violation then v_reason := 'invalid_reference';
    when check_violation or raise_exception then v_reason := 'constraint_violation';
    when not_null_violation or invalid_parameter_value or invalid_text_representation or numeric_value_out_of_range
      or invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value
      or string_data_right_truncation or string_data_length_mismatch then v_reason := 'invalid_data';
  end;
  if v_replay then
    return jsonb_build_object('operationId',v_operation,'status','accepted','rows',case when v_reason is null then v_rows else '{}'::jsonb end);
  end if;
  v_done := private.sync_receipts__settle(v_operation,v_digest,case when v_reason is null then 'accepted' else 'refused' end,v_reason);
  if v_reason is not null then
    return jsonb_build_object('operationId',v_operation,'status','refused','reason',v_reason);
  end if;
  return jsonb_build_object('operationId',v_operation,'status','accepted','rows',v_rows);
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_receipts__claim(p_operation_id uuid, p_request_digest text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid ();
  v_stack text;
  v_existing record;
begin
  get diagnostics v_stack = pg_context;

  -- `search_path = ''` guarantees Postgres always schema-qualifies the caller.
  -- Because `sync_apply` invokes this helper via PL/pgSQL assignment, line 2
  -- is directly the caller frame with no intervening SQL text frame.
  -- The database must use lc_messages = 'C' (the managed default), because
  -- PostgreSQL formats PG_CONTEXT in the server message locale.
  if split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct receipt helper access is not permitted'
      using errcode = '42501';
  end if;

  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_operation_id is null
    or p_request_digest is null
    or p_request_digest !~ '^[0-9a-f]{64}$'
  then
    raise exception 'Invalid receipt claim parameters'
      using errcode = '22023';
  end if;

  -- `sync_apply` runs in REPEATABLE READ or stronger. A copy of this request
  -- that commits after the snapshot began makes this insert raise 40001. The
  -- caller rolls back, sends the same bytes again and finds the receipt.
  insert into private.sync_receipts (
    user_id,
    operation_id,
    request_digest,
    status
  )
  values (
    v_uid,
    p_operation_id,
    p_request_digest,
    'pending'
  )
  on conflict (user_id, operation_id) do nothing;

  if found then
    perform private.sync_replaced_versions__cleanup();
    return jsonb_build_object(
      'claimed', true,
      'status', 'pending',
      'reason', null,
      'digestMatches', true
    );
  end if;

  select
    r.request_digest,
    r.status,
    r.reason
  into strict v_existing
  from private.sync_receipts r
  where
    r.user_id = v_uid and
    r.operation_id = p_operation_id
  for share;

  return jsonb_build_object(
    'claimed', false,
    'status', v_existing.status,
    'reason', v_existing.reason,
    'digestMatches', v_existing.request_digest = p_request_digest
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_receipts__settle(p_operation_id uuid, p_request_digest text, p_status text, p_reason text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid ();
  v_stack text;
begin
  get diagnostics v_stack = pg_context;

  if split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct receipt helper access is not permitted'
      using errcode = '42501';
  end if;

  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_operation_id is null
    or p_request_digest is null
    or p_request_digest !~ '^[0-9a-f]{64}$'
    or p_status is null
    or p_status not in ('accepted', 'refused')
  then
    raise exception 'Invalid receipt settlement parameters'
      using errcode = '22023';
  end if;

  update private.sync_receipts
  set
    status = p_status,
    reason = p_reason,
    updated_at = now()
  where
    user_id = v_uid and
    operation_id = p_operation_id and
    request_digest = p_request_digest and
    status = 'pending';

  if not found then
    raise exception 'No pending receipt to settle'
      using errcode = '22023';
  end if;

  return true;
end;
$function$
;

grant select on table "public"."sync_replaced_versions" to "authenticated";

grant delete on table "public"."sync_replaced_versions" to "service_role";

grant insert on table "public"."sync_replaced_versions" to "service_role";

grant select on table "public"."sync_replaced_versions" to "service_role";

grant update on table "public"."sync_replaced_versions" to "service_role";


  create policy "sync_replaced_versions__review"
  on "public"."sync_replaced_versions"
  as permissive
  for update
  to authenticated
using ((((reviewed_at IS NULL) OR (reviewed_at > (now() - '30 days'::interval))) AND ((auth.uid() = previous_user_id) OR (auth.uid() = replacing_user_id)) AND private.sync_replaced_versions__readable(table_id, row_id, field_name)))
with check ((((reviewed_at IS NULL) OR (reviewed_at > (now() - '30 days'::interval))) AND ((auth.uid() = previous_user_id) OR (auth.uid() = replacing_user_id)) AND private.sync_replaced_versions__readable(table_id, row_id, field_name)));



  create policy "sync_replaced_versions__select"
  on "public"."sync_replaced_versions"
  as permissive
  for select
  to authenticated
using ((((reviewed_at IS NULL) OR (reviewed_at > (now() - '30 days'::interval))) AND ((auth.uid() = previous_user_id) OR (auth.uid() = replacing_user_id)) AND private.sync_replaced_versions__readable(table_id, row_id, field_name)));


CREATE TRIGGER tr__sync_replaced_versions__review BEFORE UPDATE ON public.sync_replaced_versions FOR EACH ROW EXECUTE FUNCTION private.sync_replaced_versions__review();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges (reviewed_at) on table public.sync_replaced_versions from public, anon, authenticated, service_role;
grant UPDATE (reviewed_at) on table public.sync_replaced_versions to "authenticated";
revoke all privileges on function private.sync_last_writers__get(p_table_id text, p_row_id uuid, p_field_name text) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_last_writers__get(p_table_id text, p_row_id uuid, p_field_name text) to "authenticated";
revoke all privileges on function private.sync_last_writers__record(p_table_id text, p_row_id uuid, p_field_name text, p_operation_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_last_writers__record(p_table_id text, p_row_id uuid, p_field_name text, p_operation_id uuid) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__cleanup() from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_replaced_versions__readable(p_table_id text, p_row_id uuid, p_field_name text) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_replaced_versions__readable(p_table_id text, p_row_id uuid, p_field_name text) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__record(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_field_name text, p_value jsonb, p_previous_user_id uuid, p_operation_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_replaced_versions__record(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_field_name text, p_value jsonb, p_previous_user_id uuid, p_operation_id uuid) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__review() from public, anon, authenticated, service_role;
revoke all privileges on function public.sync_apply(p_request jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.sync_apply(p_request jsonb) to "authenticated";
