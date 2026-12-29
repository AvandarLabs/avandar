\set ON_ERROR_STOP on

/**
 * Recovery, transport-loss, cancellation lifecycle, independent
 * reconciliation, and single known-ID read-retry tests for batch geocoding
 * submissions.
 *
 * Verifies:
 * - commit-then-transport-loss on reserve (re-inspect finds reserved,
 *   idempotent reserve returns same submissionId), on authorize (re-inspect
 *   finds dispatching, never re-dispatches), and on acceptance (re-settle and
 *   reconcile return same receipt with zero double charge),
 * - cancellation before authorization (releases reserved, unblocks fresh
 *   start), after authorization (retains dispatching, blocks fresh start with
 *   reconciliation required), and after acceptance (preserves accepted receipt
 *   and usage, allows fresh start),
 * - independent `geocoding_submissions__reconcile` delivery after payload,
 *   claim, job, dataset, and even workspace deletion (without recreating a
 *   vanished workspace and while keeping today's global daily total intact),
 * - `geocoding_submissions__claim_read_retry` succeeds exactly once before
 *   `deadline_at` without extending `deadline_at`, and returns `exhausted` on
 *   second call, after expiry, or on non-accepted rows.
 */
begin;

set search_path to extensions, public;

/** Builds canonical expected binding snapshot for a dataset. */
create function pg_temp.binding_snapshot (p_dataset_id uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'id', b.id,
    'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'datasetId', b.dataset_id,
    'workspaceId', b.workspace_id,
    'addressColumnIds', to_jsonb(b.address_column_ids),
    'countryCode', b.country_code,
    'language', b.language
  )
  from public.datasets__geocoding_bindings b
  where b.dataset_id = p_dataset_id;
$$;

/** Invokes SQL as service_role and returns jsonb. */
create function pg_temp.svc_jsonb (p_sql text) returns jsonb language plpgsql as $$
declare
  v_res jsonb;
begin
  execute 'set local role service_role';
  execute p_sql into v_res;
  execute 'reset role';
  return v_res;
end;
$$;

/**
 * Calls the start RPC as an authenticated user and returns 'ok:<uuid>' or
 * SQLSTATE:hint.
 */
create function pg_temp.start_as (
  p_user_id uuid,
  p_dataset_id uuid,
  p_chains jsonb
) returns text language plpgsql as $$
declare
  v_job_id uuid;
  v_state text;
  v_hint text;
  v_snap jsonb;
begin
  v_snap := pg_temp.binding_snapshot (p_dataset_id);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    v_job_id := public.rpc_background_jobs__start_geocode_dataset (p_dataset_id, p_chains, v_snap);
  exception
    when others then
      get stacked diagnostics
        v_state = returned_sqlstate,
        v_hint = pg_exception_hint;
      execute 'reset role';
      return v_state || ':' || coalesce(v_hint, '');
  end;
  execute 'reset role';
  return 'ok:' || v_job_id::text;
end;
$$;

