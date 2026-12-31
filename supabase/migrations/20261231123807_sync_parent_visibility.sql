drop policy "Dataset viewers can select their crosswalk memberships" on "public"."crosswalks__datasets";

drop policy "User can select dataset_columns in their workspace" on "public"."dataset_columns";

drop policy "Dataset viewers can select their columns' dictionary bindings" on "public"."dataset_columns__dictionary_bindings";

drop policy "User can select datasets they have permissions for" on "public"."datasets";

drop policy "User can select datasets__csv_file in their workspace" on "public"."datasets__csv_file";

drop policy "User can select datasets__google_sheets in their workspace" on "public"."datasets__google_sheets";

drop policy "User can select datasets__open_data in their workspace" on "public"."datasets__open_data";

drop policy "User can select datasets__pdf_file in their workspace" on "public"."datasets__pdf_file";

drop policy "User can select datasets__postgres_table in their workspace" on "public"."datasets__postgres_table";

drop policy "User can select datasets__virtual in their workspace" on "public"."datasets__virtual";

drop policy "User can select datasets__xlsx_file in their workspace" on "public"."datasets__xlsx_file";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.datasets__auth_user_access_facts()
 RETURNS TABLE(dataset_id uuid, facts jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select ds.id, private.util__resource_access_facts ('dataset', ds.id)
  from public.datasets ds
  where
    ds.owner_id = (select auth.uid ()) or
    ds.workspace_id = any (
      array(select unnest(public.util__get_auth_user_workspaces ()))
    );
$function$
;

CREATE OR REPLACE FUNCTION private.datasets__auth_user_selectable_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER COST 1 ROWS 1
 SET search_path TO ''
AS $function$
  with datasets as materialized (
    select dataset_id, facts from private.datasets__auth_user_access_facts ()
  ), kinds as materialized (
    select distinct facts from datasets
  )
  select datasets.dataset_id
  from kinds
  join datasets using (facts)
  where
    private.util__person_may_select_resource (
      (select auth.uid ()), 'dataset', kinds.facts
    );
$function$
;

CREATE OR REPLACE FUNCTION private.datasets__auth_user_viewable_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER COST 1 ROWS 1
 SET search_path TO ''
AS $function$
  with datasets as materialized (
    select dataset_id, facts from private.datasets__auth_user_access_facts ()
  ), kinds as materialized (
    select distinct facts from datasets
  )
  select datasets.dataset_id
  from kinds
  join datasets using (facts)
  where
    private.util__person_resource_role (
      (select auth.uid ()), 'dataset', kinds.facts
    ) is not null;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_pull(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  v_max_request_bytes constant integer := 16777216;
  v_max_changes constant integer := 1000;
  v_max_changes_bytes constant integer := 4194304;
  v_server uuid;
  v_workspace uuid;
  v_client_server uuid;
  v_spec record;
  v_relation oid;
  v_kind "char";
  v_options text[];
  v_scope jsonb;
  v_scope_relation oid;
  v_where text;
  v_fk record;
  v_fk_count integer;
  v_through text[];
  v_columns text[];
  v_key_columns text[];
  v_projection text;
  v_wire_projection text;
  v_key_expression text;
  v_by_id boolean;
  v_body_expression text;
  v_id_expression text;
  v_id_match text;
  v_null_expression text;
  v_version_expression text;
  v_keys jsonb;
  v_digests jsonb;
  v_changes jsonb;
  v_gone jsonb := '{}';
  v_more jsonb := '{}';
  v_added jsonb[];
  v_removed text[];
  v_unfinished integer[];
  v_result record;
  v_item jsonb;
  v_empty_bytes integer;
  v_item_bytes integer;
  v_bytes integer;
  v_count integer := 0;
  v_page_size integer;
  v_stopped boolean := false;
  v_reads_in_bulk constant text := coalesce(current_setting('sync.reads_in_bulk', true), 'off');
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_request) is distinct from 'object' then
    raise exception 'Invalid pull request' using errcode = '22023';
  end if;
  if p_request->'contract' is distinct from '1'::jsonb then
    return jsonb_build_object('status', 'update_required');
  end if;
  if octet_length(p_request::text) > v_max_request_bytes then
    return jsonb_build_object('status', 'error', 'reason', 'request_too_large');
  end if;
  if not p_request ?& array['serverId','workspaceId']
    or (p_request - array['contract','serverId','workspaceId','groups','keys']) <> '{}'
    or jsonb_typeof(p_request->'groups') is distinct from 'object'
    or jsonb_typeof(p_request->'keys') is distinct from 'object'
    or jsonb_typeof(p_request->'serverId') not in ('null','string')
    or jsonb_typeof(p_request->'workspaceId') not in ('null','string') then
    raise exception 'Invalid pull request' using errcode = '22023';
  end if;
  begin
    v_workspace := (p_request->>'workspaceId')::uuid;
    v_client_server := (p_request->>'serverId')::uuid;
  exception when invalid_text_representation then
    raise exception 'Invalid identity' using errcode = '22023';
  end;
  if exists (
    select from jsonb_object_keys(p_request->'keys') k
    where not (p_request->'groups' ? k)
  ) then
    raise exception 'Unexpected keys' using errcode = '22023';
  end if;
  select server_id into strict v_server from private.sync_state;

  -- Reserve even the empty arrays of later relations. Only the changes map
  -- is byte-limited. Separators inside a nonempty array cost two bytes.
  select coalesce(jsonb_object_agg(k, '[]'::jsonb), '{}'::jsonb)
  into v_changes from jsonb_object_keys(p_request->'groups') k;
  v_empty_bytes := octet_length(v_changes::text);
  v_bytes := v_empty_bytes;

  for v_spec in
    select key as name, value as spec
    from jsonb_each(p_request->'groups') order by key collate "C"
  loop
    if jsonb_typeof(v_spec.spec) <> 'object'
      or v_spec.spec - array['columns','keyColumns','scope','digests'] <> '{}' then
      raise exception 'Invalid comparison' using errcode = '22023';
    end if;
    select c.oid, c.relkind, c.reloptions into v_relation, v_kind, v_options
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relname::text = v_spec.name
      and c.relkind in ('r','p','v');
    if v_relation is null or (v_kind = 'v' and not coalesce((
      select option_value::boolean from pg_options_to_table(v_options)
      where option_name = 'security_invoker'
    ), false)) then
      raise exception 'Invalid relation' using errcode = '22023';
    end if;

    -- A workspace filter may narrow an ordinary SELECT on this relation or
    -- on the unambiguous public parent named by the supplied FK columns.
    v_scope := v_spec.spec->'scope';
    if v_workspace is null then
      if v_scope is distinct from '"account"'::jsonb then
        raise exception 'Invalid scope' using errcode = '22023';
      end if;
      v_where := 'true';
    else
      if jsonb_typeof(v_scope) is distinct from 'object'
        or jsonb_typeof(v_scope->'column') is distinct from 'string'
        or v_scope - array['column','through'] <> '{}' then
        raise exception 'Invalid scope' using errcode = '22023';
      end if;
      v_scope_relation := v_relation;
      if v_scope ? 'through' then
        if v_kind = 'v' or jsonb_typeof(v_scope->'through') <> 'array'
          or jsonb_array_length(v_scope->'through') = 0
          or exists (
            select from jsonb_array_elements(v_scope->'through') c
            where jsonb_typeof(c) <> 'string'
          ) then
          raise exception 'Invalid parent scope' using errcode = '22023';
        end if;
        v_through := array(select jsonb_array_elements_text(v_scope->'through') order by 1);
        v_fk_count := 0;
        for v_fk in
          select c.confrelid,
            bool_and(has_column_privilege(current_user, a.attrelid, a.attnum, 'SELECT')
              and has_column_privilege(current_user, b.attrelid, b.attnum, 'SELECT')) as readable,
            string_agg(format('p.%I = t.%I', b.attname, a.attname), ' and ') as predicate
          from pg_constraint c
          cross join lateral unnest(c.conkey, c.confkey) k(local_num, remote_num)
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.local_num
          join pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.remote_num
          join pg_class parent on parent.oid = c.confrelid
          where c.conrelid = v_relation and c.contype = 'f'
            and parent.relnamespace = 'public'::regnamespace
          group by c.oid
          having array_agg(a.attname::text order by a.attname::text) = v_through
        loop
          if not v_fk.readable then
            raise exception 'Invalid parent scope' using errcode = '22023';
          end if;
          v_fk_count := v_fk_count + 1;
          v_scope_relation := v_fk.confrelid;
          v_where := format('exists (select from %s p where %s and p.%I = $1)',
            v_scope_relation::regclass, v_fk.predicate, v_scope->>'column');
        end loop;
        if v_fk_count <> 1 then
          raise exception 'Invalid parent scope' using errcode = '22023';
        end if;
      else
        v_where := format('t.%I = $1', v_scope->>'column');
      end if;
      if not exists (
        select from pg_attribute a where a.attrelid = v_scope_relation
          and a.attname::text = v_scope->>'column' and a.attnum > 0
          and not a.attisdropped and a.atttypid = 'uuid'::regtype
          and has_column_privilege(current_user, a.attrelid, a.attnum, 'SELECT')
      ) then
        raise exception 'Invalid scope column' using errcode = '22023';
      end if;
    end if;

    if jsonb_typeof(v_spec.spec->'columns') is distinct from 'array'
      or exists (
        select from jsonb_array_elements(v_spec.spec->'columns') c
        where jsonb_typeof(c) <> 'string'
      ) then
      raise exception 'Invalid projection' using errcode = '22023';
    end if;
    v_columns := array(select jsonb_array_elements_text(v_spec.spec->'columns'));
    select string_agg(format('t.%I', a.attname), ', ' order by a.attnum),
      string_agg(format('projected.%I%s as %I', a.attname,
        case when a.atttypid in ('numeric'::regtype,'int8'::regtype) then '::text' else '' end,
        a.attname), ', ' order by a.attnum)
    into v_projection, v_wire_projection from pg_attribute a
    where a.attrelid = v_relation and a.attnum > 0 and not a.attisdropped
      and a.attname::text = any(v_columns)
      and has_column_privilege(current_user, a.attrelid, a.attnum, 'SELECT')
    having count(*) = cardinality(v_columns);
    if v_projection is null then
      raise exception 'Invalid projection' using errcode = '22023';
    end if;

    if v_kind = 'v' then
      if jsonb_typeof(v_spec.spec->'keyColumns') is distinct from 'array'
        or exists (
          select from jsonb_array_elements(v_spec.spec->'keyColumns') c
          where jsonb_typeof(c) <> 'string'
        ) then
        raise exception 'View key required' using errcode = '22023';
      end if;
      v_key_columns := array(select jsonb_array_elements_text(v_spec.spec->'keyColumns'));
      select string_agg(format('t.%I is null', k), ' or ')
      into v_null_expression from unnest(v_key_columns) k;
      v_version_expression := $v$encode(sha256(convert_to(to_jsonb(projected.*)::text, 'UTF8')), 'hex')$v$;
    else
      -- With column-only grants the table version needs its own SELECT.
      -- Report the same error as any other unreadable projection field.
      if not has_column_privilege(current_user, v_relation, 'xmin', 'SELECT') then
        raise exception 'Invalid projection' using errcode = '22023';
      end if;
      if v_spec.spec ? 'keyColumns' then
        raise exception 'Table keys are declared by the database' using errcode = '22023';
      end if;
      select array_agg(a.attname::text order by k.ord) into v_key_columns
      from pg_index i
      cross join lateral unnest(i.indkey) with ordinality k(num,ord)
      join pg_attribute a on a.attrelid = v_relation and a.attnum = k.num
      where i.indrelid = v_relation and i.indisprimary and k.ord <= i.indnkeyatts;
      v_null_expression := 'false';
      v_version_expression := 't.xmin::text';
    end if;
    if coalesce(cardinality(v_key_columns), 0) = 0 or not v_key_columns <@ v_columns then
      raise exception 'Readable key required' using errcode = '22023';
    end if;
    if cardinality(v_key_columns) = 1 and exists (
      select from pg_attribute a where a.attrelid = v_relation
        and a.attname::text = v_key_columns[1] and a.atttypid = 'uuid'::regtype
    ) then
      v_key_expression := format('t.%I::text', v_key_columns[1]);
      v_by_id := v_kind <> 'v';
    else
      select 'jsonb_build_array(' || string_agg(format('t.%I',c), ', ' order by ord) || ')::text'
      into v_key_expression from unnest(v_key_columns) with ordinality k(c,ord);
      v_by_id := false;
    end if;
    if v_by_id then
      v_body_expression := 'null::jsonb';
      v_id_expression := 'key::uuid';
      v_id_match := format('t.%I = page.id', v_key_columns[1]);
    else
      v_body_expression := 'to_jsonb(wire.*)';
      v_id_expression := 'null::uuid';
      v_id_match := 'false';
    end if;

    v_digests := v_spec.spec->'digests';
    v_keys := coalesce(p_request->'keys'->v_spec.name, '{}');
    if jsonb_typeof(v_digests) is distinct from 'object' or exists (
      select from jsonb_each(v_digests) d
      where d.key !~ '^(0|[1-9][0-9]?|1[0-9][0-9]|2[0-4][0-9]|25[0-5])$'
        or jsonb_typeof(d.value) <> 'string' or d.value#>>'{}' !~ '^[0-9a-f]{64}$'
    ) then
      raise exception 'Invalid group digest' using errcode = '22023';
    end if;
    if jsonb_typeof(v_keys) <> 'object' or exists (
      select from jsonb_each(v_keys) k where jsonb_typeof(k.value) <> 'string'
    ) then
      raise exception 'Invalid key versions' using errcode = '22023';
    end if;
    if v_client_server is null and (v_keys <> '{}' or v_digests <> '{}') then
      raise exception 'Server identity required for held rows' using errcode = '22023';
    end if;
    if v_client_server is distinct from v_server then
      continue;
    end if;

    -- Compare each key once. A full join includes both new and missing rows.
    -- Digest-only groups can also be empty on the server. The left join maps
    -- those to the digest of the empty string. Never hash a partial group.
    -- Only the rows that this reply still has room for are read in full. The
    -- others just name their groups. A table row is looked up by its UUID key,
    -- cast beforehand because a cast inside the lookup would keep row policies
    -- from using the index. Other rows are read during the comparison: a view
    -- has no index and may repeat a key.
    v_added := '{}';
    v_removed := '{}';
    v_unfinished := '{}';
    v_page_size := case when v_stopped then 0 else v_max_changes - v_count end;
    -- A SET clause on this function would need a superuser to create it. The
    -- setting goes back before every return, and an error undoes it.
    perform set_config('sync.reads_in_bulk', 'on', true);
    for v_result in execute format($compare$
      with visible as (
        select (%1$s) collate "C" as key, %2$s as version, (%3$s) as null_key,
          %8$s as body
        from public.%4$I t
        cross join lateral (select %5$s) projected
        cross join lateral (select %6$s) wire
        where %7$s
      ), compared as materialized (
        select get_byte(sha256(convert_to(key, 'UTF8')), 0) as bucket,
          key, version, null_key, body, held.value as previous
        from visible full join jsonb_each_text($2) held using (key)
      ), digests as materialized (
        select d.key::integer as bucket, d.value as expected,
          encode(sha256(convert_to(coalesce(string_agg(
            c.key || ' ' || c.version || E'\n', '' order by c.key collate "C"
          ), ''), 'UTF8')), 'hex') as actual
        from jsonb_each_text($3) d left join compared c on c.bucket = d.key::integer
        group by d.key, d.value
        having not bool_or(c.previous is not null)
      ), differing as materialized (
        select c.bucket, c.key, c.version, c.body,
          row_number() over (partition by c.version is null order by c.bucket, c.key collate "C") as position
        from compared c left join digests d on d.bucket = c.bucket
        where d.bucket is null and c.previous is distinct from c.version
      ), page as materialized (
        select bucket, key, version, body, %9$s as id from differing
        where version is not null and position <= $5 order by position limit $5
      ), results as (
        select 'invalid' as action, null::integer as bucket, key, null::text as version,
          null::jsonb as body
        from compared where $4
        group by key having bool_or(null_key) or count(*) > 1
        union all
        select 'more', bucket, null, null, null from digests where actual <> expected
        union all
        select 'more', bucket, null, null, null from differing
        where version is not null and position > $5 group by bucket
        union all
        select 'gone', bucket, key, null, null from differing where version is null
        union all
        select 'change', page.bucket, page.key, page.version, coalesce(page.body, (
          select to_jsonb(wire.*)
          from public.%4$I t
          cross join lateral (select %5$s) projected
          cross join lateral (select %6$s) wire
          where %10$s and %7$s
        ))
        from page
      )
      select * from results order by bucket, key collate "C"
    $compare$, v_key_expression, v_version_expression, v_null_expression,
      v_spec.name, v_projection, v_wire_projection, v_where, v_body_expression,
      v_id_expression, v_id_match)
    using v_workspace, v_keys, v_digests, v_kind = 'v', v_page_size
    loop
      if v_result.action = 'invalid' then
        raise exception 'Nonunique or null key' using errcode = '22023';
      elsif v_result.action = 'gone' then
        v_removed := array_append(v_removed, v_result.key);
        continue;
      elsif v_result.action = 'change' then
        v_item := jsonb_build_object('key', v_result.key,
          'version', v_result.version, 'row', v_result.body);
        v_item_bytes := octet_length(v_item::text);
        if v_empty_bytes + v_item_bytes > v_max_changes_bytes then
          perform set_config('sync.reads_in_bulk', v_reads_in_bulk, true);
          return jsonb_build_object('status', 'error', 'reason', 'response_too_large');
        end if;
        if cardinality(v_added) > 0 then
          v_item_bytes := v_item_bytes + 2;
        end if;
        if not v_stopped and v_bytes + v_item_bytes <= v_max_changes_bytes then
          v_added := array_append(v_added, v_item);
          v_bytes := v_bytes + v_item_bytes;
          v_count := v_count + 1;
          continue;
        end if;
        v_stopped := true;
      end if;
      if v_unfinished[cardinality(v_unfinished)] is distinct from v_result.bucket then
        v_unfinished := array_append(v_unfinished, v_result.bucket);
      end if;
    end loop;
    perform set_config('sync.reads_in_bulk', v_reads_in_bulk, true);
    v_changes := jsonb_set(v_changes, array[v_spec.name], to_jsonb(v_added));
    v_gone := jsonb_set(v_gone, array[v_spec.name], to_jsonb(v_removed));
    if cardinality(v_unfinished) > 0 then
      v_more := jsonb_set(v_more, array[v_spec.name], to_jsonb(v_unfinished));
    end if;
  end loop;
  if v_client_server is distinct from v_server then
    return jsonb_build_object('serverId', v_server, 'changes', '{}'::jsonb,
      'gone', '{}'::jsonb, 'more', '{}'::jsonb, 'complete', false);
  end if;
  return jsonb_build_object('serverId', v_server, 'changes', v_changes, 'gone', v_gone,
    'more', v_more, 'complete', v_more = '{}');
end;
$function$
;


  create policy "Dataset viewers can select their crosswalk memberships"
  on "public"."crosswalks__datasets"
  as permissive
  for select
  to authenticated
using ((public.util__auth_user_meets_min_app_role(workspace_id, 'data_sources'::public.app_type, 'viewer'::public.role_level) AND
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END));



  create policy "User can select dataset_columns in their workspace"
  on "public"."dataset_columns"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "Dataset viewers can select their columns' dictionary bindings"
  on "public"."dataset_columns__dictionary_bindings"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "User can select datasets they have permissions for"
  on "public"."datasets"
  as permissive
  for select
  to authenticated
using (((owner_id = ( SELECT auth.uid() AS uid)) OR
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (id IN ( SELECT private.datasets__auth_user_selectable_ids() AS datasets__auth_user_selectable_ids))
    ELSE public.util__auth_user_may_select_dataset(id)
END));



  create policy "User can select datasets__csv_file in their workspace"
  on "public"."datasets__csv_file"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "User can select datasets__google_sheets in their workspace"
  on "public"."datasets__google_sheets"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "User can select datasets__open_data in their workspace"
  on "public"."datasets__open_data"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "User can select datasets__pdf_file in their workspace"
  on "public"."datasets__pdf_file"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "User can select datasets__postgres_table in their workspace"
  on "public"."datasets__postgres_table"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "User can select datasets__virtual in their workspace"
  on "public"."datasets__virtual"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);



  create policy "User can select datasets__xlsx_file in their workspace"
  on "public"."datasets__xlsx_file"
  as permissive
  for select
  to authenticated
using (
CASE
    WHEN ( SELECT (current_setting('sync.reads_in_bulk'::text, true) = 'on'::text)) THEN (dataset_id IN ( SELECT private.datasets__auth_user_viewable_ids() AS datasets__auth_user_viewable_ids))
    ELSE public.util__auth_user_can_access_resource('dataset'::public.resource_type, dataset_id, 'viewer'::public.role_level)
END);




-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.datasets__auth_user_access_facts() from public, anon, authenticated, service_role;
revoke all privileges on function private.datasets__auth_user_selectable_ids() from public, anon, authenticated, service_role;
grant EXECUTE on function private.datasets__auth_user_selectable_ids() to "authenticated";
revoke all privileges on function private.datasets__auth_user_viewable_ids() from public, anon, authenticated, service_role;
grant EXECUTE on function private.datasets__auth_user_viewable_ids() to "authenticated";
