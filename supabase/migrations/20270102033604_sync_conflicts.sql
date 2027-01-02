drop trigger if exists "tr__sync_replaced_versions__review" on "public"."sync_replaced_versions";

drop policy "sync_replaced_versions__review" on "public"."sync_replaced_versions";

drop policy "sync_replaced_versions__select" on "public"."sync_replaced_versions";

alter table "public"."sync_replaced_versions" drop constraint "sync_replaced_versions__unique_field";

drop function if exists "private"."sync_deletion_evidence__allows"(p_user_id uuid, p_table_id text, p_row_id uuid);

drop function if exists "private"."sync_missing_reason"(table_id text, row_id uuid);

drop function if exists "private"."sync_replaced_versions__readable"(p_table_id text, p_row_id uuid, p_field_name text);

alter table "private"."sync_deletion_evidence" drop constraint "sync_deletion_evidence_pkey";

drop index if exists "private"."sync_deletion_evidence_pkey";

drop index if exists "public"."sync_replaced_versions__unique_field";

alter table "private"."sync_deletion_evidence" add column "id" uuid not null default gen_random_uuid();

alter table "private"."sync_deletion_evidence" add column "position" bigint generated always as identity not null;

alter table "public"."sync_replaced_versions" add column "deletion_id" uuid;

CREATE UNIQUE INDEX sync_deletion_evidence__deletion ON private.sync_deletion_evidence USING btree (table_id, row_id, workspace_id, deleted_at) NULLS NOT DISTINCT;

CREATE INDEX sync_replaced_versions__deletion ON public.sync_replaced_versions USING btree (deletion_id) WHERE (deletion_id IS NOT NULL);

CREATE UNIQUE INDEX sync_deletion_evidence_pkey ON private.sync_deletion_evidence USING btree (id);

CREATE UNIQUE INDEX sync_replaced_versions__unique_field ON public.sync_replaced_versions USING btree (replacing_user_id, operation_id, table_id, row_id, field_name, previous_user_id) NULLS NOT DISTINCT;

alter table "private"."sync_deletion_evidence" add constraint "sync_deletion_evidence_pkey" PRIMARY KEY using index "sync_deletion_evidence_pkey";

alter table "private"."sync_deletion_evidence" add constraint "sync_deletion_evidence__deletion" UNIQUE using index "sync_deletion_evidence__deletion";

