\set ON_ERROR_STOP on

/**
 * The job server's view of a job's life: claim, heartbeat, save state,
 * release, claim again, finish, stale-claim fencing, and how a claim treats
 * stalled jobs. Runs as `service_role`, the only role allowed to call the
 * service functions, switching to `authenticated` only to verify cancel.
 */
begin;

set search_path to extensions, public;

-- Parks any unfinished job already in this database so only the fixtures
-- below can be claimed. The transaction rolls this back.
update public.background_jobs
set
  status = 'cancelled',
  error_code = null,
  finished_at = now()
where
  status in ('queued', 'running');

insert into auth.users (id, email, aud, role)
values ('b6000001-0000-4000-8000-000000000001'::uuid, 'jobs_lifecycle@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values ('b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'jobs lifecycle ws', 'jobs-lifecycle-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values ('b6200001-0000-4000-8000-000000000001'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid)
on conflict (id) do nothing;

-- Created long ago, so they are older than anything else in the queue.
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values
  ('b6500001-0000-4000-8000-000000000001'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:00+00'),
  ('b6500002-0000-4000-8000-000000000002'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:01+00');

insert into public.background_jobs__payloads (job_id, payload)
values
  ('b6500001-0000-4000-8000-000000000001'::uuid, '{"stepCount": 2}'::jsonb),
  ('b6500002-0000-4000-8000-000000000002'::uuid, '{"stepCount": 3}'::jsonb);

/**
 * Captures every job, payload, and active claim field so tests can prove
 * stale or rejected service writes leave the active owner untouched.
 */
create function pg_temp.job_full_snapshot (p_job_id uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'status', j.status::text,
    'progress_current', j.progress_current,
    'progress_total', j.progress_total,
    'heartbeat_at', j.heartbeat_at,
    'started_at', j.started_at,
    'attempt_count', j.attempt_count,
    'result', j.result,
    'error_code', j.error_code,
    'finished_at', j.finished_at,
    'payload_exists', p.job_id is not null,
    'payload', p.payload,
    'state', p.state,
    'claim_exists', c.job_id is not null,
    'claim_id', c.claim_id
  )
  from public.background_jobs j
  left join public.background_jobs__payloads p on p.job_id = j.id
  left join public.background_jobs__claims c on c.job_id = j.id
  where j.id = p_job_id;
$$;

create temporary table claims (
  claim_number integer,
  job_id uuid,
  attempt_count integer,
  payload jsonb,
  state jsonb,
  claim_id uuid
) on commit drop;

create temporary table snapshots (
  label text primary key,
  snapshot jsonb
) on commit drop;

grant all on claims to service_role;
grant all on snapshots to service_role;

/**
 * Checks whether a job's current full snapshot matches the saved snapshot
 * for `p_label`, requiring both snapshots to exist and be non-null. Returns
 * a boolean so pgTAP `ok()` checks do not print raw snapshot fields or
 * `claim_id` values on failure.
 */
create function pg_temp.job_snapshot_matches (p_job_id uuid, p_label text) returns boolean language sql as $$
  select coalesce(
    (
      select
        s.snapshot is not null
        and c.snapshot is not null
        and c.snapshot is not distinct from s.snapshot
      from (
        select snapshot from snapshots where label = p_label
      ) s
      cross join (
        select pg_temp.job_full_snapshot (p_job_id) as snapshot
      ) c
    ),
    false
  );
$$;

set local role service_role;

select plan (108);

-- 1. A claim takes the oldest queued job and records a private claim_id.
insert into claims
select 1, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

-- 1..8
select is ((select job_id from claims where claim_number = 1), 'b6500001-0000-4000-8000-000000000001'::uuid, 'A claim takes the oldest queued job');
select is ((select attempt_count from claims where claim_number = 1), 1, 'A claim counts an attempt');
select is ((select payload from claims where claim_number = 1), '{"stepCount": 2}'::jsonb, 'A claim returns the payload');
select is ((select state from claims where claim_number = 1), '{}'::jsonb, 'A claim returns the saved state');
select ok ((select claim_id is not null from claims where claim_number = 1), 'A claim returns a non-null claim_id');
select ok (
  (
    (select claim_id from public.background_jobs__claims where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid) =
    (select claim_id from claims where claim_number = 1)
  ),
  'A claim stores its claim_id in background_jobs__claims'
);
select is ((select status::text from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'running', 'A claimed job is running');
select ok ((select started_at is not null and heartbeat_at is not null from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'A claim stamps started_at and heartbeat_at');

-- 2. Heartbeat and save state.
-- 9..12
select ok (
  public.background_jobs__heartbeat (
    'b6500001-0000-4000-8000-000000000001'::uuid,
    (select claim_id from claims where claim_number = 1),
    1,
    2
  ),
  'A heartbeat on a running job with the active claim_id answers true'
);
select is ((select array[progress_current, progress_total] from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), array[1, 2], 'A heartbeat writes progress');

select public.background_jobs__save_state (
  'b6500001-0000-4000-8000-000000000001'::uuid,
  (select claim_id from claims where claim_number = 1),
  '{"completedSteps": 1}'::jsonb
);
select is ((select state from public.background_jobs__payloads where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), '{"completedSteps": 1}'::jsonb, 'Save state stores the state');

select public.background_jobs__save_state (
  'b6500002-0000-4000-8000-000000000002'::uuid,
  gen_random_uuid (),
  '{"completedSteps": 99}'::jsonb
);
select is ((select state from public.background_jobs__payloads where job_id = 'b6500002-0000-4000-8000-000000000002'::uuid), '{}'::jsonb, 'Save state does not overwrite a queued job');

-- 3. Release puts the job back without counting the attempt and invalidates
-- the active claim.
-- 13..17
select public.background_jobs__release (
  'b6500001-0000-4000-8000-000000000001'::uuid,
  (select claim_id from claims where claim_number = 1),
  '{"completedSteps": 2}'::jsonb
);
select is ((select status::text || ':' || attempt_count from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'queued:0', 'Release requeues the job and takes back the attempt');
select ok ((select heartbeat_at is null from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'Release clears heartbeat_at');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), 0, 'Release deletes the active claim row');

select public.background_jobs__save_state (
  'b6500001-0000-4000-8000-000000000001'::uuid,
  (select claim_id from claims where claim_number = 1),
  '{"completedSteps": 99}'::jsonb
);
select is ((select state from public.background_jobs__payloads where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), '{"completedSteps": 2}'::jsonb, 'Save state does not overwrite a released queued job');

select public.background_jobs__release (
  'b6500001-0000-4000-8000-000000000001'::uuid,
  (select claim_id from claims where claim_number = 1),
  '{"completedSteps": 99}'::jsonb
);
select is (
  (
    select jsonb_build_object('status', j.status::text, 'attemptCount', j.attempt_count, 'state', p.state)
    from public.background_jobs j
    join public.background_jobs__payloads p on p.job_id = j.id
    where j.id = 'b6500001-0000-4000-8000-000000000001'::uuid
  ),
  '{"status": "queued", "attemptCount": 0, "state": {"completedSteps": 2}}'::jsonb,
  'Release leaves status, attempt_count, and state unchanged for a queued job'
);

-- 4. The released job is claimed again with its saved state and a rotated
-- claim_id at the same attempt_count.
-- 18..23
insert into claims
select 2, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select is ((select job_id from claims where claim_number = 2), 'b6500001-0000-4000-8000-000000000001'::uuid, 'The released job is claimed again first');
select is ((select attempt_count from claims where claim_number = 2), 1, 'The second claim after release runs at the same attempt_count');
select ok ((select claim_id is not null from claims where claim_number = 2), 'The second claim returns a non-null claim_id');
select ok (
  (select claim_id from claims where claim_number = 2) <> (select claim_id from claims where claim_number = 1),
  'Claim after explicit release rotates claim_id to a fresh distinct uuid'
);
select is ((select payload from claims where claim_number = 2), '{"stepCount": 2}'::jsonb, 'The second claim preserves the payload after release');
select is ((select state from claims where claim_number = 2), '{"completedSteps": 2}'::jsonb, 'The second claim resumes from the state saved on release');

-- 5. Finish deletes both payload and claim row.
-- 24..31
select public.background_jobs__finish (
  'b6500001-0000-4000-8000-000000000001'::uuid,
  (select claim_id from claims where claim_number = 2),
  'succeeded',
  '{"located": 2}'::jsonb
);
select is ((select status::text from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'succeeded', 'Finish sets the status');
select is ((select result from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), '{"located": 2}'::jsonb, 'Finish persists the result');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), 0, 'Finish deletes the payload');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), 0, 'Finish deletes the active claim');
select ok (
  not public.background_jobs__heartbeat (
    'b6500001-0000-4000-8000-000000000001'::uuid,
    (select claim_id from claims where claim_number = 2),
    2,
    2
  ),
  'A heartbeat on a finished job answers false'
);

select public.background_jobs__finish (
  'b6500001-0000-4000-8000-000000000001'::uuid,
  (select claim_id from claims where claim_number = 2),
  'failed',
  null,
  'gave_up'
);
select is ((select status::text from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'succeeded', 'Finish does nothing to a job that is no longer running');

select throws_ok (
  $$ select public.background_jobs__finish ('b6500002-0000-4000-8000-000000000002'::uuid, gen_random_uuid (), 'queued') $$,
  '22023',
  null,
  'Finish refuses a status that is not final'
);
select throws_ok (
  $$ select public.background_jobs__finish ('b6500002-0000-4000-8000-000000000002'::uuid, gen_random_uuid (), null) $$,
  '22023',
  null,
  'Finish refuses a null status'
);

-- 6. A stalled job with attempts left is claimed again.
-- 32..33
update public.background_jobs
set
  status = 'running',
  attempt_count = 1,
  heartbeat_at = now() - interval '3 minutes'
where
  id = 'b6500002-0000-4000-8000-000000000002'::uuid;

insert into claims
select 3, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select is ((select job_id::text || ':' || attempt_count from claims where claim_number = 3), 'b6500002-0000-4000-8000-000000000002:2', 'A stalled job is claimed again with one more attempt');
select ok ((select claim_id is not null from claims where claim_number = 3), 'Reclaiming a stalled job returns a non-null claim_id');

-- 7. A running job with a fresh heartbeat is not claimed.
-- 34
select is_empty ($$ select * from public.background_jobs__claim_next () $$, 'A job with a fresh heartbeat is left alone');

-- 8. A stalled job that used every attempt is given up, deleting payload and
-- active claim.
-- 35..39
update public.background_jobs
set
  attempt_count = 3,
  heartbeat_at = now() - interval '3 minutes'
where
  id = 'b6500002-0000-4000-8000-000000000002'::uuid;

select is_empty ($$ select * from public.background_jobs__claim_next () $$, 'A stalled job with no attempts left is not claimed');
select is ((select status::text || ':' || error_code from public.background_jobs where id = 'b6500002-0000-4000-8000-000000000002'::uuid), 'failed:gave_up', 'A stalled job with no attempts left fails with gave_up');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500002-0000-4000-8000-000000000002'::uuid), 0, 'A stalled job given up by claim_next deletes its payload');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500002-0000-4000-8000-000000000002'::uuid), 0, 'A stalled job given up by claim_next deletes its claim');
select ok (
  not public.background_jobs__heartbeat (
    'b6500002-0000-4000-8000-000000000002'::uuid,
    (select claim_id from claims where claim_number = 3),
    1,
    1
  ),
  'Heartbeat with the invalidated claim_id after gave_up answers false'
);

-- 9. Finish as failed persists status, error_code, finished_at, and deletes
-- payload and claim.
-- 40..45
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values ('b6500003-0000-4000-8000-000000000003'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:02+00');

insert into public.background_jobs__payloads (job_id, payload)
values ('b6500003-0000-4000-8000-000000000003'::uuid, '{"stepCount": 1}'::jsonb);

insert into claims
select 4, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select throws_ok (
  $$ select public.background_jobs__finish ('b6500003-0000-4000-8000-000000000003'::uuid, (select claim_id from claims where claim_number = 4), null) $$,
  '22023',
  null,
  'Finish refuses a null status on a running job'
);

select public.background_jobs__finish (
  'b6500003-0000-4000-8000-000000000003'::uuid,
  (select claim_id from claims where claim_number = 4),
  'failed',
  null,
  'provider_error'
);
select is ((select status::text from public.background_jobs where id = 'b6500003-0000-4000-8000-000000000003'::uuid), 'failed', 'Finish sets failed status on a running job');
select is ((select error_code from public.background_jobs where id = 'b6500003-0000-4000-8000-000000000003'::uuid), 'provider_error', 'Finish persists error_code for a failed job');
select ok ((select finished_at is not null from public.background_jobs where id = 'b6500003-0000-4000-8000-000000000003'::uuid), 'Finish stamps finished_at for a failed job');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500003-0000-4000-8000-000000000003'::uuid), 0, 'Finish deletes the payload for a failed job');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500003-0000-4000-8000-000000000003'::uuid), 0, 'Finish deletes the claim for a failed job');

