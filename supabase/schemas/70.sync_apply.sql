/**
 * Applies one caller-scoped comment sync operation at most once under the
 * caller's own grants, row policies, constraints, and triggers.
 *
 * Envelope shape:
 * `{contract: 1, workspaceId, operationId, changes: [{table, key, kind,
 * data}]}`
 *
 * Response shape:
 * `{operationId, status: "accepted" | "refused", reason?, rows?}`
 *
 * Claims `(auth.uid(), operationId)` with the SHA-256 digest of the canonical
 * request JSONB before applying writes inside a subtransaction. Deterministic
 * refusals roll back every write in the subtransaction and store a
 * content-free refusal receipt. Transient errors (lock timeouts, deadlocks,
 * serialization failures, canceled statements) are left uncaught so the whole
 * transaction rolls back, including the receipt claim.
 *
 * On replay of an accepted operation, readable rows are recomputed from
 * `public.comments` under the caller's current row policies; receipts never
 * retain comment bodies.
 *
 * @param p_request The sync operation envelope.
 * @returns Settlement envelope carrying status, optional reason, and current
 *   readable rows on acceptance.
 */
create or replace function private.sync_apply (p_request jsonb) returns jsonb language plpgsql security invoker
set
  search_path = '' as $$
declare
  v_uuid_regex constant text :=
    '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_uid uuid := auth.uid ();
  v_operation_id uuid;
  v_workspace_id uuid;
  v_request_digest text;
  v_claim jsonb;
  v_settled boolean;
  v_refusal_reason text;
  v_change jsonb;
  v_table text;
  v_key uuid;
  v_kind text;
  v_data jsonb;
  v_individual_id uuid;
  v_author_user_id uuid;
  v_body jsonb;
  v_body_text text;
  v_body_schema_version smallint;
  v_deleted_at timestamptz;
  v_has_body boolean;
  v_has_body_text boolean;
  v_has_body_schema_version boolean;
  v_has_deleted_at boolean;
  v_updated_id uuid;
  v_comment_keys uuid[] := '{}'::uuid[];
  v_comment_rows jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_request is null or jsonb_typeof(p_request) <> 'object' then
    raise exception 'sync_apply request must be a JSON object'
      using errcode = '22023';
  end if;

  if not (p_request ? 'operationId')
    or jsonb_typeof(p_request -> 'operationId') <> 'string'
    or (p_request ->> 'operationId') !~ v_uuid_regex
  then
    raise exception 'operationId must be a UUID'
      using errcode = '22023';
  end if;

  v_operation_id := (p_request ->> 'operationId')::uuid;

  -- Check the contract version before claiming a receipt so an unsupported
  -- contract never records or consumes an operation ID.
  if not (p_request ? 'contract')
    or jsonb_typeof(p_request -> 'contract') <> 'number'
    or (p_request ->> 'contract') <> '1'
  then
    return jsonb_build_object(
      'operationId', v_operation_id,
      'status', 'refused',
      'reason', 'unsupported_contract'
    );
  end if;

  v_request_digest := encode(
    sha256(convert_to(p_request::text, 'UTF8')),
    'hex'
  );

  -- Invoked via PL/pgSQL assignment so the helper's PG_CONTEXT guard sees
  -- `private.sync_apply(jsonb)` directly on frame 2.
  v_claim := private.sync_receipts__claim(v_operation_id, v_request_digest);

  if not (v_claim ->> 'claimed')::boolean then
    if not (v_claim ->> 'digestMatches')::boolean then
      return jsonb_build_object(
        'operationId', v_operation_id,
        'status', 'refused',
        'reason', 'id_reused'
      );
    end if;

    if v_claim ->> 'status' = 'refused' then
      return jsonb_build_object(
        'operationId', v_operation_id,
        'status', 'refused',
        'reason', v_claim ->> 'reason'
      );
    end if;

    if v_claim ->> 'status' = 'accepted' then
      v_workspace_id := (p_request ->> 'workspaceId')::uuid;

      select coalesce(
        array_agg(distinct (chg ->> 'key')::uuid),
        '{}'::uuid[]
      )
      into v_comment_keys
      from jsonb_array_elements(p_request -> 'changes') as chg
      where chg ->> 'table' = 'comments';

      select coalesce(
        jsonb_agg(to_jsonb(r) order by r.created_at, r.id),
        '[]'::jsonb
      )
      into v_comment_rows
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
        where
          c.workspace_id = v_workspace_id and
          c.id = any (v_comment_keys)
      ) r;

      return jsonb_build_object(
        'operationId', v_operation_id,
        'status', 'accepted',
        'rows', jsonb_build_object('comments', v_comment_rows)
      );
    end if;

    raise exception 'Operation is already in progress in this transaction'
      using errcode = '55000';
  end if;

  -- Run validation and writes inside a subtransaction so any refusal rolls back
  -- every write while keeping the outer claim available to settle as refused.
  -- Transient errors are intentionally left uncaught so the whole transaction
  -- rolls back, including the receipt claim.
  begin
    if exists (
      select 1
      from jsonb_object_keys(p_request) as k
      where k not in ('contract', 'workspaceId', 'operationId', 'changes')
    ) then
      v_refusal_reason := 'unknown_field';
      raise exception using errcode = 'AV001', message = v_refusal_reason;
    end if;

    if not (p_request ? 'workspaceId' and p_request ? 'changes') then
      v_refusal_reason := 'invalid_request';
      raise exception using errcode = 'AV001', message = v_refusal_reason;
    end if;

    if jsonb_typeof(p_request -> 'workspaceId') <> 'string'
      or (p_request ->> 'workspaceId') !~ v_uuid_regex
    then
      v_refusal_reason := 'invalid_workspace';
      raise exception using errcode = 'AV001', message = v_refusal_reason;
    end if;

    v_workspace_id := (p_request ->> 'workspaceId')::uuid;

    if jsonb_typeof(p_request -> 'changes') <> 'array'
      or jsonb_array_length(p_request -> 'changes') = 0
    then
      v_refusal_reason := 'invalid_changes';
      raise exception using errcode = 'AV001', message = v_refusal_reason;
    end if;

    for v_change in
      select value
      from jsonb_array_elements(p_request -> 'changes')
    loop
      if jsonb_typeof(v_change) <> 'object' then
        v_refusal_reason := 'invalid_change';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      if exists (
        select 1
        from jsonb_object_keys(v_change) as k
        where k not in ('table', 'key', 'kind', 'data')
      ) then
        v_refusal_reason := 'unknown_field';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      if not (
        v_change ? 'table' and
        v_change ? 'key' and
        v_change ? 'kind' and
        v_change ? 'data'
      ) then
        v_refusal_reason := 'invalid_change';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      if jsonb_typeof(v_change -> 'table') <> 'string' then
        v_refusal_reason := 'unsupported_table';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      v_table := v_change ->> 'table';
      if v_table in ('individuals', 'activity_events') then
        v_refusal_reason := 'table_not_writable';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      elsif v_table <> 'comments' then
        v_refusal_reason := 'unsupported_table';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      if jsonb_typeof(v_change -> 'key') <> 'string'
        or (v_change ->> 'key') !~ v_uuid_regex
      then
        v_refusal_reason := 'invalid_key';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      v_key := (v_change ->> 'key')::uuid;

      if jsonb_typeof(v_change -> 'kind') <> 'string' then
        v_refusal_reason := 'unsupported_kind';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      v_kind := v_change ->> 'kind';
      if v_kind not in ('insert', 'update') then
        v_refusal_reason := 'unsupported_kind';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      v_data := v_change -> 'data';
      if jsonb_typeof(v_data) <> 'object' then
        v_refusal_reason := 'invalid_data';
        raise exception using errcode = 'AV001', message = v_refusal_reason;
      end if;

      if v_kind = 'insert' then
        if exists (
          select 1
          from jsonb_object_keys(v_data) as k
          where k not in (
            'id',
            'workspace_id',
            'individual_id',
            'author_user_id',
            'body',
            'body_text',
            'body_schema_version',
            'deleted_at'
          )
        ) then
          v_refusal_reason := 'unknown_field';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        if v_data ? 'id' then
          if jsonb_typeof(v_data -> 'id') <> 'string'
            or (v_data ->> 'id') !~ v_uuid_regex
            or (v_data ->> 'id')::uuid <> v_key
          then
            v_refusal_reason := 'key_mismatch';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
        end if;

        if v_data ? 'workspace_id' then
          if jsonb_typeof(v_data -> 'workspace_id') <> 'string'
            or (v_data ->> 'workspace_id') !~ v_uuid_regex
            or (v_data ->> 'workspace_id')::uuid <> v_workspace_id
          then
            v_refusal_reason := 'workspace_mismatch';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
        end if;

        if v_data ? 'deleted_at' and jsonb_typeof(v_data -> 'deleted_at') <> 'null' then
          v_refusal_reason := 'invalid_data';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        if not (v_data ? 'individual_id')
          or jsonb_typeof(v_data -> 'individual_id') <> 'string'
          or (v_data ->> 'individual_id') !~ v_uuid_regex
        then
          v_refusal_reason := 'invalid_data';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        v_individual_id := (v_data ->> 'individual_id')::uuid;

        if v_data ? 'author_user_id' then
          if jsonb_typeof(v_data -> 'author_user_id') = 'null' then
            v_author_user_id := null;
          elsif jsonb_typeof(v_data -> 'author_user_id') = 'string'
            and (v_data ->> 'author_user_id') ~ v_uuid_regex
          then
            v_author_user_id := (v_data ->> 'author_user_id')::uuid;
          else
            v_refusal_reason := 'invalid_data';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
        else
          v_author_user_id := v_uid;
        end if;

        if not (v_data ? 'body') or jsonb_typeof(v_data -> 'body') <> 'object' then
          v_refusal_reason := 'invalid_data';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        v_body := v_data -> 'body';

        if not (v_data ? 'body_text') or jsonb_typeof(v_data -> 'body_text') <> 'string' then
          v_refusal_reason := 'invalid_data';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        v_body_text := v_data ->> 'body_text';

        if v_data ? 'body_schema_version' then
          if jsonb_typeof(v_data -> 'body_schema_version') <> 'number'
            or (v_data ->> 'body_schema_version') !~ '^-?[0-9]+$'
          then
            v_refusal_reason := 'invalid_data';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
          v_body_schema_version := (v_data ->> 'body_schema_version')::smallint;
        else
          v_body_schema_version := 1;
        end if;

        -- Enforce that the target case is visible to the caller and belongs to
        -- the envelope's workspace, keeping hidden cases indistinguishable from
        -- missing ones.
        if not exists (
          select 1
          from public.individuals i
          where
            i.id = v_individual_id and
            i.workspace_id = v_workspace_id
        ) then
          v_refusal_reason := 'unavailable';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        insert into public.comments (
          id,
          workspace_id,
          individual_id,
          author_user_id,
          body,
          body_schema_version,
          body_text
        )
        values (
          v_key,
          v_workspace_id,
          v_individual_id,
          v_author_user_id,
          v_body,
          v_body_schema_version,
          v_body_text
        );
      else
        -- Allowed update keys mirror authenticated's exact column UPDATE grant
        -- on `public.comments`.
        if exists (
          select 1
          from jsonb_object_keys(v_data) as k
          where k not in (
            'body',
            'body_schema_version',
            'body_text',
            'deleted_at'
          )
        ) then
          v_refusal_reason := 'unknown_field';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        if v_data = '{}'::jsonb then
          v_refusal_reason := 'invalid_data';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;

        v_has_body := v_data ? 'body';
        v_body := null;
        if v_has_body then
          if jsonb_typeof(v_data -> 'body') = 'null' then
            v_body := null;
          elsif jsonb_typeof(v_data -> 'body') = 'object' then
            v_body := v_data -> 'body';
          else
            v_refusal_reason := 'invalid_data';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
        end if;

        v_has_body_text := v_data ? 'body_text';
        v_body_text := null;
        if v_has_body_text then
          if jsonb_typeof(v_data -> 'body_text') = 'null' then
            v_body_text := null;
          elsif jsonb_typeof(v_data -> 'body_text') = 'string' then
            v_body_text := v_data ->> 'body_text';
          else
            v_refusal_reason := 'invalid_data';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
        end if;

        v_has_body_schema_version := v_data ? 'body_schema_version';
        v_body_schema_version := null;
        if v_has_body_schema_version then
          if jsonb_typeof(v_data -> 'body_schema_version') <> 'number'
            or (v_data ->> 'body_schema_version') !~ '^-?[0-9]+$'
          then
            v_refusal_reason := 'invalid_data';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
          v_body_schema_version := (v_data ->> 'body_schema_version')::smallint;
        end if;

        v_has_deleted_at := v_data ? 'deleted_at';
        v_deleted_at := null;
        if v_has_deleted_at then
          if jsonb_typeof(v_data -> 'deleted_at') = 'null' then
            v_deleted_at := null;
          elsif jsonb_typeof(v_data -> 'deleted_at') = 'string' then
            v_deleted_at := (v_data ->> 'deleted_at')::timestamptz;
            if not isfinite(v_deleted_at)
              or v_deleted_at < '0001-01-01T00:00:00+00:00'::timestamptz
              or v_deleted_at >= '10000-01-01T00:00:00+00:00'::timestamptz
            then
              v_refusal_reason := 'invalid_data';
              raise exception using errcode = 'AV001', message = v_refusal_reason;
            end if;
          else
            v_refusal_reason := 'invalid_data';
            raise exception using errcode = 'AV001', message = v_refusal_reason;
          end if;
        end if;

        v_updated_id := null;
        update public.comments c
        set
          body = case when v_has_body then v_body else c.body end,
          body_text = case when v_has_body_text then v_body_text else c.body_text end,
          body_schema_version = case
            when v_has_body_schema_version then v_body_schema_version
            else c.body_schema_version
          end,
          deleted_at = case when v_has_deleted_at then v_deleted_at else c.deleted_at end
        where
          c.id = v_key and
          c.workspace_id = v_workspace_id
        returning c.id
        into v_updated_id;

        if v_updated_id is null then
          v_refusal_reason := 'unavailable';
          raise exception using errcode = 'AV001', message = v_refusal_reason;
        end if;
      end if;

      v_comment_keys := array_append(v_comment_keys, v_key);
    end loop;
  exception
    when sqlstate 'AV001' then
      v_refusal_reason := coalesce(v_refusal_reason, 'refused');
    when insufficient_privilege then
      v_refusal_reason := 'forbidden';
    when unique_violation then
      v_refusal_reason := 'conflict';
    when foreign_key_violation then
      v_refusal_reason := 'invalid_reference';
    when check_violation then
      v_refusal_reason := 'constraint_violation';
    when not_null_violation
      or invalid_parameter_value
      or invalid_text_representation
      or numeric_value_out_of_range
      or invalid_datetime_format
      or datetime_field_overflow
      or string_data_right_truncation
      or string_data_length_mismatch
    then
      v_refusal_reason := 'invalid_data';
  end;

  if v_refusal_reason is not null then
    v_settled := private.sync_receipts__settle(
      v_operation_id,
      v_request_digest,
      'refused',
      v_refusal_reason
    );

    return jsonb_build_object(
      'operationId', v_operation_id,
      'status', 'refused',
      'reason', v_refusal_reason
    );
  end if;

  v_settled := private.sync_receipts__settle(
    v_operation_id,
    v_request_digest,
    'accepted',
    null
  );

  select coalesce(
    jsonb_agg(to_jsonb(r) order by r.created_at, r.id),
    '[]'::jsonb
  )
  into v_comment_rows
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
    where
      c.workspace_id = v_workspace_id and
      c.id = any (v_comment_keys)
  ) r;

  return jsonb_build_object(
    'operationId', v_operation_id,
    'status', 'accepted',
    'rows', jsonb_build_object('comments', v_comment_rows)
  );
end;
$$;

revoke all on function private.sync_apply (jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_apply (jsonb) to authenticated;
