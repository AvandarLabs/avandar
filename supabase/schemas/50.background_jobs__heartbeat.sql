/**
 * Records that the job server still owns and is running a job, with its
 * progress. Locks the job row before verifying the active claim token so a
 * stale worker cannot overwrite a replacement worker's heartbeat or progress.
 *
 * @param p_job_id The running job.
 * @param p_claim_id The active claim token returned on claim.
 * @param p_progress_current Units of work done so far.
 * @param p_progress_total Units of work in the whole job.
 * @returns True while the job is running under `p_claim_id`. False once it
 *   was cancelled, finished, released, or reclaimed by another worker.
 */
create or replace function public.background_jobs__heartbeat (
  p_job_id uuid,
  p_claim_id uuid,
  p_progress_current integer,
  p_progress_total integer
) returns boolean language plpgsql security invoker
set
  search_path = '' as $$
begin
  if p_claim_id is null then
    return false;
  end if;

  perform 1
  from public.background_jobs j
  where
    j.id = p_job_id and
    j.status = 'running'
  for update;

  if not found then
    return false;
  end if;

  perform 1
  from public.background_jobs__claims c
  where
    c.job_id = p_job_id and
    c.claim_id = p_claim_id;

  if not found then
    return false;
  end if;

  update public.background_jobs j
  set
    heartbeat_at = clock_timestamp(),
    progress_current = p_progress_current,
    progress_total = p_progress_total
  where j.id = p_job_id;

  return true;
end;
$$;

revoke
execute on function public.background_jobs__heartbeat (uuid, uuid, integer, integer)
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__heartbeat (uuid, uuid, integer, integer) to service_role;
