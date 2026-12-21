\set ON_ERROR_STOP on

/**
 * RLS, table privileges, and function privileges for `background_jobs`,
 * `background_jobs__payloads`, `background_jobs__claims`, and
 * `rpc_background_jobs__cancel`.
 *
 *   creator: SELECT their own jobs while a current member of the job's
 *     workspace (counts-only metadata, never payloads or claims)
 *   dataset reader: SELECT jobs on datasets they may select under hardened
 *     dataset RLS (so a Global Editor without an explicit share reads 0 rows
 *     on another owner's unrestricted dataset)
 *   offboarded member: 0 rows once removed from `workspace_memberships`,
 *     whether they belong to zero workspaces or to another workspace
 *   everyone signed in: no INSERT, UPDATE, or DELETE on jobs, no access to
 *     payloads or claims at all, no EXECUTE on `background_jobs__*`
 *     functions, and EXECUTE on `rpc_background_jobs__cancel`
 *   anon: no access to jobs, payloads, claims, `background_jobs__*`
 *     functions, or `rpc_background_jobs__cancel`
 */
begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
values
  ('b0000001-0000-4000-8000-000000000001'::uuid, 'jobs_owner@test.dev', 'authenticated', 'authenticated'),
  ('b0000002-0000-4000-8000-000000000002'::uuid, 'jobs_viewer@test.dev', 'authenticated', 'authenticated'),
  ('b0000003-0000-4000-8000-000000000003'::uuid, 'jobs_editor@test.dev', 'authenticated', 'authenticated'),
  ('b0000004-0000-4000-8000-000000000004'::uuid, 'jobs_outsider@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('b1000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid, 'jobs rls ws', 'jobs-rls-ws'),
  ('b1000002-0000-4000-8000-000000000002'::uuid, 'b0000004-0000-4000-8000-000000000004'::uuid, 'jobs other ws', 'jobs-other-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('b2000001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid),
  ('b2000002-0000-4000-8000-000000000002'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000002-0000-4000-8000-000000000002'::uuid),
  ('b2000003-0000-4000-8000-000000000003'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000003-0000-4000-8000-000000000003'::uuid),
  ('b2000004-0000-4000-8000-000000000004'::uuid, 'b1000002-0000-4000-8000-000000000002'::uuid, 'b0000004-0000-4000-8000-000000000004'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('b3000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b2000001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
  ('b3000002-0000-4000-8000-000000000002'::uuid, 'b0000002-0000-4000-8000-000000000002'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b2000002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('b3000003-0000-4000-8000-000000000003'::uuid, 'b0000003-0000-4000-8000-000000000003'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b2000003-0000-4000-8000-000000000003'::uuid, 'Editor', 'Editor'),
  ('b3000004-0000-4000-8000-000000000004'::uuid, 'b0000004-0000-4000-8000-000000000004'::uuid, 'b1000002-0000-4000-8000-000000000002'::uuid, 'b2000004-0000-4000-8000-000000000004'::uuid, 'Outsider', 'Outsider')
on conflict (id) do nothing;

-- The viewer gets Global Viewer, the editor Global Editor. The owner owns
-- the workspace.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'b1000001-0000-4000-8000-000000000001'::uuid and
  wm.user_id <> 'b0000001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'b0000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

-- An unrestricted dataset owned by the workspace owner, and a restricted one
-- that app roles do not reach.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('b4500001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid, 'b3000001-0000-4000-8000-000000000001'::uuid, 'Open list', 'csv_file'::public.datasets__source_type, false),
  ('b4500002-0000-4000-8000-000000000002'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid, 'b3000001-0000-4000-8000-000000000001'::uuid, 'Restricted list', 'csv_file'::public.datasets__source_type, true)
on conflict (id) do nothing;

-- The owner's job on the open dataset, the editor's job on the restricted
-- one, and two dataset-less jobs (one by the owner, one by the editor).
insert into public.background_jobs (id, workspace_id, created_by, job_type, dataset_id)
values
  ('b5000001-0000-4000-8000-000000000001'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'b4500001-0000-4000-8000-000000000001'::uuid),
  ('b5000002-0000-4000-8000-000000000002'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000003-0000-4000-8000-000000000003'::uuid, 'geocode_dataset', 'b4500002-0000-4000-8000-000000000002'::uuid),
  ('b5000003-0000-4000-8000-000000000003'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', null),
  ('b5000004-0000-4000-8000-000000000004'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid, 'b0000003-0000-4000-8000-000000000003'::uuid, 'geocode_dataset', null);

insert into public.background_jobs__payloads (job_id, payload)
values
  ('b5000001-0000-4000-8000-000000000001'::uuid, '{"stepCount": 1}'::jsonb),
  ('b5000002-0000-4000-8000-000000000002'::uuid, '{"stepCount": 1}'::jsonb),
  ('b5000003-0000-4000-8000-000000000003'::uuid, '{"stepCount": 1}'::jsonb),
  ('b5000004-0000-4000-8000-000000000004'::uuid, '{"stepCount": 1}'::jsonb);

insert into public.background_jobs__claims (job_id, claim_id)
values
  ('b5000001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid),
  ('b5000002-0000-4000-8000-000000000002'::uuid, 'b6000002-0000-4000-8000-000000000002'::uuid);

/**
 * Counts the jobs with one id that a user can read.
 */
create function pg_temp.visible_jobs (p_user_id uuid, p_job_id uuid) returns integer language plpgsql as $$
declare
  v_count integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*)::int into v_count
  from public.background_jobs
  where id = p_job_id;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v_count;
end;
$$;

/**
 * Counts the jobs in one workspace that a user can read.
 */
create function pg_temp.visible_workspace_jobs (p_user_id uuid, p_workspace_id uuid) returns integer language plpgsql as $$
declare
  v_count integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*)::int into v_count
  from public.background_jobs
  where workspace_id = p_workspace_id;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v_count;
end;
$$;

select plan (40);

-- 1.
select is (
  pg_temp.visible_jobs ('b0000001-0000-4000-8000-000000000001'::uuid, 'b5000001-0000-4000-8000-000000000001'::uuid),
  1,
  'The creator reads their job on an open dataset'
);

-- 2.
select is (
  pg_temp.visible_jobs ('b0000002-0000-4000-8000-000000000002'::uuid, 'b5000001-0000-4000-8000-000000000001'::uuid),
  1,
  'A viewer of the open dataset reads a job on it'
);

-- 3. Global Editor without an explicit share cannot select another owner's
-- unrestricted dataset, so they must not see its jobs either.
select is (
  pg_temp.visible_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b5000001-0000-4000-8000-000000000001'::uuid),
  0,
  'A non-creator Global Editor without a share reads 0 rows on another owner''s unrestricted dataset'
);

-- 4.
select is (
  pg_temp.visible_jobs ('b0000004-0000-4000-8000-000000000004'::uuid, 'b5000001-0000-4000-8000-000000000001'::uuid),
  0,
  'A user outside the workspace reads nothing on an open dataset'
);

-- 5.
select is (
  pg_temp.visible_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b5000002-0000-4000-8000-000000000002'::uuid),
  1,
  'The creator reads their job on a restricted dataset'
);

-- 6.
select is (
  pg_temp.visible_jobs ('b0000001-0000-4000-8000-000000000001'::uuid, 'b5000002-0000-4000-8000-000000000002'::uuid),
  1,
  'The dataset owner reads a job on their restricted dataset'
);

-- 7.
select is (
  pg_temp.visible_jobs ('b0000002-0000-4000-8000-000000000002'::uuid, 'b5000002-0000-4000-8000-000000000002'::uuid),
  0,
  'A viewer who cannot read the restricted dataset does not read its job'
);

-- 8.
select is (
  pg_temp.visible_jobs ('b0000004-0000-4000-8000-000000000004'::uuid, 'b5000002-0000-4000-8000-000000000002'::uuid),
  0,
  'A user outside the workspace reads nothing on a restricted dataset'
);

-- 9.
select is (
  pg_temp.visible_jobs ('b0000001-0000-4000-8000-000000000001'::uuid, 'b5000003-0000-4000-8000-000000000003'::uuid),
  1,
  'The creator reads their job when dataset_id is null'
);

-- 10.
select is (
  pg_temp.visible_jobs ('b0000002-0000-4000-8000-000000000002'::uuid, 'b5000003-0000-4000-8000-000000000003'::uuid),
  0,
  'Another workspace member cannot read a job with null dataset_id'
);

-- 11.
select is (
  pg_temp.visible_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b5000004-0000-4000-8000-000000000004'::uuid),
  1,
  'The editor creator reads their dataset-less job while a workspace member'
);

-- 12. Explicitly sharing the dataset at editor grants read access to its job.
insert into public.resource_shares (
  workspace_id,
  resource_type,
  resource_id,
  principal_type,
  principal_id,
  role
)
values (
  'b1000001-0000-4000-8000-000000000001'::uuid,
  'dataset'::public.resource_type,
  'b4500001-0000-4000-8000-000000000001'::uuid,
  'user'::public.share_principal_type,
  'b0000003-0000-4000-8000-000000000003'::uuid,
  'editor'::public.role_level
);

select is (
  pg_temp.visible_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b5000001-0000-4000-8000-000000000001'::uuid),
  1,
  'An explicitly shared editor reads a job on the shared dataset'
);

-- 13.
select throws_ok (
  $t13$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"b0000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  insert into public.background_jobs (workspace_id, created_by, job_type)
  values ('b1000001-0000-4000-8000-000000000001'::uuid, 'b0000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset');
  $t13$,
  '42501',
  null,
  'Signed-in users cannot insert jobs'
);
reset role;

-- 14.
select throws_ok (
  $t14$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"b0000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  update public.background_jobs set progress_current = 1 where id = 'b5000001-0000-4000-8000-000000000001'::uuid;
  $t14$,
  '42501',
  null,
  'Signed-in users cannot update jobs'
);
reset role;

-- 15.
select throws_ok (
  $t15$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"b0000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  delete from public.background_jobs where id = 'b5000001-0000-4000-8000-000000000001'::uuid;
  $t15$,
  '42501',
  null,
  'Signed-in users cannot delete jobs'
);
reset role;

-- 16.
select throws_ok (
  $t16$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"b0000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  select payload from public.background_jobs__payloads;
  $t16$,
  '42501',
  null,
  'Signed-in users (including workspace owner and creator) cannot read payloads'
);
reset role;

-- 17.
select throws_ok (
  $t17$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"b0000003-0000-4000-8000-000000000003","role":"authenticated"}', true);
  select payload from public.background_jobs__payloads where job_id = 'b5000002-0000-4000-8000-000000000002'::uuid;
  $t17$,
  '42501',
  null,
  'A job creator on a restricted dataset cannot read its payload'
);
reset role;

-- 18.
select throws_ok (
  $t18$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"b0000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  select claim_id from public.background_jobs__claims;
  $t18$,
  '42501',
  null,
  'Signed-in users (including workspace owner and creator) cannot read claims'
);
reset role;

-- 19.
select throws_ok (
  $t19$
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"b0000003-0000-4000-8000-000000000003","role":"authenticated"}', true);
  select claim_id from public.background_jobs__claims where job_id = 'b5000002-0000-4000-8000-000000000002'::uuid;
  $t19$,
  '42501',
  null,
  'A job creator on a restricted dataset cannot read its claim'
);
reset role;

-- 20.
select set_config('request.jwt.claims', '', true);

select throws_ok (
  $t20$
  set local role anon;
  select id from public.background_jobs;
  $t20$,
  '42501',
  null,
  'Anon cannot read jobs'
);
reset role;

-- 21.
select set_config('request.jwt.claims', '', true);

select throws_ok (
  $t21$
  set local role anon;
  select payload from public.background_jobs__payloads;
  $t21$,
  '42501',
  null,
  'Anon cannot read payloads'
);
reset role;

-- 22.
select set_config('request.jwt.claims', '', true);

select throws_ok (
  $t22$
  set local role anon;
  select claim_id from public.background_jobs__claims;
  $t22$,
  '42501',
  null,
  'Anon cannot read claims'
);
reset role;

-- Remove the editor from the workspace while retaining their auth.users
-- identity. Deleting the membership cascades to user_profiles via
-- membership_id, while their background_jobs rows remain intact.
delete from public.workspace_memberships
where
  workspace_id = 'b1000001-0000-4000-8000-000000000001'::uuid and
  user_id = 'b0000003-0000-4000-8000-000000000003'::uuid;

-- 23.
select is (
  (
    select count(*)::int
    from auth.users
    where id = 'b0000003-0000-4000-8000-000000000003'::uuid
  ),
  1,
  'Offboarded creator still exists in auth.users'
);

-- 24.
select is (
  (
    select count(*)::int
    from public.background_jobs
    where
      id in (
        'b5000002-0000-4000-8000-000000000002'::uuid,
        'b5000004-0000-4000-8000-000000000004'::uuid
      ) and
      status = 'queued'
  ),
  2,
  'Offboarded creator''s dataset-backed and dataset-less jobs remain queued'
);

-- 25.
select is (
  pg_temp.visible_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b5000002-0000-4000-8000-000000000002'::uuid),
  0,
  'An offboarded creator reads 0 rows on their dataset-backed job'
);

-- 26.
select is (
  pg_temp.visible_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b5000004-0000-4000-8000-000000000004'::uuid),
  0,
  'An offboarded creator reads 0 rows on their dataset-less job'
);

-- 27.
select is (
  pg_temp.visible_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b5000001-0000-4000-8000-000000000001'::uuid),
  0,
  'An offboarded member reads 0 rows on a previously shared dataset''s job'
);

-- Give the offboarded creator membership in a second workspace so they are no
-- longer a zero-workspace user, and confirm former-workspace jobs stay hidden.
insert into public.workspace_memberships (id, workspace_id, user_id)
values (
  'b2000005-0000-4000-8000-000000000005'::uuid,
  'b1000002-0000-4000-8000-000000000002'::uuid,
  'b0000003-0000-4000-8000-000000000003'::uuid
);

-- 28.
select is (
  pg_temp.visible_workspace_jobs ('b0000003-0000-4000-8000-000000000003'::uuid, 'b1000001-0000-4000-8000-000000000001'::uuid),
  0,
  'An offboarded creator who belongs to another workspace reads 0 rows from their former workspace'
);

-- 29.
select ok (
  not has_function_privilege ('authenticated', 'public.background_jobs__claim_next()', 'execute'),
  'Signed-in users cannot execute background_jobs__claim_next'
);

-- 30.
select ok (
  not has_function_privilege ('authenticated', 'public.background_jobs__heartbeat(uuid, uuid, integer, integer)', 'execute'),
  'Signed-in users cannot execute background_jobs__heartbeat'
);

-- 31.
select ok (
  not has_function_privilege ('authenticated', 'public.background_jobs__save_state(uuid, uuid, jsonb)', 'execute'),
  'Signed-in users cannot execute background_jobs__save_state'
);

-- 32.
select ok (
  not has_function_privilege (
    'authenticated',
    'public.background_jobs__finish(uuid, uuid, public.background_jobs__status, jsonb, text)',
    'execute'
  ),
  'Signed-in users cannot execute background_jobs__finish'
);

-- 33.
select ok (
  not has_function_privilege ('authenticated', 'public.background_jobs__release(uuid, uuid, jsonb)', 'execute'),
  'Signed-in users cannot execute background_jobs__release'
);

-- 34.
select ok (
  not has_function_privilege ('anon', 'public.background_jobs__claim_next()', 'execute'),
  'Anon cannot execute background_jobs__claim_next'
);

-- 35.
select ok (
  not has_function_privilege ('anon', 'public.background_jobs__heartbeat(uuid, uuid, integer, integer)', 'execute'),
  'Anon cannot execute background_jobs__heartbeat'
);

-- 36.
select ok (
  not has_function_privilege ('anon', 'public.background_jobs__save_state(uuid, uuid, jsonb)', 'execute'),
  'Anon cannot execute background_jobs__save_state'
);

-- 37.
select ok (
  not has_function_privilege (
    'anon',
    'public.background_jobs__finish(uuid, uuid, public.background_jobs__status, jsonb, text)',
    'execute'
  ),
  'Anon cannot execute background_jobs__finish'
);

-- 38.
select ok (
  not has_function_privilege ('anon', 'public.background_jobs__release(uuid, uuid, jsonb)', 'execute'),
  'Anon cannot execute background_jobs__release'
);

-- 39.
select ok (
  not has_function_privilege ('anon', 'public.rpc_background_jobs__cancel(uuid)', 'execute'),
  'Anon cannot execute rpc_background_jobs__cancel'
);

-- 40.
select ok (
  has_function_privilege ('authenticated', 'public.rpc_background_jobs__cancel(uuid)', 'execute'),
  'Signed-in users can execute rpc_background_jobs__cancel'
);

select * from finish ();

rollback;
