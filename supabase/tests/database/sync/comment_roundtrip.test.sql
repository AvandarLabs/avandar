\set ON_ERROR_STOP on

/**
 * Caller-scoped comment sync round trip: idempotent apply, operation ID reuse
 * refusal, cross-owner receipt isolation, pull parity with ordinary reads
 * across memberships and a denied workspace, rollback on refusal and transient
 * errors, input validation, and exact function and receipt privileges.
 */
begin isolation level repeatable read;

set search_path to extensions, public;

-- Fixtures:
-- - `author`: Global Admin in `ws_a`, member of `ws_revoked` (later removed).
-- - `teammate`: Global Viewer in `ws_a`, Global Admin in `ws_b`.
-- - `outsider`: Global Admin in `ws_denied`.
insert into auth.users (id, email, aud, role)
values
  ('f1000001-0000-4000-8000-000000000001'::uuid, 'sync_author@test.dev', 'authenticated', 'authenticated'),
  ('f1000002-0000-4000-8000-000000000002'::uuid, 'sync_teammate@test.dev', 'authenticated', 'authenticated'),
  ('f1000003-0000-4000-8000-000000000003'::uuid, 'sync_outsider@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('f1100001-0000-4000-8000-000000000001'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'sync ws a', 'sync-ws-a'),
  ('f1100002-0000-4000-8000-000000000002'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'sync ws b', 'sync-ws-b'),
  ('f1100003-0000-4000-8000-000000000003'::uuid, 'f1000003-0000-4000-8000-000000000003'::uuid, 'sync ws denied', 'sync-ws-denied'),
  ('f1100004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'sync ws revoked', 'sync-ws-revoked')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id)
values
  (
    'f1200001-0000-4000-8000-000000000001'::uuid,
    'f1100001-0000-4000-8000-000000000001'::uuid,
    'f1000001-0000-4000-8000-000000000001'::uuid,
    (select id from public.role_groups where workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid and name = 'Global Admin')
  ),
  (
    'f1200002-0000-4000-8000-000000000002'::uuid,
    'f1100001-0000-4000-8000-000000000001'::uuid,
    'f1000002-0000-4000-8000-000000000002'::uuid,
    (select id from public.role_groups where workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid and name = 'Global Viewer')
  ),
  (
    'f1200003-0000-4000-8000-000000000003'::uuid,
    'f1100002-0000-4000-8000-000000000002'::uuid,
    'f1000002-0000-4000-8000-000000000002'::uuid,
    (select id from public.role_groups where workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid and name = 'Global Admin')
  ),
  (
    'f1200004-0000-4000-8000-000000000004'::uuid,
    'f1100003-0000-4000-8000-000000000003'::uuid,
    'f1000003-0000-4000-8000-000000000003'::uuid,
    (select id from public.role_groups where workspace_id = 'f1100003-0000-4000-8000-000000000003'::uuid and name = 'Global Admin')
  ),
  (
    'f1200005-0000-4000-8000-000000000005'::uuid,
    'f1100004-0000-4000-8000-000000000004'::uuid,
    'f1000002-0000-4000-8000-000000000002'::uuid,
    (select id from public.role_groups where workspace_id = 'f1100004-0000-4000-8000-000000000004'::uuid and name = 'Global Admin')
  ),
  (
    'f1200006-0000-4000-8000-000000000006'::uuid,
    'f1100004-0000-4000-8000-000000000004'::uuid,
    'f1000001-0000-4000-8000-000000000001'::uuid,
    (select id from public.role_groups where workspace_id = 'f1100004-0000-4000-8000-000000000004'::uuid and name = 'Global Editor')
  )
on conflict (id) do nothing;

insert into public.concepts (id, owner_id, workspace_id, name, allow_manual_creation, default_status_id)
values
  ('f1300001-0000-4000-8000-000000000001'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'sync concept a', true, 'f13f0001-0000-4000-8000-000000000001'::uuid),
  ('f1300002-0000-4000-8000-000000000002'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'sync concept b', true, 'f13f0002-0000-4000-8000-000000000002'::uuid),
  ('f1300003-0000-4000-8000-000000000003'::uuid, 'f1000003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'sync concept denied', true, 'f13f0003-0000-4000-8000-000000000003'::uuid),
  ('f1300004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'sync concept revoked', true, 'f13f0004-0000-4000-8000-000000000004'::uuid)
on conflict (id) do nothing;

insert into public.concept_statuses (id, workspace_id, concept_id, name, color, position)
values
  ('f13f0001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'f1300001-0000-4000-8000-000000000001'::uuid, 'Open', '#40c057', 0),
  ('f13f0002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'f1300002-0000-4000-8000-000000000002'::uuid, 'Open', '#40c057', 0),
  ('f13f0003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'f1300003-0000-4000-8000-000000000003'::uuid, 'Open', '#40c057', 0),
  ('f13f0004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'f1300004-0000-4000-8000-000000000004'::uuid, 'Open', '#40c057', 0)
on conflict (id) do nothing;

insert into public.individuals (id, workspace_id, name, concept_id, external_id)
values
  ('f1400001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'Case A1', 'f1300001-0000-4000-8000-000000000001'::uuid, 'sync-ext-a1'),
  ('f1400002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'Case B1', 'f1300002-0000-4000-8000-000000000002'::uuid, 'sync-ext-b1'),
  ('f1400003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'Case Denied', 'f1300003-0000-4000-8000-000000000003'::uuid, 'sync-ext-denied'),
  ('f1400004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'Case Revoked', 'f1300004-0000-4000-8000-000000000004'::uuid, 'sync-ext-revoked')
on conflict (id) do nothing;

-- Seed one existing comment in `ws_b` and one in `ws_denied` so pull parity
-- checks real rows in every workspace.
select set_config('request.jwt.claims', '{"sub":"f1000002-0000-4000-8000-000000000002","role":"authenticated"}', true);
insert into public.comments (id, workspace_id, individual_id, author_user_id, body, body_text)
values (
  'f1500091-0000-4000-8000-000000000091'::uuid,
  'f1100002-0000-4000-8000-000000000002'::uuid,
  'f1400002-0000-4000-8000-000000000002'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"ws b note"}]}]}'::jsonb,
  'ws b note'
);

select set_config('request.jwt.claims', '{"sub":"f1000003-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into public.comments (id, workspace_id, individual_id, author_user_id, body, body_text)
values (
  'f1500092-0000-4000-8000-000000000092'::uuid,
  'f1100003-0000-4000-8000-000000000003'::uuid,
  'f1400003-0000-4000-8000-000000000003'::uuid,
  'f1000003-0000-4000-8000-000000000003'::uuid,
  '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"denied ws note"}]}]}'::jsonb,
  'denied ws note'
);

-- Temporary helper table for holding test responses across assertions.
create temp table sync_test_state (
  label text primary key,
  payload jsonb not null
);

grant all on table sync_test_state to authenticated;

/** Orders the public pull projections for the ordinary comment read oracle. */
create function pg_temp.comment_pull (p_request jsonb) returns jsonb language plpgsql as $$
declare
  reply jsonb;
  rows jsonb;
begin
  reply := public.sync_pull(p_request || jsonb_build_object(
    'serverId', (select server_id from private.sync_state),
    'keys', '{}'::jsonb,
    'groups', '{
      "individuals": {
        "scope": {"column":"workspace_id"}, "digests": {},
        "columns": ["id","workspace_id","concept_id","name","external_id",
          "status_id","assigned_to","missing_from_source_at","created_at","updated_at"]
      },
      "comments": {
        "scope": {"column":"workspace_id"}, "digests": {},
        "columns": ["id","workspace_id","individual_id","author_user_id","body",
          "body_schema_version","body_text","created_at","updated_at","edited_at","deleted_at"]
      },
      "activity_events": {
        "scope": {"column":"workspace_id"}, "digests": {},
        "columns": ["id","workspace_id","individual_id","kind","source",
          "actor_user_id","comment_id","occurred_at","recorded_at","payload","payload_version"]
      }
    }'::jsonb
  ));
  select jsonb_object_agg(t.key, coalesce(case t.key
    when 'individuals' then (
      select jsonb_agg(r->'row' order by r->'row'->>'id')
      from jsonb_array_elements(t.value) r
    )
    when 'comments' then (
      select jsonb_agg(r->'row' order by r->'row'->>'created_at', r->'row'->>'id')
      from jsonb_array_elements(t.value) r
    )
    else (
      select jsonb_agg(r->'row' order by r->'row'->>'occurred_at' desc,
        r->'row'->>'recorded_at' desc, r->'row'->>'id' desc)
      from jsonb_array_elements(t.value) r
    )
  end, '[]'::jsonb)) into rows
  from jsonb_each(reply->'changes') t;
  return jsonb_build_object('rows', rows, 'complete', reply->'complete');
end;
$$;

select plan(78);

-- ---------------------------------------------------------------------------
-- 1. Insert once, replay idempotently, single server audit event & mention
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

insert into sync_test_state (label, payload)
values (
  'insert_c1_first',
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900001-0000-4000-8000-000000000001',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500001-0000-4000-8000-000000000001',
          'kind', 'insert',
          'data', jsonb_build_object(
            'id', 'f1500001-0000-4000-8000-000000000001',
            'workspace_id', 'f1100001-0000-4000-8000-000000000001',
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"first "},{"type":"userMention","attrs":{"id":"f1000002-0000-4000-8000-000000000002"}}]}]}'::jsonb,
            'body_text', 'first @teammate',
            'body_schema_version', 1
          )
        )
      )
    )
  )
);

