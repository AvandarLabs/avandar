/**
 * Stores proof just before `public.sync_apply` deletes a record.
 *
 * The caller learns nothing from it. `sync_apply` then deletes with their own
 * rights, so a person who may not delete the record is refused and the proof,
 * including the check of its previous writers, rolls back.
 */
create or replace function private.sync_before_delete (table_id text, row_id uuid) returns void language plpgsql security definer
set
  search_path = '' as $$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  perform private.sync_deletion_evidence__capture (table_id, array[row_id]);
end;
$$;

revoke
execute on function private.sync_before_delete (text, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_before_delete (text, uuid) to authenticated;

/**
 * Whether a proof can still answer a person about its record. Once the key is
 * used again, by a live record or a later deletion, only the person who made
 * this deletion is answered.
 */
create or replace function private.sync_deletion_evidence__answerable (
  p_user_id uuid,
  p_proof private.sync_deletion_evidence
) returns boolean language sql stable
set
  search_path = '' as $$
  select (p_proof.facts ->> 'deleted_by')::uuid = p_user_id or
    not (
      private.sync_access__exists (
        p_proof.workspace_id, p_proof.table_id, p_proof.row_id
      ) or
      exists (
        select 1
        from private.sync_deletion_evidence later
        where
          later.table_id = p_proof.table_id and
          later.row_id = p_proof.row_id and
          later.workspace_id is not distinct from p_proof.workspace_id and
          later.position > p_proof.position
      )
    );
$$;

revoke
execute on function private.sync_deletion_evidence__answerable (
  uuid,
  private.sync_deletion_evidence
)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Explains why a record is missing from the signed-in person's view.
 *
 * @param workspace_id Workspace that the request names. A record outside every
 *   workspace is found from any of them. Null finds the record in all of them.
 * @returns `deleted` for an absent record when the caller could read it at
 *   deletion and passes the current access check. Otherwise `unavailable`.
 *   Once its key is used again, nobody can say which record an edit meant, so
 *   only the person who deleted the first one is still told.
 */
create or replace function private.sync_missing_reason (
  workspace_id uuid,
  table_id text,
  row_id uuid
) returns text language plpgsql stable security definer
set
  search_path = '' as $$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  if exists (
    select 1
    from private.sync_deletion_evidence e
    where
      e.table_id = sync_missing_reason.table_id and
      e.row_id = sync_missing_reason.row_id and
      (
        e.workspace_id = sync_missing_reason.workspace_id or
        e.workspace_id is null or
        sync_missing_reason.workspace_id is null
      ) and
      private.sync_deletion_evidence__answerable (auth.uid (), e) and
      private.sync_deletion_evidence__allows (auth.uid (), e)
  ) then
    return 'deleted';
  end if;
  return 'unavailable';
end;
$$;

revoke
execute on function private.sync_missing_reason (uuid, text, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_missing_reason (uuid, text, uuid) to authenticated;

/**
 * What decides whether the signed-in person reads the kept versions of a
 * record.
 *
 * @param workspace_id Workspace of the kept version. Null for a record outside
 *   every workspace.
 * @param table_id Table of the record, or of a child record that went in the
 *   same transaction and has proof of its own.
 * @param deletion_id Deletion that the kept version names, if any.
 * @returns Without a deletion `live` for a record that exists there, whose
 *   ordinary reads decide. With one `participant` when they deleted the record,
 *   or wrote a replaced value and could still read the record just before it
 *   was deleted, and `reader` for anybody else the proof allows. Otherwise
 *   null.
 */
create or replace function private.sync_version_access (
  workspace_id uuid,
  table_id text,
  row_id uuid,
  deletion_id uuid
) returns text language plpgsql stable security definer
set
  search_path = '' as $$
declare
  v_stack text;
begin
  get diagnostics v_stack = pg_context;
  if auth.uid () is null or split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function private\.sync_replaced_versions__readable\(uuid,text,uuid,text,jsonb,uuid\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct sync metadata access is not permitted'
      using errcode = '42501';
  end if;
  if deletion_id is null then
    return case when private.sync_access__exists (workspace_id, table_id, row_id)
      then 'live'
    end;
  end if;
  return (
    select case
      when auth.uid () = any (e.previous_writer_ids) or
        auth.uid () = (e.facts ->> 'deleted_by')::uuid then 'participant'
      else 'reader'
    end
    from private.sync_deletion_evidence named
    inner join private.sync_deletion_evidence e on e.deleted_at = named.deleted_at
    where
      named.id = sync_version_access.deletion_id and
      e.table_id = sync_version_access.table_id and
      e.row_id = sync_version_access.row_id and
      e.workspace_id is not distinct from sync_version_access.workspace_id and
      private.sync_deletion_evidence__allows (auth.uid (), e)
  );
end;
$$;

revoke
execute on function private.sync_version_access (uuid, text, uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

-- A policy expression runs as the caller, so `authenticated` needs EXECUTE.
grant
execute on function private.sync_version_access (uuid, text, uuid, uuid) to authenticated;
