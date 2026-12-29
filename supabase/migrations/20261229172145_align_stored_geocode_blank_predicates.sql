set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.datasets__geocoded_addresses__upsert_provider_results(p_job_id uuid, p_claim_id uuid, p_results jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_lock_status text;
  v_dataset_id uuid;
  v_workspace_id uuid;
  v_chains jsonb;
  v_result_count integer;
  v_shape_valid boolean;
  v_distinct_key_count integer;
  v_values_valid boolean;
  v_address_keys text[];
  v_written integer;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', v_lock_status);
  end if;

  select j.dataset_id, j.workspace_id, p.payload -> 'chains'
  into strict v_dataset_id, v_workspace_id, v_chains
  from public.background_jobs j
  join public.background_jobs__payloads p on p.job_id = j.id
  where j.id = p_job_id;

  if v_chains is null or
    jsonb_typeof(v_chains) <> 'array' or
    p_results is null or
    jsonb_typeof(p_results) <> 'array' then
    raise exception 'Provider location results are not valid'
      using errcode = '22023', hint = 'location_invalid';
  end if;

  v_result_count := jsonb_array_length(p_results);

  if v_result_count not between 1 and 1000 then
    raise exception 'Provider location results are not valid'
      using errcode = '22023', hint = 'location_invalid';
  end if;

  -- Pass 1: validate JSON object structure, required and allowed camelCase
  -- keys, JSON types, blank/byte bounds, enums, integer levels, and key
  -- uniqueness before performing any numeric or enum casts.
  select
    coalesce(
      bool_and(
        coalesce(
          case
            when coalesce(jsonb_typeof(item.elem), '') <> 'object' then false
            when not (item.elem ?& array['addressKey', 'addressText', 'status']) then false
            when (
              item.elem - array[
                'addressKey',
                'addressText',
                'status',
                'latitude',
                'longitude',
                'precision',
                'matchedLevel',
                'matchedLabel',
                'confidence'
              ]
            ) <> '{}'::jsonb then false
            when coalesce(jsonb_typeof(item.elem -> 'addressKey'), '') <> 'string' then false
            when (item.elem ->> 'addressKey') !~ '[^[:space:]]' then false
            when octet_length(item.elem ->> 'addressKey') > 2000 then false
            when coalesce(jsonb_typeof(item.elem -> 'addressText'), '') <> 'string' then false
            when (item.elem ->> 'addressText') !~ '[^[:space:]]' then false
            when coalesce(jsonb_typeof(item.elem -> 'status'), '') <> 'string' then false
            when (item.elem ->> 'status') = 'found' then
              item.elem ?& array['latitude', 'longitude', 'precision', 'matchedLevel'] and
              coalesce(jsonb_typeof(item.elem -> 'latitude'), '') = 'number' and
              coalesce(jsonb_typeof(item.elem -> 'longitude'), '') = 'number' and
              coalesce(jsonb_typeof(item.elem -> 'precision'), '') = 'string' and
              coalesce(item.elem ->> 'precision', '') in ('address', 'street', 'district', 'region') and
              coalesce(jsonb_typeof(item.elem -> 'matchedLevel'), '') = 'number' and
              coalesce(item.elem ->> 'matchedLevel', '') in ('0', '1', '2') and
              coalesce(jsonb_typeof(item.elem -> 'matchedLabel'), 'null') in ('null', 'string') and
              coalesce(jsonb_typeof(item.elem -> 'confidence'), 'null') in ('null', 'number')
            when (item.elem ->> 'status') = 'not_found' then
              coalesce(jsonb_typeof(item.elem -> 'latitude'), 'null') = 'null' and
              coalesce(jsonb_typeof(item.elem -> 'longitude'), 'null') = 'null' and
              coalesce(jsonb_typeof(item.elem -> 'precision'), 'null') = 'null' and
              coalesce(jsonb_typeof(item.elem -> 'matchedLevel'), 'null') = 'null' and
              coalesce(jsonb_typeof(item.elem -> 'matchedLabel'), 'null') = 'null' and
              coalesce(jsonb_typeof(item.elem -> 'confidence'), 'null') = 'null'
            else false
          end,
          false
        )
      ),
      false
    ),
    count(
      distinct case
        when coalesce(jsonb_typeof(item.elem), '') = 'object' and
          coalesce(jsonb_typeof(item.elem -> 'addressKey'), '') = 'string' then item.elem ->> 'addressKey'
        else null::text
      end
    )::integer
  into v_shape_valid, v_distinct_key_count
  from jsonb_array_elements(p_results) as item (elem);

  if v_shape_valid is not true or v_distinct_key_count <> v_result_count then
    raise exception 'Provider location results are not valid'
      using errcode = '22023', hint = 'location_invalid';
  end if;

  -- Pass 2: verify every (addressKey, addressText) pair exists in the locked
  -- payload chains and all numeric fields convert cleanly within bounds.
  begin
    with payload_chains as (
      select distinct
        c.item ->> 'addressKey' as address_key,
        c.item ->> 'addressText' as address_text
      from jsonb_array_elements(v_chains) as c (item)
      where
        coalesce(jsonb_typeof(c.item), '') = 'object' and
        coalesce(jsonb_typeof(c.item -> 'addressKey'), '') = 'string' and
        coalesce(jsonb_typeof(c.item -> 'addressText'), '') = 'string'
    ),
    parsed as (
      select
        item.elem ->> 'addressKey' as address_key,
        item.elem ->> 'addressText' as address_text,
        item.elem ->> 'status' as status_text,
        case
          when (item.elem ->> 'status') = 'found' then (item.elem -> 'latitude')::numeric
          else null::numeric
        end as lat_num,
        case
          when (item.elem ->> 'status') = 'found' then (item.elem -> 'longitude')::numeric
          else null::numeric
        end as lng_num,
        case
          when (item.elem ->> 'status') = 'found' and
            coalesce(jsonb_typeof(item.elem -> 'confidence'), '') = 'number' then (item.elem -> 'confidence')::numeric
          else null::numeric
        end as conf_num
      from jsonb_array_elements(p_results) as item (elem)
    )
    select coalesce(
      bool_and(
        coalesce(
          pc.address_key is not null and
          case
            when p.status_text = 'not_found' then true
            when p.lat_num is null or p.lng_num is null then false
            when p.lat_num not between -90::numeric and 90::numeric then false
            when p.lng_num not between -180::numeric and 180::numeric then false
            when p.conf_num is not null and
              p.conf_num not between 0::numeric and 1::numeric then false
            else
              coalesce(p.lat_num::double precision between -90 and 90, false) and
              coalesce(p.lng_num::double precision between -180 and 180, false) and
              (p.conf_num is null or coalesce(p.conf_num::double precision between 0 and 1, false))
          end,
          false
        )
      ),
      false
    )
    into v_values_valid
    from parsed p
    left join payload_chains pc
      on pc.address_key = p.address_key
     and pc.address_text = p.address_text;
  exception
    when data_exception then
      v_values_valid := false;
  end;

  if v_values_valid is not true then
    raise exception 'Provider location results are not valid'
      using errcode = '22023', hint = 'location_invalid';
  end if;

  -- Lock matching existing target rows in ascending address_key order before
  -- upserting so concurrent writes stay deadlock-free.
  select array_agg(item.elem ->> 'addressKey' order by item.elem ->> 'addressKey' asc)
  into v_address_keys
  from jsonb_array_elements(p_results) as item (elem);

  perform a.id
  from public.datasets__geocoded_addresses a
  where
    a.dataset_id = v_dataset_id and
    a.address_key = any (v_address_keys)
  order by a.address_key asc
  for update;

  with ordered_rows as (
    select
      item.elem ->> 'addressKey' as address_key,
      item.elem ->> 'addressText' as address_text,
      (item.elem ->> 'status')::public.datasets__geocoded_addresses__status as status,
      case
        when (item.elem ->> 'status') = 'found' then (item.elem -> 'latitude')::numeric::double precision
        else null::double precision
      end as latitude,
      case
        when (item.elem ->> 'status') = 'found' then (item.elem -> 'longitude')::numeric::double precision
        else null::double precision
      end as longitude,
      case
        when (item.elem ->> 'status') = 'found' then (item.elem ->> 'precision')::public.datasets__geocoded_addresses__precision
        else null::public.datasets__geocoded_addresses__precision
      end as precision,
      case
        when (item.elem ->> 'status') = 'found' then (item.elem ->> 'matchedLevel')::smallint
        else null::smallint
      end as matched_level,
      case
        when (item.elem ->> 'status') = 'found' and
          jsonb_typeof(item.elem -> 'matchedLabel') = 'string' then item.elem ->> 'matchedLabel'
        else null::text
      end as matched_label,
      case
        when (item.elem ->> 'status') = 'found' and
          jsonb_typeof(item.elem -> 'confidence') = 'number' then (item.elem -> 'confidence')::numeric::double precision
        else null::double precision
      end as confidence
    from jsonb_array_elements(p_results) as item (elem)
  ),
  upserted as (
    insert into public.datasets__geocoded_addresses (
      workspace_id,
      dataset_id,
      address_key,
      address_text,
      status,
      latitude,
      longitude,
      precision,
      matched_level,
      matched_label,
      confidence,
      source
    )
    select
      v_workspace_id,
      v_dataset_id,
      r.address_key,
      r.address_text,
      r.status,
      r.latitude,
      r.longitude,
      r.precision,
      r.matched_level,
      r.matched_label,
      r.confidence,
      'provider'::public.datasets__geocoded_addresses__source
    from ordered_rows r
    order by r.address_key asc
    on conflict (dataset_id, address_key) do update
    set
      address_text = excluded.address_text,
      status = excluded.status,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      precision = excluded.precision,
      matched_level = excluded.matched_level,
      matched_label = excluded.matched_label,
      confidence = excluded.confidence,
      source = 'provider'::public.datasets__geocoded_addresses__source
    where
      public.datasets__geocoded_addresses.source = 'provider'::public.datasets__geocoded_addresses__source
    returning 1
  )
  select count(*)::integer
  into v_written
  from upserted;

  return jsonb_build_object('kind', 'ok', 'written', v_written);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rpc_background_jobs__start_geocode_dataset(p_dataset_id uuid, p_chains jsonb, p_expected_binding jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid;
  v_workspace_id uuid;
  v_authorized_workspace_id uuid;
  v_role_group_ids uuid[];
  v_user_group_ids uuid[];
  v_chain_count integer;
  v_chains_valid boolean;
  v_distinct_key_count integer;
  v_levels_valid boolean;
  v_binding_status text;
  v_binding public.datasets__geocoding_bindings;
  v_utc_now timestamp without time zone;
  v_month_start date;
  v_next_month_start date;
  v_first_needed integer;
  v_allowance integer;
  v_used_this_month bigint;
  v_held bigint;
  v_remaining bigint;
  v_job_id uuid;
  v_payload jsonb;
begin
  v_user_id := auth.uid ();

  -- Pre-lock visibility and edit check before disclosing any dataset, chain,
  -- or binding state.
  if v_user_id is null or
    public.datasets__geocoding_bindings__caller_can_edit_dataset (p_dataset_id) is not true then
    raise exception 'Only an editor of this dataset can find locations for its addresses'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  select ds.workspace_id
  into v_workspace_id
  from public.datasets ds
  where ds.id = p_dataset_id;

  if v_workspace_id is null then
    raise exception 'Only an editor of this dataset can find locations for its addresses'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  -- Common lock prefix: workspace FOR SHARE, then dataset FOR NO KEY UPDATE
  -- through authorize_editor.
  perform 1
  from public.workspaces w
  where w.id = v_workspace_id
  for share;

  if not found then
    raise exception 'Only an editor of this dataset can find locations for its addresses'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  v_authorized_workspace_id := public.datasets__geocoding_bindings__authorize_editor (p_dataset_id);

  if v_authorized_workspace_id is distinct from v_workspace_id then
    raise exception 'Only an editor of this dataset can find locations for its addresses'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  -- Hold caller auth and permission rows FOR SHARE in stable ID order so
  -- concurrent revocations serialize with enqueue.
  select coalesce(
    array_agg(locked_wm.role_group_id order by locked_wm.id) filter (where locked_wm.role_group_id is not null),
    '{}'::uuid[]
  )
  into v_role_group_ids
  from (
    select wm.id, wm.role_group_id
    from public.workspace_memberships wm
    where
      wm.workspace_id = v_workspace_id and
      wm.user_id = v_user_id
    order by wm.id
    for share
  ) as locked_wm;

  if cardinality(v_role_group_ids) > 0 then
    perform rgar.id
    from public.role_group_app_roles rgar
    where
      rgar.role_group_id = any (v_role_group_ids) and
      rgar.app in (
        'settings'::public.app_type,
        'data_sources'::public.app_type
      )
    order by rgar.id
    for share;
  end if;

  select coalesce(array_agg(locked_ug.id order by locked_ug.id), '{}'::uuid[])
  into v_user_group_ids
  from (
    select ug.id
    from public.user_groups ug
    where ug.workspace_id = v_workspace_id
    order by ug.id
    for share
  ) as locked_ug;

  if cardinality(v_user_group_ids) > 0 then
    perform ugm.id
    from public.user_group_memberships ugm
    where
      ugm.user_group_id = any (v_user_group_ids) and
      ugm.user_id = v_user_id
    order by ugm.id
    for share;
  end if;

  perform rs.id
  from public.resource_shares rs
  where
    rs.workspace_id = v_workspace_id and
    rs.resource_type = 'dataset'::public.resource_type and
    rs.resource_id = p_dataset_id
  order by rs.id
  for share;

  if public.datasets__geocoding_bindings__caller_can_edit_dataset (p_dataset_id) is not true then
    raise exception 'Only an editor of this dataset can find locations for its addresses'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  -- Validate the entire chains array before filtering or checking binding.
  if p_chains is null or jsonb_typeof(p_chains) <> 'array' then
    raise exception 'The addresses to locate are not valid'
      using errcode = '22023', hint = 'chains_invalid';
  end if;

  v_chain_count := jsonb_array_length(p_chains);

  if v_chain_count = 0 then
    raise exception 'The addresses to locate are not valid'
      using errcode = '22023', hint = 'chains_invalid';
  end if;

  if v_chain_count > 10000 then
    raise exception 'Too many distinct addresses for one location run'
      using errcode = '22023', hint = 'too_many_addresses';
  end if;

  select
    coalesce(
      bool_and(
        case
          when jsonb_typeof(chain.item) <> 'object' then false
          when not (chain.item ?& array['addressKey', 'addressText', 'levels']) then false
          when (chain.item - array['addressKey', 'addressText', 'levels']) <> '{}'::jsonb then false
          when jsonb_typeof(chain.item -> 'addressKey') <> 'string' then false
          when (chain.item ->> 'addressKey') !~ '[^[:space:]]' then false
          when octet_length(chain.item ->> 'addressKey') > 2000 then false
          when jsonb_typeof(chain.item -> 'addressText') <> 'string' then false
          when (chain.item ->> 'addressText') !~ '[^[:space:]]' then false
          when octet_length(chain.item ->> 'addressText') > 2500 then false
          when jsonb_typeof(chain.item -> 'levels') <> 'array' then false
          when jsonb_array_length(chain.item -> 'levels') not between 1 and 3 then false
          else true
        end
      ),
      false
    ),
    count(
      distinct case
        when jsonb_typeof(chain.item) = 'object' and
          jsonb_typeof(chain.item -> 'addressKey') = 'string' then chain.item ->> 'addressKey'
        else null::text
      end
    )::integer
  into v_chains_valid, v_distinct_key_count
  from jsonb_array_elements(p_chains) as chain (item);

  if v_chains_valid is not true or v_distinct_key_count <> v_chain_count then
    raise exception 'The addresses to locate are not valid'
      using errcode = '22023', hint = 'chains_invalid';
  end if;

  with expanded_levels as (
    select
      chain.ord as chain_ord,
      lvl.ord as lvl_ord,
      case
        when jsonb_typeof(lvl.item) <> 'object' then null::smallint
        when not (lvl.item ?& array['level', 'text']) then null::smallint
        when (lvl.item - array['level', 'text']) <> '{}'::jsonb then null::smallint
        when jsonb_typeof(lvl.item -> 'level') <> 'number' then null::smallint
        when jsonb_typeof(lvl.item -> 'text') <> 'string' then null::smallint
        when (lvl.item ->> 'text') !~ '[^\x09-\x0d\x20]' then null::smallint
        when octet_length(lvl.item ->> 'text') > 2500 then null::smallint
        when (lvl.item ->> 'level') = '0' then 0::smallint
        when (lvl.item ->> 'level') = '1' then 1::smallint
        when (lvl.item ->> 'level') = '2' then 2::smallint
        else null::smallint
      end as level_num,
      case
        when jsonb_typeof(lvl.item) = 'object' and
          jsonb_typeof(lvl.item -> 'text') = 'string' then lvl.item ->> 'text'
        else null::text
      end as level_text
    from jsonb_array_elements(p_chains) with ordinality as chain (item, ord)
    cross join lateral jsonb_array_elements(chain.item -> 'levels') with ordinality as lvl (item, ord)
  ), ordered_levels as (
    select
      el.chain_ord,
      el.level_num,
      el.level_text,
      lag(el.level_num) over (
        partition by el.chain_ord
        order by el.lvl_ord
      ) as prev_level_num
    from expanded_levels el
  ), per_chain as (
    select
      ol.chain_ord,
      bool_and(
        ol.level_num is not null and
        (ol.prev_level_num is null or ol.level_num > ol.prev_level_num)
      ) as levels_ok,
      count(distinct ol.level_text) = count(*) as texts_distinct
    from ordered_levels ol
    group by ol.chain_ord
  )
  select coalesce(bool_and(pc.levels_ok and pc.texts_distinct), false)
  into v_levels_valid
  from per_chain pc;

  if v_levels_valid is not true then
    raise exception 'The addresses to locate are not valid'
      using errcode = '22023', hint = 'chains_invalid';
  end if;

  -- Lock binding and named input columns and verify exact snapshot match.
  v_binding_status := public.background_jobs__lock_geocode_binding (
    p_dataset_id,
    v_workspace_id,
    p_expected_binding
  );

  if v_binding_status = 'no_binding' then
    raise exception 'This dataset has no location settings yet'
      using errcode = '23514', hint = 'no_binding';
  end if;

  if v_binding_status <> 'ok' then
    raise exception 'Location settings changed since preview'
      using errcode = '23514', hint = 'geocoding_settings_changed';
  end if;

  select *
  into strict v_binding
  from public.datasets__geocoding_bindings b
  where
    b.dataset_id = p_dataset_id and
    b.workspace_id = v_workspace_id;

  -- Serialized on the dataset row lock: at most one queued or running job.
  if exists (
    select 1
    from public.background_jobs j
    where
      j.dataset_id = p_dataset_id and
      j.job_type = 'geocode_dataset'::public.background_jobs__type and
      j.status in (
        'queued'::public.background_jobs__status,
        'running'::public.background_jobs__status
      )
  ) then
    raise exception 'A location run is already queued or running for this dataset'
      using errcode = '23514', hint = 'already_running';
  end if;

  -- Common quota lock suffix: subscription row if present, then global
  -- geocoding accounting advisory lock, then fresh UTC clock sample.
  perform 1
  from public.subscriptions s
  where s.workspace_id = v_workspace_id
  for share;

  perform pg_advisory_xact_lock(840, 5);

  v_utc_now := clock_timestamp() at time zone 'UTC';
  v_month_start := date_trunc('month', v_utc_now)::date;
  v_next_month_start := (date_trunc('month', v_utc_now) + interval '1 month')::date;

  if exists (
    select 1
    from public.geocoding_submissions gs
    where
      gs.dataset_id = p_dataset_id and
      gs.status in ('dispatching', 'ambiguous')
  ) then
    raise exception 'A previous location lookup batch requires reconciliation before starting a new run'
      using errcode = '23514', hint = 'geocoding_reconciliation_required';
  end if;

  select count(distinct (chain.item -> 'levels' -> 0 ->> 'text'))::integer
  into v_first_needed
  from jsonb_array_elements(p_chains) as chain (item)
  where not exists (
    select 1
    from public.datasets__geocoded_addresses a
    where
      a.dataset_id = p_dataset_id and
      a.address_key = (chain.item ->> 'addressKey')
  );

  v_allowance := public.util__geocoding_monthly_allowance (v_workspace_id);

  select coalesce(sum(u.lookup_count), 0)::bigint
  into v_used_this_month
  from public.workspaces__geocoding_usage u
  where
    u.workspace_id = v_workspace_id and
    u.usage_date >= v_month_start and
    u.usage_date < v_next_month_start;

  select coalesce(sum(gs.lookup_count), 0)::bigint
  into v_held
  from public.geocoding_submissions gs
  where
    gs.workspace_id = v_workspace_id and
    gs.status in ('reserved', 'dispatching', 'ambiguous');

  v_remaining := greatest(0::bigint, v_allowance::bigint - v_used_this_month - v_held);

  if v_first_needed > v_remaining then
    raise exception 'Not enough monthly location lookups remaining for this dataset'
      using
        errcode = '23514',
        hint = 'allowance_exceeded',
        detail = jsonb_build_object('remaining', v_remaining)::text;
  end if;

  -- Final permission recheck immediately before inserting queue rows.
  if public.datasets__geocoding_bindings__caller_can_edit_dataset (p_dataset_id) is not true then
    raise exception 'Only an editor of this dataset can find locations for its addresses'
      using errcode = '42501', hint = 'dataset_editor_required';
  end if;

  insert into public.background_jobs (
    workspace_id,
    created_by,
    job_type,
    dataset_id,
    status,
    progress_current,
    progress_total
  )
  values (
    v_workspace_id,
    v_user_id,
    'geocode_dataset'::public.background_jobs__type,
    p_dataset_id,
    'queued'::public.background_jobs__status,
    0,
    v_chain_count
  )
  returning id into strict v_job_id;

  v_payload := jsonb_build_object(
    'id', v_binding.id,
    'updatedAt', to_char(v_binding.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'datasetId', v_binding.dataset_id,
    'workspaceId', v_binding.workspace_id,
    'addressColumnIds', to_jsonb(v_binding.address_column_ids),
    'countryCode', v_binding.country_code,
    'language', v_binding.language,
    'chains', p_chains
  );

  insert into public.background_jobs__payloads (
    job_id,
    payload,
    state
  )
  values (
    v_job_id,
    v_payload,
    '{}'::jsonb
  );

  return v_job_id;
end;
$function$
;