-- 1
select is(
  (select payload ->> 'status' from sync_test_state where label = 'insert_c1_first'),
  'accepted',
  'author can post a comment through sync_apply'
);

-- 2
select is(
  (
    select jsonb_build_object(
      'operationId', payload ->> 'operationId',
      'rowCount', jsonb_array_length(payload -> 'rows' -> 'comments'),
      'commentId', payload -> 'rows' -> 'comments' -> 0 ->> 'id',
      'author', payload -> 'rows' -> 'comments' -> 0 ->> 'author_user_id',
      'bodyText', payload -> 'rows' -> 'comments' -> 0 ->> 'body_text',
      'editedAt', payload -> 'rows' -> 'comments' -> 0 -> 'edited_at',
      'deletedAt', payload -> 'rows' -> 'comments' -> 0 -> 'deleted_at'
    )
    from sync_test_state
    where label = 'insert_c1_first'
  ),
  jsonb_build_object(
    'operationId', 'f1900001-0000-4000-8000-000000000001',
    'rowCount', 1,
    'commentId', 'f1500001-0000-4000-8000-000000000001',
    'author', 'f1000001-0000-4000-8000-000000000001',
    'bodyText', 'first @teammate',
    'editedAt', null,
    'deletedAt', null
  ),
  'accepted insert returns operationId and readable server comment row'
);

-- 3. Identical replay settles again.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900001-0000-4000-8000-000000000001',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500001-0000-4000-8000-000000000001',
            'kind', 'insert',
            'data', jsonb_build_object(
              'id', 'f1500001-0000-4000-8000-000000000001',
              'workspace_id', 'f1100001-0000-4000-8000-000000000001',
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"first "},{"type":"userMention","attrs":{"id":"f1000002-0000-4000-8000-000000000002"}}]}]}'::jsonb,
              'body_text', 'first @teammate',
              'body_schema_version', 1
            )
          )
        )
      )
    ) ->> 'status'
  ),
  'accepted',
  'same request settles again without duplicating the write'
);

-- 4. Key-reordered canonical JSONB also settles as identical.
select is(
  (
    public.sync_apply(
      '{"changes":[{"data":{"body_schema_version":1,"body_text":"first @teammate","body":{"content":[{"content":[{"text":"first ","type":"text"},{"attrs":{"id":"f1000002-0000-4000-8000-000000000002"},"type":"userMention"}],"type":"paragraph"}],"type":"doc"},"individual_id":"f1400001-0000-4000-8000-000000000001","workspace_id":"f1100001-0000-4000-8000-000000000001","id":"f1500001-0000-4000-8000-000000000001"},"kind":"insert","key":"f1500001-0000-4000-8000-000000000001","table":"comments"}],"operationId":"f1900001-0000-4000-8000-000000000001","workspaceId":"f1100001-0000-4000-8000-000000000001","contract":1}'::jsonb
    ) ->> 'status'
  ),
  'accepted',
  'canonically identical JSONB with reordered keys settles as the same operation'
);

-- 5
select is(
  (select count(*) from public.comments where id = 'f1500001-0000-4000-8000-000000000001'::uuid),
  1::bigint,
  'replaying the insert leaves exactly one comment row'
);

-- 6
select is(
  (
    select count(*)
    from public.activity_events
    where comment_id = 'f1500001-0000-4000-8000-000000000001'::uuid
      and kind = 'comment_created'
      and actor_user_id = 'f1000001-0000-4000-8000-000000000001'::uuid
      and payload = '{}'::jsonb
  ),
  1::bigint,
  'replaying the insert leaves exactly one server comment_created event'
);

-- 7
select is(
  (
    select count(*)
    from public.comment_mentions
    where comment_id = 'f1500001-0000-4000-8000-000000000001'::uuid
      and mentioned_user_id = 'f1000002-0000-4000-8000-000000000002'::uuid
  ),
  1::bigint,
  'comment mention trigger runs under sync_apply'
);

-- ---------------------------------------------------------------------------
-- 2. Edit once, replay idempotently, one revision & live replay recomputation
-- ---------------------------------------------------------------------------
insert into sync_test_state (label, payload)
values (
  'edit_c1_first',
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900002-0000-4000-8000-000000000002',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500001-0000-4000-8000-000000000001',
          'kind', 'update',
          'data', jsonb_build_object(
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"edited text"}]}]}'::jsonb,
            'body_text', 'edited text',
            'body_schema_version', 1
          )
        )
      )
    )
  )
);

