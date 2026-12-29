/**
 * Atomically reserves lookup capacity for a batch of canonical text references
 * on a live claim-fenced `geocode_dataset` job.
 *
 * Checks unresolved dataset dispatches first, reuses a matching still-valid
 * `reserved` row idempotently, validates requested references against the
 * locked payload dictionary, prioritizes first-lookup texts ahead of pure
 * fallbacks, trims to available UTC monthly and global daily rooms (capped at
 * 1,000), and inserts one `reserved` ledger row.
 *
 * SECURITY DEFINER: only `service_role` may invoke this function.
 *
 * @param p_job_id Running `geocode_dataset` job id.
 * @param p_claim_id Active fencing claim token.
 * @param p_level Fallback level (0 to 2) being planned.
 * @param p_text_refs Ordered distinct dictionary ordinals (1 to 10,000); at
 *   most 1,000 are selected per batch.
 * @param p_daily_ceiling Configured global UTC-day lookup ceiling (>= 1).
 * @returns Reservation outcome JSON object.
 */
create or replace function public.geocoding_submissions__reserve (
  p_job_id uuid,
  p_claim_id uuid,
  p_level smallint,
  p_text_refs integer[],
  p_daily_ceiling integer
) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- Service role only: called by the job server for claim-scoped runs.
revoke
execute on function public.geocoding_submissions__reserve (
  uuid,
  uuid,
  smallint,
  integer[],
  integer
)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.geocoding_submissions__reserve (
  uuid,
  uuid,
  smallint,
  integer[],
  integer
) to service_role;
