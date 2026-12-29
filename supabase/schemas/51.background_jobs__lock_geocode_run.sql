/**
 * Acquires the canonical geocoding run lock prefix in deadlock-free order and
 * verifies both live claim ownership and exact settings-snapshot parity.
 *
 * Lock order:
 * 1. Unlocked routing hint `(dataset_id, workspace_id)` from `background_jobs`.
 * 2. `workspaces FOR SHARE` -> `datasets FOR NO KEY UPDATE` -> input
 *    `dataset_columns FOR SHARE` ordered by `id` ->
 *    `datasets__geocoding_bindings FOR SHARE`.
 * 3. `background_jobs FOR UPDATE` -> `background_jobs__claims FOR UPDATE` ->
 *    `background_jobs__payloads FOR UPDATE`.
 *
 * Verifies live ownership before checking binding freshness so a lost or
 * superseded claim always receives `'lost'` even when settings were also
 * removed or changed, and never acquires workspace, dataset, binding, or
 * column locks after the queue locks.
 *
 * SECURITY DEFINER and owner-only: called exclusively by claim-scoped
 * geocoding service RPCs.
 *
 * @param p_job_id Background job id.
 * @param p_claim_id Active fencing claim token for the running job.
 * @returns `'ok'`, `'lost'`, or `'stale'`.
 */
create or replace function public.background_jobs__lock_geocode_run (p_job_id uuid, p_claim_id uuid) returns text language plpgsql security definer
set
  search_path = '' as $$
declare
  v_hint_dataset_id uuid;
  v_hint_workspace_id uuid;
  v_workspace_locked boolean := false;
  v_dataset_locked boolean := false;
  v_binding_locked boolean := false;
  v_inputs_locked boolean := false;
  v_hint_address_col_ids uuid[];
  v_locked_address_col_ids uuid[];
  v_locked_col_count integer;
  v_job public.background_jobs;
  v_active_claim_id uuid;
  v_payload jsonb;
begin
  if p_job_id is null or p_claim_id is null then
    return 'lost';
  end if;

  -- Unlocked routing hint to acquire workspace, dataset, binding, and input
  -- column locks strictly before queue locks.
  select j.dataset_id, j.workspace_id
  into v_hint_dataset_id, v_hint_workspace_id
  from public.background_jobs j
  where j.id = p_job_id;

  if found and
    v_hint_workspace_id is not null and
    v_hint_dataset_id is not null then
    perform 1
    from public.workspaces w
    where w.id = v_hint_workspace_id
    for share;

    if found then
      v_workspace_locked := true;

      perform 1
      from public.datasets ds
      where
        ds.id = v_hint_dataset_id and
        ds.workspace_id = v_hint_workspace_id
      for no key update;

      if found then
        v_dataset_locked := true;

        select b.address_column_ids
        into v_hint_address_col_ids
        from public.datasets__geocoding_bindings b
        where
          b.dataset_id = v_hint_dataset_id and
          b.workspace_id = v_hint_workspace_id;

        if found then
          select count(*)::integer
          into v_locked_col_count
          from (
            select dc.id
            from public.dataset_columns dc
            where dc.id = any (v_hint_address_col_ids)
            order by dc.id
            for share
          ) as locked_cols;

          select b.address_column_ids
          into v_locked_address_col_ids
          from public.datasets__geocoding_bindings b
          where
            b.dataset_id = v_hint_dataset_id and
            b.workspace_id = v_hint_workspace_id
          for share;

          if found and
            v_locked_address_col_ids is not distinct from v_hint_address_col_ids then
            v_binding_locked := true;
            v_inputs_locked := (
              v_locked_col_count = cardinality(v_locked_address_col_ids)
            );
          end if;
        end if;
      end if;
    end if;
  end if;

  -- Lock queue rows strictly after earlier locks.
  select *
  into v_job
  from public.background_jobs j
  where j.id = p_job_id
  for update;

  if not found then
    return 'lost';
  end if;

  select c.claim_id
  into v_active_claim_id
  from public.background_jobs__claims c
  where c.job_id = p_job_id
  for update;

  select p.payload
  into v_payload
  from public.background_jobs__payloads p
  where p.job_id = p_job_id
  for update;

  -- Ownership check runs before binding checks so a lost owner always wins
  -- over stale or missing settings.
  if v_job.status <> 'running'::public.background_jobs__status or
    v_job.job_type <> 'geocode_dataset'::public.background_jobs__type or
    v_job.dataset_id is null or
    v_active_claim_id is null or
    v_active_claim_id <> p_claim_id or
    v_payload is null then
    return 'lost';
  end if;

  -- Never acquire workspace, dataset, binding, or column locks after queue
  -- locks: any missing earlier lock or routing drift fails closed as stale.
  if not v_workspace_locked or
    not v_dataset_locked or
    not v_binding_locked or
    not v_inputs_locked or
    v_job.workspace_id is distinct from v_hint_workspace_id or
    v_job.dataset_id is distinct from v_hint_dataset_id then
    return 'stale';
  end if;

  if jsonb_typeof(v_payload) <> 'object' then
    return 'stale';
  end if;

  if public.background_jobs__lock_geocode_binding (
    v_job.dataset_id,
    v_job.workspace_id,
    v_payload - 'chains'
  ) <> 'ok' then
    return 'stale';
  end if;

  return 'ok';
end;
$$;

-- Owner-only internal helper: no Data API role may invoke it directly.
revoke
execute on function public.background_jobs__lock_geocode_run (uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;