-- 8
select is(
  (
    select jsonb_build_object(
      'status', payload ->> 'status',
      'bodyText', payload -> 'rows' -> 'comments' -> 0 ->> 'body_text',
      'isEdited', (payload -> 'rows' -> 'comments' -> 0 ->> 'edited_at') is not null
    )
    from sync_test_state
    where label = 'edit_c1_first'
  ),
  jsonb_build_object(
    'status', 'accepted',
    'bodyText', 'edited text',
    'isEdited', true
  ),
  'author can edit their comment through sync_apply and receives edited_at'
);

-- 9
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900002-0000-4000-8000-000000000002',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500001-0000-4000-8000-000000000001',
            'kind', 'update',
            'data', jsonb_build_object(
              'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"edited text"}]}]}'::jsonb,
              'body_text', 'edited text',
              'body_schema_version', 1
            )
          )
        )
      )
    ) ->> 'status'
  ),
  'accepted',
  'replaying the edit operation settles again without duplicating revisions'
);

-- 10. Replay of the original insert operation returns the CURRENT edited row.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900001-0000-4000-8000-000000000001',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500001-0000-4000-8000-000000000001',
            'kind', 'insert',
            'data', jsonb_build_object(
              'id', 'f1500001-0000-4000-8000-000000000001',
              'workspace_id', 'f1100001-0000-4000-8000-000000000001',
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"first "},{"type":"userMention","attrs":{"id":"f1000002-0000-4000-8000-000000000002"}}]}]}'::jsonb,
              'body_text', 'first @teammate',
              'body_schema_version', 1
            )
          )
        )
      )
    ) -> 'rows' -> 'comments' -> 0 ->> 'body_text'
  ),
  'edited text',
  'replaying an accepted operation recomputes the live row instead of caching bodies'
);

reset role;

-- 11. Exactly one edit revision with the prior text.
select is(
  (
    select jsonb_build_object(
      'count', count(*)::int,
      'priorText', min(r.body_text),
      'reason', min(r.reason::text)
    )
    from public.comment_revisions r
    where r.comment_id = 'f1500001-0000-4000-8000-000000000001'::uuid
  ),
  jsonb_build_object(
    'count', 1,
    'priorText', 'first @teammate',
    'reason', 'edit'
  ),
  'editing through sync_apply writes exactly one edit revision even after replay'
);

-- 12. Exactly one comment_edited event referencing that revision.
select is(
  (
    select count(*)
    from public.activity_events e
    join public.comment_revisions r
      on r.id = (e.payload ->> 'revision_id')::uuid
    where e.comment_id = 'f1500001-0000-4000-8000-000000000001'::uuid
      and e.kind = 'comment_edited'
      and r.comment_id = 'f1500001-0000-4000-8000-000000000001'::uuid
  ),
  1::bigint,
  'editing through sync_apply writes exactly one comment_edited activity event'
);

-- 13. Receipt table schema is strictly content-free.
select is(
  (
    select array_agg(column_name::text order by ordinal_position)
    from information_schema.columns
    where table_schema = 'private'
      and table_name = 'sync_receipts'
  ),
  array['user_id', 'operation_id', 'request_digest', 'status', 'reason', 'created_at', 'updated_at', 'refused_change'],
  'private.sync_receipts stores only content-free receipt metadata'
);

-- 14. Stored receipt holds SHA-256 digest and accepted status.
select is(
  (
    select jsonb_build_object(
      'status', r.status,
      'reason', r.reason,
      'validDigest', r.request_digest ~ '^[0-9a-f]{64}$'
    )
    from private.sync_receipts r
    where r.user_id = 'f1000001-0000-4000-8000-000000000001'::uuid
      and r.operation_id = 'f1900001-0000-4000-8000-000000000001'::uuid
  ),
  jsonb_build_object(
    'status', 'accepted',
    'reason', null,
    'validDigest', true
  ),
  'accepted operation stores a canonical SHA-256 digest and content-free status'
);

-- ---------------------------------------------------------------------------
-- 3. Soft delete via update + replay + post-delete refusal
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- 15. Insert c2 then soft-delete it.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900003-0000-4000-8000-000000000003',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500002-0000-4000-8000-000000000002',
            'kind', 'insert',
            'data', jsonb_build_object(
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"to delete"}]}]}'::jsonb,
              'body_text', 'to delete',
              'deleted_at', null
            )
          )
        )
      )
    ) ->> 'status'
  ),
  'accepted',
  'author can insert a comment with default author_user_id and null deleted_at'
);

select is(
  jsonb_build_object('status', response ->> 'status', 'reason', response ->> 'reason'),
  jsonb_build_object('status', 'refused', 'reason', 'invalid_data'),
  format('sync_apply refuses invalid deleted_at %s', deleted_at)
)
from (
  values
    ('f1900101-0000-4000-8000-000000000101', 'infinity'),
    ('f1900102-0000-4000-8000-000000000102', '-infinity'),
    ('f1900103-0000-4000-8000-000000000103', '10000-01-01T00:00:00Z'),
    ('f1900104-0000-4000-8000-000000000104', '0001-01-01T00:00:00+00:00 BC'),
    ('f1900105-0000-4000-8000-000000000105', '9999-12-31T23:59:59-05:00'),
    ('f1900106-0000-4000-8000-000000000106', '2026-12-29T12:00:00+20:00'),
    ('f1900107-0000-4000-8000-000000000107', '2026-12-29T12:00:00+99:00')
) as invalid(operation_id, deleted_at)
cross join lateral public.sync_apply(
  jsonb_build_object(
    'contract', 1,
    'workspaceId', 'f1100001-0000-4000-8000-000000000001',
    'operationId', operation_id,
    'changes', jsonb_build_array(
      jsonb_build_object(
        'table', 'comments',
        'key', 'f1500002-0000-4000-8000-000000000002',
        'kind', 'update',
        'data', jsonb_build_object('deleted_at', deleted_at)
      )
    )
  )
) as result(response);

select ok(
  exists (
    select 1
    from public.comments
    where id = 'f1500002-0000-4000-8000-000000000002'
      and deleted_at is null
      and body_text = 'to delete'
  ),
  'the comment stays live after out-of-range deleted_at updates'
);

reset role;
select is(
  (
    select jsonb_build_object('status', status, 'reason', reason)
    from private.sync_receipts
    where user_id = 'f1000001-0000-4000-8000-000000000001'::uuid
      and operation_id = 'f1900106-0000-4000-8000-000000000106'::uuid
  ),
  jsonb_build_object('status', 'refused', 'reason', 'invalid_data'),
  'sync_apply settles a refusal receipt for an invalid time zone displacement'
);
set local role authenticated;

