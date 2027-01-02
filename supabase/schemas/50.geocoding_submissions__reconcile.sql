/**
 * Reconciles a previously authorized geocoding submission receipt
 * independently of any live job, claim, payload, dataset, or workspace.
 *
 * Acquires only `workspaces FOR SHARE` (if the workspace still exists),
 * `subscriptions FOR SHARE` (if present), and the global geocoding accounting
 * advisory lock (`pg_advisory_xact_lock(840, 5)`), then delegates to
 * `geocoding_submissions__settle_locked`. Never locks datasets, bindings,
 * background jobs, claims, or payloads.
 *
 * SECURITY DEFINER: `geocoding_submissions` and `workspaces__geocoding_usage`
 * are service-managed ledger tables; only `service_role` may invoke this
 * function.
 *
 * @param p_submission_id Submission ledger identifier to reconcile.
 * @param p_verdict `'accepted'`, `'refused'`, or `'ambiguous'`.
 * @param p_batch_id Opaque provider batch identifier for `'accepted'`, or null.
 * @returns Settlement outcome JSON object.
 */
create or replace function public.geocoding_submissions__reconcile (
  p_submission_id uuid,
  p_verdict text,
  p_batch_id text
) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
declare
  v_workspace_id uuid;
begin
  if p_submission_id is null then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  -- Unlocked lookup of immutable workspace_id so workspace lock precedes the
  -- global accounting lock without ever touching dataset or queue rows.
  select gs.workspace_id
  into v_workspace_id
  from public.geocoding_submissions gs
  where gs.submission_id = p_submission_id;

  if not found then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  perform 1
  from public.workspaces w
  where w.id = v_workspace_id
  for share;

  perform 1
  from public.subscriptions s
  where s.workspace_id = v_workspace_id
  for share;

  perform pg_advisory_xact_lock(840, 5);

  return public.geocoding_submissions__settle_locked (
    p_submission_id,
    null,
    p_verdict,
    p_batch_id
  );
end;
$$;

-- Service role only: independent receipt reconciliation outside job handlers.
revoke
execute on function public.geocoding_submissions__reconcile (uuid, text, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.geocoding_submissions__reconcile (uuid, text, text) to service_role;
