alter table "public"."geocoding_submissions" drop constraint "geocoding_submissions__lookup_count_matches";

alter table "public"."geocoding_submissions" drop constraint "geocoding_submissions__provider_batch_id_valid";

alter table "public"."geocoding_submissions" drop constraint "geocoding_submissions__state_consistent";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__lookup_count_matches" CHECK ((((lookup_count >= 1) AND (lookup_count <= 1000)) AND (lookup_count = cardinality(text_refs)))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__lookup_count_matches";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__provider_batch_id_valid" CHECK (((provider_batch_id IS NULL) OR (((length(provider_batch_id) >= 1) AND (length(provider_batch_id) <= 256)) AND (provider_batch_id = btrim(provider_batch_id)) AND (provider_batch_id ~ '^[\x21-\x7e]+$'::text) AND (provider_batch_id !~ '[[:space:]/?#\\]'::text) AND (provider_batch_id !~* '^https?:'::text)))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__provider_batch_id_valid";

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

set check_function_bodies = off;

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
          b.workspace_id = v_hint_workspace_id
        for share;

        if found then
          v_binding_locked := true;

          select count(*)::integer
          into v_locked_col_count
          from (
            select dc.id
            from public.dataset_columns dc
            where dc.id = any (v_hint_address_col_ids)
            order by dc.id
            for share
          ) as locked_cols;

          v_inputs_locked := (
            v_locked_col_count = cardinality(v_hint_address_col_ids)
          );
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
  v_sub public.geocoding_submissions;
  v_matched_count integer;
  v_uncovered_count integer;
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

  select j.dataset_id, j.workspace_id, p.payload
  into strict v_dataset_id, v_workspace_id, v_payload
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
    coalesce(count(*) filter (where d.has_uncovered), 0)::integer,
    coalesce(count(*) filter (where d.is_first), 0)::integer
  into v_matched_count, v_uncovered_count, v_recomputed_first
  from unnest(v_sub.text_refs) as req (text_ref)
  join public.geocoding_submissions__payload_dictionary (v_dataset_id, v_payload) as d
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
    v_uncovered_count <> v_sub.lookup_count or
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
  v_covered jsonb;
  v_submissions jsonb;
  v_lookup_count integer;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', v_lock_status);
  end if;

  select j.dataset_id, p.payload
  into strict v_dataset_id, v_payload
  from public.background_jobs j
  join public.background_jobs__payloads p on p.job_id = j.id
  where j.id = p_job_id;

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

CREATE OR REPLACE FUNCTION public.geocoding_submissions__payload_dictionary(p_dataset_id uuid, p_payload jsonb)
 RETURNS TABLE(text_ref integer, level smallint, has_uncovered boolean, is_first boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_dataset_id is null or
    p_payload is null or
    jsonb_typeof(p_payload) <> 'object' or
    jsonb_typeof(p_payload -> 'chains') <> 'array' then
    return;
  end if;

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
  first_refs as (
    select distinct d.canonical_ref
    from flattened f
    join dict d on d.text_val = f.text_val
    where f.is_uncovered and f.level_pos = 0
  )
  select
    d.canonical_ref as text_ref,
    f.entry_level as level,
    bool_or(f.is_uncovered) as has_uncovered,
    (fr.canonical_ref is not null) as is_first
  from flattened f
  join dict d on d.text_val = f.text_val
  left join first_refs fr on fr.canonical_ref = d.canonical_ref
  where f.entry_level is not null
  group by d.canonical_ref, f.entry_level, fr.canonical_ref;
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
  v_req_count integer;
  v_distinct_req_count integer;
  v_matched_count integer;
  v_uncovered_count integer;
  v_first_candidates integer[];
  v_fallback_candidates integer[];
  v_existing_reserved public.geocoding_submissions;
  v_existing_matched integer;
  v_existing_uncovered integer;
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

  select j.dataset_id, j.workspace_id, p.payload
  into strict v_dataset_id, v_workspace_id, v_payload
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
    coalesce(count(*) filter (where d.has_uncovered), 0)::integer,
    coalesce(
      array_agg(req.text_ref order by req.ord) filter (where d.has_uncovered and d.is_first),
      '{}'::integer[]
    ),
    coalesce(
      array_agg(req.text_ref order by req.ord) filter (where d.has_uncovered and not d.is_first),
      '{}'::integer[]
    )
  into
    v_matched_count,
    v_uncovered_count,
    v_first_candidates,
    v_fallback_candidates
  from unnest(p_text_refs) with ordinality as req (text_ref, ord)
  join public.geocoding_submissions__payload_dictionary (v_dataset_id, v_payload) as d
    on d.text_ref = req.text_ref
   and d.level = p_level;

  if v_matched_count <> v_req_count then
    raise exception 'Invalid geocoding reservation request'
      using errcode = '22023', hint = 'reservation_invalid';
  end if;

  -- Reuse an existing valid reserved row idempotently when it belongs to this
  -- level, remains fully uncovered with matching first_count, and is a subset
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
      coalesce(count(*) filter (where d.has_uncovered), 0)::integer,
      coalesce(count(*) filter (where d.is_first), 0)::integer
    into v_existing_matched, v_existing_uncovered, v_existing_first
    from unnest(v_existing_reserved.text_refs) as er (text_ref)
    join public.geocoding_submissions__payload_dictionary (v_dataset_id, v_payload) as d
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
      v_existing_uncovered = v_existing_reserved.lookup_count and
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
  -- no longer has an uncovered chain at p_level.
  if v_uncovered_count <> v_req_count or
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
    length(p_batch_id) between 1 and 256 and
    p_batch_id = btrim(p_batch_id) and
    p_batch_id ~ '^[\x21-\x7e]+$' and
    p_batch_id !~ '[[:space:]/?#\\]' and
    p_batch_id !~* '^https?:'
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



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.background_jobs__lock_geocode_run(p_job_id uuid, p_claim_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__authorize(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_daily_ceiling integer) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__authorize(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_daily_ceiling integer) to "service_role";
revoke all privileges on function public.geocoding_submissions__claim_read_retry(p_job_id uuid, p_claim_id uuid, p_submission_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__claim_read_retry(p_job_id uuid, p_claim_id uuid, p_submission_id uuid) to "service_role";
revoke all privileges on function public.geocoding_submissions__inspect(p_job_id uuid, p_claim_id uuid) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__inspect(p_job_id uuid, p_claim_id uuid) to "service_role";
revoke all privileges on function public.geocoding_submissions__payload_dictionary(p_dataset_id uuid, p_payload jsonb) from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__quota_room(p_workspace_id uuid, p_daily_ceiling integer, p_exclude_submission_id uuid) from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__reconcile(p_submission_id uuid, p_verdict text, p_batch_id text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__reconcile(p_submission_id uuid, p_verdict text, p_batch_id text) to "service_role";
revoke all privileges on function public.geocoding_submissions__reserve(p_job_id uuid, p_claim_id uuid, p_level smallint, p_text_refs integer[], p_daily_ceiling integer) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__reserve(p_job_id uuid, p_claim_id uuid, p_level smallint, p_text_refs integer[], p_daily_ceiling integer) to "service_role";
revoke all privileges on function public.geocoding_submissions__settle_locked(p_submission_id uuid, p_expected_job_id uuid, p_verdict text, p_batch_id text) from public, anon, authenticated, service_role;
revoke all privileges on function public.geocoding_submissions__settle(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_verdict text, p_batch_id text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.geocoding_submissions__settle(p_job_id uuid, p_claim_id uuid, p_submission_id uuid, p_verdict text, p_batch_id text) to "service_role";