-- 16
select is(
  (
    select jsonb_build_object(
      'status', res ->> 'status',
      'deleted', (res -> 'rows' -> 'comments' -> 0 ->> 'deleted_at') is not null,
      'bodyCleared', (res -> 'rows' -> 'comments' -> 0 -> 'body') = 'null'::jsonb,
      'textCleared', (res -> 'rows' -> 'comments' -> 0 -> 'body_text') = 'null'::jsonb
    )
    from (
      select public.sync_apply(
        jsonb_build_object(
          'contract', 1,
          'workspaceId', 'f1100001-0000-4000-8000-000000000001',
          'operationId', 'f1900004-0000-4000-8000-000000000004',
          'changes', jsonb_build_array(
            jsonb_build_object(
              'table', 'comments',
              'key', 'f1500002-0000-4000-8000-000000000002',
              'kind', 'update',
              'data', jsonb_build_object(
                'deleted_at', '2026-12-29T12:00:00Z'
              )
            )
          )
        )
      ) as res
    ) s
  ),
  jsonb_build_object(
    'status', 'accepted',
    'deleted', true,
    'bodyCleared', true,
    'textCleared', true
  ),
  'soft deleting through sync_apply clears the body via the revision trigger'
);

-- 17
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900005-0000-4000-8000-000000000005',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500002-0000-4000-8000-000000000002',
            'kind', 'update',
            'data', jsonb_build_object(
              'body', '{"type":"doc"}'::jsonb,
              'body_text', 'revive attempt'
            )
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900005-0000-4000-8000-000000000005',
    'status', 'refused',
    'reason', 'unavailable',
    'change', 0
  ),
  'editing a deleted comment is refused because RLS hides it from UPDATE'
);

-- ---------------------------------------------------------------------------
-- 4. Operation ID reuse refused & cross-owner receipt isolation
-- ---------------------------------------------------------------------------
-- 18
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900001-0000-4000-8000-000000000001',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500001-0000-4000-8000-000000000001',
          'kind', 'insert',
          'data', jsonb_build_object(
            'id', 'f1500001-0000-4000-8000-000000000001',
            'workspace_id', 'f1100001-0000-4000-8000-000000000001',
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"tampered"}]}]}'::jsonb,
            'body_text', 'tampered',
            'body_schema_version', 1
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900001-0000-4000-8000-000000000001',
    'status', 'refused',
    'reason', 'id_reused'
  ),
  'reusing an operation ID with changed body bytes is refused as id_reused'
);

-- 19
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100002-0000-4000-8000-000000000002',
        'operationId', 'f1900001-0000-4000-8000-000000000001',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500001-0000-4000-8000-000000000001',
            'kind', 'insert',
            'data', jsonb_build_object(
              'individual_id', 'f1400002-0000-4000-8000-000000000002',
              'body', '{"type":"doc"}'::jsonb,
              'body_text', 'other ws'
            )
          )
        )
      )
    ) ->> 'reason'
  ),
  'id_reused',
  'reusing an operation ID with a different workspace is refused as id_reused'
);

-- 20. Teammate cannot read or replay author's insert receipt.
select set_config('request.jwt.claims', '{"sub":"f1000002-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900001-0000-4000-8000-000000000001',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500001-0000-4000-8000-000000000001',
          'kind', 'insert',
          'data', jsonb_build_object(
            'id', 'f1500001-0000-4000-8000-000000000001',
            'workspace_id', 'f1100001-0000-4000-8000-000000000001',
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"first "},{"type":"userMention","attrs":{"id":"f1000002-0000-4000-8000-000000000002"}}]}]}'::jsonb,
            'body_text', 'first @teammate',
            'body_schema_version', 1
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900001-0000-4000-8000-000000000001',
    'status', 'refused',
    'reason', 'conflict'
  ),
  'teammate sending author operation ID gets a caller-scoped refusal, not author receipt'
);

-- 21. Teammate cannot read or replay author's edit receipt.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900002-0000-4000-8000-000000000002',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500001-0000-4000-8000-000000000001',
          'kind', 'update',
          'data', jsonb_build_object(
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"edited text"}]}]}'::jsonb,
            'body_text', 'edited text',
            'body_schema_version', 1
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900002-0000-4000-8000-000000000002',
    'status', 'refused',
    'reason', 'unavailable',
    'change', 0
  ),
  'teammate cannot replay author edit operation ID to read receipt or modify comment'
);

-- 22. Outsider cannot read author's receipt either.
select set_config('request.jwt.claims', '{"sub":"f1000003-0000-4000-8000-000000000003","role":"authenticated"}', true);

select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900001-0000-4000-8000-000000000001',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500001-0000-4000-8000-000000000001',
          'kind', 'insert',
          'data', jsonb_build_object(
            'id', 'f1500001-0000-4000-8000-000000000001',
            'workspace_id', 'f1100001-0000-4000-8000-000000000001',
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"first "},{"type":"userMention","attrs":{"id":"f1000002-0000-4000-8000-000000000002"}}]}]}'::jsonb,
            'body_text', 'first @teammate',
            'body_schema_version', 1
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900001-0000-4000-8000-000000000001',
    'status', 'refused',
    'reason', 'forbidden',
    'message', 'new row violates row-level security policy for table "comments"'
  ),
  'outsider sending author operation ID is refused with no leaked rows'
);

-- ---------------------------------------------------------------------------
-- 5. Replay after membership revocation returns empty readable rows
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- 23. Author posts in `ws_revoked` while a member.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100004-0000-4000-8000-000000000004',
        'operationId', 'f1900006-0000-4000-8000-000000000006',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500003-0000-4000-8000-000000000003',
            'kind', 'insert',
            'data', jsonb_build_object(
              'individual_id', 'f1400004-0000-4000-8000-000000000004',
              'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"secret before revoke"}]}]}'::jsonb,
              'body_text', 'secret before revoke'
            )
          )
        )
      )
    ) ->> 'status'
  ),
  'accepted',
  'author can post in a workspace before losing membership'
);

-- Remove author from `ws_revoked`.
reset role;
delete from public.workspace_memberships
where id = 'f1200006-0000-4000-8000-000000000006'::uuid;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- 24. Replaying the accepted operation after losing access leaks zero rows.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100004-0000-4000-8000-000000000004',
      'operationId', 'f1900006-0000-4000-8000-000000000006',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500003-0000-4000-8000-000000000003',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400004-0000-4000-8000-000000000004',
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"secret before revoke"}]}]}'::jsonb,
            'body_text', 'secret before revoke'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900006-0000-4000-8000-000000000006',
    'status', 'accepted',
    'rows', jsonb_build_object('comments', '[]'::jsonb)
  ),
  'replaying an accepted operation after losing workspace access returns no rows'
);

-- ---------------------------------------------------------------------------
-- 6. Failed insert, multi-change rollback, and transient failure claim rollback
-- ---------------------------------------------------------------------------
-- 25. Constraint-failing insert refuses cleanly.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900007-0000-4000-8000-000000000007',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500004-0000-4000-8000-000000000004',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"paragraph","content":[]}'::jsonb,
            'body_text', 'bad root node'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900007-0000-4000-8000-000000000007',
    'status', 'refused',
    'reason', 'constraint_violation',
    'message', 'new row for relation "comments" violates check constraint "comments__body_is_doc"'
  ),
  'an insert violating comments__body_is_doc refuses cleanly'
);

