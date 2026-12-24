/**
 * Finishes a running job and deletes its active claim and payload. Does
 * nothing when the job is no longer running or `p_claim_id` does not match
 * the active claim token.
 *
 * @param p_job_id The running job.
 * @param p_claim_id The active claim token returned on claim.
 * @param p_status `succeeded`, `failed`, or `cancelled`.
 * @param p_result Counts to keep, or null.
 * @param p_error_code Why a failed job stopped. Null unless `p_status` is
 *   `failed`.
 */
create or replace function public.background_jobs__finish (
  p_job_id uuid,
  p_claim_id uuid,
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
    status = p_status,
    result = p_result,
    error_code = p_error_code,
    finished_at = clock_timestamp()
  where j.id = p_job_id;

  delete from public.background_jobs__payloads p
  where p.job_id = p_job_id;
end;
$$;

revoke
execute on function public.background_jobs__finish (
  uuid,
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
  uuid,
  public.background_jobs__status,
  jsonb,
  text
) to service_role;
