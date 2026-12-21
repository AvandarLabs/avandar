/**
 * Records that the job server is still running a job, with its progress.
 *
 * @param p_job_id The running job.
 * @param p_progress_current Units of work done so far.
 * @param p_progress_total Units of work in the whole job.
 * @returns True while the job is still running. False once it was cancelled
 *   or finished, which tells the job server to stop.
 */
create or replace function public.background_jobs__heartbeat (
  p_job_id uuid,
  p_progress_current integer,
  p_progress_total integer
) returns boolean language plpgsql security invoker
set
  search_path = '' as $$
begin
  update public.background_jobs j
  set
    heartbeat_at = clock_timestamp(),
    progress_current = p_progress_current,
    progress_total = p_progress_total
  where
    j.id = p_job_id and
    j.status = 'running';

  return found;
end;
$$;

revoke
execute on function public.background_jobs__heartbeat (uuid, integer, integer)
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__heartbeat (uuid, integer, integer) to service_role;