-- 26. Failed insert created neither comment nor activity event.
select is(
  (
    (select count(*) from public.comments where id = 'f1500004-0000-4000-8000-000000000004'::uuid) +
    (select count(*) from public.activity_events where comment_id = 'f1500004-0000-4000-8000-000000000004'::uuid)
  ),
  0::bigint,
  'a refused insert leaves no comment or activity event'
);

-- 27. Replaying the refused insert returns the stored refusal.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900007-0000-4000-8000-000000000007',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500004-0000-4000-8000-000000000004',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"paragraph","content":[]}'::jsonb,
            'body_text', 'bad root node'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900007-0000-4000-8000-000000000007',
    'status', 'refused',
    'reason', 'constraint_violation'
  ),
  'replaying a refused operation returns the stored refusal reason'
);

-- 28. Multi-change operation rolls back earlier changes when a later one fails.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900008-0000-4000-8000-000000000008',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500005-0000-4000-8000-000000000005',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"must roll back"}]}]}'::jsonb,
            'body_text', 'must roll back'
          )
        ),
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500099-0000-4000-8000-000000000099',
          'kind', 'update',
          'data', jsonb_build_object('body_text', 'missing target')
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900008-0000-4000-8000-000000000008',
    'status', 'refused',
    'reason', 'unavailable',
    'change', 1,
    'missing', '[{"change": 1, "reason": "unavailable"}]'::jsonb
  ),
  'a multi-change operation refuses when a later change misses its target row'
);

-- 29
select is(
  (
    (select count(*) from public.comments where id = 'f1500005-0000-4000-8000-000000000005'::uuid) +
    (select count(*) from public.activity_events where comment_id = 'f1500005-0000-4000-8000-000000000005'::uuid)
  ),
  0::bigint,
  'refusal rolls back every earlier write and trigger event in the same operation'
);

-- 30-32. Transient failure (lock_not_available 55P03) rolls back the receipt
-- claim so retrying the same operation ID succeeds once the fault clears.
reset role;

create or replace function pg_temp.fail_transient_comment () returns trigger language plpgsql as $$
begin
  if new.body_text = '__provoke_transient_lock__' then
    raise exception 'lock timeout' using errcode = '55P03';
  end if;
  return new;
end;
$$;

create trigger tr__comments__test_transient
before insert on public.comments for each row
execute function pg_temp.fail_transient_comment ();

-- 30
select throws_ok(
  $t$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  select public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900009-0000-4000-8000-000000000009',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500006-0000-4000-8000-000000000006',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"retry me"}]}]}'::jsonb,
            'body_text', '__provoke_transient_lock__'
          )
        )
      )
    )
  );
  $t$,
  '55P03',
  null,
  'transient lock_not_available propagates instead of turning into a refusal'
);

reset role;
drop trigger tr__comments__test_transient on public.comments;
drop function pg_temp.fail_transient_comment ();

-- 31
select is(
  (
    select count(*)
    from private.sync_receipts
    where operation_id = 'f1900009-0000-4000-8000-000000000009'::uuid
  ),
  0::bigint,
  'transient failure rolls back the receipt claim completely'
);

-- 32
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900009-0000-4000-8000-000000000009',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500006-0000-4000-8000-000000000006',
            'kind', 'insert',
            'data', jsonb_build_object(
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"retry me"}]}]}'::jsonb,
              'body_text', '__provoke_transient_lock__'
            )
          )
        )
      )
    ) ->> 'status'
  ),
  'accepted',
  'retrying the same operation ID after a transient rollback succeeds'
);

-- ---------------------------------------------------------------------------
-- 7. Same-workspace enforcement & existing RLS policies preserved
-- ---------------------------------------------------------------------------
-- 33. Author in ws_a cannot attach a comment to a case in ws_b.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900010-0000-4000-8000-000000000010',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500010-0000-4000-8000-000000000010',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400002-0000-4000-8000-000000000002',
            'body', '{"type":"doc"}'::jsonb,
            'body_text', 'cross workspace case'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900010-0000-4000-8000-000000000010',
    'status', 'refused',
    'reason', 'constraint_violation',
    'message', 'The case belongs to a different workspace'
  ),
  'attaching a comment to a case in another workspace is refused'
);

-- 34. Teammate (member of both ws_a and ws_b) still cannot attach a ws_a
-- comment to a case in ws_b: same-workspace enforcement on individuals holds
-- even when the caller can read both workspaces.
select set_config('request.jwt.claims', '{"sub":"f1000002-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900011-0000-4000-8000-000000000011',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500011-0000-4000-8000-000000000011',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400002-0000-4000-8000-000000000002',
            'body', '{"type":"doc"}'::jsonb,
            'body_text', 'member of both workspaces mismatch'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900011-0000-4000-8000-000000000011',
    'status', 'refused',
    'reason', 'constraint_violation',
    'message', 'The case belongs to a different workspace'
  ),
  'same-workspace enforcement refuses cross-workspace case even for a dual member'
);

-- 35. Author cannot post into denied workspace.
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100003-0000-4000-8000-000000000003',
      'operationId', 'f1900012-0000-4000-8000-000000000012',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500012-0000-4000-8000-000000000012',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400003-0000-4000-8000-000000000003',
            'body', '{"type":"doc"}'::jsonb,
            'body_text', 'denied workspace'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900012-0000-4000-8000-000000000012',
    'status', 'refused',
    'reason', 'forbidden',
    'message', 'new row violates row-level security policy for table "comments"'
  ),
  'posting into a denied workspace is refused'
);

-- 36. Author cannot spoof author_user_id on insert.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900013-0000-4000-8000-000000000013',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500013-0000-4000-8000-000000000013',
          'kind', 'insert',
          'data', jsonb_build_object(
            'individual_id', 'f1400001-0000-4000-8000-000000000001',
            'author_user_id', 'f1000002-0000-4000-8000-000000000002',
            'body', '{"type":"doc"}'::jsonb,
            'body_text', 'spoof author'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900013-0000-4000-8000-000000000013',
    'status', 'refused',
    'reason', 'forbidden',
    'message', 'new row violates row-level security policy for table "comments"'
  ),
  'spoofing author_user_id is refused by comments INSERT RLS'
);

-- 37. Teammate (Global Viewer in ws_a) can post their own comment in ws_a.
select set_config('request.jwt.claims', '{"sub":"f1000002-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900014-0000-4000-8000-000000000014',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500014-0000-4000-8000-000000000014',
            'kind', 'insert',
            'data', jsonb_build_object(
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"teammate comment"}]}]}'::jsonb,
              'body_text', 'teammate comment'
            )
          )
        )
      )
    ) ->> 'status'
  ),
  'accepted',
  'a viewer member can post their own comment in their workspace'
);

