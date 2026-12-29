/**
 * Pulls the minimal case-comment catalog for one workspace in a single
 * consistent snapshot under the caller's own row policies.
 *
 * Request shape: `{contract: 1, workspaceId}`
 * Response shape:
 * `{rows: {individuals, comments, activity_events}, complete: true}`
 *
 * Runs `SECURITY INVOKER` and `STABLE`, so every table read shares one
 * snapshot and returns the exact rows an ordinary `SELECT` returns for the
 * calling role. No second permission layer is introduced.
 *
 * @param p_request Pull envelope naming `contract` and `workspaceId`.
 * @returns Snapshot object keyed by table name with `complete: true`.
 */
create or replace function private.sync_pull (p_request jsonb) returns jsonb language plpgsql stable security invoker
set
  search_path = '' as $$
declare
  v_uuid_regex constant text :=
    '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_workspace_id uuid;
  v_individuals jsonb;
  v_comments jsonb;
  v_activity_events jsonb;
begin
  if auth.uid () is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_request is null or jsonb_typeof(p_request) <> 'object' then
    raise exception 'sync_pull request must be a JSON object'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_object_keys(p_request) as k
    where k not in ('contract', 'workspaceId')
  ) then
    raise exception 'Unknown field in sync_pull request'
      using errcode = '22023';
  end if;

  if not (p_request ? 'contract')
    or jsonb_typeof(p_request -> 'contract') <> 'number'
    or (p_request ->> 'contract') <> '1'
  then
    raise exception 'Unsupported sync_pull contract version'
      using errcode = '22023';
  end if;

  if not (p_request ? 'workspaceId')
    or jsonb_typeof(p_request -> 'workspaceId') <> 'string'
    or (p_request ->> 'workspaceId') !~ v_uuid_regex
  then
    raise exception 'workspaceId must be a UUID'
      using errcode = '22023';
  end if;

  v_workspace_id := (p_request ->> 'workspaceId')::uuid;

  select coalesce(
    jsonb_agg(to_jsonb(r) order by r.id),
    '[]'::jsonb
  )
  into v_individuals
  from (
    select
      i.id,
      i.workspace_id,
      i.concept_id,
      i.name,
      i.external_id,
      i.status_id,
      i.assigned_to,
      i.missing_from_source_at,
      i.created_at,
      i.updated_at
    from public.individuals i
    where i.workspace_id = v_workspace_id
  ) r;

  select coalesce(
    jsonb_agg(to_jsonb(r) order by r.created_at, r.id),
    '[]'::jsonb
  )
  into v_comments
  from (
    select
      c.id,
      c.workspace_id,
      c.individual_id,
      c.author_user_id,
      c.body,
      c.body_schema_version,
      c.body_text,
      c.created_at,
      c.updated_at,
      c.edited_at,
      c.deleted_at
    from public.comments c
    where c.workspace_id = v_workspace_id
  ) r;

  select coalesce(
    jsonb_agg(
      to_jsonb(r) order by r.occurred_at desc, r.recorded_at desc, r.id desc
    ),
    '[]'::jsonb
  )
  into v_activity_events
  from (
    select
      e.id,
      e.workspace_id,
      e.individual_id,
      e.kind,
      e.source,
      e.actor_user_id,
      e.comment_id,
      e.occurred_at,
      e.recorded_at,
      e.payload,
      e.payload_version
    from public.activity_events e
    where e.workspace_id = v_workspace_id
  ) r;

  return jsonb_build_object(
    'rows',
    jsonb_build_object(
      'individuals', v_individuals,
      'comments', v_comments,
      'activity_events', v_activity_events
    ),
    'complete', true
  );
end;
$$;

revoke all on function private.sync_pull (jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_pull (jsonb) to authenticated;
