/**
 * Atomically transitions one `reserved` geocoding submission to `dispatching`
 * and stamps its authorization time and 30-minute polling deadline.
 *
 * Revalidates coverage, `first_count`, non-overlap with accepted references,
 * and both global daily and workspace monthly rooms excluding this
 * reservation's own hold. If any check fails, marks the undispatched
 * reservation `released` and returns `{"kind": "refresh"}`. An already
 * `dispatching` or `ambiguous` submission never returns `dispatch` again and
 * instead returns `{"kind": "geocoding_reconciliation_required"}`.
 *
 * SECURITY DEFINER: only `service_role` may invoke this function.
 *
 * @param p_job_id Running `geocode_dataset` job id.
 * @param p_claim_id Active fencing claim token.
 * @param p_submission_id Reserved submission identifier to authorize.
 * @param p_daily_ceiling Configured global UTC-day lookup ceiling.
 * @returns Authorization outcome JSON object.
 */
create or replace function public.geocoding_submissions__authorize (
  p_job_id uuid,
  p_claim_id uuid,
  p_submission_id uuid,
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
$$;

-- Service role only: called by the job server for claim-scoped runs.
revoke
execute on function public.geocoding_submissions__authorize (uuid, uuid, uuid, integer)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.geocoding_submissions__authorize (uuid, uuid, uuid, integer) to service_role;