-- 38. Teammate cannot edit author's comment.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900015-0000-4000-8000-000000000015',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1500001-0000-4000-8000-000000000001',
          'kind', 'update',
          'data', jsonb_build_object(
            'body', '{"type":"doc"}'::jsonb,
            'body_text', 'hijacked'
          )
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900015-0000-4000-8000-000000000015',
    'status', 'refused',
    'reason', 'unavailable',
    'change', 0
  ),
  'a teammate cannot edit another member comment'
);

-- 39. Author cannot update a missing comment row.
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 1,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900016-0000-4000-8000-000000000016',
      'changes', jsonb_build_array(
        jsonb_build_object(
          'table', 'comments',
          'key', 'f1509999-0000-4000-8000-000000009999',
          'kind', 'update',
          'data', jsonb_build_object('body_text', 'missing row')
        )
      )
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900016-0000-4000-8000-000000000016',
    'status', 'refused',
    'reason', 'unavailable',
    'change', 0,
    'missing', '[{"change": 0, "reason": "unavailable"}]'::jsonb
  ),
  'updating a missing comment row is refused as unavailable'
);

-- ---------------------------------------------------------------------------
-- 8. Reject unknown fields, arbitrary identifiers, disallowed tables/kinds
-- ---------------------------------------------------------------------------
-- 40. Unsupported contract version refuses without storing a receipt.
select is(
  public.sync_apply(
    jsonb_build_object(
      'contract', 2,
      'workspaceId', 'f1100001-0000-4000-8000-000000000001',
      'operationId', 'f1900017-0000-4000-8000-000000000017',
      'changes', '[]'::jsonb
    )
  ),
  jsonb_build_object(
    'operationId', 'f1900017-0000-4000-8000-000000000017',
    'status', 'update_required'
  ),
  'unsupported contract version is refused cleanly'
);

-- 41. Unknown top-level field rejected.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900018-0000-4000-8000-000000000018',
        'changes', '[]'::jsonb,
        'unexpected', true
      )
    ) ->> 'reason'
  ),
  'unknown_field',
  'unknown top-level envelope field is refused'
);

-- 42. Unknown change-level field rejected.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900019-0000-4000-8000-000000000019',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500019-0000-4000-8000-000000000019',
            'kind', 'insert',
            'data', '{}'::jsonb,
            'extra', 1
          )
        )
      )
    ) ->> 'reason'
  ),
  'unknown_field',
  'unknown change field is refused'
);

-- 43. The insert trigger stamps the creation time.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900020-0000-4000-8000-000000000020',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500020-0000-4000-8000-000000000020',
            'kind', 'insert',
            'data', jsonb_build_object(
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc"}'::jsonb,
              'body_text', 'backdated',
              'created_at', '2000-01-01T00:00:00Z'
            )
          )
        )
      )
    ) #>> '{rows,comments,0,created_at}'
  )::timestamptz,
  now(),
  'ordinary insert triggers normalize server-managed fields'
);

-- 44. Disallowed column in update data rejected.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900021-0000-4000-8000-000000000021',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500001-0000-4000-8000-000000000001',
            'kind', 'update',
            'data', jsonb_build_object(
              'workspace_id', 'f1100002-0000-4000-8000-000000000002',
              'body_text', 'move attempt'
            )
          )
        )
      )
    ) ->> 'reason'
  ),
  'unknown_field',
  'non-updatable column in update data is refused'
);

-- 45. Arbitrary / SQL-injection table identifier rejected.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900022-0000-4000-8000-000000000022',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments; drop table public.comments --',
            'key', 'f1500022-0000-4000-8000-000000000022',
            'kind', 'insert',
            'data', '{}'::jsonb
          )
        )
      )
    ) ->> 'reason'
  ),
  'unsupported_table',
  'arbitrary table identifier is refused'
);

-- 46. The ordinary caller grant now governs individual writes.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900023-0000-4000-8000-000000000023',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'individuals',
            'key', 'f1400001-0000-4000-8000-000000000001',
            'kind', 'update',
            'data', jsonb_build_object('name', 'renamed')
          )
        )
      )
    ) #>> '{rows,individuals,0,name}'
  ),
  'renamed',
  'individual writes use ordinary caller privileges'
);

-- 47. Read-only catalog table `activity_events` is not writable.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900024-0000-4000-8000-000000000024',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'activity_events',
            'key', 'f1500024-0000-4000-8000-000000000024',
            'kind', 'insert',
            'data', '{}'::jsonb
          )
        )
      )
    ) ->> 'reason'
  ),
  'table_not_writable',
  'read-only activity_events table cannot be written through sync_apply'
);

-- 48. Hard delete kind is refused.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900025-0000-4000-8000-000000000025',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500001-0000-4000-8000-000000000001',
            'kind', 'delete',
            'data', '{}'::jsonb
          )
        )
      )
    ) ->> 'reason'
  ),
  'forbidden',
  'hard delete without an ordinary DELETE grant is refused'
);

-- 49. Mismatched data.workspace_id vs envelope workspaceId is refused.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900026-0000-4000-8000-000000000026',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500026-0000-4000-8000-000000000026',
            'kind', 'insert',
            'data', jsonb_build_object(
              'workspace_id', 'f1100002-0000-4000-8000-000000000002',
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc"}'::jsonb,
              'body_text', 'mismatch'
            )
          )
        )
      )
    ) ->> 'reason'
  ),
  'workspace_mismatch',
  'insert data.workspace_id mismatching envelope workspaceId is refused'
);

-- 50. Mismatched data.id vs change.key is refused.
select is(
  (
    public.sync_apply(
      jsonb_build_object(
        'contract', 1,
        'workspaceId', 'f1100001-0000-4000-8000-000000000001',
        'operationId', 'f1900027-0000-4000-8000-000000000027',
        'changes', jsonb_build_array(
          jsonb_build_object(
            'table', 'comments',
            'key', 'f1500027-0000-4000-8000-000000000027',
            'kind', 'insert',
            'data', jsonb_build_object(
              'id', 'f1500028-0000-4000-8000-000000000028',
              'individual_id', 'f1400001-0000-4000-8000-000000000001',
              'body', '{"type":"doc"}'::jsonb,
              'body_text', 'key mismatch'
            )
          )
        )
      )
    ) ->> 'reason'
  ),
  'key_mismatch',
  'insert data.id mismatching change.key is refused'
);

-- 51. Non-UUID operationId is rejected.
select throws_ok(
  $t$
  select public.sync_apply(
    '{"contract":1,"workspaceId":"f1100001-0000-4000-8000-000000000001","operationId":"not-a-uuid","changes":[]}'::jsonb
  );
  $t$,
  '22023',
  null,
  'non-UUID operationId raises invalid_parameter_value'
);

