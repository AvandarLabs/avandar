/**
 * Saves a running job's progress state, so a restarted job resumes where it
 * stopped. Does nothing when the job is no longer running.
 *
 * @param p_job_id The running job.
 * @param p_state The handler's state, in the shape its handler parses.
 */
create or replace function public.background_jobs__save_state (p_job_id uuid, p_state jsonb) returns void language sql security invoker
set
  search_path = '' as $$
  update public.background_jobs__payloads p
  set state = p_state
  where
    p.job_id = p_job_id and
    exists (
      select 1
      from public.background_jobs j
      where
        j.id = p.job_id and
        j.status = 'running'
    );
$$;

revoke
execute on function public.background_jobs__save_state (uuid, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__save_state (uuid, jsonb) to service_role;
