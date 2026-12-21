\set ON_ERROR_STOP on

/**
 * Two job servers claiming at the same moment never take the same job.
 *
 * Session A claims and keeps its transaction open, so it still holds the
 * row lock on the job it took. Session B then claims. `SKIP LOCKED` must
 * make B take the next job instead of waiting for A or taking A's job. Each
 * claim session has a 5 second statement timeout, so a claim that waits on
 * a lock fails the test instead of hanging it.
 *
 * Fixture rows are committed through a separate connection, because a
 * second session cannot see this transaction's uncommitted rows. They are
 * deleted at the end, and before setup in case an earlier run stopped early.
 */
begin;

set search_path to extensions, public;

create extension if not exists dblink with schema extensions;

/**
 * Builds a connection string to the current database for `dblink`.
 */
create function pg_temp.connection_string () returns text language sql as $$
  -- Uses inet_server_addr() instead of 127.0.0.1: local loopback uses trust
  -- auth, which Postgres rejects for non-superuser dblink connections.
  select format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(),
    host(inet_server_addr()),
    inet_server_port()
  );
$$;

/**
 * Returns SQL that deletes the committed fixtures. Workspace first: its jobs
 * and role groups cascade with it. Then the user's analytics events, which
 * would otherwise outlive the user.
 */
create function pg_temp.fixture_cleanup_sql () returns text language sql as $$
  select $cleanup$
    delete from public.workspaces where id = 'c0c10001-0000-4000-8000-000000000001'::uuid;
    delete from public.usage_analytics_events where user_id = 'c0c00001-0000-4000-8000-000000000001'::uuid;
    delete from auth.users where id = 'c0c00001-0000-4000-8000-000000000001'::uuid;
  $cleanup$;
$$;

select dblink_connect ('setup', pg_temp.connection_string ());

select dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());

-- Created long ago, so they are the two oldest jobs in the queue.
select dblink_exec ('setup', $setup$
  insert into auth.users (id, email, aud, role)
  values ('c0c00001-0000-4000-8000-000000000001'::uuid, 'jobs_concurrency@test.dev', 'authenticated', 'authenticated');

  insert into public.workspaces (id, owner_id, name, slug)
  values ('c0c10001-0000-4000-8000-000000000001'::uuid, 'c0c00001-0000-4000-8000-000000000001'::uuid, 'jobs concurrency ws', 'jobs-concurrency-ws');

  insert into public.background_jobs (id, workspace_id, created_by, job_type, created_at)
  values
    ('c0c50001-0000-4000-8000-000000000001'::uuid, 'c0c10001-0000-4000-8000-000000000001'::uuid, 'c0c00001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:00+00'),
    ('c0c50002-0000-4000-8000-000000000002'::uuid, 'c0c10001-0000-4000-8000-000000000001'::uuid, 'c0c00001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', '2000-01-01 00:00:01+00');

  insert into public.background_jobs__payloads (job_id, payload)
  values
    ('c0c50001-0000-4000-8000-000000000001'::uuid, '{"stepCount": 1}'::jsonb),
    ('c0c50002-0000-4000-8000-000000000002'::uuid, '{"stepCount": 1}'::jsonb);
$setup$);

select dblink_connect ('claim_a', pg_temp.connection_string ());
select dblink_connect ('claim_b', pg_temp.connection_string ());

select dblink_exec ('claim_a', 'begin; set local role service_role; set local statement_timeout = ''5s'';');
select dblink_exec ('claim_b', 'begin; set local role service_role; set local statement_timeout = ''5s'';');

create temporary table claimed_jobs (claimer text, job_id uuid) on commit drop;

insert into claimed_jobs
select 'a', claimed.job_id
from dblink ('claim_a', 'select (job).id from public.background_jobs__claim_next ()') as claimed (job_id uuid);

insert into claimed_jobs
select 'b', claimed.job_id
from dblink ('claim_b', 'select (job).id from public.background_jobs__claim_next ()') as claimed (job_id uuid);

select plan (4);

select is ((select count(*)::int from claimed_jobs), 2, 'Both claims took a job');
select is ((select count(distinct job_id)::int from claimed_jobs), 2, 'The two claims took different jobs');
select is ((select job_id from claimed_jobs where claimer = 'a'), 'c0c50001-0000-4000-8000-000000000001'::uuid, 'The first claim took the oldest job');
select is ((select job_id from claimed_jobs where claimer = 'b'), 'c0c50002-0000-4000-8000-000000000002'::uuid, 'The second claim skipped the locked job and took the next one');

select dblink_exec ('claim_a', 'rollback');
select dblink_exec ('claim_b', 'rollback');
select dblink_disconnect ('claim_a');
select dblink_disconnect ('claim_b');

select dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());
select dblink_disconnect ('setup');

select * from finish ();

rollback;