-- 10. Stale worker A vs replacement worker B after timeout reclaim.
-- 46..61
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values ('b6500004-0000-4000-8000-000000000004'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:03+00');

insert into public.background_jobs__payloads (job_id, payload)
values ('b6500004-0000-4000-8000-000000000004'::uuid, '{"stepCount": 10}'::jsonb);

-- Worker A claims attempt 1 (claim 5).
insert into claims
select 5, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select ok (
  (
    select job_id = 'b6500004-0000-4000-8000-000000000004'::uuid and attempt_count = 1 and claim_id is not null
    from claims
    where claim_number = 5
  ),
  'Worker A claims attempt 1 with a non-null claim_id'
);

-- Simulate heartbeat stall so worker B reclaims the job (claim 6).
update public.background_jobs
set heartbeat_at = now() - interval '3 minutes'
where id = 'b6500004-0000-4000-8000-000000000004'::uuid;

insert into claims
select 6, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select is (
  (select job_id::text || ':' || attempt_count from claims where claim_number = 6),
  'b6500004-0000-4000-8000-000000000004:2',
  'Worker B reclaims the stalled job at attempt 2'
);
select ok (
  (select claim_id is not null from claims where claim_number = 6) and
  (select claim_id from claims where claim_number = 6) <> (select claim_id from claims where claim_number = 5),
  'Timeout reclaim rotates claim_id to a fresh distinct uuid'
);

-- Worker B writes progress and state, then snapshots its observable state.
select ok (
  public.background_jobs__heartbeat (
    'b6500004-0000-4000-8000-000000000004'::uuid,
    (select claim_id from claims where claim_number = 6),
    3,
    10
  ),
  'Replacement worker B can heartbeat with claim_b'
);

select public.background_jobs__save_state (
  'b6500004-0000-4000-8000-000000000004'::uuid,
  (select claim_id from claims where claim_number = 6),
  '{"worker": "b", "step": 1}'::jsonb
);

insert into snapshots (label, snapshot)
values ('timeout_b', pg_temp.job_full_snapshot ('b6500004-0000-4000-8000-000000000004'::uuid));

-- Stale worker A attempts all four writes using claim_a.
select ok (
  not public.background_jobs__heartbeat (
    'b6500004-0000-4000-8000-000000000004'::uuid,
    (select claim_id from claims where claim_number = 5),
    99,
    100
  ),
  'Stale worker A heartbeat after timeout reclaim answers false'
);
select ok (
  pg_temp.job_snapshot_matches ('b6500004-0000-4000-8000-000000000004'::uuid, 'timeout_b'),
  'Stale worker A heartbeat leaves replacement worker B state unchanged'
);

select public.background_jobs__save_state (
  'b6500004-0000-4000-8000-000000000004'::uuid,
  (select claim_id from claims where claim_number = 5),
  '{"worker": "stale_a"}'::jsonb
);
select ok (
  pg_temp.job_snapshot_matches ('b6500004-0000-4000-8000-000000000004'::uuid, 'timeout_b'),
  'Stale worker A save_state leaves replacement worker B state unchanged'
);

select public.background_jobs__release (
  'b6500004-0000-4000-8000-000000000004'::uuid,
  (select claim_id from claims where claim_number = 5),
  '{"worker": "stale_a"}'::jsonb
);
select ok (
  pg_temp.job_snapshot_matches ('b6500004-0000-4000-8000-000000000004'::uuid, 'timeout_b'),
  'Stale worker A release leaves replacement worker B state unchanged'
);

select public.background_jobs__finish (
  'b6500004-0000-4000-8000-000000000004'::uuid,
  (select claim_id from claims where claim_number = 5),
  'failed',
  '{"stale": true}'::jsonb,
  'stale_err'
);
select ok (
  pg_temp.job_snapshot_matches ('b6500004-0000-4000-8000-000000000004'::uuid, 'timeout_b'),
  'Stale worker A finish leaves replacement worker B state unchanged'
);

-- Replacement worker B continues and finishes cleanly.
select ok (
  public.background_jobs__heartbeat (
    'b6500004-0000-4000-8000-000000000004'::uuid,
    (select claim_id from claims where claim_number = 6),
    5,
    10
  ),
  'Replacement worker B still heartbeats after stale worker A writes'
);

select public.background_jobs__save_state (
  'b6500004-0000-4000-8000-000000000004'::uuid,
  (select claim_id from claims where claim_number = 6),
  '{"worker": "b", "step": 2}'::jsonb
);
select is (
  (select state from public.background_jobs__payloads where job_id = 'b6500004-0000-4000-8000-000000000004'::uuid),
  '{"worker": "b", "step": 2}'::jsonb,
  'Replacement worker B still saves state after stale worker A writes'
);

select public.background_jobs__finish (
  'b6500004-0000-4000-8000-000000000004'::uuid,
  (select claim_id from claims where claim_number = 6),
  'succeeded',
  '{"done": 1}'::jsonb
);
select is ((select status::text from public.background_jobs where id = 'b6500004-0000-4000-8000-000000000004'::uuid), 'succeeded', 'Replacement worker B finishes the job as succeeded');
select is ((select result from public.background_jobs where id = 'b6500004-0000-4000-8000-000000000004'::uuid), '{"done": 1}'::jsonb, 'Replacement worker B persists its finish result');
select ok ((select finished_at is not null from public.background_jobs where id = 'b6500004-0000-4000-8000-000000000004'::uuid), 'Replacement worker B finish stamps finished_at');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500004-0000-4000-8000-000000000004'::uuid), 0, 'Replacement worker B finish deletes the claim row');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500004-0000-4000-8000-000000000004'::uuid), 0, 'Replacement worker B finish deletes the payload row');

