/**
 * Finishes a running job and deletes its payload. Does nothing when the job
 * is no longer running, such as after a cancel.
 *
 * @param p_job_id The running job.
 * @param p_status `succeeded`, `failed`, or `cancelled`.
 * @param p_result Counts to keep, or null.
 * @param p_error_code Why a failed job stopped. Null unless `p_status` is
 *   `failed`.
 */
create or replace function public.background_jobs__finish (
  p_job_id uuid,
  p_status public.background_jobs__status,
  p_result jsonb default null,
  p_error_code text default null
) returns void language plpgsql security invoker
set
  search_path = '' as $$
begin
  if p_status is null or p_status not in ('succeeded', 'failed', 'cancelled') then
    raise exception 'A job can only finish as succeeded, failed, or cancelled' using errcode = '22023';
  end if;

  update public.background_jobs j
  set
    status = p_status,
    result = p_result,
    error_code = p_error_code,
    finished_at = clock_timestamp()
  where
    j.id = p_job_id and
    j.status = 'running';

  if found then
    delete from public.background_jobs__payloads p
    where p.job_id = p_job_id;
  end if;
end;
$$;

revoke
execute on function public.background_jobs__finish (
  uuid,
  public.background_jobs__status,
  jsonb,
  text
)
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__finish (
  uuid,
  public.background_jobs__status,
  jsonb,
  text
) to service_role;
