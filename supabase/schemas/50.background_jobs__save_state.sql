/**
 * Saves a running job's progress state, so a restarted job resumes where it
 * stopped. Locks the job row `FOR UPDATE` first and checks the active claim
 * token so a stale worker or concurrent transition cannot overwrite state.
 *
 * @param p_job_id The running job.
 * @param p_claim_id The active claim token returned on claim.
 * @param p_state The handler's state, in the shape its handler parses.
 */
create or replace function public.background_jobs__save_state (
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

  perform 1
  from public.background_jobs__claims c
  where
    c.job_id = p_job_id and
    c.claim_id = p_claim_id;

  if not found then
    return;
  end if;

  update public.background_jobs__payloads p
  set state = p_state
  where p.job_id = p_job_id;
end;
$$;

revoke
execute on function public.background_jobs__save_state (uuid, uuid, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

-- Service role only: the job server calls it.
grant
execute on function public.background_jobs__save_state (uuid, uuid, jsonb) to service_role;