-- 11. Stale worker A vs replacement worker B after explicit release and
-- reclaim at the same attempt_count.
-- 62..78
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values ('b6500005-0000-4000-8000-000000000005'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:04+00');

insert into public.background_jobs__payloads (job_id, payload)
values ('b6500005-0000-4000-8000-000000000005'::uuid, '{"stepCount": 5}'::jsonb);

-- Worker A claims attempt 1 (claim 7) and explicitly releases it.
insert into claims
select 7, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select ok (
  (
    select job_id = 'b6500005-0000-4000-8000-000000000005'::uuid and attempt_count = 1 and claim_id is not null
    from claims
    where claim_number = 7
  ),
  'Worker A claims attempt 1 before explicit release'
);

select public.background_jobs__release (
  'b6500005-0000-4000-8000-000000000005'::uuid,
  (select claim_id from claims where claim_number = 7),
  '{"step": "released"}'::jsonb
);

select is (
  (select status::text || ':' || attempt_count from public.background_jobs where id = 'b6500005-0000-4000-8000-000000000005'::uuid),
  'queued:0',
  'Explicit release returns the job to queued with attempt_count 0'
);
select is (
  (select count(*)::int from public.background_jobs__claims where job_id = 'b6500005-0000-4000-8000-000000000005'::uuid),
  0,
  'Explicit release invalidates worker A claim row'
);

-- Worker B reclaims at the same attempt_count = 1 (claim 8).
insert into claims
select 8, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select is (
  (select job_id::text || ':' || attempt_count from claims where claim_number = 8),
  'b6500005-0000-4000-8000-000000000005:1',
  'Worker B reclaims the released job at the same attempt_count 1'
);
select ok (
  (select claim_id is not null from claims where claim_number = 8) and
  (select claim_id from claims where claim_number = 8) <> (select claim_id from claims where claim_number = 7),
  'Reclaim after explicit release rotates claim_id even at the same attempt_count'
);

-- Worker B writes progress and state, then snapshots its observable state.
select ok (
  public.background_jobs__heartbeat (
    'b6500005-0000-4000-8000-000000000005'::uuid,
    (select claim_id from claims where claim_number = 8),
    2,
    5
  ),
  'Replacement worker B heartbeats after explicit release reclaim'
);

select public.background_jobs__save_state (
  'b6500005-0000-4000-8000-000000000005'::uuid,
  (select claim_id from claims where claim_number = 8),
  '{"worker": "b_same_attempt"}'::jsonb
);

insert into snapshots (label, snapshot)
values ('release_b', pg_temp.job_full_snapshot ('b6500005-0000-4000-8000-000000000005'::uuid));

-- Stale worker A attempts all four writes with claim_a at the same attempt.
select ok (
  not public.background_jobs__heartbeat (
    'b6500005-0000-4000-8000-000000000005'::uuid,
    (select claim_id from claims where claim_number = 7),
    99,
    100
  ),
  'Stale worker A heartbeat after explicit release reclaim answers false'
);
select ok (
  pg_temp.job_snapshot_matches ('b6500005-0000-4000-8000-000000000005'::uuid, 'release_b'),
  'Stale worker A heartbeat at same attempt_count leaves worker B unchanged'
);

select public.background_jobs__save_state (
  'b6500005-0000-4000-8000-000000000005'::uuid,
  (select claim_id from claims where claim_number = 7),
  '{"worker": "stale_a"}'::jsonb
);
select ok (
  pg_temp.job_snapshot_matches ('b6500005-0000-4000-8000-000000000005'::uuid, 'release_b'),
  'Stale worker A save_state at same attempt_count leaves worker B unchanged'
);

select public.background_jobs__release (
  'b6500005-0000-4000-8000-000000000005'::uuid,
  (select claim_id from claims where claim_number = 7),
  '{"worker": "stale_a"}'::jsonb
);
select ok (
  pg_temp.job_snapshot_matches ('b6500005-0000-4000-8000-000000000005'::uuid, 'release_b'),
  'Stale worker A release at same attempt_count leaves worker B unchanged'
);

select public.background_jobs__finish (
  'b6500005-0000-4000-8000-000000000005'::uuid,
  (select claim_id from claims where claim_number = 7),
  'failed',
  '{"stale": true}'::jsonb,
  'stale_err'
);
select ok (
  pg_temp.job_snapshot_matches ('b6500005-0000-4000-8000-000000000005'::uuid, 'release_b'),
  'Stale worker A finish at same attempt_count leaves worker B unchanged'
);

-- Replacement worker B continues and finishes cleanly.
select ok (
  public.background_jobs__heartbeat (
    'b6500005-0000-4000-8000-000000000005'::uuid,
    (select claim_id from claims where claim_number = 8),
    4,
    5
  ),
  'Replacement worker B still heartbeats at same attempt_count after stale writes'
);

select public.background_jobs__save_state (
  'b6500005-0000-4000-8000-000000000005'::uuid,
  (select claim_id from claims where claim_number = 8),
  '{"worker": "b_same_attempt_done"}'::jsonb
);
select is (
  (select state from public.background_jobs__payloads where job_id = 'b6500005-0000-4000-8000-000000000005'::uuid),
  '{"worker": "b_same_attempt_done"}'::jsonb,
  'Replacement worker B still saves state at same attempt_count'
);

select public.background_jobs__finish (
  'b6500005-0000-4000-8000-000000000005'::uuid,
  (select claim_id from claims where claim_number = 8),
  'succeeded',
  '{"done": 2}'::jsonb
);
select is ((select status::text from public.background_jobs where id = 'b6500005-0000-4000-8000-000000000005'::uuid), 'succeeded', 'Replacement worker B finishes same-attempt job as succeeded');
select is ((select result from public.background_jobs where id = 'b6500005-0000-4000-8000-000000000005'::uuid), '{"done": 2}'::jsonb, 'Replacement worker B persists same-attempt result');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500005-0000-4000-8000-000000000005'::uuid), 0, 'Replacement worker B finish deletes same-attempt claim row');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500005-0000-4000-8000-000000000005'::uuid), 0, 'Replacement worker B finish deletes same-attempt payload row');