/** Cancels a job as authenticated user. */
create function pg_temp.cancel_as (p_user_id uuid, p_job_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.rpc_background_jobs__cancel (p_job_id);
  execute 'reset role';
end;
$$;

/** Claims a specific queued job cleanly for recovery testing. */
create function pg_temp.promote_to_running (p_job_id uuid, p_claim_id uuid) returns void language plpgsql as $$
begin
  update public.background_jobs
  set
    status = 'running'::public.background_jobs__status,
    attempt_count = attempt_count + 1,
    started_at = clock_timestamp(),
    heartbeat_at = clock_timestamp()
  where id = p_job_id;

  insert into public.background_jobs__claims (job_id, claim_id)
  values (p_job_id, p_claim_id)
  on conflict (job_id) do update set claim_id = excluded.claim_id;
end;
$$;

-- Seed users, workspaces, memberships, profiles, datasets, columns, bindings.
insert into auth.users (id, email, aud, role)
values
  ('f3000001-0000-4000-8000-000000000001'::uuid, 'rec_owner@test.dev', 'authenticated', 'authenticated'),
  ('f3000002-0000-4000-8000-000000000002'::uuid, 'rec_vanish@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('f3100001-0000-4000-8000-000000000001'::uuid, 'f3000001-0000-4000-8000-000000000001'::uuid, 'rec main ws', 'rec-main-ws'),
  ('f3100002-0000-4000-8000-000000000002'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid, 'rec vanish ws', 'rec-vanish-ws'),
  ('f3100003-0000-4000-8000-000000000003'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid, 'rec observer ws', 'rec-observer-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('f3200001-0000-4000-8000-000000000001'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'f3000001-0000-4000-8000-000000000001'::uuid),
  ('f3200002-0000-4000-8000-000000000002'::uuid, 'f3100002-0000-4000-8000-000000000002'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid),
  ('f3200003-0000-4000-8000-000000000003'::uuid, 'f3100003-0000-4000-8000-000000000003'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('f3300001-0000-4000-8000-000000000001'::uuid, 'f3000001-0000-4000-8000-000000000001'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'f3200001-0000-4000-8000-000000000001'::uuid, 'Rec Owner', 'Rec Owner'),
  ('f3300002-0000-4000-8000-000000000002'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid, 'f3100002-0000-4000-8000-000000000002'::uuid, 'f3200002-0000-4000-8000-000000000002'::uuid, 'Rec Vanish', 'Rec Vanish'),
  ('f3300003-0000-4000-8000-000000000003'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid, 'f3100003-0000-4000-8000-000000000003'::uuid, 'f3200003-0000-4000-8000-000000000003'::uuid, 'Rec Obs', 'Rec Obs')
on conflict (id) do nothing;

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id in (
    'f3100001-0000-4000-8000-000000000001'::uuid,
    'f3100002-0000-4000-8000-000000000002'::uuid,
    'f3100003-0000-4000-8000-000000000003'::uuid
  ) and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = 'Global Admin';

-- Datasets:
-- ds1: transport-loss & claim_read_retry tests
-- ds2: cancellation before/after authorize & after accept
-- ds3: job deletion & dataset deletion followed by independent reconcile
-- ds4 (ws2): workspace deletion followed by independent reconcile
-- ds5 (ws3): observer verifying vanished workspace daily count after reconcile
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('f3400001-0000-4000-8000-000000000001'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'f3000001-0000-4000-8000-000000000001'::uuid, 'f3300001-0000-4000-8000-000000000001'::uuid, 'Rec DS1', 'csv_file', false),
  ('f3400002-0000-4000-8000-000000000002'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'f3000001-0000-4000-8000-000000000001'::uuid, 'f3300001-0000-4000-8000-000000000001'::uuid, 'Rec DS2', 'csv_file', false),
  ('f3400003-0000-4000-8000-000000000003'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'f3000001-0000-4000-8000-000000000001'::uuid, 'f3300001-0000-4000-8000-000000000001'::uuid, 'Rec DS3', 'csv_file', false),
  ('f3400004-0000-4000-8000-000000000004'::uuid, 'f3100002-0000-4000-8000-000000000002'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid, 'f3300002-0000-4000-8000-000000000002'::uuid, 'Rec DS4', 'csv_file', false),
  ('f3400005-0000-4000-8000-000000000005'::uuid, 'f3100003-0000-4000-8000-000000000003'::uuid, 'f3000002-0000-4000-8000-000000000002'::uuid, 'f3300003-0000-4000-8000-000000000003'::uuid, 'Rec DS5', 'csv_file', false)
on conflict (id) do nothing;

insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('f3500001-0000-4000-8000-000000000001'::uuid, 'f3400001-0000-4000-8000-000000000001'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f3500002-0000-4000-8000-000000000002'::uuid, 'f3400002-0000-4000-8000-000000000002'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f3500003-0000-4000-8000-000000000003'::uuid, 'f3400003-0000-4000-8000-000000000003'::uuid, 'f3100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f3500004-0000-4000-8000-000000000004'::uuid, 'f3400004-0000-4000-8000-000000000004'::uuid, 'f3100002-0000-4000-8000-000000000002'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f3500005-0000-4000-8000-000000000005'::uuid, 'f3400005-0000-4000-8000-000000000005'::uuid, 'f3100003-0000-4000-8000-000000000003'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0)
on conflict (id) do nothing;

do $bind$
begin
  perform set_config('request.jwt.claims', '{"sub":"f3000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  perform public.rpc_datasets__save_geocoding_binding ('f3400001-0000-4000-8000-000000000001'::uuid, array['f3500001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es');
  perform public.rpc_datasets__save_geocoding_binding ('f3400002-0000-4000-8000-000000000002'::uuid, array['f3500002-0000-4000-8000-000000000002']::uuid[], 'pe', 'es');
  perform public.rpc_datasets__save_geocoding_binding ('f3400003-0000-4000-8000-000000000003'::uuid, array['f3500003-0000-4000-8000-000000000003']::uuid[], 'pe', 'es');
  execute 'reset role';

  perform set_config('request.jwt.claims', '{"sub":"f3000002-0000-4000-8000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';
  perform public.rpc_datasets__save_geocoding_binding ('f3400004-0000-4000-8000-000000000004'::uuid, array['f3500004-0000-4000-8000-000000000004']::uuid[], 'pe', 'es');
  perform public.rpc_datasets__save_geocoding_binding ('f3400005-0000-4000-8000-000000000005'::uuid, array['f3500005-0000-4000-8000-000000000005']::uuid[], 'pe', 'es');
  execute 'reset role';
end;
$bind$;

create temporary table rec_state (
  k text primary key,
  t text,
  j jsonb
) on commit drop;

select plan (51);

-- ============================================================================
-- 1. Commit-then-transport-loss on reserve, authorize, and accept (1 - 15)
-- ============================================================================

-- Start and promote job 1 on ds1 with 3 chains.
insert into rec_state (k, t)
values (
  'job1',
  substring(
    pg_temp.start_as (
      'f3000001-0000-4000-8000-000000000001'::uuid,
      'f3400001-0000-4000-8000-000000000001'::uuid,
      '[
        {"addressKey":"r0","addressText":"R0","levels":[{"level":0,"text":"R0 Addr"}]},
        {"addressKey":"r1","addressText":"R1","levels":[{"level":0,"text":"R1 Addr"}]},
        {"addressKey":"r2","addressText":"R2","levels":[{"level":0,"text":"R2 Addr"}]}
      ]'::jsonb
    )
    from 4
  )
);

select pg_temp.promote_to_running (
  (select t::uuid from rec_state where k = 'job1'),
  'f3800001-0000-4000-8000-000000000001'::uuid
);

-- Simulate transport loss on reserve: execute reserve and discard its return;
-- recover strictly by calling inspect!
do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__reserve (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0, 1], 2400)$sql$,
      (select t from rec_state where k = 'job1')
    )
  );
end;
$$;

insert into rec_state (k, j)
values (
  'inspect_after_reserve',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__inspect (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid)$$,
      (select t from rec_state where k = 'job1')
    )
  )
);

-- 1.
select is (
  (select j -> 'submissions' -> 0 ->> 'status' from rec_state where k = 'inspect_after_reserve'),
  'reserved',
  're-inspect after lost reserve reply finds the committed reserved submission'
);

-- 2.
select is (
  (select j -> 'submissions' -> 0 -> 'textRefs' from rec_state where k = 'inspect_after_reserve'),
  '[0, 1]'::jsonb,
  're-inspect returns exact textRefs of the committed reservation'
);

-- 3.
select is (
  (select j -> 'submissions' -> 0 ->> 'deadlineAt' from rec_state where k = 'inspect_after_reserve'),
  null,
  'undispatched reservation has null deadlineAt in inspect'
);

-- 4. Re-calling reserve with a superset [0, 1, 2] returns the SAME submissionId
-- without creating a second reservation row!
insert into rec_state (k, j)
values (
  'reserve_retry',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0, 1, 2], 2400)$$,
      (select t from rec_state where k = 'job1')
    )
  )
);