alter table "public"."sync_replaced_versions" add constraint "sync_replaced_versions__unique_field" UNIQUE using index "sync_replaced_versions__unique_field";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_access__exists(p_workspace_id uuid, p_table_id text, p_row_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_key name := private.sync_access__key_column (p_table_id);
  v_exists boolean;
begin
  if v_key is null then
    return false;
  end if;
  execute format(
    $query$
      select exists (
        select 1
        from public.%I t
        where
          t.%I = $1 and
          private.sync_access__workspace_id ($2, to_jsonb(t)) is not distinct from $3
      )
    $query$,
    p_table_id,
    v_key
  )
  into v_exists
  using p_row_id, p_table_id, p_workspace_id;
  return v_exists;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__allows(p_user_id uuid, p_proof private.sync_deletion_evidence)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_type public.resource_type := private.sync_access__resource_type (p_proof.table_id);
  v_past jsonb := '{"past": {}}';
  v_facts jsonb;
  v_has_datasets boolean;
  v_has_datasets_now boolean;
  v_was_open boolean;
  v_is_open boolean;
  v_layout_id uuid := (p_proof.facts ->> 'layout_id')::uuid;
  v_dataset_ids uuid[];
begin
  if p_proof.workspace_id is not null then
    select jsonb_build_object('past', jsonb_build_object(
      'is_owner', r.workspace_owner_id = p_user_id,
      'app_roles', case when wm.updated_at < p_proof.deleted_at
        then r.app_roles -> wm.role_group_id::text
      end
    ))
    into v_past
    from public.workspace_memberships wm
    left join private.sync_deletion_roles r on
      r.workspace_id = wm.workspace_id and
      r.deleted_at = p_proof.deleted_at
    where
      wm.workspace_id = p_proof.workspace_id and
      wm.user_id = p_user_id and
      wm.created_at <= p_proof.deleted_at;

    if not found then
      return false;
    end if;
  end if;

  if v_type is not null then
    v_facts := private.sync_deletion_evidence__facts_for (
      p_user_id, p_proof.facts -> 'resource', p_proof.deleted_at
    );
    v_was_open := private.util__person_may_select_resource (
      p_user_id, v_type, v_facts || v_past
    );
    v_is_open := private.util__person_may_select_resource (
      p_user_id, v_type, v_facts
    );
  else
    select
      count(*) > 0,
      coalesce(bool_or(private.sync_access__dataset_allows (
        p_user_id, p_proof.table_id, private.sync_deletion_evidence__facts_for (
          p_user_id,
          coalesce(d -> 'facts', gone.facts -> 'resource'),
          p_proof.deleted_at
        ) || v_past
      )), false),
      coalesce(bool_or(private.sync_access__dataset_allows (
        p_user_id, p_proof.table_id, coalesce(
          live.facts,
          private.sync_deletion_evidence__facts_for (
            p_user_id, gone.facts -> 'resource', gone.deleted_at
          )
        )
      )), false)
    into v_has_datasets, v_was_open, v_is_open
    from jsonb_array_elements(p_proof.facts -> 'datasets') d
    left join lateral private.sync_deletion_evidence__followed (
      p_proof, 'datasets', (d ->> 'id')::uuid
    ) gone on true
    left join lateral (
      select private.util__resource_access_facts ('dataset', ds.id) as facts
      from public.datasets ds
      where
        ds.id = (d ->> 'id')::uuid and
        ds.workspace_id = p_proof.workspace_id and
        d ? 'facts' and
        gone.id is null
    ) live on true;
    v_has_datasets_now := v_has_datasets;
    v_dataset_ids := private.sync_deletion_evidence__live_layout_datasets (
      p_proof, v_layout_id
    );
    if v_dataset_ids is not null then
      v_has_datasets_now := cardinality(v_dataset_ids) > 0;
      v_is_open := exists (
        select 1
        from unnest(v_dataset_ids) d (id)
        where private.sync_access__dataset_allows (
          p_user_id,
          p_proof.table_id,
          private.util__resource_access_facts ('dataset', d.id)
        )
      );
    end if;
  end if;

  return private.sync_access__allows (
    p_user_id, p_proof.table_id, p_proof.workspace_id, p_proof.owner_id,
    v_has_datasets, v_was_open, v_past -> 'past'
  ) and private.sync_access__allows (
    p_user_id, p_proof.table_id, p_proof.workspace_id, p_proof.owner_id,
    v_has_datasets_now, v_is_open
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__answerable(p_user_id uuid, p_proof private.sync_deletion_evidence)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select (p_proof.facts ->> 'deleted_by')::uuid = p_user_id or
    not (
      private.sync_access__exists (
        p_proof.workspace_id, p_proof.table_id, p_proof.row_id
      ) or
      exists (
        select 1
        from private.sync_deletion_evidence later
        where
          later.table_id = p_proof.table_id and
          later.row_id = p_proof.row_id and
          later.workspace_id is not distinct from p_proof.workspace_id and
          later.position > p_proof.position
      )
    );
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__erase_versions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.sync_replaced_versions v
  using erased e
  where v.deletion_id = e.id;

  delete from public.sync_replaced_versions v
  using (
    select
      k.id,
      named.workspace_id,
      named.deleted_at,
      c.table_id,
      (k.value -> 0 ->> private.sync_access__key_column (c.table_id))::uuid as row_id
    from public.sync_replaced_versions k
    inner join private.sync_deletion_evidence named on named.id = k.deletion_id
    cross join lateral (select split_part(k.field_name, ':', 2) as table_id) c
    where
      k.field_name like 'children:%' and
      k.workspace_id in (select e.workspace_id from erased e)
  ) part
  inner join erased e on
    e.table_id = part.table_id and
    e.row_id = part.row_id and
    e.workspace_id = part.workspace_id and
    e.deleted_at = part.deleted_at
  where v.id = part.id;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__followed(p_proof private.sync_deletion_evidence, p_table_id text, p_row_id uuid)
 RETURNS private.sync_deletion_evidence
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select e.*
  from private.sync_deletion_evidence e
  where
    e.table_id = p_table_id and
    e.row_id = p_row_id and
    e.workspace_id = p_proof.workspace_id and
    (
      e.deleted_at = p_proof.deleted_at or
      e.position > p_proof.position
    )
  order by e.position
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__live_layout_datasets(p_proof private.sync_deletion_evidence, p_layout_id uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_gone_layout private.sync_deletion_evidence;
begin
  v_gone_layout := private.sync_deletion_evidence__followed (
    p_proof, 'crosswalks__layouts', p_layout_id
  );
  if v_gone_layout.id is null and exists (
    select 1
    from public.crosswalks__layouts l
    where
      l.id = p_layout_id and
      l.workspace_id = p_proof.workspace_id
  ) then
    return private.sync_access__dataset_ids (
      'crosswalks__layouts',
      jsonb_build_object('id', p_layout_id)
    );
  end if;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_missing_reason(workspace_id uuid, table_id text, row_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  if exists (
    select 1
    from private.sync_deletion_evidence e
    where
      e.table_id = sync_missing_reason.table_id and
      e.row_id = sync_missing_reason.row_id and
      (
        e.workspace_id = sync_missing_reason.workspace_id or
        e.workspace_id is null or
        sync_missing_reason.workspace_id is null
      ) and
      private.sync_deletion_evidence__answerable (auth.uid (), e) and
      private.sync_deletion_evidence__allows (auth.uid (), e)
  ) then
    return 'deleted';
  end if;
  return 'unavailable';
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_read_scope(p_table_id text, p_row jsonb)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case when private.sync_access__rule (p_table_id) is not null then
    jsonb_build_array(
      private.sync_access__owner_id (p_row),
      case private.sync_access__rule (p_table_id)
        when 'resource' then to_jsonb(p_row ->> 'id')
        when 'layout' then to_jsonb(coalesce(p_row ->> 'layout_id', p_row ->> 'id'))
        else (
          select jsonb_agg(d.id order by d.id)
          from unnest(private.sync_access__dataset_ids (p_table_id, p_row)) d (id)
        )
      end
    )::text
  end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_record__key(p_table_id text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select a.attname::text
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  join pg_catalog.pg_index i on i.indrelid=c.oid and i.indisprimary and i.indnkeyatts=1
  join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=i.indkey[0]
  where n.nspname='public' and c.relname=p_table_id and c.relkind in ('r','p')
    and a.atttypid='uuid'::regtype;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_record__visible(p_table_id text, p_row_id uuid, p_workspace_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__close(p_table_id text, p_row_id uuid)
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
  delete from public.sync_replaced_versions
  where table_id=p_table_id and row_id=p_row_id and deletion_id is null;
  delete from private.sync_last_writers
  where table_id=p_table_id and row_id=p_row_id;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__discard(p_table_id text, p_row_id uuid, p_operation_id uuid)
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
  delete from public.sync_replaced_versions
  where table_id=p_table_id and row_id=p_row_id and operation_id=p_operation_id
    and replacing_user_id=auth.uid() and deletion_id is null;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__erase_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.sync_replaced_versions v
  where
    v.table_id = 'comments' and
    v.row_id = new.id and
    v.workspace_id = new.workspace_id and
    v.deletion_id is null;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__readable(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_field_name text, p_value jsonb, p_deletion_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__record_children(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_child_table_id text, p_rows jsonb, p_operation_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__remove_unproven()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  execute format('delete from public.sync_replaced_versions v using removed r
    where v.table_id=$1 and v.row_id=r.%I and v.deletion_id is null',
    private.sync_record__key(tg_table_name)) using tg_table_name;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__scope_sql()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case
    when to_regprocedure('private.sync_read_scope(text,jsonb)') is not null
      then 'private.sync_read_scope($4,r.body)'
    else '''''::text'
  end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_version_access(workspace_id uuid, table_id text, row_id uuid, deletion_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function private\.sync_replaced_versions__readable\(uuid,text,uuid,text,jsonb,uuid\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  if deletion_id is null then
    return case when private.sync_access__exists (workspace_id, table_id, row_id)
      then 'live'
    end;
  end if;
  return (
    select case
      when auth.uid () = any (e.previous_writer_ids) or
        auth.uid () = (e.facts ->> 'deleted_by')::uuid then 'participant'
      else 'reader'
    end
    from private.sync_deletion_evidence named
    inner join private.sync_deletion_evidence e on e.deleted_at = named.deleted_at
    where
      named.id = sync_version_access.deletion_id and
      e.table_id = sync_version_access.table_id and
      e.row_id = sync_version_access.row_id and
      e.workspace_id is not distinct from sync_version_access.workspace_id and
      private.sync_deletion_evidence__allows (auth.uid (), e)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_access__workspace_id(p_table_id text, p_row jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if p_table_id = 'workspaces' then
    return p_row ->> 'id';
  elsif p_table_id = 'role_group_app_roles' then
    return (
      select rg.workspace_id
      from public.role_groups rg
      where rg.id = (p_row ->> 'role_group_id')::uuid
    );
  elsif p_table_id = 'user_group_memberships' then
    return (
      select ug.workspace_id
      from public.user_groups ug
      where ug.id = (p_row ->> 'user_group_id')::uuid
    );
  elsif p_table_id = 'data_pages__publish_settings' then
    return (
      select d.workspace_id
      from public.dashboards d
      where d.id = (p_row ->> 'data_page_id')::uuid
    );
  end if;
  return p_row ->> 'workspace_id';
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_deletion_evidence__capture(p_table_id text, p_row_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_key name := private.sync_access__key_column (p_table_id);
  v_type public.resource_type := private.sync_access__resource_type (p_table_id);
  v_captured uuid[];
  v_workspace_ids uuid[];
  v_child record;
  v_child_ids uuid[];
begin
  if v_key is null or p_table_id = 'workspaces' or
    private.sync_access__rule (p_table_id) is null then
    return;
  end if;

  -- A record already captured in this transaction is not returned, which ends
  -- the walk where foreign keys form a cycle.
  -- The lock gives each deletion one proof: a record that another save changed
  -- or deleted since this transaction's snapshot raises 40001. Records are
  -- locked in key order, as `sync_apply` locks the ones it names, so two saves
  -- rarely wait for each other. When they do, one of them gets 40P01 and may be
  -- sent again.
  execute format(
    $query$
      with removed as materialized (
        select
          t.%1$I as id,
          to_jsonb(t) as body,
          private.sync_access__workspace_id ($1, to_jsonb(t)) as workspace_id,
          private.sync_access__dataset_ids ($1, to_jsonb(t)) as dataset_ids
        from public.%2$I t
        where t.%1$I = any ($2)
        order by t.%1$I
        for update
      ), deciding as materialized (
        select
          d.id,
          d.workspace_id,
          jsonb_build_object('id', d.id) || case
            when exists (
              select 1
              from private.sync_deletion_evidence e
              where
                e.table_id = 'datasets' and
                e.row_id = d.id and
                e.workspace_id = d.workspace_id and
                e.deleted_at = now()
            ) then '{}'::jsonb
            else jsonb_build_object(
              'facts', private.util__resource_access_facts ('dataset', d.id)
            )
          end as dataset
        from (
          select distinct workspace_id, unnest(dataset_ids) as id from removed
        ) d
      ), captured as (
        insert into private.sync_deletion_evidence as e (
          table_id, row_id, workspace_id, owner_id, deleted_at, facts,
          previous_writer_ids
        )
        select
          $1,
          r.id,
          r.workspace_id,
          private.sync_access__owner_id (r.body),
          now(),
          case
            when $3 is not null then jsonb_build_object(
              'resource', private.util__resource_access_facts ($3, r.id)
            )
            when cardinality(r.dataset_ids) > 0 then jsonb_build_object(
              'datasets', (
                select jsonb_agg(deciding.dataset)
                from deciding
                where
                  deciding.id = any (r.dataset_ids) and
                  deciding.workspace_id = r.workspace_id
              )
            )
            else '{}'::jsonb
          end || case when private.sync_access__rule ($1) = 'layout'
            then jsonb_build_object(
              'layout_id', coalesce(r.body ->> 'layout_id', r.body ->> 'id')
            )
            else '{}'::jsonb
          end || jsonb_build_object('deleted_by', auth.uid ()),
          array(
            select distinct v.previous_user_id
            from public.sync_replaced_versions v
            where
              v.table_id = $1 and
              v.row_id = r.id and
              v.workspace_id is not distinct from r.workspace_id and
              v.deletion_id is null and
              v.previous_user_id is not null and
              private.sync_access__may_read (v.previous_user_id, $1, r.body)
          )
        from removed r
        on conflict (table_id, row_id, workspace_id, deleted_at) do nothing
        returning e.row_id, e.workspace_id
      )
      select array_agg(row_id), array_agg(distinct workspace_id) from captured
    $query$,
    v_key,
    p_table_id
  )
  into v_captured, v_workspace_ids
  using p_table_id, p_row_ids, v_type;

  if v_captured is null then
    return;
  end if;

  -- What was kept of these records stays with this deletion, also when their
  -- keys are used again.
  update public.sync_replaced_versions v
  set
    deletion_id = e.id
  from private.sync_deletion_evidence e
  where
    e.table_id = p_table_id and
    e.row_id = any (v_captured) and
    e.deleted_at = now() and
    v.table_id = e.table_id and
    v.row_id = e.row_id and
    v.workspace_id is not distinct from e.workspace_id and
    v.deletion_id is null;

  insert into private.sync_deletion_roles (
    workspace_id, workspace_owner_id, app_roles
  )
  select w.id, w.owner_id, (
    select coalesce(jsonb_object_agg(g.id, g.roles), '{}'::jsonb)
    from (
      select rg.id, jsonb_object_agg(a.app, a.role) as roles
      from public.role_groups rg
      inner join public.role_group_app_roles a on a.role_group_id = rg.id
      where rg.workspace_id = w.id
      group by rg.id
    ) g
  )
  from public.workspaces w
  where w.id = any (v_workspace_ids)
  on conflict (workspace_id, deleted_at) do nothing;

  -- Location settings own three columns, and a trigger on the settings deletes
  -- them. No foreign key leads from the settings to those columns.
  if p_table_id = 'datasets__geocoding_bindings' then
    perform private.sync_deletion_evidence__capture ('dataset_columns', array(
      select unnest(array[
        b.latitude_column_id, b.longitude_column_id, b.match_column_id
      ])
      from public.datasets__geocoding_bindings b
      where b.id = any (v_captured)
    ));
  end if;

  for v_child in
    select
      child.relname as table_id,
      private.sync_access__key_column (child.relname) as key,
      string_agg(
        format('c.%I = p.%I', ca.attname, pa.attname),
        ' and '
      ) as condition
    from pg_catalog.pg_constraint fk
    inner join pg_catalog.pg_class child on child.oid = fk.conrelid
    cross join lateral unnest(fk.conkey, fk.confkey) k (child_no, parent_no)
    inner join pg_catalog.pg_attribute ca on
      ca.attrelid = fk.conrelid and
      ca.attnum = k.child_no
    inner join pg_catalog.pg_attribute pa on
      pa.attrelid = fk.confrelid and
      pa.attnum = k.parent_no
    where
      fk.contype = 'f' and
      fk.confdeltype = 'c' and
      fk.confrelid = format('public.%I', p_table_id)::regclass and
      child.relnamespace = 'public'::regnamespace and
      private.sync_access__rule (child.relname) is not null
    group by fk.oid, child.relname
    order by child.relname, fk.oid
  loop
    if v_child.key is not null then
      execute format(
        'select array_agg(c.%I) from public.%I c inner join public.%I p on %s where p.%I = any ($1)',
        v_child.key, v_child.table_id, p_table_id, v_child.condition, v_key
      )
      into v_child_ids
      using v_captured;
      if v_child_ids is not null then
        perform private.sync_deletion_evidence__capture (
          v_child.table_id, v_child_ids
        );
      end if;
    end if;
  end loop;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_replaced_versions__set_workspace()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_row jsonb;
begin
  execute format(
    'select to_jsonb(t) from public.%I t where t.%I = $1',
    new.table_id,
    private.sync_access__key_column (new.table_id)
  )
  into v_row
  using new.row_id;
  if new.table_id = 'comments' and v_row ->> 'deleted_at' is not null then
    return null;
  end if;
  if v_row is not null then
    new.workspace_id := private.sync_access__workspace_id (new.table_id, v_row);
  end if;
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
  v_answer text;
  v_named text;
  v_missing jsonb := '[]';
  v_message text;
  v_hint text;
  v_applying boolean := false;
  v_is_early boolean;
  v_kept_early integer[] := '{}';
  v_changed_early integer[] := '{}';
  v_position integer;
  v_index integer;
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
  v_authors uuid[];
  v_replay boolean;
  v_strict boolean;
  v_has_workspace boolean;
  v_workspace_required boolean;
  v_children jsonb;
  v_child jsonb;
  v_child_rel oid;
  v_child_rows jsonb;
  v_child_digest text;
  v_child_changed boolean;
  v_child_links text[];
  v_cascade record;
  -- Only receives the empty reply of the deletion hook, whose caller check
  -- requires a direct assignment.
  v_hook_result text;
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
    v_reason := v_claim->>'reason';
    v_position := (v_claim->>'change')::integer;
  elsif v_replay and v_claim->>'status'<>'accepted' then
    raise exception 'Operation is already in progress in this transaction' using errcode='55000';
  end if;

  <<attempt>>
  begin
    -- The digest matches, so these are the changes that were refused. Their
    -- form was checked then, and only the missing records are judged again.
    if v_reason is not null then
      if v_reason in ('deleted','unavailable') then
        v_workspace := (p_request->>'workspaceId')::uuid;
      end if;
      exit attempt;
    end if;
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
        if v_current is null or exists(select 1 from jsonb_object_keys(v_from) k
          where jsonb_strip_nulls(v_current->k) is distinct from jsonb_strip_nulls(v_from->k)) then
          raise exception using errcode='AV001',message='changed';
        end if;
      end loop;
    end if;

    v_applying := not v_replay;
    -- A delete can take along a record that a later change deletes as well.
    -- So just before the first delete, every later one is compared and keeps
    -- what it did not know. One whose record is still there in its own turn
    -- starts over, because changes in between count too. So a strict one that
    -- differs here is refused in its own turn, if it still differs or if its
    -- record is gone by then.
    for v_change,v_position,v_is_early in
      select c.value,c.position,turn.is_early
      from (
        select value,ordinality-1 as position,value->>'kind'='delete' as removes,
          min(ordinality-1) filter (where value->>'kind'='delete') over () as first_removal
        from jsonb_array_elements(v_changes) with ordinality
      ) c
      cross join (values (true),(false)) turn(is_early)
      where not v_replay and (not turn.is_early or (c.removes and c.position>c.first_removal))
      order by case when turn.is_early then c.first_removal else c.position end,turn.is_early desc,c.position
    loop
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
      continue when v_is_early and v_current is null;
      if v_kind='upsert' then
        v_kind := case when v_current is null then 'insert' else 'update' end;
        if v_kind='update' then v_data := v_data-v_pk; end if;
      end if;
      if v_kind in ('update','delete') and v_current is null then
        if v_position=any(v_changed_early) then
          raise exception using errcode='AV001',message='changed';
        end if;
        -- Deleting what is already deleted is done, also when an earlier
        -- change of this request removed it. What that delete did not know
        -- was kept before the removal.
        if v_kind='delete' and to_regprocedure('private.sync_missing_reason(uuid,text,uuid)') is not null then
          v_answer := private.sync_missing_reason(v_workspace,v_table,v_key);
          continue when v_answer='deleted';
        end if;
        -- The reason is found below, once the refusal has undone everything.
        raise exception using errcode='AV001',message='missing';
      end if;
      if v_kind='insert' and v_current is not null then raise exception using errcode='AV001',message='conflict'; end if;
      v_from := coalesce(v_change->'from','{}'::jsonb);
      if v_from<>'{}'::jsonb then
        select string_agg(format('%I',key),',') into v_columns from jsonb_object_keys(v_from) key;
        execute format('select to_jsonb(r) from (select %s from jsonb_populate_record(null::public.%I,$1)) r',v_columns,v_table) into v_from using v_from;
      end if;
      v_strict := coalesce((v_change->>'onlyIfUnchanged')::boolean,false);
      -- Only the columns the caller named are compared, so a column that was
      -- added since does not refuse a save that was waiting.
      if v_strict and (v_from='{}'::jsonb or exists(select 1 from jsonb_object_keys(v_from) k
        where jsonb_strip_nulls(v_current->k) is distinct from jsonb_strip_nulls(v_from->k))) then
        if not v_is_early then raise exception using errcode='AV001',message='changed'; end if;
        v_changed_early := v_changed_early || v_position;
        continue;
      end if;
      v_child_changed := false;
      v_child_links := '{}';
      v_children := coalesce(v_change->'children','[]'::jsonb);
      if jsonb_typeof(v_children)<>'array' then raise exception using errcode='AV001',message='invalid_children'; end if;
      for v_child in select value from jsonb_array_elements(v_children) loop
        if jsonb_typeof(v_child)<>'object' or not v_child ?& array['table','column','columns','digest']
          or v_child-array['table','column','columns','digest']<>'{}'::jsonb
          or jsonb_typeof(v_child->'table')<>'string' or jsonb_typeof(v_child->'column')<>'string'
          or jsonb_typeof(v_child->'columns')<>'array'
          or jsonb_typeof(v_child->'digest')<>'string'
          or v_child->>'digest' !~ '^[a-f0-9]{64}$'
          or format('%I.%I',v_child->>'table',v_child->>'column')=any(v_child_links) then
          raise exception using errcode='AV001',message='invalid_children';
        end if;
        v_child_links := v_child_links || format('%I.%I',v_child->>'table',v_child->>'column');
        -- One column of a foreign key must hold this record's key. The other
        -- columns of that foreign key only repeat values of the same record.
        select t.oid into v_child_rel from pg_catalog.pg_class t
          join pg_catalog.pg_namespace n on n.oid=t.relnamespace
          where n.nspname='public' and t.relname=v_child->>'table' and exists(
            select 1 from pg_catalog.pg_constraint c
            cross join lateral unnest(c.conkey,c.confkey) k(child_no,parent_no)
            join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.child_no
            join pg_catalog.pg_attribute p on p.attrelid=c.confrelid and p.attnum=k.parent_no
            where c.contype='f' and c.conrelid=t.oid and c.confrelid=v_rel
              and a.attname=v_child->>'column' and p.attname=v_pk
              and has_column_privilege(t.oid,a.attnum,'SELECT'));
        select string_agg(format('t.%I',a.attname),',' order by a.attnum),count(*) into v_columns,v_count
          from pg_catalog.pg_attribute a where a.attrelid=v_child_rel and a.attnum>0 and not a.attisdropped
            and v_child->'columns' ? a.attname::text and has_column_privilege(v_child_rel,a.attnum,'SELECT');
        if v_child_rel is null or v_count=0 or v_count<>jsonb_array_length(v_child->'columns') then
          raise exception using errcode='AV001',message='invalid_children';
        end if;
        -- Locks can be narrower than reads when the child has different
        -- update and select policies. Compare the caller's full read. The
        -- cascade raises 40001 for any child that changed or arrived later.
        if has_any_column_privilege(v_child_rel,'UPDATE') then
          execute format('select 1 from public.%I where %I=$1 order by ctid for update',
            v_child->>'table',v_child->>'column') using v_key;
        end if;
        execute format('select coalesce(jsonb_agg(r.body order by r.body::text collate "C"),''[]''::jsonb)
          from (select to_jsonb(listed) as body from public.%I t cross join lateral (select %s) listed where t.%I=$1) r',
          v_child->>'table',v_columns,v_child->>'column') into v_child_rows using v_key;
        v_child_digest := encode(sha256(convert_to(v_child_rows::text,'UTF8')),'hex');
        if v_child->>'digest' is distinct from v_child_digest then
          v_child_changed := true;
          if v_strict and not v_is_early then raise exception using errcode='AV001',message='changed'; end if;
        end if;
      end loop;
      -- Only a strict delete that is compared ahead of its turn gets here.
      if v_strict and v_child_changed then
        v_changed_early := v_changed_early || v_position;
        continue;
      end if;
      if v_kind='delete' then
        if not has_table_privilege(v_rel,'DELETE') then
          raise exception using errcode='AV001',message='forbidden';
        end if;
        if not v_is_early and v_position=any(v_kept_early) then
          v_done := private.sync_replaced_versions__discard(v_table,v_key,v_operation);
        end if;
        -- Everyone whose value the caller did not see keeps the record. When
        -- only child records changed, it is kept without an author.
        v_authors := '{}';
        for v_field in select k from jsonb_object_keys(v_from) k
          where jsonb_strip_nulls(v_current->k) is distinct from jsonb_strip_nulls(v_from->k)
          order by k collate "C"
        loop
          v_previous := private.sync_last_writers__get(v_table,v_key,v_field);
          if array_position(v_authors,v_previous) is null then
            v_authors := array_append(v_authors,v_previous);
          end if;
        end loop;
        if v_child_changed and cardinality(v_authors)=0 then v_authors := array[null::uuid]; end if;
        if cardinality(v_authors)>0 then
          -- The record and all direct child records are kept together,
          -- including those the request did not name or whose digest matched.
          for v_cascade in
            select t.relname as child,t.oid as rel,string_agg(fk.matches,' or ' order by fk.oid) as matches
            from (
              select c.oid,c.conrelid,
                '('||string_agg(format('t.%I=p.%I',a.attname,b.attname),' and ')||')' as matches,
                bool_and(has_column_privilege(c.conrelid,a.attnum,'SELECT')) as readable
              from pg_catalog.pg_constraint c
              cross join lateral unnest(c.conkey,c.confkey) k(child_no,parent_no)
              join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.child_no
              join pg_catalog.pg_attribute b on b.attrelid=c.confrelid and b.attnum=k.parent_no
              where c.contype='f' and c.confdeltype='c' and c.confrelid=v_rel
              group by c.oid,c.conrelid
            ) fk
            join pg_catalog.pg_class t on t.oid=fk.conrelid
            join pg_catalog.pg_namespace n on n.oid=t.relnamespace
            where n.nspname='public' and t.relkind in ('r','p') and fk.readable
            group by t.relname,t.oid order by t.relname collate "C"
          loop
            select string_agg(format('t.%I',attname),',' order by attnum) into v_columns
              from pg_catalog.pg_attribute where attrelid=v_cascade.rel and attnum>0 and not attisdropped
                and has_column_privilege(v_cascade.rel,attnum,'SELECT');
            execute format('select coalesce(jsonb_agg(r.body order by r.body::text collate "C"),''[]''::jsonb)
              from (select to_jsonb(kept) as body from jsonb_populate_record(null::public.%I,$1) p
                join public.%I t on %s cross join lateral (select %s) kept) r',
              v_table,v_cascade.child,v_cascade.matches,v_columns) into v_child_rows using v_current;
            if v_child_rows<>'[]'::jsonb then
              v_done := private.sync_replaced_versions__record_children(
                v_workspace,v_table,v_key,v_cascade.child,v_child_rows,v_operation);
            end if;
          end loop;
          foreach v_previous in array v_authors loop
            v_done := private.sync_replaced_versions__record(v_workspace,v_table,v_key,'$row',v_current,v_previous,v_operation);
          end loop;
          if v_is_early then v_kept_early := v_kept_early || v_position; end if;
        end if;
        continue when v_is_early;
        if to_regprocedure('private.sync_before_delete(text,uuid)') is not null then
          v_hook_result := private.sync_before_delete(v_table,v_key);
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
      if v_kind='insert' then
        v_done := private.sync_replaced_versions__close(v_table,v_key);
      end if;
      if v_kind<>'delete' then
        -- A trigger can keep the stored value, for example the time of a first
        -- review. Only a value that really changed has a new writer, and only
        -- that value was replaced. A value that already equals the requested
        -- one is no conflict, whoever wrote it.
        execute v_read_sql into v_read using v_key,v_workspace;
        for v_field in select k from jsonb_object_keys(v_data) k order by k collate "C" loop
          if v_kind='insert' or jsonb_strip_nulls(v_read->v_field) is distinct from jsonb_strip_nulls(v_current->v_field) then
            v_previous := private.sync_last_writers__record(v_table,v_key,v_field,v_operation);
            if v_kind='update' and v_from ? v_field
              and jsonb_strip_nulls(v_current->v_field) is distinct from jsonb_strip_nulls(v_from->v_field) then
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
    when insufficient_privilege or unique_violation or foreign_key_violation or check_violation or raise_exception
      or not_null_violation or invalid_parameter_value or invalid_text_representation or numeric_value_out_of_range
      or invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value
      or string_data_right_truncation or string_data_length_mismatch then
      v_reason := case sqlstate
        when '42501' then 'forbidden'
        when '23505' then 'conflict'
        when '23503' then 'invalid_reference'
        when '23514' then 'constraint_violation'
        when 'P0001' then 'constraint_violation'
        else 'invalid_data' end;
      -- The same two texts an ordinary write returns. The detail can hold
      -- values of other records, so it is never read here.
      if v_applying then
        get stacked diagnostics v_message=message_text,v_hint=pg_exception_hint;
      end if;
  end;
  if v_replay and v_claim->>'status'='accepted' then
    return jsonb_build_object('operationId',v_operation,'status','accepted','rows',case when v_reason is null then v_rows else '{}'::jsonb end);
  end if;

  -- Judged after the refusal undid every change, so a record that only an
  -- earlier change of this request removed is there again and not missing.
  if v_reason in ('missing','deleted','unavailable') then
    for v_change,v_index in select value,ordinality-1 from jsonb_array_elements(p_request->'changes') with ordinality loop
      continue when v_change->>'kind' not in ('update','delete')
        or private.sync_record__visible(v_change->>'table',(v_change->>'key')::uuid,v_workspace);
      v_answer := 'unavailable';
      -- A change once answered `unavailable` never becomes `deleted`.
      if not (v_replay and v_reason='unavailable' and v_index is not distinct from v_position)
        and to_regprocedure('private.sync_missing_reason(uuid,text,uuid)') is not null then
        v_answer := private.sync_missing_reason(v_workspace,v_change->>'table',(v_change->>'key')::uuid);
      end if;
      v_missing := v_missing || jsonb_build_array(jsonb_build_object('change',v_index,'reason',v_answer));
      if v_index=v_position then v_named := v_answer; end if;
    end loop;
    v_reason := case v_reason
      -- The request edits a record that it removes or hides itself.
      when 'missing' then coalesce(v_named,'invalid_changes')
      when 'deleted' then coalesce(v_named,'unavailable')
      else v_reason end;
  end if;
  if v_reason is null or v_reason not in ('deleted','unavailable') then
    v_position := null;
    v_missing := '[]';
  end if;
  if not v_replay then
    v_done := private.sync_receipts__settle(v_operation,v_digest,case when v_reason is null then 'accepted' else 'refused' end,v_reason,v_position);
  end if;
  if v_reason is not null then
    return jsonb_strip_nulls(jsonb_build_object('operationId',v_operation,'status','refused','reason',v_reason,'change',v_position,
      'missing',nullif(v_missing,'[]'::jsonb),'message',v_message,'hint',nullif(v_hint,'')));
  end if;
  return jsonb_build_object('operationId',v_operation,'status','accepted','rows',v_rows);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.util__set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;


  create policy "sync_replaced_versions__review"
  on "public"."sync_replaced_versions"
  as permissive
  for update
  to authenticated
using ((((reviewed_at IS NULL) OR (reviewed_at > (now() - '30 days'::interval))) AND ((auth.uid() = previous_user_id) OR (auth.uid() = replacing_user_id)) AND private.sync_replaced_versions__readable(workspace_id, table_id, row_id, field_name, value, deletion_id)))
with check ((((reviewed_at IS NULL) OR (reviewed_at > (now() - '30 days'::interval))) AND ((auth.uid() = previous_user_id) OR (auth.uid() = replacing_user_id)) AND private.sync_replaced_versions__readable(workspace_id, table_id, row_id, field_name, value, deletion_id)));



  create policy "sync_replaced_versions__select"
  on "public"."sync_replaced_versions"
  as permissive
  for select
  to authenticated
using ((((reviewed_at IS NULL) OR (reviewed_at > (now() - '30 days'::interval))) AND ((auth.uid() = previous_user_id) OR (auth.uid() = replacing_user_id)) AND private.sync_replaced_versions__readable(workspace_id, table_id, row_id, field_name, value, deletion_id)));


CREATE TRIGGER tr__sync_deletion_evidence__erase_versions AFTER DELETE ON private.sync_deletion_evidence REFERENCING OLD TABLE AS erased FOR EACH STATEMENT EXECUTE FUNCTION private.sync_deletion_evidence__erase_versions();

CREATE TRIGGER tr__comments__erase_replaced_versions AFTER UPDATE ON public.comments FOR EACH ROW WHEN (((old.deleted_at IS NULL) AND (new.deleted_at IS NOT NULL))) EXECUTE FUNCTION private.sync_replaced_versions__erase_comment();

CREATE TRIGGER tr__dashboards__remove_unproven_versions AFTER DELETE ON public.dashboards REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__data_pages__publish_settings__remove_unproven_versions AFTER DELETE ON public.data_pages__publish_settings REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__dataset_columns__remove_unproven_versions AFTER DELETE ON public.dataset_columns REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__datasets__remove_unproven_versions AFTER DELETE ON public.datasets REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__datasets__csv_file__remove_unproven_versions AFTER DELETE ON public.datasets__csv_file REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__datasets__google_sheets__remove_unproven_versions AFTER DELETE ON public.datasets__google_sheets REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__datasets__open_data__remove_unproven_versions AFTER DELETE ON public.datasets__open_data REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__datasets__pdf_file__remove_unproven_versions AFTER DELETE ON public.datasets__pdf_file REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__datasets__virtual__remove_unproven_versions AFTER DELETE ON public.datasets__virtual REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__datasets__xlsx_file__remove_unproven_versions AFTER DELETE ON public.datasets__xlsx_file REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__dexie_dbs__remove_unproven_versions AFTER DELETE ON public.dexie_dbs REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__maps__remove_unproven_versions AFTER DELETE ON public.maps REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__tokens__google__remove_unproven_versions AFTER DELETE ON public.tokens__google REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__workspace_invites__remove_unproven_versions AFTER DELETE ON public.workspace_invites REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION private.sync_replaced_versions__remove_unproven();

CREATE TRIGGER tr__sync_replaced_versions__review BEFORE UPDATE OF reviewed_at ON public.sync_replaced_versions FOR EACH ROW EXECUTE FUNCTION private.sync_replaced_versions__review();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.sync_access__exists(p_workspace_id uuid, p_table_id text, p_row_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_deletion_evidence__allows(p_user_id uuid, p_proof private.sync_deletion_evidence) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_deletion_evidence__answerable(p_user_id uuid, p_proof private.sync_deletion_evidence) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_deletion_evidence__erase_versions() from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_deletion_evidence__followed(p_proof private.sync_deletion_evidence, p_table_id text, p_row_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_deletion_evidence__live_layout_datasets(p_proof private.sync_deletion_evidence, p_layout_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_missing_reason(workspace_id uuid, table_id text, row_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_missing_reason(workspace_id uuid, table_id text, row_id uuid) to "authenticated";
revoke all privileges on function private.sync_read_scope(p_table_id text, p_row jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_record__key(p_table_id text) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_record__key(p_table_id text) to "authenticated";
revoke all privileges on function private.sync_record__visible(p_table_id text, p_row_id uuid, p_workspace_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_record__visible(p_table_id text, p_row_id uuid, p_workspace_id uuid) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__close(p_table_id text, p_row_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_replaced_versions__close(p_table_id text, p_row_id uuid) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__discard(p_table_id text, p_row_id uuid, p_operation_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_replaced_versions__discard(p_table_id text, p_row_id uuid, p_operation_id uuid) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__erase_comment() from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_replaced_versions__readable(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_field_name text, p_value jsonb, p_deletion_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_replaced_versions__readable(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_field_name text, p_value jsonb, p_deletion_id uuid) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__record_children(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_child_table_id text, p_rows jsonb, p_operation_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_replaced_versions__record_children(p_workspace_id uuid, p_table_id text, p_row_id uuid, p_child_table_id text, p_rows jsonb, p_operation_id uuid) to "authenticated";
revoke all privileges on function private.sync_replaced_versions__remove_unproven() from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_replaced_versions__scope_sql() from public, anon, authenticated, service_role;
revoke all privileges on function private.sync_version_access(workspace_id uuid, table_id text, row_id uuid, deletion_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_version_access(workspace_id uuid, table_id text, row_id uuid, deletion_id uuid) to "authenticated";
