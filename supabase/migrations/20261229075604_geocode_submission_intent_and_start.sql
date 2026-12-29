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

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__lookup_count_matches" CHECK ((((lookup_count >= 1) AND (lookup_count <= 1000)) AND (lookup_count = cardinality(text_refs)))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__lookup_count_matches";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__provider_batch_id_valid" CHECK (((provider_batch_id IS NULL) OR (((length(provider_batch_id) >= 1) AND (length(provider_batch_id) <= 256)) AND (provider_batch_id = btrim(provider_batch_id)) AND (provider_batch_id ~ '^[\x21-\x7e]+$'::text) AND (provider_batch_id !~ '[[:space:]/?#\\]'::text) AND (provider_batch_id !~* '^https?:'::text)))) not valid;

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
    WHEN 'refused'::text THEN ((authorized_at IS NOT NULL) AND (accepted_at IS NULL) AND (usage_date IS NULL) AND (provider_batch_id IS NULL) AND (retry_used = false))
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
  v_inputs_valid boolean;
begin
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

  -- Require a JSON object with exact snapshot keys and expected JSON types
  -- before any extraction or cast.
  if p_expected_binding is null or
    jsonb_typeof(p_expected_binding) <> 'object' or
    not (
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

  -- Lock all named input columns FOR SHARE in deterministic ID order so
  -- concurrent removals or non-key dataset/workspace moves are observed,
  -- without locking output columns behind a pending cascade delete.
  select
    count(*)::integer,
    coalesce(
      bool_and(
        locked_cols.dataset_id = p_dataset_id and
        locked_cols.workspace_id = p_workspace_id and
        locked_cols.id not in (
          v_binding.latitude_column_id,
          v_binding.longitude_column_id,
          v_binding.match_column_id
        )
      ),
      false
    )
  into v_locked_col_count, v_inputs_valid
  from (
    select dc.id, dc.dataset_id, dc.workspace_id
    from public.dataset_columns dc
    where dc.id = any (v_binding.address_column_ids)
    order by dc.id
    for share
  ) as locked_cols;

  if v_locked_col_count <> cardinality(v_binding.address_column_ids) or
    v_inputs_valid is not true then
    return 'geocoding_settings_changed';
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
    cardinality(new.text_refs) not between 1 and 1000 or
    array_position(new.text_refs, null) is not null or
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
        when (lvl.item ->> 'text') !~ '[^[:space:]]' then null::smallint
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
revoke all privileges on function public.background_jobs__payloads__release_reserved_submissions() from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__validate_row() from public, anon, authenticated, service_role;
revoke all privileges on function public.rpc_background_jobs__start_geocode_dataset(p_dataset_id uuid, p_chains jsonb, p_expected_binding jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.rpc_background_jobs__start_geocode_dataset(p_dataset_id uuid, p_chains jsonb, p_expected_binding jsonb) to "authenticated";