-- 12. Missing-payload handling is preserved with claim_id fencing.
-- 79..88
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values ('b6500006-0000-4000-8000-000000000006'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:05+00');

insert into claims
select 9, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select is ((select job_id from claims where claim_number = 9), 'b6500006-0000-4000-8000-000000000006'::uuid, 'A job without a payload row can still be claimed');
select ok ((select payload is null from claims where claim_number = 9), 'Claiming a payload-less job returns null payload');
select is ((select state from claims where claim_number = 9), '{}'::jsonb, 'Claiming a payload-less job returns empty object state');
select ok ((select claim_id is not null from claims where claim_number = 9), 'Claiming a payload-less job returns a non-null claim_id');
select ok (
  not public.background_jobs__heartbeat ('b6500006-0000-4000-8000-000000000006'::uuid, gen_random_uuid (), 1, 1),
  'Heartbeat on a payload-less job rejects a wrong claim_id'
);
select ok (
  not public.background_jobs__heartbeat ('b6500006-0000-4000-8000-000000000006'::uuid, null, 1, 1),
  'Heartbeat on a payload-less job rejects a null claim_id'
);
select ok (
  public.background_jobs__heartbeat (
    'b6500006-0000-4000-8000-000000000006'::uuid,
    (select claim_id from claims where claim_number = 9),
    1,
    1
  ),
  'Heartbeat on a payload-less job accepts the valid claim_id'
);

select public.background_jobs__finish (
  'b6500006-0000-4000-8000-000000000006'::uuid,
  (select claim_id from claims where claim_number = 9),
  'failed',
  null,
  'invalid_payload'
);
select is ((select status::text from public.background_jobs where id = 'b6500006-0000-4000-8000-000000000006'::uuid), 'failed', 'Finishing a payload-less job sets failed status');
select is ((select error_code from public.background_jobs where id = 'b6500006-0000-4000-8000-000000000006'::uuid), 'invalid_payload', 'Finishing a payload-less job records invalid_payload error_code');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500006-0000-4000-8000-000000000006'::uuid), 0, 'Finishing a payload-less job deletes its claim row');

-- 13. Null p_claim_id is rejected safely, and rpc_background_jobs__cancel
-- invalidates the active claim.
-- 89..104
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values ('b6500007-0000-4000-8000-000000000007'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:06+00');

insert into public.background_jobs__payloads (job_id, payload)
values ('b6500007-0000-4000-8000-000000000007'::uuid, '{"stepCount": 4}'::jsonb);

insert into claims
select 10, (c.job).id, (c.job).attempt_count, c.payload, c.state, c.claim_id
from public.background_jobs__claim_next () c;

select ok (
  public.background_jobs__heartbeat (
    'b6500007-0000-4000-8000-000000000007'::uuid,
    (select claim_id from claims where claim_number = 10),
    1,
    4
  ),
  'Running job accepts heartbeat with active claim_id before null-claim checks'
);
select public.background_jobs__save_state (
  'b6500007-0000-4000-8000-000000000007'::uuid,
  (select claim_id from claims where claim_number = 10),
  '{"step": 1}'::jsonb
);

select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500007-0000-4000-8000-000000000007'::uuid), 1, 'Running job has one active claim before null-claim checks');

insert into snapshots (label, snapshot)
values ('null_claim_before', pg_temp.job_full_snapshot ('b6500007-0000-4000-8000-000000000007'::uuid));

select ok (
  not public.background_jobs__heartbeat ('b6500007-0000-4000-8000-000000000007'::uuid, null, 99, 100),
  'Heartbeat with null claim_id answers false'
);
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'null_claim_before'),
  'Heartbeat with null claim_id leaves running job, claim, and payload unchanged'
);