select is (
  (select j ->> 'submissionId' from rec_state where k = 'reserve_retry'),
  (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve'),
  're-calling reserve after lost reply returns the existing submissionId'
);

-- 5.
select is (
  (select count(*)::integer from public.geocoding_submissions where job_id = (select t::uuid from rec_state where k = 'job1')),
  1,
  're-calling reserve creates zero duplicate submission rows'
);

-- 6. Claim read retry before acceptance returns exhausted.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__claim_read_retry (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid)$$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  ),
  '{"kind": "exhausted"}'::jsonb,
  'claim_read_retry returns exhausted for an undispatched reserved submission'
);

-- Simulate transport loss on authorize: execute authorize and discard the
-- reply, recovering strictly via inspect.
do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$sql$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  );
end;
$$;

insert into rec_state (k, j)
values (
  'inspect_after_auth',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__inspect (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid)$$,
      (select t from rec_state where k = 'job1')
    )
  )
);

-- 7.
select is (
  (select j -> 'submissions' -> 0 ->> 'status' from rec_state where k = 'inspect_after_auth'),
  'dispatching',
  're-inspect after lost authorize reply finds status dispatching'
);

-- 8.
select ok (
  (select (j -> 'submissions' -> 0 ->> 'deadlineAt') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{6}Z$' from rec_state where k = 'inspect_after_auth'),
  'inspect formats authorized deadlineAt as UTC ISO-8601 microsecond string with Z'
);

-- 9. Re-calling authorize NEVER returns dispatch again!
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__authorize (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  're-calling authorize after lost reply never returns dispatch again'
);

-- 10. Reserving another batch while dispatching returns reconciliation
-- required.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[2], 2400)$$,
      (select t from rec_state where k = 'job1')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reserving new refs while a dispatch is unresolved returns geocoding_reconciliation_required'
);

