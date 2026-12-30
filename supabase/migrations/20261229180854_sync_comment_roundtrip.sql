  create table "private"."sync_receipts" (
    "user_id" uuid not null,
    "operation_id" uuid not null,
    "request_digest" text not null,
    "status" text not null,
    "reason" text,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "private"."sync_receipts" enable row level security;

CREATE UNIQUE INDEX sync_receipts_pkey ON private.sync_receipts USING btree (user_id, operation_id);

alter table "private"."sync_receipts" add constraint "sync_receipts_pkey" PRIMARY KEY using index "sync_receipts_pkey";

alter table "private"."sync_receipts" add constraint "sync_receipts__digest_is_sha256_hex" CHECK ((request_digest ~ '^[0-9a-f]{64}$'::text)) not valid;

alter table "private"."sync_receipts" validate constraint "sync_receipts__digest_is_sha256_hex";

alter table "private"."sync_receipts" add constraint "sync_receipts__reason_matches_status" CHECK ((((status = 'refused'::text) AND (reason IS NOT NULL) AND ((char_length(reason) >= 1) AND (char_length(reason) <= 64))) OR ((status <> 'refused'::text) AND (reason IS NULL)))) not valid;

alter table "private"."sync_receipts" validate constraint "sync_receipts__reason_matches_status";

alter table "private"."sync_receipts" add constraint "sync_receipts__status_valid" CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'refused'::text]))) not valid;

alter table "private"."sync_receipts" validate constraint "sync_receipts__status_valid";

alter table "private"."sync_receipts" add constraint "sync_receipts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE not valid;

alter table "private"."sync_receipts" validate constraint "sync_receipts_user_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.sync_apply(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_pull(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION private.sync_receipts__claim(p_operation_id uuid, p_request_digest text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid ();
  v_stack text;
  v_existing record;
  v_attempts integer := 0;
begin
  get diagnostics v_stack = pg_context;

  -- `search_path = ''` guarantees Postgres always schema-qualifies the caller.
  -- Because `sync_apply` invokes this helper via PL/pgSQL assignment, line 2
  -- is directly the caller frame with no intervening SQL text frame.
  if split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function private\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct receipt helper access is not permitted'
      using errcode = '42501';
  end if;

  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_operation_id is null
    or p_request_digest is null
    or p_request_digest !~ '^[0-9a-f]{64}$'
  then
    raise exception 'Invalid receipt claim parameters'
      using errcode = '22023';
  end if;

  loop
    insert into private.sync_receipts (
      user_id,
      operation_id,
      request_digest,
      status
    )
    values (
      v_uid,
      p_operation_id,
      p_request_digest,
      'pending'
    )
    on conflict (user_id, operation_id) do nothing;

    if found then
      return jsonb_build_object(
        'claimed', true,
        'status', 'pending',
        'reason', null,
        'digestMatches', true
      );
    end if;

    select
      r.request_digest,
      r.status,
      r.reason
    into v_existing
    from private.sync_receipts r
    where
      r.user_id = v_uid and
      r.operation_id = p_operation_id
    for share;

    if found then
      return jsonb_build_object(
        'claimed', false,
        'status', v_existing.status,
        'reason', v_existing.reason,
        'digestMatches', v_existing.request_digest = p_request_digest
      );
    end if;

    -- Under REPEATABLE READ or SERIALIZABLE isolation, a conflicting row
    -- committed after this snapshot began is invisible to SELECT. Fail as a
    -- serialization error so the caller rolls back and retries cleanly.
    v_attempts := v_attempts + 1;
    if v_attempts >= 3 then
      raise exception 'Conflicting sync receipt is not visible in the current snapshot'
        using errcode = '40001';
    end if;
  end loop;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sync_receipts__settle(p_operation_id uuid, p_request_digest text, p_status text, p_reason text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid ();
  v_stack text;
begin
  get diagnostics v_stack = pg_context;

  if split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function private\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct receipt helper access is not permitted'
      using errcode = '42501';
  end if;

  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_operation_id is null
    or p_request_digest is null
    or p_request_digest !~ '^[0-9a-f]{64}$'
    or p_status is null
    or p_status not in ('accepted', 'refused')
  then
    raise exception 'Invalid receipt settlement parameters'
      using errcode = '22023';
  end if;

  update private.sync_receipts
  set
    status = p_status,
    reason = p_reason,
    updated_at = now()
  where
    user_id = v_uid and
    operation_id = p_operation_id and
    request_digest = p_request_digest and
    status = 'pending';

  if not found then
    raise exception 'No pending receipt to settle'
      using errcode = '22023';
  end if;

  return true;
end;
$function$
;


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges on function private.sync_apply(p_request jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_apply(p_request jsonb) to "authenticated";
revoke all privileges on function private.sync_pull(p_request jsonb) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_pull(p_request jsonb) to "authenticated";
revoke all privileges on function private.sync_receipts__claim(p_operation_id uuid, p_request_digest text) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_receipts__claim(p_operation_id uuid, p_request_digest text) to "authenticated";
revoke all privileges on function private.sync_receipts__settle(p_operation_id uuid, p_request_digest text, p_status text, p_reason text) from public, anon, authenticated, service_role;
grant EXECUTE on function private.sync_receipts__settle(p_operation_id uuid, p_request_digest text, p_status text, p_reason text) to "authenticated";
