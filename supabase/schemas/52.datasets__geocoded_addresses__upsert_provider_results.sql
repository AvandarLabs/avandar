/**
 * Atomically upserts one chunk of claim-fenced provider geocoding results into
 * `public.datasets__geocoded_addresses` without overwriting manual locations.
 *
 * Acquires the canonical geocoding run lock prefix via
 * `background_jobs__lock_geocode_run` first so lost ownership or stale
 * settings short-circuit with zero mutations. Validates the entire JSON array
 * strictly against the locked payload chains and value bounds before casting
 * or writing, rejecting malformed or mixed invalid chunks atomically with
 * `22023` / `location_invalid` and no input-quoting detail. Locks matching
 * existing address rows in ascending `address_key` order before upserting and
 * returns the exact count of rows inserted or updated.
 *
 * SECURITY DEFINER: only `service_role` may invoke this function.
 *
 * @param p_job_id Running `geocode_dataset` job id.
 * @param p_claim_id Active fencing claim token.
 * @param p_results Non-empty JSON array of 1 to 1,000 resolved addresses.
 * @returns `{"kind": "ok", "written": N}`, `{"kind": "lost"}`, or
 *   `{"kind": "stale"}`.
 */
create or replace function public.datasets__geocoded_addresses__upsert_provider_results (
  p_job_id uuid,
  p_claim_id uuid,
  p_results jsonb
) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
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
            when (item.elem ->> 'addressKey') !~ '[^\x09-\x0d\x20]' then false
            when octet_length(item.elem ->> 'addressKey') > 2000 then false
            when coalesce(jsonb_typeof(item.elem -> 'addressText'), '') <> 'string' then false
            when (item.elem ->> 'addressText') !~ '[^\x09-\x0d\x20]' then false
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
$$;

-- Service role only: called by the job server for claim-scoped runs.
revoke
execute on function public.datasets__geocoded_addresses__upsert_provider_results (uuid, uuid, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.datasets__geocoded_addresses__upsert_provider_results (uuid, uuid, jsonb) to service_role;
