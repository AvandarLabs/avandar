set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.background_jobs__claim_next()
 RETURNS TABLE(job public.background_jobs, payload jsonb, state jsonb)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__finish(p_job_id uuid, p_status public.background_jobs__status, p_result jsonb DEFAULT NULL::jsonb, p_error_code text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_status not in ('succeeded', 'failed', 'cancelled') then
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
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__heartbeat(p_job_id uuid, p_progress_current integer, p_progress_total integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__release(p_job_id uuid, p_state jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.background_jobs__save_state(p_job_id uuid, p_state jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update public.background_jobs__payloads p
  set state = p_state
  where p.job_id = p_job_id;
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function public.background_jobs__claim_next() from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__claim_next() to "service_role";
revoke all privileges on function public.background_jobs__finish(p_job_id uuid, p_status background_jobs__status, p_result jsonb, p_error_code text) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__finish(p_job_id uuid, p_status background_jobs__status, p_result jsonb, p_error_code text) to "service_role";
revoke all privileges on function public.background_jobs__heartbeat(p_job_id uuid, p_progress_current integer, p_progress_total integer) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__heartbeat(p_job_id uuid, p_progress_current integer, p_progress_total integer) to "service_role";
revoke all privileges on function public.background_jobs__release(p_job_id uuid, p_state jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__release(p_job_id uuid, p_state jsonb) to "service_role";
revoke all privileges on function public.background_jobs__save_state(p_job_id uuid, p_state jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function public.background_jobs__save_state(p_job_id uuid, p_state jsonb) to "service_role";