-- 11. Marking ambiguous keeps hold protected and returns reconciliation
-- required.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__settle (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'ambiguous', null)$$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'settling dispatching as ambiguous returns geocoding_reconciliation_required'
);

-- Simulate transport loss on acceptance: execute settle('accepted', ...) and
-- discard reply; recover via inspect and repeat settle + reconcile!
do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__settle (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'rec_batch_001')$sql$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  );
end;
$$;

insert into rec_state (k, j)
values (
  'inspect_after_accept',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__inspect (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid)$$,
      (select t from rec_state where k = 'job1')
    )
  )
);

-- 12.
select is (
  (select j -> 'submissions' -> 0 ->> 'providerBatchId' from rec_state where k = 'inspect_after_accept'),
  'rec_batch_001',
  're-inspect after lost acceptance reply finds accepted providerBatchId'
);

-- 13.
select is (
  (select j -> 'submissions' -> 0 ->> 'deadlineAt' from rec_state where k = 'inspect_after_accept'),
  (select j -> 'submissions' -> 0 ->> 'deadlineAt' from rec_state where k = 'inspect_after_auth'),
  'acceptance preserves the original authorization deadlineAt unchanged'
);

-- 14. Re-settling with identical batch ID returns accepted with same
-- deadlineAt and lookupCount = 2.
insert into rec_state (k, j)
values (
  're_settle_accept',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__settle (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'rec_batch_001')$$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  )
);

select is (
  (select j from rec_state where k = 're_settle_accept'),
  jsonb_build_object(
    'kind', 'accepted',
    'batchId', 'rec_batch_001',
    'deadlineAt', (select j -> 'submissions' -> 0 ->> 'deadlineAt' from rec_state where k = 'inspect_after_auth'),
    'lookupCount', 2
  ),
  're-settling identical acceptance proof after lost reply returns exact receipt'
);

-- 15. Re-settling ambiguous on an already-accepted row preserves and returns
-- the accepted receipt.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__settle (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'ambiguous', null)$$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  ),
  (select j from rec_state where k = 're_settle_accept'),
  'ambiguous verdict on an already-accepted row preserves and returns the accepted receipt'
);

-- ============================================================================
-- 2. Single known-ID read retry without extending deadline (16 - 22)
-- ============================================================================

-- 16. First claim_read_retry before deadline returns retry.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__claim_read_retry (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid)$$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  ),
  '{"kind": "retry"}'::jsonb,
  'first claim_read_retry on accepted batch before deadline returns retry'
);

-- 17. Deadline is untouched and retry_used is now true.
select is (
  (
    select row(
      gs.retry_used,
      to_char(gs.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    )::text
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j -> 'submissions' -> 0 ->> 'submissionId')::uuid from rec_state where k = 'inspect_after_reserve')
  ),
  format('(t,%s)', (select j -> 'submissions' -> 0 ->> 'deadlineAt' from rec_state where k = 'inspect_after_auth')),
  'claim_read_retry flips retry_used to true without moving deadline_at'
);

-- 18. Second claim_read_retry returns exhausted.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__claim_read_retry (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid)$$,
      (select t from rec_state where k = 'job1'),
      (select j -> 'submissions' -> 0 ->> 'submissionId' from rec_state where k = 'inspect_after_reserve')
    )
  ),
  '{"kind": "exhausted"}'::jsonb,
  'second claim_read_retry on the same accepted batch returns exhausted'
);

-- 19 - 22: Reserve + authorize + accept second batch [2] on job1, expire its
-- deadline_at, and verify claim_read_retry returns exhausted without setting
-- retry_used or extending deadline_at.
insert into rec_state (k, j)
values (
  'res_job1_b2',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[2], 2400)$$,
      (select t from rec_state where k = 'job1')
    )
  )
);

do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$sql$,
      (select t from rec_state where k = 'job1'),
      (select j ->> 'submissionId' from rec_state where k = 'res_job1_b2')
    )
  );
end;
$$;

insert into rec_state (k, j)
values (
  'acc_job1_b2',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__settle (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'rec_batch_002')$$,
      (select t from rec_state where k = 'job1'),
      (select j ->> 'submissionId' from rec_state where k = 'res_job1_b2')
    )
  )
);

