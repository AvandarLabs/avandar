\set ON_ERROR_STOP on

/**
 * The job server's view of a job's life: claim, heartbeat, save state,
 * release, claim again, finish, and how a claim treats stalled jobs.
 * Runs as `service_role`, the only role allowed to call these functions.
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

-- Created long ago, so they are older than anything else in the queue.
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values
  ('b6500001-0000-4000-8000-000000000001'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:00+00'),
  ('b6500002-0000-4000-8000-000000000002'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:01+00');

insert into public.background_jobs__payloads (job_id, payload)
values
  ('b6500001-0000-4000-8000-000000000001'::uuid, '{"stepCount": 2}'::jsonb),
  ('b6500002-0000-4000-8000-000000000002'::uuid, '{"stepCount": 3}'::jsonb);

create temporary table claims (claim_number integer, job_id uuid, attempt_count integer, payload jsonb, state jsonb) on commit drop;

grant all on claims to service_role;

set local role service_role;

select plan (34);

-- 1. A claim takes the oldest queued job.
insert into claims
select 1, (c.job).id, (c.job).attempt_count, c.payload, c.state
from public.background_jobs__claim_next () c;

select is ((select job_id from claims where claim_number = 1), 'b6500001-0000-4000-8000-000000000001'::uuid, 'A claim takes the oldest queued job');
select is ((select attempt_count from claims where claim_number = 1), 1, 'A claim counts an attempt');
select is ((select payload from claims where claim_number = 1), '{"stepCount": 2}'::jsonb, 'A claim returns the payload');
select is ((select state from claims where claim_number = 1), '{}'::jsonb, 'A claim returns the saved state');
select is ((select status::text from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'running', 'A claimed job is running');
select ok ((select started_at is not null and heartbeat_at is not null from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'A claim stamps started_at and heartbeat_at');

-- 2. Heartbeat and save state.
select ok (public.background_jobs__heartbeat ('b6500001-0000-4000-8000-000000000001'::uuid, 1, 2), 'A heartbeat on a running job answers true');
select is ((select array[progress_current, progress_total] from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), array[1, 2], 'A heartbeat writes progress');

select public.background_jobs__save_state ('b6500001-0000-4000-8000-000000000001'::uuid, '{"completedSteps": 1}'::jsonb);
select is ((select state from public.background_jobs__payloads where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), '{"completedSteps": 1}'::jsonb, 'Save state stores the state');

select public.background_jobs__save_state ('b6500002-0000-4000-8000-000000000002'::uuid, '{"completedSteps": 99}'::jsonb);
select is ((select state from public.background_jobs__payloads where job_id = 'b6500002-0000-4000-8000-000000000002'::uuid), '{}'::jsonb, 'Save state does not overwrite a queued job');

-- 3. Release puts the job back without counting the attempt.
select public.background_jobs__release ('b6500001-0000-4000-8000-000000000001'::uuid, '{"completedSteps": 2}'::jsonb);
select is ((select status::text || ':' || attempt_count from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'queued:0', 'Release requeues the job and takes back the attempt');
select ok ((select heartbeat_at is null from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'Release clears heartbeat_at');

select public.background_jobs__save_state ('b6500001-0000-4000-8000-000000000001'::uuid, '{"completedSteps": 99}'::jsonb);
select is ((select state from public.background_jobs__payloads where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), '{"completedSteps": 2}'::jsonb, 'Save state does not overwrite a released queued job');

select public.background_jobs__release ('b6500001-0000-4000-8000-000000000001'::uuid, '{"completedSteps": 99}'::jsonb);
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

-- 4. The released job is claimed again with its saved state.
insert into claims
select 2, (c.job).id, (c.job).attempt_count, c.payload, c.state
from public.background_jobs__claim_next () c;

select is ((select job_id from claims where claim_number = 2), 'b6500001-0000-4000-8000-000000000001'::uuid, 'The released job is claimed again first');
select is ((select payload from claims where claim_number = 2), '{"stepCount": 2}'::jsonb, 'The second claim preserves the payload after release');
select is ((select state from claims where claim_number = 2), '{"completedSteps": 2}'::jsonb, 'The second claim resumes from the state saved on release');

-- 5. Finish.
select public.background_jobs__finish ('b6500001-0000-4000-8000-000000000001'::uuid, 'succeeded', '{"located": 2}'::jsonb);
select is ((select status::text from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'succeeded', 'Finish sets the status');
select is ((select result from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), '{"located": 2}'::jsonb, 'Finish persists the result');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500001-0000-4000-8000-000000000001'::uuid), 0, 'Finish deletes the payload');
select ok (not public.background_jobs__heartbeat ('b6500001-0000-4000-8000-000000000001'::uuid, 2, 2), 'A heartbeat on a finished job answers false');

select public.background_jobs__finish ('b6500001-0000-4000-8000-000000000001'::uuid, 'failed', null, 'gave_up');
select is ((select status::text from public.background_jobs where id = 'b6500001-0000-4000-8000-000000000001'::uuid), 'succeeded', 'Finish does nothing to a job that is no longer running');

select throws_ok ($$ select public.background_jobs__finish ('b6500002-0000-4000-8000-000000000002'::uuid, 'queued') $$, '22023', null, 'Finish refuses a status that is not final');
select throws_ok ($$ select public.background_jobs__finish ('b6500002-0000-4000-8000-000000000002'::uuid, null) $$, '22023', null, 'Finish refuses a null status');

-- 6. A stalled job with attempts left is claimed again.
update public.background_jobs
set
  status = 'running',
  attempt_count = 1,
  heartbeat_at = now() - interval '3 minutes'
where
  id = 'b6500002-0000-4000-8000-000000000002'::uuid;

insert into claims
select 3, (c.job).id, (c.job).attempt_count, c.payload, c.state
from public.background_jobs__claim_next () c;

select is ((select job_id::text || ':' || attempt_count from claims where claim_number = 3), 'b6500002-0000-4000-8000-000000000002:2', 'A stalled job is claimed again with one more attempt');

-- 7. A running job with a fresh heartbeat is not claimed.
select is_empty ($$ select * from public.background_jobs__claim_next () $$, 'A job with a fresh heartbeat is left alone');

-- 8. A stalled job that used every attempt is given up.
update public.background_jobs
set
  attempt_count = 3,
  heartbeat_at = now() - interval '3 minutes'
where
  id = 'b6500002-0000-4000-8000-000000000002'::uuid;

select is_empty ($$ select * from public.background_jobs__claim_next () $$, 'A stalled job with no attempts left is not claimed');
select is ((select status::text || ':' || error_code from public.background_jobs where id = 'b6500002-0000-4000-8000-000000000002'::uuid), 'failed:gave_up', 'A stalled job with no attempts left fails with gave_up');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500002-0000-4000-8000-000000000002'::uuid), 0, 'A stalled job given up by claim_next deletes its payload');

-- 9. Finish as failed persists status, error_code, finished_at, and deletes
-- the payload.
insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
values ('b6500003-0000-4000-8000-000000000003'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:02+00');

insert into public.background_jobs__payloads (job_id, payload)
values ('b6500003-0000-4000-8000-000000000003'::uuid, '{"stepCount": 1}'::jsonb);

insert into claims
select 4, (c.job).id, (c.job).attempt_count, c.payload, c.state
from public.background_jobs__claim_next () c;

select throws_ok ($$ select public.background_jobs__finish ('b6500003-0000-4000-8000-000000000003'::uuid, null) $$, '22023', null, 'Finish refuses a null status on a running job');

select public.background_jobs__finish ('b6500003-0000-4000-8000-000000000003'::uuid, 'failed', null, 'provider_error');
select is ((select status::text from public.background_jobs where id = 'b6500003-0000-4000-8000-000000000003'::uuid), 'failed', 'Finish sets failed status on a running job');
select is ((select error_code from public.background_jobs where id = 'b6500003-0000-4000-8000-000000000003'::uuid), 'provider_error', 'Finish persists error_code for a failed job');
select ok ((select finished_at is not null from public.background_jobs where id = 'b6500003-0000-4000-8000-000000000003'::uuid), 'Finish stamps finished_at for a failed job');
select is ((select count(*)::int from public.background_jobs__payloads where job_id = 'b6500003-0000-4000-8000-000000000003'::uuid), 0, 'Finish deletes the payload for a failed job');

reset role;

select * from finish ();

rollback;