-- 52 & 53. Unauthenticated (null auth.uid()) rejected for both apply and pull.
select throws_ok(
  $t$
  select set_config('request.jwt.claims', '{}', true);
  select public.sync_apply(
    '{"contract":1,"workspaceId":"f1100001-0000-4000-8000-000000000001","operationId":"f1900028-0000-4000-8000-000000000028","changes":[]}'::jsonb
  );
  $t$,
  '42501',
  null,
  'sync_apply rejects a caller with no auth.uid()'
);

select throws_ok(
  $t$
  select set_config('request.jwt.claims', '{}', true);
  select pg_temp.comment_pull(
    '{"contract":1,"workspaceId":"f1100001-0000-4000-8000-000000000001"}'::jsonb
  );
  $t$,
  '42501',
  null,
  'sync_pull rejects a caller with no auth.uid()'
);

-- ---------------------------------------------------------------------------
-- 9. Pull parity with ordinary SELECT across memberships & denied workspace
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- 54. Pull returns complete: true and ONLY the minimal 3-table catalog.
select is(
  (
    select jsonb_build_object(
      'complete', pull -> 'complete',
      'tables', (select jsonb_agg(k order by k) from jsonb_object_keys(pull -> 'rows') as k)
    )
    from (
      select pg_temp.comment_pull(
        jsonb_build_object('contract', 1, 'workspaceId', 'f1100001-0000-4000-8000-000000000001')
      ) as pull
    ) s
  ),
  jsonb_build_object(
    'complete', true,
    'tables', jsonb_build_array('activity_events', 'comments', 'individuals')
  ),
  'sync_pull returns only the three requested comment tables'
);

-- 55. Author pulling ws_a matches ordinary SELECT under the same role.
select is(
  pg_temp.comment_pull(
    jsonb_build_object('contract', 1, 'workspaceId', 'f1100001-0000-4000-8000-000000000001')
  ),
  jsonb_build_object(
    'rows',
    jsonb_build_object(
      'individuals', coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.individuals i where i.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid), '[]'::jsonb),
      'comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at, c.id) from public.comments c where c.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid), '[]'::jsonb),
      'activity_events', coalesce((select jsonb_agg(to_jsonb(e) order by e.occurred_at desc, e.recorded_at desc, e.id desc) from public.activity_events e where e.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid), '[]'::jsonb)
    ),
    'complete', true
  ),
  'author sync_pull on ws_a matches ordinary SELECT reads'
);

-- 56. Author pulling ws_b (not a member) and ws_denied returns empty sets.
select is(
  jsonb_build_object(
    'ws_b', pg_temp.comment_pull(jsonb_build_object('contract', 1, 'workspaceId', 'f1100002-0000-4000-8000-000000000002')),
    'ws_denied', pg_temp.comment_pull(jsonb_build_object('contract', 1, 'workspaceId', 'f1100003-0000-4000-8000-000000000003'))
  ),
  jsonb_build_object(
    'ws_b', jsonb_build_object('rows', jsonb_build_object('individuals', '[]'::jsonb, 'comments', '[]'::jsonb, 'activity_events', '[]'::jsonb), 'complete', true),
    'ws_denied', jsonb_build_object('rows', jsonb_build_object('individuals', '[]'::jsonb, 'comments', '[]'::jsonb, 'activity_events', '[]'::jsonb), 'complete', true)
  ),
  'author sync_pull on unshared ws_b and ws_denied matches empty ordinary SELECT reads'
);

-- 57. Teammate (Viewer in ws_a, Admin in ws_b) pulling ws_a matches SELECT.
select set_config('request.jwt.claims', '{"sub":"f1000002-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is(
  pg_temp.comment_pull(
    jsonb_build_object('contract', 1, 'workspaceId', 'f1100001-0000-4000-8000-000000000001')
  ),
  jsonb_build_object(
    'rows',
    jsonb_build_object(
      'individuals', coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.individuals i where i.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid), '[]'::jsonb),
      'comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at, c.id) from public.comments c where c.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid), '[]'::jsonb),
      'activity_events', coalesce((select jsonb_agg(to_jsonb(e) order by e.occurred_at desc, e.recorded_at desc, e.id desc) from public.activity_events e where e.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid), '[]'::jsonb)
    ),
    'complete', true
  ),
  'teammate sync_pull on ws_a matches ordinary SELECT reads'
);

-- 58. Teammate pulling ws_b matches SELECT and gets empty rows for ws_denied.
select is(
  jsonb_build_object(
    'ws_b', pg_temp.comment_pull(jsonb_build_object('contract', 1, 'workspaceId', 'f1100002-0000-4000-8000-000000000002')),
    'ws_denied', pg_temp.comment_pull(jsonb_build_object('contract', 1, 'workspaceId', 'f1100003-0000-4000-8000-000000000003'))
  ),
  jsonb_build_object(
    'ws_b', jsonb_build_object(
      'rows',
      jsonb_build_object(
        'individuals', coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.individuals i where i.workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid), '[]'::jsonb),
        'comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at, c.id) from public.comments c where c.workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid), '[]'::jsonb),
        'activity_events', coalesce((select jsonb_agg(to_jsonb(e) order by e.occurred_at desc, e.recorded_at desc, e.id desc) from public.activity_events e where e.workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid), '[]'::jsonb)
      ),
      'complete', true
    ),
    'ws_denied', jsonb_build_object('rows', jsonb_build_object('individuals', '[]'::jsonb, 'comments', '[]'::jsonb, 'activity_events', '[]'::jsonb), 'complete', true)
  ),
  'teammate sync_pull sees ws_b and gets empty rows for ws_denied'
);

-- 59. Outsider pulling ws_denied matches SELECT and gets empty rows for ws_a.
select set_config('request.jwt.claims', '{"sub":"f1000003-0000-4000-8000-000000000003","role":"authenticated"}', true);

select is(
  jsonb_build_object(
    'ws_denied', pg_temp.comment_pull(jsonb_build_object('contract', 1, 'workspaceId', 'f1100003-0000-4000-8000-000000000003')),
    'ws_a', pg_temp.comment_pull(jsonb_build_object('contract', 1, 'workspaceId', 'f1100001-0000-4000-8000-000000000001'))
  ),
  jsonb_build_object(
    'ws_denied', jsonb_build_object(
      'rows',
      jsonb_build_object(
        'individuals', coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.individuals i where i.workspace_id = 'f1100003-0000-4000-8000-000000000003'::uuid), '[]'::jsonb),
        'comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at, c.id) from public.comments c where c.workspace_id = 'f1100003-0000-4000-8000-000000000003'::uuid), '[]'::jsonb),
        'activity_events', coalesce((select jsonb_agg(to_jsonb(e) order by e.occurred_at desc, e.recorded_at desc, e.id desc) from public.activity_events e where e.workspace_id = 'f1100003-0000-4000-8000-000000000003'::uuid), '[]'::jsonb)
      ),
      'complete', true
    ),
    'ws_a', jsonb_build_object('rows', jsonb_build_object('individuals', '[]'::jsonb, 'comments', '[]'::jsonb, 'activity_events', '[]'::jsonb), 'complete', true)
  ),
  'outsider sync_pull sees only ws_denied and gets empty rows for ws_a'
);

