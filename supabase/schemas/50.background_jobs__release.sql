/**
 * Puts a running job back in the queue when the job server shuts down in
 * the middle of it, invalidating the active claim and saving its progress.
 * The claim that took it does not count as an attempt, since the job did not
 * fail. Does nothing when the job is no longer running or `p_claim_id` does
 * not match the active claim token.
 *
 * @param p_job_id The running job.
 * @param p_claim_id The active claim token returned on claim.
 * @param p_state The handler's latest saved state.
 */
create or replace function public.background_jobs__release (
  p_job_id uuid,
  p_claim_id uuid,
  p_state jsonb
) returns void language plpgsql security invoker
set
  search_path = '' as $$
begin
  if p_claim_id is null then
    return;
  end if;

  perform 1
  from public.background_jobs j
  where
    j.id = p_job_id and
    j.status = 'running'
  for update;

  if not found then
    return;
  end if;

  delete from public.background_jobs__claims c
  where
    c.job_id = p_job_id and
    c.claim_id = p_claim_id;

  if not found then
    return;
  end if;

  update public.background_jobs j
  set
    status = 'queued',
    attempt_count = greatest(j.attempt_count - 1, 0),
    heartbeat_at = null
  where j.id = p_job_id;

  update public.background_jobs__payloads p
  set state = p_state
  where p.job_id = p_job_id;
end;
$$;

revoke
execute on function public.background_jobs__release (uuid, uuid, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__release (uuid, uuid, jsonb) to service_role;
