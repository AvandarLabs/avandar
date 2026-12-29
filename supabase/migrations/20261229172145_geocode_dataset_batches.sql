  create table "public"."geocoding_submissions" (
    "submission_id" uuid not null default gen_random_uuid(),
    "job_id" uuid not null,
    "dataset_id" uuid not null,
    "workspace_id" uuid not null,
    "sequence_no" integer not null,
    "level" smallint not null,
    "text_refs" integer[] not null,
    "lookup_count" integer not null,
    "first_count" integer not null,
    "status" text not null,
    "reserved_at" timestamp with time zone not null default clock_timestamp(),
    "authorized_at" timestamp with time zone,
    "accepted_at" timestamp with time zone,
    "deadline_at" timestamp with time zone,
    "usage_date" date,
    "provider_batch_id" text,
    "retry_used" boolean not null default false,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."geocoding_submissions" enable row level security;

CREATE INDEX geocoding_submissions__accepted_usage_date_idx ON public.geocoding_submissions USING btree (usage_date) WHERE (status = 'accepted'::text);

CREATE UNIQUE INDEX geocoding_submissions__active_intent_job_id_idx ON public.geocoding_submissions USING btree (job_id) WHERE (status = ANY (ARRAY['reserved'::text, 'dispatching'::text, 'ambiguous'::text]));

CREATE UNIQUE INDEX geocoding_submissions__job_id_sequence_no_key ON public.geocoding_submissions USING btree (job_id, sequence_no);

CREATE UNIQUE INDEX geocoding_submissions__provider_batch_id_idx ON public.geocoding_submissions USING btree (provider_batch_id) WHERE (provider_batch_id IS NOT NULL);

CREATE INDEX geocoding_submissions__unsettled_dataset_id_idx ON public.geocoding_submissions USING btree (dataset_id) WHERE (status = ANY (ARRAY['reserved'::text, 'dispatching'::text, 'ambiguous'::text]));

CREATE INDEX geocoding_submissions__unsettled_workspace_id_idx ON public.geocoding_submissions USING btree (workspace_id) WHERE (status = ANY (ARRAY['reserved'::text, 'dispatching'::text, 'ambiguous'::text]));

CREATE UNIQUE INDEX geocoding_submissions_pkey ON public.geocoding_submissions USING btree (submission_id);

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions_pkey" PRIMARY KEY using index "geocoding_submissions_pkey";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__first_count_range" CHECK (((first_count >= 0) AND (first_count <= lookup_count))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__first_count_range";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__job_id_sequence_no_key" UNIQUE using index "geocoding_submissions__job_id_sequence_no_key";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__level_range" CHECK (((level >= 0) AND (level <= 2))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__level_range";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__lookup_count_matches" CHECK (((lookup_count >= 1) AND (lookup_count <= 1000) AND (lookup_count = cardinality(text_refs)))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__lookup_count_matches";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__provider_batch_id_valid" CHECK (((provider_batch_id IS NULL) OR ((length(provider_batch_id) >= 1) AND (length(provider_batch_id) <= 256) AND (provider_batch_id ~ '^[\x21-\x7e]+$'::text) AND (provider_batch_id !~ '[/?#\\]'::text) AND (provider_batch_id !~ '^[A-Za-z][A-Za-z0-9+.-]*:'::text) AND (POSITION(('://'::text) IN (provider_batch_id)) = 0)))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__provider_batch_id_valid";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__sequence_no_non_negative" CHECK ((sequence_no >= 0)) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__sequence_no_non_negative";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__state_consistent" CHECK (
CASE status
    WHEN 'reserved'::text THEN ((authorized_at IS NULL) AND (accepted_at IS NULL) AND (deadline_at IS NULL) AND (usage_date IS NULL) AND (provider_batch_id IS NULL) AND (retry_used = false))
    WHEN 'released'::text THEN ((authorized_at IS NULL) AND (accepted_at IS NULL) AND (deadline_at IS NULL) AND (usage_date IS NULL) AND (provider_batch_id IS NULL) AND (retry_used = false))
    WHEN 'dispatching'::text THEN ((authorized_at IS NOT NULL) AND (deadline_at IS NOT NULL) AND (accepted_at IS NULL) AND (usage_date IS NULL) AND (provider_batch_id IS NULL) AND (retry_used = false))
    WHEN 'ambiguous'::text THEN ((authorized_at IS NOT NULL) AND (deadline_at IS NOT NULL) AND (accepted_at IS NULL) AND (usage_date IS NULL) AND (provider_batch_id IS NULL) AND (retry_used = false))
    WHEN 'accepted'::text THEN ((authorized_at IS NOT NULL) AND (deadline_at IS NOT NULL) AND (accepted_at IS NOT NULL) AND (usage_date IS NOT NULL) AND (provider_batch_id IS NOT NULL))
    WHEN 'refused'::text THEN ((authorized_at IS NOT NULL) AND (deadline_at IS NOT NULL) AND (accepted_at IS NULL) AND (usage_date IS NULL) AND (provider_batch_id IS NULL) AND (retry_used = false))
    ELSE false
END) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__state_consistent";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__status_valid" CHECK ((status = ANY (ARRAY['reserved'::text, 'dispatching'::text, 'ambiguous'::text, 'accepted'::text, 'refused'::text, 'released'::text]))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__status_valid";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__text_refs_valid" CHECK (
CASE
    WHEN ((array_ndims(text_refs) = 1) AND (array_lower(text_refs, 1) = 1) AND ((cardinality(text_refs) >= 1) AND (cardinality(text_refs) <= 1000))) THEN ((array_position(text_refs, NULL::integer) IS NULL) AND (0 <= ALL (text_refs)))
    ELSE false
END) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__text_refs_valid";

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

CREATE OR REPLACE FUNCTION public.background_jobs__payloads__release_reserved_submissions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (
    select 1
    from public.geocoding_submissions gs
    where
      gs.job_id = old.job_id and
      gs.status = 'reserved'
  ) then
    return old;
  end if;

  perform pg_advisory_xact_lock(840, 5);

  update public.geocoding_submissions gs
  set status = 'released'
  where
    gs.job_id = old.job_id and
    gs.status = 'reserved';

  return old;
end;
$function$
;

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

CREATE OR REPLACE FUNCTION public.geocoding_submissions__authorize(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_daily_ceiling integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_lock_status text;
  v_dataset_id uuid;
  v_workspace_id uuid;
  v_payload jsonb;
  v_state jsonb;
  v_sub public.geocoding_submissions;
  v_matched_count integer;
  v_eligible_count integer;
  v_recomputed_first integer;
  v_has_accepted_overlap boolean;
  v_valid_ceiling boolean;
  v_daily_room integer;
  v_monthly_room integer;
  v_now timestamptz;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', v_lock_status);
  end if;

  select j.dataset_id, j.workspace_id, p.payload, p.state
  into strict v_dataset_id, v_workspace_id, v_payload, v_state
  from public.background_jobs j
  join public.background_jobs__payloads p on p.job_id = j.id
  where j.id = p_job_id;

  -- Common quota lock suffix: subscription row if present, then global
  -- geocoding accounting advisory lock.
  perform 1
  from public.subscriptions s
  where s.workspace_id = v_workspace_id
  for share;

  perform pg_advisory_xact_lock(840, 5);

  if p_submission_id is null then
    return jsonb_build_object('kind', 'refresh');
  end if;

  select *
  into v_sub
  from public.geocoding_submissions gs
  where
    gs.submission_id = p_submission_id and
    gs.job_id = p_job_id
  for update;

  if not found then
    return jsonb_build_object('kind', 'refresh');
  end if;

  if v_sub.status in ('dispatching', 'ambiguous') then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  if v_sub.status <> 'reserved' then
    return jsonb_build_object('kind', 'refresh');
  end if;

  if exists (
    select 1
    from public.geocoding_submissions other
    where
      other.dataset_id = v_dataset_id and
      other.submission_id <> v_sub.submission_id and
      other.status in ('dispatching', 'ambiguous')
  ) then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  select
    count(*)::integer,
    coalesce(count(*) filter (where d.has_eligible_uncovered), 0)::integer,
    coalesce(count(*) filter (where d.is_first), 0)::integer
  into v_matched_count, v_eligible_count, v_recomputed_first
  from unnest(v_sub.text_refs) as req (text_ref)
  join public.geocoding_submissions__payload_dictionary (p_job_id, v_dataset_id, v_payload, v_state) as d
    on d.text_ref = req.text_ref
   and d.level = v_sub.level;

  select exists (
    select 1
    from public.geocoding_submissions acc
    where
      acc.job_id = p_job_id and
      acc.status = 'accepted' and
      acc.text_refs && v_sub.text_refs
  )
  into v_has_accepted_overlap;

  v_valid_ceiling := (p_daily_ceiling is not null and p_daily_ceiling >= 1);

  if v_valid_ceiling then
    select qr.daily_room, qr.monthly_room
    into strict v_daily_room, v_monthly_room
    from public.geocoding_submissions__quota_room (
      v_workspace_id,
      p_daily_ceiling,
      v_sub.submission_id
    ) as qr;
  else
    v_daily_room := 0;
    v_monthly_room := 0;
  end if;

  if not v_valid_ceiling or
    v_matched_count <> v_sub.lookup_count or
    v_eligible_count <> v_sub.lookup_count or
    v_recomputed_first <> v_sub.first_count or
    v_has_accepted_overlap or
    v_sub.lookup_count > v_daily_room or
    v_sub.first_count > v_monthly_room then
    update public.geocoding_submissions gs
    set status = 'released'
    where gs.submission_id = v_sub.submission_id;

    return jsonb_build_object('kind', 'refresh');
  end if;

  v_now := clock_timestamp();

  update public.geocoding_submissions gs
  set
    status = 'dispatching',
    authorized_at = v_now,
    deadline_at = v_now + interval '30 minutes'
  where gs.submission_id = v_sub.submission_id;

  return jsonb_build_object(
    'kind', 'dispatch',
    'submissionId', v_sub.submission_id,
    'textRefs', to_jsonb(v_sub.text_refs)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__claim_read_retry(p_job_id uuid, p_claim_id uuid, p_submission_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_lock_status text;
  v_sub public.geocoding_submissions;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', v_lock_status);
  end if;

  perform pg_advisory_xact_lock(840, 5);

  if p_submission_id is null then
    return jsonb_build_object('kind', 'exhausted');
  end if;

  select *
  into v_sub
  from public.geocoding_submissions gs
  where
    gs.submission_id = p_submission_id and
    gs.job_id = p_job_id
  for update;

  if not found then
    return jsonb_build_object('kind', 'exhausted');
  end if;

  if v_sub.status = 'accepted' and
    v_sub.retry_used = false and
    clock_timestamp() < v_sub.deadline_at then
    update public.geocoding_submissions gs
    set retry_used = true
    where gs.submission_id = v_sub.submission_id;

    return jsonb_build_object('kind', 'retry');
  end if;

  return jsonb_build_object('kind', 'exhausted');
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__inspect(p_job_id uuid, p_claim_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_lock_status text;
  v_dataset_id uuid;
  v_payload jsonb;
  v_found_count integer;
  v_not_found_count integer;
  v_covered jsonb;
  v_submissions jsonb;
  v_lookup_count integer;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status = 'lost' then
    return jsonb_build_object('kind', 'lost');
  end if;

  select j.dataset_id, p.payload
  into strict v_dataset_id, v_payload
  from public.background_jobs j
  join public.background_jobs__payloads p on p.job_id = j.id
  where j.id = p_job_id;

  if v_lock_status = 'stale' then
    if jsonb_typeof(v_payload) = 'object' and
      jsonb_typeof(v_payload -> 'chains') = 'array' and
      v_dataset_id is not null then
      select
        coalesce(count(*) filter (where a.status::text = 'found'), 0)::integer,
        coalesce(count(*) filter (where a.status::text = 'not_found'), 0)::integer
      into v_found_count, v_not_found_count
      from jsonb_array_elements(v_payload -> 'chains') as chain (item)
      join public.datasets__geocoded_addresses a
        on a.dataset_id = v_dataset_id
       and a.address_key = (chain.item ->> 'addressKey');
    else
      v_found_count := 0;
      v_not_found_count := 0;
    end if;

    select coalesce(sum(gs.lookup_count) filter (where gs.status = 'accepted'), 0)::integer
    into v_lookup_count
    from public.geocoding_submissions gs
    where gs.job_id = p_job_id;

    return jsonb_build_object(
      'kind', 'stale',
      'foundCount', v_found_count,
      'notFoundCount', v_not_found_count,
      'lookupCount', v_lookup_count
    );
  end if;

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', 'lost');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'chainIndex', (chain.ord - 1)::integer,
        'status', a.status::text,
        'source', a.source::text
      )
      order by chain.ord
    ),
    '[]'::jsonb
  )
  into v_covered
  from jsonb_array_elements(v_payload -> 'chains') with ordinality as chain (item, ord)
  join public.datasets__geocoded_addresses a
    on a.dataset_id = v_dataset_id
   and a.address_key = (chain.item ->> 'addressKey');

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'submissionId', gs.submission_id,
          'sequenceNo', gs.sequence_no,
          'level', gs.level,
          'textRefs', to_jsonb(gs.text_refs),
          'lookupCount', gs.lookup_count,
          'firstCount', gs.first_count,
          'status', gs.status,
          'providerBatchId', gs.provider_batch_id,
          'deadlineAt', case
            when gs.deadline_at is null then null
            else to_char(gs.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
          end,
          'retryUsed', gs.retry_used
        )
        order by gs.sequence_no
      ),
      '[]'::jsonb
    ),
    coalesce(sum(gs.lookup_count) filter (where gs.status = 'accepted'), 0)::integer
  into v_submissions, v_lookup_count
  from public.geocoding_submissions gs
  where gs.job_id = p_job_id;

  return jsonb_build_object(
    'kind', 'ok',
    'covered', v_covered,
    'submissions', v_submissions,
    'lookupCount', v_lookup_count
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__payload_dictionary(p_job_id uuid, p_dataset_id uuid, p_payload jsonb, p_state jsonb)
 RETURNS TABLE(text_ref integer, level smallint, has_eligible_uncovered boolean, is_first boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_results_by_text jsonb;
begin
  if p_job_id is null or
    p_dataset_id is null or
    p_payload is null or
    jsonb_typeof(p_payload) <> 'object' or
    jsonb_typeof(p_payload -> 'chains') <> 'array' then
    return;
  end if;

  v_results_by_text := case
    when p_state is not null and
      jsonb_typeof(p_state) = 'object' and
      jsonb_typeof(p_state -> 'resultsByText') = 'object' then
      p_state -> 'resultsByText'
    else '{}'::jsonb
  end;

  return query
  with chains as (
    select
      (chain.ord - 1)::integer as chain_idx,
      chain.item -> 'levels' as levels,
      not exists (
        select 1
        from public.datasets__geocoded_addresses a
        where
          a.dataset_id = p_dataset_id and
          a.address_key = (chain.item ->> 'addressKey')
      ) as is_uncovered
    from jsonb_array_elements(p_payload -> 'chains') with ordinality as chain (item, ord)
  ),
  flattened as (
    select
      c.chain_idx,
      c.is_uncovered,
      (lvl.ord - 1)::integer as level_pos,
      (row_number() over (order by c.chain_idx, lvl.ord) - 1)::integer as flat_ordinal,
      case (lvl.item ->> 'level')
        when '0' then 0::smallint
        when '1' then 1::smallint
        when '2' then 2::smallint
        else null::smallint
      end as entry_level,
      lvl.item ->> 'text' as text_val
    from chains c
    cross join lateral jsonb_array_elements(c.levels) with ordinality as lvl (item, ord)
  ),
  dict as (
    select
      f.text_val,
      min(f.flat_ordinal)::integer as canonical_ref
    from flattened f
    group by f.text_val
  ),
  accepted_refs as (
    select distinct ref.text_ref
    from public.geocoding_submissions gs
    cross join lateral unnest(gs.text_refs) as ref (text_ref)
    where
      gs.job_id = p_job_id and
      gs.status = 'accepted'
  ),
  evaluated as (
    select
      f.chain_idx,
      f.is_uncovered,
      f.level_pos,
      f.entry_level,
      d.canonical_ref,
      (
        ar.text_ref is not null and
        case
          when jsonb_typeof(v_results_by_text -> f.text_val) <> 'object' then false
          when jsonb_typeof((v_results_by_text -> f.text_val) -> 'isFound') <> 'boolean' then false
          when ((v_results_by_text -> f.text_val) ->> 'isFound') = 'false' then true
          when f.entry_level = 0 and ((v_results_by_text -> f.text_val) ->> 'isFound') = 'true' then
            case
              when not ((v_results_by_text -> f.text_val) ? 'confidence') or
                jsonb_typeof((v_results_by_text -> f.text_val) -> 'confidence') = 'null' then true
              when jsonb_typeof((v_results_by_text -> f.text_val) -> 'confidence') = 'number' then
                (((v_results_by_text -> f.text_val) ->> 'confidence')::numeric < 0.4 or
                 ((v_results_by_text -> f.text_val) ->> 'confidence')::numeric > 1)
              else false
            end
          else false
        end
      ) as entry_failed
    from flattened f
    join dict d on d.text_val = f.text_val
    left join accepted_refs ar on ar.text_ref = d.canonical_ref
  ),
  eligible_rows as (
    select
      e.chain_idx,
      e.level_pos,
      e.entry_level,
      e.canonical_ref,
      (
        e.is_uncovered and
        (
          e.level_pos = 0 or
          coalesce(
            bool_and(e.entry_failed) over (
              partition by e.chain_idx
              order by e.level_pos
              rows between unbounded preceding and 1 preceding
            ),
            false
          )
        )
      ) as is_eligible
    from evaluated e
  ),
  first_refs as (
    select distinct e.canonical_ref
    from evaluated e
    where e.is_uncovered and e.level_pos = 0
  )
  select
    er.canonical_ref as text_ref,
    er.entry_level as level,
    bool_or(er.is_eligible) as has_eligible_uncovered,
    (fr.canonical_ref is not null) as is_first
  from eligible_rows er
  left join first_refs fr on fr.canonical_ref = er.canonical_ref
  where er.entry_level is not null
  group by er.canonical_ref, er.entry_level, fr.canonical_ref;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__quota_room(p_workspace_id uuid, p_daily_ceiling integer, p_exclude_submission_id uuid)
 RETURNS TABLE(daily_room integer, monthly_room integer, utc_today date)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_utc_now timestamp without time zone;
  v_today date;
  v_month_start date;
  v_next_month_start date;
  v_global_usage_today bigint;
  v_vanished_accepted_today bigint;
  v_global_held bigint;
  v_ws_accepted_month bigint;
  v_ws_held bigint;
  v_allowance integer;
begin
  v_utc_now := clock_timestamp() at time zone 'UTC';
  v_today := v_utc_now::date;
  v_month_start := date_trunc('month', v_utc_now)::date;
  v_next_month_start := (v_month_start + interval '1 month')::date;

  -- Read active workspace daily usage and vanished-workspace accepted
  -- submissions in one statement so both share a single MVCC snapshot if an
  -- unrelated workspace is deleted concurrently.
  select
    coalesce(
      (
        select sum(u.lookup_count)
        from public.workspaces__geocoding_usage u
        where u.usage_date = v_today
      ),
      0
    )::bigint,
    coalesce(
      (
        select sum(gs.lookup_count)
        from public.geocoding_submissions gs
        where
          gs.status = 'accepted' and
          gs.usage_date = v_today and
          not exists (
            select 1
            from public.workspaces w
            where w.id = gs.workspace_id
          )
      ),
      0
    )::bigint
  into v_global_usage_today, v_vanished_accepted_today;

  select coalesce(sum(gs.lookup_count), 0)::bigint
  into v_global_held
  from public.geocoding_submissions gs
  where
    gs.status in ('reserved', 'dispatching', 'ambiguous') and
    (
      p_exclude_submission_id is null or
      gs.submission_id <> p_exclude_submission_id
    );

  select coalesce(sum(u.lookup_count), 0)::bigint
  into v_ws_accepted_month
  from public.workspaces__geocoding_usage u
  where
    u.workspace_id = p_workspace_id and
    u.usage_date >= v_month_start and
    u.usage_date < v_next_month_start;

  -- All unresolved workspace holds (including fallback batches) reduce
  -- available monthly room for new first-lookup reservations.
  select coalesce(sum(gs.lookup_count), 0)::bigint
  into v_ws_held
  from public.geocoding_submissions gs
  where
    gs.workspace_id = p_workspace_id and
    gs.status in ('reserved', 'dispatching', 'ambiguous') and
    (
      p_exclude_submission_id is null or
      gs.submission_id <> p_exclude_submission_id
    );

  v_allowance := public.util__geocoding_monthly_allowance (p_workspace_id);

  daily_room := greatest(
    0::bigint,
    coalesce(p_daily_ceiling, 0)::bigint -
      (v_global_usage_today + v_vanished_accepted_today) -
      v_global_held
  )::integer;

  monthly_room := greatest(
    0::bigint,
    v_allowance::bigint - v_ws_accepted_month - v_ws_held
  )::integer;

  utc_today := v_today;
  return next;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__reconcile(p_submission_id uuid, p_verdict text, p_batch_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_workspace_id uuid;
begin
  if p_submission_id is null then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  -- Unlocked lookup of immutable workspace_id so workspace lock precedes the
  -- global accounting lock without ever touching dataset or queue rows.
  select gs.workspace_id
  into v_workspace_id
  from public.geocoding_submissions gs
  where gs.submission_id = p_submission_id;

  if not found then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  perform 1
  from public.workspaces w
  where w.id = v_workspace_id
  for share;

  perform 1
  from public.subscriptions s
  where s.workspace_id = v_workspace_id
  for share;

  perform pg_advisory_xact_lock(840, 5);

  return public.geocoding_submissions__settle_locked (
    p_submission_id,
    null,
    p_verdict,
    p_batch_id
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__reserve(p_job_id uuid, p_claim_id uuid, p_level smallint, p_text_refs integer[], p_daily_ceiling integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_lock_status text;
  v_dataset_id uuid;
  v_workspace_id uuid;
  v_payload jsonb;
  v_state jsonb;
  v_req_count integer;
  v_distinct_req_count integer;
  v_matched_count integer;
  v_eligible_count integer;
  v_first_candidates integer[];
  v_fallback_candidates integer[];
  v_existing_reserved public.geocoding_submissions;
  v_existing_matched integer;
  v_existing_eligible integer;
  v_existing_first integer;
  v_eligible_requested integer[];
  v_daily_room integer;
  v_monthly_room integer;
  v_total_cap integer;
  v_first_cap integer;
  v_selected_first integer[];
  v_selected_first_count integer;
  v_fallback_cap integer;
  v_selected_fallback integer[];
  v_selected_refs integer[];
  v_next_seq integer;
  v_submission_id uuid;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', v_lock_status);
  end if;

  select j.dataset_id, j.workspace_id, p.payload, p.state
  into strict v_dataset_id, v_workspace_id, v_payload, v_state
  from public.background_jobs j
  join public.background_jobs__payloads p on p.job_id = j.id
  where j.id = p_job_id;

  -- Common quota lock suffix: subscription row if present, then global
  -- geocoding accounting advisory lock.
  perform 1
  from public.subscriptions s
  where s.workspace_id = v_workspace_id
  for share;

  perform pg_advisory_xact_lock(840, 5);

  if exists (
    select 1
    from public.geocoding_submissions gs
    where
      gs.dataset_id = v_dataset_id and
      gs.status in ('dispatching', 'ambiguous')
  ) then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  -- Validate scalar and array shape before `array_position` or unnesting so
  -- multidimensional arrays never raise native Postgres array errors.
  if p_level is null or
    p_level not between 0 and 2 or
    p_daily_ceiling is null or
    p_daily_ceiling < 1 or
    p_text_refs is null or
    array_ndims(p_text_refs) is distinct from 1 or
    array_lower(p_text_refs, 1) is distinct from 1 or
    cardinality(p_text_refs) not between 1 and 10000 then
    raise exception 'Invalid geocoding reservation request'
      using errcode = '22023', hint = 'reservation_invalid';
  end if;

  if array_position(p_text_refs, null) is not null then
    raise exception 'Invalid geocoding reservation request'
      using errcode = '22023', hint = 'reservation_invalid';
  end if;

  v_req_count := cardinality(p_text_refs);

  select count(distinct req.text_ref)::integer
  into v_distinct_req_count
  from unnest(p_text_refs) as req (text_ref);

  if v_distinct_req_count <> v_req_count then
    raise exception 'Invalid geocoding reservation request'
      using errcode = '22023', hint = 'reservation_invalid';
  end if;

  -- Validate requested dictionary refs at p_level and gather ordered first
  -- and pure-fallback candidates in a single payload dictionary scan.
  select
    count(*)::integer,
    coalesce(count(*) filter (where d.has_eligible_uncovered), 0)::integer,
    coalesce(
      array_agg(req.text_ref order by req.ord) filter (where d.has_eligible_uncovered and d.is_first),
      '{}'::integer[]
    ),
    coalesce(
      array_agg(req.text_ref order by req.ord) filter (where d.has_eligible_uncovered and not d.is_first),
      '{}'::integer[]
    )
  into
    v_matched_count,
    v_eligible_count,
    v_first_candidates,
    v_fallback_candidates
  from unnest(p_text_refs) with ordinality as req (text_ref, ord)
  join public.geocoding_submissions__payload_dictionary (p_job_id, v_dataset_id, v_payload, v_state) as d
    on d.text_ref = req.text_ref
   and d.level = p_level;

  if v_matched_count <> v_req_count then
    raise exception 'Invalid geocoding reservation request'
      using errcode = '22023', hint = 'reservation_invalid';
  end if;

  -- Reuse an existing valid reserved row idempotently when it belongs to this
  -- level, remains fully eligible with matching first_count, and is a subset
  -- of the requested eligible refs. Otherwise ask the caller to refresh.
  select *
  into v_existing_reserved
  from public.geocoding_submissions gs
  where
    gs.job_id = p_job_id and
    gs.status = 'reserved'
  for update;

  if found then
    if v_existing_reserved.level <> p_level then
      return jsonb_build_object('kind', 'refresh');
    end if;

    select
      count(*)::integer,
      coalesce(count(*) filter (where d.has_eligible_uncovered), 0)::integer,
      coalesce(count(*) filter (where d.is_first), 0)::integer
    into v_existing_matched, v_existing_eligible, v_existing_first
    from unnest(v_existing_reserved.text_refs) as er (text_ref)
    join public.geocoding_submissions__payload_dictionary (p_job_id, v_dataset_id, v_payload, v_state) as d
      on d.text_ref = er.text_ref
     and d.level = v_existing_reserved.level;

    select coalesce(array_agg(req.text_ref), '{}'::integer[])
    into v_eligible_requested
    from unnest(v_first_candidates || v_fallback_candidates) as req (text_ref)
    where not exists (
      select 1
      from public.geocoding_submissions acc
      where
        acc.job_id = p_job_id and
        acc.status = 'accepted' and
        req.text_ref = any (acc.text_refs)
    );

    if v_existing_matched = v_existing_reserved.lookup_count and
      v_existing_eligible = v_existing_reserved.lookup_count and
      v_existing_first = v_existing_reserved.first_count and
      v_existing_reserved.text_refs <@ v_eligible_requested then
      return jsonb_build_object(
        'kind', 'reserved',
        'submissionId', v_existing_reserved.submission_id,
        'textRefs', to_jsonb(v_existing_reserved.text_refs)
      );
    end if;

    return jsonb_build_object('kind', 'refresh');
  end if;

  -- Prevent reserving any reference that was already accepted for this job or
  -- no longer has an eligible uncovered chain at p_level.
  if v_eligible_count <> v_req_count or
    exists (
      select 1
      from public.geocoding_submissions acc
      where
        acc.job_id = p_job_id and
        acc.status = 'accepted' and
        acc.text_refs && p_text_refs
    ) then
    return jsonb_build_object('kind', 'refresh');
  end if;

  select qr.daily_room, qr.monthly_room
  into strict v_daily_room, v_monthly_room
  from public.geocoding_submissions__quota_room (
    v_workspace_id,
    p_daily_ceiling,
    null
  ) as qr;

  -- Admit first texts before pure fallbacks, preserving input order within
  -- each group and capping total selection at min(1000, daily_room).
  v_total_cap := least(1000, v_daily_room);
  v_first_cap := least(v_total_cap, v_monthly_room);

  v_selected_first := case
    when v_first_cap > 0 and cardinality(v_first_candidates) > 0 then
      v_first_candidates[1:least(v_first_cap, cardinality(v_first_candidates))]
    else '{}'::integer[]
  end;

  v_selected_first_count := cardinality(v_selected_first);
  v_fallback_cap := greatest(0, v_total_cap - v_selected_first_count);

  v_selected_fallback := case
    when v_fallback_cap > 0 and cardinality(v_fallback_candidates) > 0 then
      v_fallback_candidates[1:least(v_fallback_cap, cardinality(v_fallback_candidates))]
    else '{}'::integer[]
  end;

  v_selected_refs := v_selected_first || v_selected_fallback;

  if cardinality(v_selected_refs) = 0 then
    if v_daily_room <= 0 then
      return jsonb_build_object('kind', 'daily_capacity_reached');
    end if;

    return jsonb_build_object('kind', 'allowance_reached');
  end if;

  select coalesce(max(gs.sequence_no), -1) + 1
  into v_next_seq
  from public.geocoding_submissions gs
  where gs.job_id = p_job_id;

  insert into public.geocoding_submissions (
    job_id,
    dataset_id,
    workspace_id,
    sequence_no,
    level,
    text_refs,
    lookup_count,
    first_count,
    status
  )
  values (
    p_job_id,
    v_dataset_id,
    v_workspace_id,
    v_next_seq,
    p_level,
    v_selected_refs,
    cardinality(v_selected_refs),
    v_selected_first_count,
    'reserved'
  )
  returning submission_id into strict v_submission_id;

  return jsonb_build_object(
    'kind', 'reserved',
    'submissionId', v_submission_id,
    'textRefs', to_jsonb(v_selected_refs)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__settle(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_verdict text, p_batch_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_lock_status text;
  v_workspace_id uuid;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', v_lock_status);
  end if;

  select j.workspace_id
  into strict v_workspace_id
  from public.background_jobs j
  where j.id = p_job_id;

  -- Common quota lock suffix: subscription row if present, then global
  -- geocoding accounting advisory lock.
  perform 1
  from public.subscriptions s
  where s.workspace_id = v_workspace_id
  for share;

  perform pg_advisory_xact_lock(840, 5);

  return public.geocoding_submissions__settle_locked (
    p_submission_id,
    p_job_id,
    p_verdict,
    p_batch_id
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__settle_locked(p_submission_id uuid, p_expected_job_id uuid, p_verdict text, p_batch_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_sub public.geocoding_submissions;
  v_batch_id_valid boolean;
  v_now timestamptz;
  v_usage_date date;
  v_job_lookup_count integer;
begin
  if p_submission_id is null then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  select *
  into v_sub
  from public.geocoding_submissions gs
  where gs.submission_id = p_submission_id
  for update;

  if not found then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  if p_expected_job_id is not null and v_sub.job_id <> p_expected_job_id then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  v_batch_id_valid := (
    p_batch_id is not null and
    length(p_batch_id) >= 1 and
    length(p_batch_id) <= 256 and
    p_batch_id ~ '^[\x21-\x7e]+$' and
    p_batch_id !~ '[/?#\\]' and
    p_batch_id !~ '^[A-Za-z][A-Za-z0-9+.-]*:' and
    position('://' in p_batch_id) = 0
  );

  if p_verdict = 'accepted' then
    if not v_batch_id_valid then
      return jsonb_build_object('kind', 'geocoding_reconciliation_required');
    end if;

    if v_sub.status in ('dispatching', 'ambiguous') then
      -- Never let a duplicate provider batch ID from another submission raise
      -- a raw unique constraint error or double-charge.
      if exists (
        select 1
        from public.geocoding_submissions other
        where
          other.provider_batch_id = p_batch_id and
          other.submission_id <> v_sub.submission_id
      ) then
        return jsonb_build_object('kind', 'geocoding_reconciliation_required');
      end if;

      v_now := clock_timestamp();
      v_usage_date := (v_now at time zone 'UTC')::date;

      update public.geocoding_submissions gs
      set
        status = 'accepted',
        accepted_at = v_now,
        usage_date = v_usage_date,
        provider_batch_id = p_batch_id
      where gs.submission_id = v_sub.submission_id
      returning * into strict v_sub;

      if exists (
        select 1
        from public.workspaces w
        where w.id = v_sub.workspace_id
      ) then
        insert into public.workspaces__geocoding_usage (
          workspace_id,
          usage_date,
          lookup_count
        )
        values (
          v_sub.workspace_id,
          v_usage_date,
          v_sub.lookup_count
        )
        on conflict (workspace_id, usage_date) do update
        set lookup_count = public.workspaces__geocoding_usage.lookup_count + excluded.lookup_count;
      end if;

      select coalesce(sum(gs.lookup_count), 0)::integer
      into v_job_lookup_count
      from public.geocoding_submissions gs
      where
        gs.job_id = v_sub.job_id and
        gs.status = 'accepted';

      return jsonb_build_object(
        'kind', 'accepted',
        'batchId', v_sub.provider_batch_id,
        'deadlineAt', to_char(v_sub.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lookupCount', v_job_lookup_count
      );
    end if;

    if v_sub.status = 'accepted' and v_sub.provider_batch_id = p_batch_id then
      select coalesce(sum(gs.lookup_count), 0)::integer
      into v_job_lookup_count
      from public.geocoding_submissions gs
      where
        gs.job_id = v_sub.job_id and
        gs.status = 'accepted';

      return jsonb_build_object(
        'kind', 'accepted',
        'batchId', v_sub.provider_batch_id,
        'deadlineAt', to_char(v_sub.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lookupCount', v_job_lookup_count
      );
    end if;

    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  if p_verdict = 'refused' then
    if p_batch_id is not null then
      return jsonb_build_object('kind', 'geocoding_reconciliation_required');
    end if;

    if v_sub.status in ('dispatching', 'ambiguous') then
      update public.geocoding_submissions gs
      set status = 'refused'
      where gs.submission_id = v_sub.submission_id;

      return jsonb_build_object('kind', 'refused');
    end if;

    if v_sub.status = 'refused' then
      return jsonb_build_object('kind', 'refused');
    end if;

    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  if p_verdict = 'ambiguous' then
    if v_sub.status in ('dispatching', 'ambiguous') then
      if v_sub.status = 'dispatching' then
        update public.geocoding_submissions gs
        set status = 'ambiguous'
        where gs.submission_id = v_sub.submission_id;
      end if;

      return jsonb_build_object('kind', 'geocoding_reconciliation_required');
    end if;

    if v_sub.status = 'accepted' then
      if p_batch_id is not null and p_batch_id <> v_sub.provider_batch_id then
        return jsonb_build_object('kind', 'geocoding_reconciliation_required');
      end if;

      select coalesce(sum(gs.lookup_count), 0)::integer
      into v_job_lookup_count
      from public.geocoding_submissions gs
      where
        gs.job_id = v_sub.job_id and
        gs.status = 'accepted';

      return jsonb_build_object(
        'kind', 'accepted',
        'batchId', v_sub.provider_batch_id,
        'deadlineAt', to_char(v_sub.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lookupCount', v_job_lookup_count
      );
    end if;

    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  return jsonb_build_object('kind', 'geocoding_reconciliation_required');
end;
$function$
;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__validate_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_distinct_count integer;
begin
  if new.text_refs is null or
    array_ndims(new.text_refs) is distinct from 1 or
    array_lower(new.text_refs, 1) is distinct from 1 or
    cardinality(new.text_refs) not between 1 and 1000 then
    raise exception 'Submission text references must be 1 to 1,000 distinct non-negative integers'
      using errcode = '23514';
  end if;

  if array_position(new.text_refs, null) is not null or
    not (0 <= all (new.text_refs)) then
    raise exception 'Submission text references must be 1 to 1,000 distinct non-negative integers'
      using errcode = '23514';
  end if;

  select count(distinct ref_idx)::integer
  into v_distinct_count
  from unnest(new.text_refs) as refs (ref_idx);

  if v_distinct_count <> cardinality(new.text_refs) then
    raise exception 'Submission text references must be distinct'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.submission_id is distinct from old.submission_id or
      new.job_id is distinct from old.job_id or
      new.dataset_id is distinct from old.dataset_id or
      new.workspace_id is distinct from old.workspace_id or
      new.sequence_no is distinct from old.sequence_no or
      new.level is distinct from old.level or
      new.text_refs is distinct from old.text_refs or
      new.lookup_count is distinct from old.lookup_count or
      new.first_count is distinct from old.first_count or
      new.reserved_at is distinct from old.reserved_at then
      raise exception 'Immutable submission ledger fields cannot be changed'
        using errcode = '23514';
    end if;
  end if;

  return new;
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

grant delete on table "public"."geocoding_submissions" to "service_role";

grant insert on table "public"."geocoding_submissions" to "service_role";

grant select on table "public"."geocoding_submissions" to "service_role";

grant update on table "public"."geocoding_submissions" to "service_role";

CREATE TRIGGER tr__background_jobs__payloads__release_reserved_submissions AFTER DELETE ON public.background_jobs__payloads FOR EACH ROW EXECUTE FUNCTION public.background_jobs__payloads__release_reserved_submissions();

CREATE TRIGGER tr__geocoding_submissions__set_updated_at BEFORE UPDATE ON public.geocoding_submissions FOR EACH ROW EXECUTE FUNCTION public.util__set_updated_at();

CREATE TRIGGER tr__geocoding_submissions__validate_row BEFORE INSERT OR UPDATE ON public.geocoding_submissions FOR EACH ROW EXECUTE FUNCTION public.geocoding_submissions__validate_row();



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.background_jobs__lock_geocode_binding(p_dataset_id uuid, p_workspace_id uuid, p_expected_binding jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function public.background_jobs__lock_geocode_run(p_job_id uuid, p_claim_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.background_jobs__payloads__release_reserved_submissions() from public, anon, authenticated, service_role;
revoke all privileges on function public.datasets__geocoded_addresses__upsert_provider_results(p_job_id uuid, p_claim_id uuid, p_results jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.datasets__geocoded_addresses__upsert_provider_results(p_job_id uuid, p_claim_id uuid, p_results jsonb) to "service_role";
revoke all privileges on function public.geocoding_submissions__authorize(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_daily_ceiling integer) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__authorize(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_daily_ceiling integer) to "service_role";
revoke all privileges on function public.geocoding_submissions__claim_read_retry(p_job_id uuid, p_claim_id uuid, p_submission_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__claim_read_retry(p_job_id uuid, p_claim_id uuid, p_submission_id uuid) to "service_role";
revoke all privileges on function public.geocoding_submissions__inspect(p_job_id uuid, p_claim_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__inspect(p_job_id uuid, p_claim_id uuid) to "service_role";
revoke all privileges on function public.geocoding_submissions__payload_dictionary(p_job_id uuid, p_dataset_id uuid, p_payload jsonb, p_state jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__quota_room(p_workspace_id uuid, p_daily_ceiling integer, p_exclude_submission_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__reconcile(p_submission_id uuid, p_verdict text, p_batch_id text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__reconcile(p_submission_id uuid, p_verdict text, p_batch_id text) to "service_role";
revoke all privileges on function public.geocoding_submissions__reserve(p_job_id uuid, p_claim_id uuid, p_level smallint, p_text_refs integer[], p_daily_ceiling integer) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__reserve(p_job_id uuid, p_claim_id uuid, p_level smallint, p_text_refs integer[], p_daily_ceiling integer) to "service_role";
revoke all privileges on function public.geocoding_submissions__settle_locked(p_submission_id uuid, p_expected_job_id uuid, p_verdict text, p_batch_id text) from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__settle(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_verdict text, p_batch_id text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__settle(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_verdict text, p_batch_id text) to "service_role";
revoke all privileges on function public.geocoding_submissions__validate_row() from public, anon, authenticated, service_role;
revoke all privileges on function public.rpc_background_jobs__start_geocode_dataset(p_dataset_id uuid, p_chains jsonb, p_expected_binding jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_background_jobs__start_geocode_dataset(p_dataset_id uuid, p_chains jsonb, p_expected_binding jsonb) to "authenticated";