select public.background_jobs__save_state ('b6500007-0000-4000-8000-000000000007'::uuid, null, '{"null_claim": true}'::jsonb);
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'null_claim_before'),
  'Save state with null claim_id leaves running job, claim, and payload unchanged'
);

select public.background_jobs__release ('b6500007-0000-4000-8000-000000000007'::uuid, null, '{"null_claim": true}'::jsonb);
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'null_claim_before'),
  'Release with null claim_id leaves running job, claim, and payload unchanged'
);

select public.background_jobs__finish ('b6500007-0000-4000-8000-000000000007'::uuid, null, 'failed', '{"null_claim": true}'::jsonb, 'null_err');
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'null_claim_before'),
  'Finish with null claim_id leaves running job, claim, and payload unchanged'
);

-- Cancel the running job as its creator and verify the active claim is removed.
reset role;
select set_config('request.jwt.claims', '{"sub":"b6000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.rpc_background_jobs__cancel ('b6500007-0000-4000-8000-000000000007'::uuid);
reset role;
select set_config('request.jwt.claims', '', true);
set local role service_role;

select is ((select status::text from public.background_jobs where id = 'b6500007-0000-4000-8000-000000000007'::uuid), 'cancelled', 'Cancel marks the running job cancelled');
select ok ((select finished_at is not null from public.background_jobs where id = 'b6500007-0000-4000-8000-000000000007'::uuid), 'Cancel stamps finished_at on the running job');
select is ((select count(*)::int from public.background_jobs__claims where job_id = 'b6500007-0000-4000-8000-000000000007'::uuid), 0, 'Cancel deletes the active claim row');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500007-0000-4000-8000-000000000007'::uuid), 0, 'Cancel deletes the payload row');

insert into snapshots (label, snapshot)
values ('cancelled_after', pg_temp.job_full_snapshot ('b6500007-0000-4000-8000-000000000007'::uuid));

select ok (
  not public.background_jobs__heartbeat (
    'b6500007-0000-4000-8000-000000000007'::uuid,
    (select claim_id from claims where claim_number = 10),
    2,
    4
  ),
  'Heartbeat with the pre-cancel claim_id answers false'
);
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'cancelled_after'),
  'Heartbeat after cancel leaves the cancelled job unchanged'
);