-- 19. Job lookupCount now sums both accepted batches (2 + 1 = 3).
select is (
  (select (j ->> 'lookupCount')::integer from rec_state where k = 'acc_job1_b2'),
  3,
  'accepted lookupCount sums all accepted batches for this job (2 + 1 = 3)'
);

-- Expire batch 2 deadline_at in the past.
update public.geocoding_submissions
set deadline_at = clock_timestamp() - interval '1 second'
where submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'res_job1_b2');

-- 20.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__claim_read_retry (%L::uuid, 'f3800001-0000-4000-8000-000000000001'::uuid, %L::uuid)$$,
      (select t from rec_state where k = 'job1'),
      (select j ->> 'submissionId' from rec_state where k = 'res_job1_b2')
    )
  ),
  '{"kind": "exhausted"}'::jsonb,
  'claim_read_retry returns exhausted once deadline_at has passed'
);

-- 21.
select is (
  (
    select gs.retry_used
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'res_job1_b2')
  ),
  false,
  'expired claim_read_retry leaves retry_used false'
);

-- 22.
select is (
  (
    select gs.sequence_no
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'res_job1_b2')
  ),
  1,
  'second submission for the job gets monotonic sequence_no = 1'
);

-- ============================================================================
-- 3. Cancellation before/after authorization and after accept (23 - 32)
-- ============================================================================

-- 3a. Cancellation BEFORE authorization on ds2:
insert into rec_state (k, t)
values (
  'job2a',
  substring(
    pg_temp.start_as (
      'f3000001-0000-4000-8000-000000000001'::uuid,
      'f3400002-0000-4000-8000-000000000002'::uuid,
      '[{"addressKey":"c2a","addressText":"C2A","levels":[{"level":0,"text":"C2A Addr"}]}]'::jsonb
    )
    from 4
  )
);

select pg_temp.promote_to_running (
  (select t::uuid from rec_state where k = 'job2a'),
  'f3800002-0000-4000-8000-000000000001'::uuid
);

insert into rec_state (k, j)
values (
  'sub2a',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800002-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0], 2400)$$,
      (select t from rec_state where k = 'job2a')
    )
  )
);

do $$
begin
  perform pg_temp.cancel_as ('f3000001-0000-4000-8000-000000000001'::uuid, (select t::uuid from rec_state where k = 'job2a'));
end;
$$;

-- 23.
select is (
  (
    select gs.status
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'sub2a')
  ),
  'released',
  'cancelling before authorization releases the undispatched reservation via payload deletion'
);

-- 24. Independent reconcile cannot accept a released (never-authorized) row.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'never_authorized_batch')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub2a')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reconcile refuses to accept an undispatched released submission'
);

-- 3b. Cancellation AFTER authorization on ds2:
insert into rec_state (k, t)
values (
  'job2b',
  substring(
    pg_temp.start_as (
      'f3000001-0000-4000-8000-000000000001'::uuid,
      'f3400002-0000-4000-8000-000000000002'::uuid,
      '[{"addressKey":"c2b","addressText":"C2B","levels":[{"level":0,"text":"C2B Addr"}]}]'::jsonb
    )
    from 4
  )
);

-- 25.
select ok (
  (select t ~ '^[0-9a-f-]{36}$' from rec_state where k = 'job2b'),
  'fresh start succeeds after pre-authorization cancellation released hold'
);

select pg_temp.promote_to_running (
  (select t::uuid from rec_state where k = 'job2b'),
  'f3800002-0000-4000-8000-000000000002'::uuid
);

insert into rec_state (k, j)
values (
  'sub2b',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800002-0000-4000-8000-000000000002'::uuid, 0::smallint, array[0], 2400)$$,
      (select t from rec_state where k = 'job2b')
    )
  )
);

do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize (%L::uuid, 'f3800002-0000-4000-8000-000000000002'::uuid, %L::uuid, 2400)$sql$,
      (select t from rec_state where k = 'job2b'),
      (select j ->> 'submissionId' from rec_state where k = 'sub2b')
    )
  );

  perform pg_temp.cancel_as ('f3000001-0000-4000-8000-000000000001'::uuid, (select t::uuid from rec_state where k = 'job2b'));
end;
$$;

-- 26.
select is (
  (
    select gs.status
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'sub2b')
  ),
  'dispatching',
  'cancelling after authorization retains the dispatching submission protected'
);

-- 27. Live settle with cancelled job's old claim returns lost.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__settle (%L::uuid, 'f3800002-0000-4000-8000-000000000002'::uuid, %L::uuid, 'refused', null)$$,
      (select t from rec_state where k = 'job2b'),
      (select j ->> 'submissionId' from rec_state where k = 'sub2b')
    )
  ),
  '{"kind": "lost"}'::jsonb,
  'live settle fails with lost after cancellation deleted claim and payload'
);

