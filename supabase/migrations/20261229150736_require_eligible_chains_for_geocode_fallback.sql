drop function if exists "public"."geocoding_submissions__payload_dictionary"(p_dataset_id uuid, p_payload jsonb);

set check_function_bodies = off;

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



-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.geocoding_submissions__payload_dictionary(p_job_id uuid, p_dataset_id uuid, p_payload jsonb, p_state jsonb) from public, anon, authenticated, service_role;
