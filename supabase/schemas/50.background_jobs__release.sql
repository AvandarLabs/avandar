/**
 * Puts a running job back in the queue when the job server shuts down in
 * the middle of it, and saves its progress. The claim that took it does not
 * count as an attempt, since the job did not fail.
 *
 * @param p_job_id The running job.
 * @param p_state The handler's latest saved state.
 */
create or replace function public.background_jobs__release (p_job_id uuid, p_state jsonb) returns void language plpgsql security invoker
set
  search_path = '' as $$
begin
  update public.background_jobs j
  set
    status = 'queued',
    attempt_count = greatest(j.attempt_count - 1, 0),
    heartbeat_at = null
  where
    j.id = p_job_id and
    j.status = 'running';

  if found then
    update public.background_jobs__payloads p
    set state = p_state
    where p.job_id = p_job_id;
  end if;
end;
$$;

revoke
execute on function public.background_jobs__release (uuid, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__release (uuid, jsonb) to service_role;