-- 28. Fresh start on ds2 is blocked until the retained dispatch is reconciled!
select is (
  pg_temp.start_as (
    'f3000001-0000-4000-8000-000000000001'::uuid,
    'f3400002-0000-4000-8000-000000000002'::uuid,
    '[{"addressKey":"c2c","addressText":"C2C","levels":[{"level":0,"text":"C2C Addr"}]}]'::jsonb
  ),
  '23514:geocoding_reconciliation_required',
  'retained dispatching submission after cancellation blocks fresh start'
);

-- 29. Independent reconcile delivers refused after payload & claim deletion!
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'refused', null)$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub2b')
    )
  ),
  '{"kind": "refused"}'::jsonb,
  'independent reconcile settles cancelled dispatching row as refused with zero charge'
);

-- 3c. Cancellation AFTER acceptance on ds2:
insert into rec_state (k, t)
values (
  'job2c',
  substring(
    pg_temp.start_as (
      'f3000001-0000-4000-8000-000000000001'::uuid,
      'f3400002-0000-4000-8000-000000000002'::uuid,
      '[{"addressKey":"c2c","addressText":"C2C","levels":[{"level":0,"text":"C2C Addr"}]}]'::jsonb
    )
    from 4
  )
);

-- 30.
select ok (
  (select t ~ '^[0-9a-f-]{36}$' from rec_state where k = 'job2c'),
  'fresh start succeeds once retained dispatch is reconciled as refused'
);

select pg_temp.promote_to_running (
  (select t::uuid from rec_state where k = 'job2c'),
  'f3800002-0000-4000-8000-000000000003'::uuid
);

insert into rec_state (k, j)
values (
  'sub2c',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800002-0000-4000-8000-000000000003'::uuid, 0::smallint, array[0], 2400)$$,
      (select t from rec_state where k = 'job2c')
    )
  )
);

do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize (%L::uuid, 'f3800002-0000-4000-8000-000000000003'::uuid, %L::uuid, 2400)$sql$,
      (select t from rec_state where k = 'job2c'),
      (select j ->> 'submissionId' from rec_state where k = 'sub2c')
    )
  );

  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__settle (%L::uuid, 'f3800002-0000-4000-8000-000000000003'::uuid, %L::uuid, 'accepted', 'rec_batch_2c')$sql$,
      (select t from rec_state where k = 'job2c'),
      (select j ->> 'submissionId' from rec_state where k = 'sub2c')
    )
  );

  perform pg_temp.cancel_as ('f3000001-0000-4000-8000-000000000001'::uuid, (select t::uuid from rec_state where k = 'job2c'));
end;
$$;

-- 31.
select is (
  (
    select row(gs.status, gs.provider_batch_id)::text
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'sub2c')
  ),
  '(accepted,rec_batch_2c)',
  'cancelling after acceptance preserves the accepted receipt intact'
);

-- 32. ws1 usage today = 3 (from job1) + 1 (from job2c) = 4.
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f3100001-0000-4000-8000-000000000001'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  4,
  'cancelling after acceptance preserves billed workspaces__geocoding_usage'
);

-- ============================================================================
-- 4. Independent reconcile after job, dataset, and workspace deletion (33 - 42)
-- ============================================================================

-- 4a. Start + authorize on ds3, then DELETE the dataset (cascading job, claim,
-- payload!), then deliver accepted receipt via independent reconcile!
insert into rec_state (k, t)
values (
  'job3',
  substring(
    pg_temp.start_as (
      'f3000001-0000-4000-8000-000000000001'::uuid,
      'f3400003-0000-4000-8000-000000000003'::uuid,
      '[
        {"addressKey":"d3a","addressText":"D3A","levels":[{"level":0,"text":"D3A Addr"}]},
        {"addressKey":"d3b","addressText":"D3B","levels":[{"level":0,"text":"D3B Addr"}]}
      ]'::jsonb
    )
    from 4
  )
);

select pg_temp.promote_to_running (
  (select t::uuid from rec_state where k = 'job3'),
  'f3800003-0000-4000-8000-000000000001'::uuid
);

insert into rec_state (k, j)
values (
  'sub3',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800003-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0, 1], 2400)$$,
      (select t from rec_state where k = 'job3')
    )
  )
);

do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize (%L::uuid, 'f3800003-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$sql$,
      (select t from rec_state where k = 'job3'),
      (select j ->> 'submissionId' from rec_state where k = 'sub3')
    )
  );
