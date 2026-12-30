/**
 * Claims the next job for the job server: the oldest queued job, or a
 * running job whose heartbeat is older than 2 minutes, which belongs to a
 * server that stopped. Each claim counts an attempt and writes a fresh
 * private `claim_id` token to `background_jobs__claims`. A stalled job that
 * has already used 3 attempts is finished as failed with `gave_up` instead,
 * and its claim and payload are deleted.
 *
 * `FOR UPDATE SKIP LOCKED` lets two servers claim at the same moment without
 * taking the same job.
 *
 * @returns One row with the claimed job, its payload, its saved state, and
 *   its fresh `claim_id`, or no rows when there is nothing to claim.
 */
create or replace function public.background_jobs__claim_next () returns table (
  job public.background_jobs,
  payload jsonb,
  state jsonb,
  claim_id uuid
) language plpgsql security invoker
set
  search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_abandoned_ids uuid[];
  v_job_id uuid;
  v_claim_id uuid;
  v_claimed_job public.background_jobs;
  v_payload jsonb;
  v_state jsonb;
begin
  with
    stalled_candidates as (
      select j.id
      from public.background_jobs j
      where
        j.status = 'running' and
        j.heartbeat_at < v_now - interval '2 minutes' and
        j.attempt_count >= 3
      order by j.created_at, j.id
      for update skip locked
    ),
    abandoned_jobs as (
      update public.background_jobs j
      set
        status = 'failed',
        error_code = 'gave_up',
        finished_at = v_now
      from stalled_candidates sc
      where j.id = sc.id
      returning j.id
    )
  select array_agg(a.id)
  into v_abandoned_ids
  from abandoned_jobs a;

  if v_abandoned_ids is not null then
    delete from public.background_jobs__claims c
    where c.job_id = any(v_abandoned_ids);

    delete from public.background_jobs__payloads p
    where p.job_id = any(v_abandoned_ids);
  end if;

  select j.id
  into v_job_id
  from public.background_jobs j
  where
    j.status = 'queued' or
    (
      j.status = 'running' and
      j.heartbeat_at < v_now - interval '2 minutes' and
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
    started_at = v_now,
    heartbeat_at = v_now,
    attempt_count = j.attempt_count + 1
  where j.id = v_job_id
  returning j.* into v_claimed_job;

  v_claim_id := gen_random_uuid();

  insert into public.background_jobs__claims (job_id, claim_id)
  values (v_job_id, v_claim_id)
  on conflict (job_id) do update
    set claim_id = excluded.claim_id;

  select p.payload, p.state
  into v_payload, v_state
  from public.background_jobs__payloads p
  where p.job_id = v_job_id;

  job := v_claimed_job;
  payload := v_payload;
  state := coalesce(v_state, '{}'::jsonb);
  claim_id := v_claim_id;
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