-- 60 & 61. sync_pull rejects unknown fields and unsupported contract versions.
select throws_ok(
  $t$
  select pg_temp.comment_pull(
    '{"contract":1,"workspaceId":"f1100003-0000-4000-8000-000000000003","extra":true}'::jsonb
  );
  $t$,
  '22023',
  null,
  'sync_pull rejects unknown fields'
);

select is(
  public.sync_pull('{"contract":2}'::jsonb)->>'status',
  'update_required',
  'sync_pull rejects unsupported contract version'
);

-- ---------------------------------------------------------------------------
-- 10. Direct receipt access & fabrication denied + exact privilege contracts
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- 62. Direct SELECT on private.sync_receipts denied to authenticated.
select throws_ok(
  'select * from private.sync_receipts',
  '42501',
  null,
  'authenticated cannot directly SELECT private.sync_receipts'
);

-- 63. Direct INSERT fabrication on private.sync_receipts denied.
select throws_ok(
  $t$
  insert into private.sync_receipts (user_id, operation_id, request_digest, status)
  values (
    'f1000001-0000-4000-8000-000000000001'::uuid,
    'f1900099-0000-4000-8000-000000000099'::uuid,
    repeat('a', 64),
    'accepted'
  );
  $t$,
  '42501',
  null,
  'authenticated cannot directly fabricate a receipt row in private.sync_receipts'
);

-- 64-66. Direct calls to receipt helpers (including pg_temp spoof) denied.
-- 64
select throws_ok(
  $t$
  select private.sync_receipts__claim(
    'f1900098-0000-4000-8000-000000000098'::uuid,
    repeat('b', 64)
  );
  $t$,
  '42501',
  'Direct receipt helper access is not permitted',
  'authenticated cannot call private.sync_receipts__claim directly'
);

-- 65
select throws_ok(
  $t$
  select private.sync_receipts__settle(
    'f1900098-0000-4000-8000-000000000098'::uuid,
    repeat('b', 64),
    'accepted',
    null
  );
  $t$,
  '42501',
  'Direct receipt helper access is not permitted',
  'authenticated cannot call private.sync_receipts__settle directly'
);

reset role;

create function pg_temp.sync_apply (p_request jsonb) returns jsonb language plpgsql security invoker as $f$
declare
  v_res jsonb;
begin
  v_res := private.sync_receipts__claim(
    'f1900097-0000-4000-8000-000000000097'::uuid,
    repeat('c', 64)
  );
  return v_res;
end;
$f$;

grant execute on function pg_temp.sync_apply (jsonb) to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- 66
select throws_ok(
  $t$
  select pg_temp.sync_apply('{}'::jsonb);
  $t$,
  '42501',
  'Direct receipt helper access is not permitted',
  'a pg_temp.sync_apply spoof cannot invoke private.sync_receipts__claim'
);

reset role;
drop function pg_temp.sync_apply (jsonb);

-- 67. Unsupported contract did not write a receipt row.
select is(
  (
    select count(*)
    from private.sync_receipts
    where operation_id = 'f1900017-0000-4000-8000-000000000017'::uuid
  ),
  0::bigint,
  'unsupported contract refusal stores no receipt'
);

-- 68. Exact table ACL on private.sync_receipts is empty and RLS is enabled.
select is(
  jsonb_build_object(
    'rlsEnabled', (
      select c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'private' and c.relname = 'sync_receipts'
    ),
    'grants', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'grantee', case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end,
            'privilege', a.privilege_type::text
          )
          order by 1, 2
        )
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        cross join lateral aclexplode(c.relacl) a
        where n.nspname = 'private'
          and c.relname = 'sync_receipts'
          and (
            a.grantee = 0 or
            a.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
          )
      ),
      '[]'::jsonb
    )
  ),
  jsonb_build_object('rlsEnabled', true, 'grants', '[]'::jsonb),
  'private.sync_receipts has RLS enabled and zero Data API table grants'
);

-- 69. Exact function grants, invoker/stable metadata, and private schema ACL.
with sync_functions as (
  select
    format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) as fn,
    p.prosecdef as is_security_definer,
    p.provolatile::text as volatility,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'grantee', case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end,
            'privilege', a.privilege_type::text,
            'grantable', a.is_grantable
          )
          order by 1, 2
        )
        from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where a.grantee = 0
          or a.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
      ),
      '[]'::jsonb
    ) as grants
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname = 'public' and p.proname in ('sync_pull','sync_apply')) or
    (n.nspname = 'private' and p.proname in (
      'sync_apply',
      'sync_pull',
      'sync_receipts__claim',
      'sync_receipts__settle'
    ))
), private_schema_grants as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'grantee', case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end,
        'privilege', a.privilege_type::text,
        'grantable', a.is_grantable
      )
      order by 1, 2
    ),
    '[]'::jsonb
  ) as grants
  from pg_namespace n
  cross join lateral aclexplode(n.nspacl) a
  where n.nspname = 'private'
    and (
      a.grantee = 0 or
      a.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
    )
)
select is(
  jsonb_build_object(
    'functions', (select jsonb_agg(to_jsonb(sf) order by sf.fn) from sync_functions sf),
    'privateSchema', (select grants from private_schema_grants)
  ),
  jsonb_build_object(
    'functions', jsonb_build_array(
      jsonb_build_object(
        'fn', 'private.sync_receipts__claim(p_operation_id uuid, p_request_digest text)',
        'is_security_definer', true,
        'volatility', 'v',
        'grants', jsonb_build_array(
          jsonb_build_object('grantee', 'authenticated', 'privilege', 'EXECUTE', 'grantable', false)
        )
      ),
      jsonb_build_object(
        'fn', 'private.sync_receipts__settle(p_operation_id uuid, p_request_digest text, p_status text, p_reason text, p_refused_change integer)',
        'is_security_definer', true,
        'volatility', 'v',
        'grants', jsonb_build_array(
          jsonb_build_object('grantee', 'authenticated', 'privilege', 'EXECUTE', 'grantable', false)
        )
      ),
      jsonb_build_object(
        'fn', 'public.sync_apply(p_request jsonb)',
        'is_security_definer', false,
        'volatility', 'v',
        'grants', jsonb_build_array(
          jsonb_build_object('grantee', 'authenticated', 'privilege', 'EXECUTE', 'grantable', false)
        )
      ),
      jsonb_build_object(
        'fn', 'public.sync_pull(p_request jsonb)',
        'is_security_definer', false,
        'volatility', 's',
        'grants', jsonb_build_array(
          jsonb_build_object('grantee', 'authenticated', 'privilege', 'EXECUTE', 'grantable', false)
        )
      )
    ),
    'privateSchema', jsonb_build_array(
      jsonb_build_object('grantee', 'authenticated', 'privilege', 'USAGE', 'grantable', false)
    )
  ),
  'sync functions and private schema match exact invoker, volatility, and grant contracts'
);

select * from finish();

rollback;