end;
$$;

-- Delete the entire dataset (cascades background_jobs, claims, payloads).
delete from public.datasets where id = 'f3400003-0000-4000-8000-000000000003'::uuid;

insert into rec_state (k, j)
values (
  'reconcile_ds3',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'rec_after_ds_del')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub3')
    )
  )
);

-- 33.
select is (
  (select j ->> 'kind' from rec_state where k = 'reconcile_ds3'),
  'accepted',
  'independent reconcile accepts dispatching receipt after dataset, job, claim, and payload deletion'
);

-- 34.
select is (
  (select (j ->> 'lookupCount')::integer from rec_state where k = 'reconcile_ds3'),
  2,
  'independent reconcile returns accurate job lookupCount after job deletion'
);

-- 35. ws1 usage today = 4 + 2 = 6!
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f3100001-0000-4000-8000-000000000001'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  6,
  'independent reconcile after dataset deletion charges workspaces__geocoding_usage once'
);

-- 4b. Start + authorize on ds4 (ws2), then DELETE ws2 completely, then
-- deliver accepted receipt via independent reconcile!
insert into rec_state (k, t)
values (
  'job4',
  substring(
    pg_temp.start_as (
      'f3000002-0000-4000-8000-000000000002'::uuid,
      'f3400004-0000-4000-8000-000000000004'::uuid,
      '[
        {"addressKey":"w4a","addressText":"W4A","levels":[{"level":0,"text":"W4A Addr"}]},
        {"addressKey":"w4b","addressText":"W4B","levels":[{"level":0,"text":"W4B Addr"}]},
        {"addressKey":"w4c","addressText":"W4C","levels":[{"level":0,"text":"W4C Addr"}]}
      ]'::jsonb
    )
    from 4
  )
);

select pg_temp.promote_to_running (
  (select t::uuid from rec_state where k = 'job4'),
  'f3800004-0000-4000-8000-000000000001'::uuid
);

insert into rec_state (k, j)
values (
  'sub4',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800004-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0, 1, 2], 2400)$$,
      (select t from rec_state where k = 'job4')
    )
  )
);

do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize (%L::uuid, 'f3800004-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$sql$,
      (select t from rec_state where k = 'job4'),
      (select j ->> 'submissionId' from rec_state where k = 'sub4')
    )
  );
end;
$$;

-- Delete ws2 completely!
delete from public.workspaces where id = 'f3100002-0000-4000-8000-000000000002'::uuid;

insert into rec_state (k, j)
values (
  'reconcile_ws2_gone',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'rec_after_ws_del')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub4')
    )
  )
);

-- 36.
select is (
  (select j ->> 'kind' from rec_state where k = 'reconcile_ws2_gone'),
  'accepted',
  'independent reconcile accepts dispatching receipt after entire workspace deletion'
);

-- 37.
select is (
  (select count(*)::integer from public.workspaces where id = 'f3100002-0000-4000-8000-000000000002'::uuid),
  0,
  'independent reconcile does not recreate a vanished workspace'
);

-- 38.
select is (
  (
    select row(gs.status, gs.provider_batch_id, gs.usage_date)::text
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'sub4')
  ),
  format('(accepted,rec_after_ws_del,%s)', (clock_timestamp() at time zone 'UTC')::date),
  'vanished workspace submission persists accepted receipt and UTC usage_date'
);

-- 39. Observer workspace ws3 sees vanished ws2's 3 accepted lookups counted in
-- today's global total! Total today across test = ws1(6) + vanished ws2(3) = 9
-- (plus any pre-existing today usage in DB).
insert into rec_state (k, t)
values (
  'job5',
  substring(
    pg_temp.start_as (
      'f3000002-0000-4000-8000-000000000002'::uuid,
      'f3400005-0000-4000-8000-000000000005'::uuid,
      '[{"addressKey":"o5a","addressText":"O5A","levels":[{"level":0,"text":"O5A Addr"}]}]'::jsonb
    )
    from 4
  )
);

select pg_temp.promote_to_running (
  (select t::uuid from rec_state where k = 'job5'),
  'f3800005-0000-4000-8000-000000000001'::uuid
);

