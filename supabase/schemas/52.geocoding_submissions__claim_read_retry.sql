/**
 * Atomically claims the single allowed known-ID read retry for an `accepted`
 * geocoding submission before its original `deadline_at`, without ever
 * extending `deadline_at`.
 *
 * Returns `{"kind": "retry"}` on the single valid transition (`retry_used`
 * false -> true while `clock_timestamp() < deadline_at`), `{"kind":
 * "exhausted"}` otherwise, or `{"kind": "lost"}` / `{"kind": "stale"}` when
 * ownership was lost or location settings changed.
 *
 * SECURITY DEFINER: only `service_role` may invoke this function.
 *
 * @param p_job_id Running `geocode_dataset` job id.
 * @param p_claim_id Active fencing claim token.
 * @param p_submission_id Accepted submission identifier to retry reading.
 * @returns `{"kind": "retry" | "exhausted" | "lost" | "stale"}`.
 */
create or replace function public.geocoding_submissions__claim_read_retry (
  p_job_id uuid,
  p_claim_id uuid,
  p_submission_id uuid
) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- Service role only: called by the job server for claim-scoped runs.
revoke
execute on function public.geocoding_submissions__claim_read_retry (uuid, uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.geocoding_submissions__claim_read_retry (uuid, uuid, uuid) to service_role;