select public.background_jobs__save_state (
  'b6500007-0000-4000-8000-000000000007'::uuid,
  (select claim_id from claims where claim_number = 10),
  '{"after_cancel": true}'::jsonb
);
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'cancelled_after'),
  'Save state after cancel leaves the cancelled job unchanged'
);

select public.background_jobs__release (
  'b6500007-0000-4000-8000-000000000007'::uuid,
  (select claim_id from claims where claim_number = 10),
  '{"after_cancel": true}'::jsonb
);
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'cancelled_after'),
  'Release after cancel leaves the cancelled job unchanged'
);

select public.background_jobs__finish (
  'b6500007-0000-4000-8000-000000000007'::uuid,
  (select claim_id from claims where claim_number = 10),
  'failed',
  '{"after_cancel": true}'::jsonb,
  'after_cancel'
);
select ok (
  pg_temp.job_snapshot_matches ('b6500007-0000-4000-8000-000000000007'::uuid, 'cancelled_after'),
  'Finish after cancel leaves the cancelled job unchanged'
);

-- 14. Each of the four service write functions has a single overload.
-- 105..108
select is (
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'background_jobs__heartbeat'
  ),
  1,
  'Exactly one public.background_jobs__heartbeat overload exists'
);
select is (
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'background_jobs__save_state'
  ),
  1,
  'Exactly one public.background_jobs__save_state overload exists'
);
select is (
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'background_jobs__finish'
  ),
  1,
  'Exactly one public.background_jobs__finish overload exists'
);
select is (
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'background_jobs__release'
  ),
  1,
  'Exactly one public.background_jobs__release overload exists'
);

reset role;

select * from finish ();

rollback;
