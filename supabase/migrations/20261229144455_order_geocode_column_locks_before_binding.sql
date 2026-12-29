set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.background_jobs__lock_geocode_binding(p_dataset_id uuid, p_workspace_id uuid, p_expected_binding jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uuid_pattern constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_iso_ts_pattern constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}[Tt][0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?([Zz]|[+-][0-9]{2}(:?[0-9]{2})?)$';
  v_hint_col_ids uuid[];
  v_locked_col_ids uuid[];
  v_binding public.datasets__geocoding_bindings;
  v_expected_id_text text;
  v_expected_dataset_id_text text;
  v_expected_workspace_id_text text;
  v_expected_updated_at_text text;
  v_expected_country_code text;
  v_expected_language text;
  v_expected_cols_json jsonb;
  v_expected_id uuid;
  v_expected_dataset_id uuid;
  v_expected_workspace_id uuid;
  v_expected_updated_at timestamptz;
  v_expected_col_ids uuid[];
  v_expected_col_count integer;
  v_valid_col_count integer;
  v_distinct_col_count integer;
  v_locked_col_count integer;
  v_inputs_in_scope boolean;
  v_inputs_valid boolean;
begin
  -- Read input column ids unlocked while datasets FOR NO KEY UPDATE is held so
  -- input columns lock FOR SHARE strictly before datasets__geocoding_bindings.
  select b.address_column_ids
  into v_hint_col_ids
  from public.datasets__geocoding_bindings b
  where
    b.dataset_id = p_dataset_id and
    b.workspace_id = p_workspace_id;

  if not found then
    return 'no_binding';
  end if;

  -- Lock named input columns FOR SHARE in deterministic ID order so concurrent
  -- removals or dataset/workspace moves are observed without locking output
  -- columns behind a pending cascade delete.
  select
    count(*)::integer,
    coalesce(
      bool_and(
        locked_cols.dataset_id = p_dataset_id and
        locked_cols.workspace_id = p_workspace_id
      ),
      false
    ),
    coalesce(array_agg(locked_cols.id order by locked_cols.id), array[]::uuid[])
  into v_locked_col_count, v_inputs_in_scope, v_locked_col_ids
  from (
    select dc.id, dc.dataset_id, dc.workspace_id
    from public.dataset_columns dc
    where dc.id = any (v_hint_col_ids)
    order by dc.id
    for share
  ) as locked_cols;

  select *
  into v_binding
  from public.datasets__geocoding_bindings b
  where
    b.dataset_id = p_dataset_id and
    b.workspace_id = p_workspace_id
  for share;

  if not found then
    return 'no_binding';
  end if;

  if v_binding.address_column_ids is distinct from v_hint_col_ids then
    return 'geocoding_settings_changed';
  end if;

  -- Require a JSON object with exact snapshot keys and expected JSON types
  -- before any extraction or cast. Check object type separately so JSON
  -- scalars never reach `jsonb - text[]`.
  if p_expected_binding is null or
    jsonb_typeof(p_expected_binding) <> 'object' then
    return 'geocoding_settings_changed';
  end if;

  if not (
      p_expected_binding ?& array[
        'id',
        'updatedAt',
        'datasetId',
        'workspaceId',
        'addressColumnIds',
        'countryCode',
        'language'
      ]
    ) or
    (
      p_expected_binding - array[
        'id',
        'updatedAt',
        'datasetId',
        'workspaceId',
        'addressColumnIds',
        'countryCode',
        'language'
      ]
    ) <> '{}'::jsonb then
    return 'geocoding_settings_changed';
  end if;

  if jsonb_typeof(p_expected_binding -> 'id') <> 'string' or
    jsonb_typeof(p_expected_binding -> 'updatedAt') <> 'string' or
    jsonb_typeof(p_expected_binding -> 'datasetId') <> 'string' or
    jsonb_typeof(p_expected_binding -> 'workspaceId') <> 'string' or
    jsonb_typeof(p_expected_binding -> 'addressColumnIds') <> 'array' or
    jsonb_typeof(p_expected_binding -> 'countryCode') <> 'string' or
    jsonb_typeof(p_expected_binding -> 'language') <> 'string' then
    return 'geocoding_settings_changed';
  end if;

  v_expected_id_text := p_expected_binding ->> 'id';
  v_expected_dataset_id_text := p_expected_binding ->> 'datasetId';
  v_expected_workspace_id_text := p_expected_binding ->> 'workspaceId';
  v_expected_updated_at_text := p_expected_binding ->> 'updatedAt';
  v_expected_country_code := p_expected_binding ->> 'countryCode';
  v_expected_language := p_expected_binding ->> 'language';
  v_expected_cols_json := p_expected_binding -> 'addressColumnIds';

  if v_expected_id_text !~ v_uuid_pattern or
    v_expected_dataset_id_text !~ v_uuid_pattern or
    v_expected_workspace_id_text !~ v_uuid_pattern or
    v_expected_updated_at_text !~ v_iso_ts_pattern or
    v_expected_country_code !~ '^[a-z]{2}$' or
    v_expected_language !~ '^[a-z]{2}$' then
    return 'geocoding_settings_changed';
  end if;

  v_expected_col_count := jsonb_array_length(v_expected_cols_json);

  if v_expected_col_count not between 1 and 6 then
    return 'geocoding_settings_changed';
  end if;

  select
    count(*)::integer,
    count(distinct elem.val)::integer
  into v_valid_col_count, v_distinct_col_count
  from (
    select
      case
        when jsonb_typeof(item.elem) = 'string' and
          (item.elem #>> '{}') ~ v_uuid_pattern then lower(item.elem #>> '{}')
        else null::text
      end as val
    from jsonb_array_elements(v_expected_cols_json) as item (elem)
  ) as elem
  where elem.val is not null;

  if v_valid_col_count <> v_expected_col_count or
    v_distinct_col_count <> v_expected_col_count then
    return 'geocoding_settings_changed';
  end if;

  begin
    v_expected_id := v_expected_id_text::uuid;
    v_expected_dataset_id := v_expected_dataset_id_text::uuid;
    v_expected_workspace_id := v_expected_workspace_id_text::uuid;
    v_expected_updated_at := v_expected_updated_at_text::timestamptz;

    select array_agg((item.elem #>> '{}')::uuid order by item.ord)
    into v_expected_col_ids
    from jsonb_array_elements(v_expected_cols_json) with ordinality as item (elem, ord);
  exception
    when data_exception then
      return 'geocoding_settings_changed';
  end;

  if v_expected_id is distinct from v_binding.id or
    v_expected_dataset_id is distinct from p_dataset_id or
    v_expected_dataset_id is distinct from v_binding.dataset_id or
    v_expected_workspace_id is distinct from p_workspace_id or
    v_expected_workspace_id is distinct from v_binding.workspace_id or
    v_expected_updated_at is distinct from v_binding.updated_at or
    v_expected_country_code is distinct from v_binding.country_code or
    v_expected_language is distinct from v_binding.language or
    v_expected_col_ids is distinct from v_binding.address_column_ids then
    return 'geocoding_settings_changed';
  end if;

  v_inputs_valid := v_inputs_in_scope and
    v_binding.latitude_column_id is not null and
    v_binding.longitude_column_id is not null and
    v_binding.match_column_id is not null and
    not (
      v_locked_col_ids && array[
        v_binding.latitude_column_id,
        v_binding.longitude_column_id,
        v_binding.match_column_id
      ]
    );

  if v_locked_col_count <> cardinality(v_binding.address_column_ids) or
    v_inputs_valid is not true then
    return 'geocoding_settings_changed';
  end if;

  return 'ok';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__lock_geocode_run(p_job_id uuid, p_claim_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_hint_dataset_id uuid;
  v_hint_workspace_id uuid;
  v_workspace_locked boolean := false;
  v_dataset_locked boolean := false;
  v_binding_locked boolean := false;
  v_inputs_locked boolean := false;
  v_hint_address_col_ids uuid[];
  v_locked_address_col_ids uuid[];
  v_locked_col_count integer;
  v_job public.background_jobs;
  v_active_claim_id uuid;
  v_payload jsonb;
begin
  if p_job_id is null or p_claim_id is null then
    return 'lost';
  end if;

  -- Unlocked routing hint to acquire workspace, dataset, binding, and input
  -- column locks strictly before queue locks.
  select j.dataset_id, j.workspace_id
  into v_hint_dataset_id, v_hint_workspace_id
  from public.background_jobs j
  where j.id = p_job_id;

  if found and
    v_hint_workspace_id is not null and
    v_hint_dataset_id is not null then
    perform 1
    from public.workspaces w
    where w.id = v_hint_workspace_id
    for share;

    if found then
      v_workspace_locked := true;

      perform 1
      from public.datasets ds
      where
        ds.id = v_hint_dataset_id and
        ds.workspace_id = v_hint_workspace_id
      for no key update;

      if found then
        v_dataset_locked := true;

        select b.address_column_ids
        into v_hint_address_col_ids
        from public.datasets__geocoding_bindings b
        where
          b.dataset_id = v_hint_dataset_id and
          b.workspace_id = v_hint_workspace_id;

        if found then
          select count(*)::integer
          into v_locked_col_count
          from (
            select dc.id
            from public.dataset_columns dc
            where dc.id = any (v_hint_address_col_ids)
            order by dc.id
            for share
          ) as locked_cols;

          select b.address_column_ids
          into v_locked_address_col_ids
          from public.datasets__geocoding_bindings b
          where
            b.dataset_id = v_hint_dataset_id and
            b.workspace_id = v_hint_workspace_id
          for share;

          if found and
            v_locked_address_col_ids is not distinct from v_hint_address_col_ids then
            v_binding_locked := true;
            v_inputs_locked := (
              v_locked_col_count = cardinality(v_locked_address_col_ids)
            );
          end if;
        end if;
      end if;
    end if;
  end if;

  -- Lock queue rows strictly after earlier locks.
  select *
  into v_job
  from public.background_jobs j
  where j.id = p_job_id
  for update;

  if not found then
    return 'lost';
  end if;

  select c.claim_id
  into v_active_claim_id
  from public.background_jobs__claims c
  where c.job_id = p_job_id
  for update;

  select p.payload
  into v_payload
  from public.background_jobs__payloads p
  where p.job_id = p_job_id
  for update;

  -- Ownership check runs before binding checks so a lost owner always wins
  -- over stale or missing settings.
  if v_job.status <> 'running'::public.background_jobs__status or
    v_job.job_type <> 'geocode_dataset'::public.background_jobs__type or
    v_job.dataset_id is null or
    v_active_claim_id is null or
    v_active_claim_id <> p_claim_id or
    v_payload is null then
    return 'lost';
  end if;

  -- Never acquire workspace, dataset, binding, or column locks after queue
  -- locks: any missing earlier lock or routing drift fails closed as stale.
  if not v_workspace_locked or
    not v_dataset_locked or
    not v_binding_locked or
    not v_inputs_locked or
    v_job.workspace_id is distinct from v_hint_workspace_id or
    v_job.dataset_id is distinct from v_hint_dataset_id then
    return 'stale';
  end if;

  if jsonb_typeof(v_payload) <> 'object' then
    return 'stale';
  end if;

  if public.background_jobs__lock_geocode_binding (
    v_job.dataset_id,
    v_job.workspace_id,
    v_payload - 'chains'
  ) <> 'ok' then
    return 'stale';
  end if;

  return 'ok';
end;
$function$
;


