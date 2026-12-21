/**
 * Claims the next job for the job server: the oldest queued job, or a
 * running job whose heartbeat is older than 2 minutes, which belongs to a
 * server that stopped. Each claim counts an attempt. A stalled job that has
 * already used 3 attempts is finished as failed with `gave_up` instead, and
 * its payload is deleted.
 *
 * `FOR UPDATE SKIP LOCKED` lets two servers claim at the same moment without
 * taking the same job.
 *
 * @returns One row with the claimed job, its payload, and its saved state,
 *   or no rows when there is nothing to claim.
 */
create or replace function public.background_jobs__claim_next () returns table (
  job public.background_jobs,
  payload jsonb,
  state jsonb
) language plpgsql security invoker
set
  search_path = '' as $$
declare
  v_job_id uuid;
  v_claimed_job public.background_jobs;
  v_payload jsonb;
  v_state jsonb;
begin
  with abandoned_jobs as (
    update public.background_jobs j
    set
      status = 'failed',
      error_code = 'gave_up',
      finished_at = clock_timestamp()
    where
      j.status = 'running' and
      j.heartbeat_at < clock_timestamp() - interval '2 minutes' and
      j.attempt_count >= 3
    returning j.id
  )
  delete from public.background_jobs__payloads p
  using abandoned_jobs
  where p.job_id = abandoned_jobs.id;

  select j.id
  into v_job_id
  from public.background_jobs j
  where
    j.status = 'queued' or
    (
      j.status = 'running' and
      j.heartbeat_at < clock_timestamp() - interval '2 minutes' and
      j.attempt_count < 3
    )
  order by j.created_at, j.id
  limit 1
  for update skip locked;

  if v_job_id is null then
    return;
  end if;

  update public.background_jobs j
  set
    status = 'running',
    started_at = clock_timestamp(),
    heartbeat_at = clock_timestamp(),
    attempt_count = j.attempt_count + 1
  where j.id = v_job_id
  returning j.* into v_claimed_job;

  select p.payload, p.state
  into v_payload, v_state
  from public.background_jobs__payloads p
  where p.job_id = v_job_id;

  job := v_claimed_job;
  payload := v_payload;
  state := coalesce(v_state, '{}'::jsonb);
  return next;
end;
$$;

revoke
execute on function public.background_jobs__claim_next ()
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__claim_next () to service_role;