select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800005-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0], %s)$$,
      (select t from rec_state where k = 'job5'),
      (
        select
          coalesce((select sum(u.lookup_count) from public.workspaces__geocoding_usage u where u.usage_date = (clock_timestamp() at time zone 'UTC')::date), 0) +
          coalesce((select sum(gs.lookup_count) from public.geocoding_submissions gs where gs.status = 'accepted' and gs.usage_date = (clock_timestamp() at time zone 'UTC')::date and not exists (select 1 from public.workspaces w where w.id = gs.workspace_id)), 0)
      )::integer
    )
  ),
  '{"kind": "daily_capacity_reached"}'::jsonb,
  'reconciled acceptance for vanished workspace counts toward today global daily ceiling'
);

-- 40. Reconciling a missing submission ID returns reconciliation required.
select is (
  pg_temp.svc_jsonb (
    $$select public.geocoding_submissions__reconcile ('f3999999-0000-4000-8000-000000000099'::uuid, 'accepted', 'missing_sub_batch')$$
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reconcile on unknown submission_id returns geocoding_reconciliation_required'
);

-- 41. Reconciling null submission_id returns geocoding_reconciliation_required.
select is (
  pg_temp.svc_jsonb (
    $$select public.geocoding_submissions__reconcile (null, 'refused', null)$$
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reconcile on null submission_id returns geocoding_reconciliation_required'
);

-- 42. Re-reconciling vanished-workspace accepted submission is idempotent.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'rec_after_ws_del')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub4')
    )
  ),
  (select j from rec_state where k = 'reconcile_ws2_gone'),
  'repeating reconcile on vanished workspace accepted submission returns identical receipt'
);

-- ============================================================================
-- 5. Provider batch ID token validation across reconcile and constraint (43 - 51)
-- ============================================================================

insert into rec_state (k, j)
values (
  'sub5',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, 'f3800005-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0], 2400)$$,
      (select t from rec_state where k = 'job5')
    )
  )
);

do $$
begin
  perform pg_temp.svc_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize (%L::uuid, 'f3800005-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$sql$,
      (select t from rec_state where k = 'job5'),
      (select j ->> 'submissionId' from rec_state where k = 'sub5')
    )
  );
end;
$$;

-- 43.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'ftp:batch-1')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub5')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reconcile rejects ftp URI scheme batch ID'
);

-- 44.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'data:abc')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub5')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reconcile rejects data URI scheme batch ID'
);

-- 45.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'custom+v1:tok')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub5')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reconcile rejects custom+v1 URI scheme batch ID'
);

-- 46.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', '1://foo')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub5')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reconcile rejects scheme-delimiter batch ID'
);

-- 47.
select is (
  (
    select row(gs.status, gs.provider_batch_id, gs.accepted_at, gs.usage_date)::text
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from rec_state where k = 'sub5')
  ),
  '(dispatching,,,)',
  'rejected URI scheme batch IDs leave submission in dispatching'
);

-- 48.
select is (
  (
    select coalesce(sum(u.lookup_count), 0)::integer
    from public.workspaces__geocoding_usage u
    where u.workspace_id = 'f3100003-0000-4000-8000-000000000003'::uuid
  ),
  0,
  'rejected URI scheme batch IDs incur zero usage charge'
);

-- 49.
select throws_ok (
  format(
    $$update public.geocoding_submissions set status = 'accepted', accepted_at = clock_timestamp(), usage_date = (clock_timestamp() at time zone 'UTC')::date, provider_batch_id = 'ftp:batch-1' where submission_id = %L::uuid$$,
    (select j ->> 'submissionId' from rec_state where k = 'sub5')
  ),
  '23514',
  'new row for relation "geocoding_submissions" violates check constraint "geocoding_submissions__provider_batch_id_valid"',
  'direct table update to ftp URI scheme violates provider_batch_id check constraint'
);

-- 50.
insert into rec_state (k, j)
values (
  'reconcile_sub5_opaque',
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'batch+123&part=2')$$,
      (select j ->> 'submissionId' from rec_state where k = 'sub5')
    )
  )
);

select is (
  (
    select jsonb_build_object('kind', j ->> 'kind', 'batchId', j ->> 'batchId')
    from rec_state
    where k = 'reconcile_sub5_opaque'
  ),
  '{"kind": "accepted", "batchId": "batch+123&part=2"}'::jsonb,
  'reconcile accepts opaque token batch+123&part=2'
);

-- 51.
select is (
  pg_temp.svc_jsonb (
    format(
      $$select public.geocoding_submissions__inspect (%L::uuid, 'f3800005-0000-4000-8000-000000000001'::uuid)$$,
      (select t from rec_state where k = 'job5')
    )
  ) -> 'submissions' -> 0 ->> 'providerBatchId',
  'batch+123&part=2',
  'opaque provider batch ID batch+123&part=2 round-trips through inspect'
);

select * from finish ();

rollback;
