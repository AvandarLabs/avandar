/**
 * Settles a previously authorized submission for a live claim-fenced
 * `geocode_dataset` job as `'accepted'`, `'refused'`, or `'ambiguous'`.
 *
 * Acquires the live run lock prefix and quota lock suffix, verifies the
 * submission belongs to `p_job_id`, and delegates to the shared owner-only
 * `geocoding_submissions__settle_locked` helper.
 *
 * SECURITY DEFINER: only `service_role` may invoke this function.
 *
 * @param p_job_id Running `geocode_dataset` job id.
 * @param p_claim_id Active fencing claim token.
 * @param p_submission_id Submission ledger identifier to settle.
 * @param p_verdict `'accepted'`, `'refused'`, or `'ambiguous'`.
 * @param p_batch_id Opaque provider batch identifier for `'accepted'`, or null.
 * @returns Settlement outcome JSON object, or `lost` / `stale`.
 */
create or replace function public.geocoding_submissions__settle (
  p_job_id uuid,
  p_claim_id uuid,
  p_submission_id uuid,
  p_verdict text,
  p_batch_id text
) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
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
$$;

-- Service role only: called by the job server for claim-scoped runs.
revoke
execute on function public.geocoding_submissions__settle (uuid, uuid, uuid, text, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.geocoding_submissions__settle (uuid, uuid, uuid, text, text) to service_role;
