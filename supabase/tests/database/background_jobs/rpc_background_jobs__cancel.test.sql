\set ON_ERROR_STOP on

/**
 * Who may cancel a background job, and what a cancel changes.
 *
 *   creator: may cancel while a current member of the job's workspace, even
 *     without dataset visibility or when `dataset_id` is null
 *   shared dataset editor: may cancel once granted an explicit editor share
 *   unshared Global Editor, viewer, outsider, offboarded creator, or a
 *     missing job: refused with identical `42501` and `hint =
 *     'cancel_not_allowed'`, leaving status and payload untouched
 */
begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
values
  ('b7000001-0000-4000-8000-000000000001'::uuid, 'cancel_owner@test.dev', 'authenticated', 'authenticated'),
  ('b7000002-0000-4000-8000-000000000002'::uuid, 'cancel_viewer@test.dev', 'authenticated', 'authenticated'),
  ('b7000003-0000-4000-8000-000000000003'::uuid, 'cancel_editor@test.dev', 'authenticated', 'authenticated'),
  ('b7000004-0000-4000-8000-000000000004'::uuid, 'cancel_outsider@test.dev', 'authenticated', 'authenticated'),
  ('b7000005-0000-4000-8000-000000000005'::uuid, 'cancel_offboard_zero@test.dev', 'authenticated', 'authenticated'),
  ('b7000006-0000-4000-8000-000000000006'::uuid, 'cancel_offboard_multi@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'cancel ws', 'cancel-ws'),
  ('b7100002-0000-4000-8000-000000000002'::uuid, 'b7000004-0000-4000-8000-000000000004'::uuid, 'cancel other ws', 'cancel-other-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('b7200001-0000-4000-8000-000000000001'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid),
  ('b7200002-0000-4000-8000-000000000002'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000002-0000-4000-8000-000000000002'::uuid),
  ('b7200003-0000-4000-8000-000000000003'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000003-0000-4000-8000-000000000003'::uuid),
  ('b7200004-0000-4000-8000-000000000004'::uuid, 'b7100002-0000-4000-8000-000000000002'::uuid, 'b7000004-0000-4000-8000-000000000004'::uuid),
  ('b7200005-0000-4000-8000-000000000005'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000005-0000-4000-8000-000000000005'::uuid),
  ('b7200006-0000-4000-8000-000000000006'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000006-0000-4000-8000-000000000006'::uuid),
  ('b7200007-0000-4000-8000-000000000007'::uuid, 'b7100002-0000-4000-8000-000000000002'::uuid, 'b7000006-0000-4000-8000-000000000006'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('b7300001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7200001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
  ('b7300002-0000-4000-8000-000000000002'::uuid, 'b7000002-0000-4000-8000-000000000002'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('b7300003-0000-4000-8000-000000000003'::uuid, 'b7000003-0000-4000-8000-000000000003'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7200003-0000-4000-8000-000000000003'::uuid, 'Editor', 'Editor'),
  ('b7300004-0000-4000-8000-000000000004'::uuid, 'b7000004-0000-4000-8000-000000000004'::uuid, 'b7100002-0000-4000-8000-000000000002'::uuid, 'b7200004-0000-4000-8000-000000000004'::uuid, 'Outsider', 'Outsider'),
  ('b7300005-0000-4000-8000-000000000005'::uuid, 'b7000005-0000-4000-8000-000000000005'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7200005-0000-4000-8000-000000000005'::uuid, 'Offboard Zero', 'Offboard Zero'),
  ('b7300006-0000-4000-8000-000000000006'::uuid, 'b7000006-0000-4000-8000-000000000006'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7200006-0000-4000-8000-000000000006'::uuid, 'Offboard Multi', 'Offboard Multi'),
  ('b7300007-0000-4000-8000-000000000007'::uuid, 'b7000006-0000-4000-8000-000000000006'::uuid, 'b7100002-0000-4000-8000-000000000002'::uuid, 'b7200007-0000-4000-8000-000000000007'::uuid, 'Offboard Multi', 'Offboard Multi')
on conflict (id) do nothing;

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'b7100001-0000-4000-8000-000000000001'::uuid and
  wm.user_id <> 'b7000001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'b7000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'b7100002-0000-4000-8000-000000000002'::uuid and
  wm.user_id = 'b7000006-0000-4000-8000-000000000006'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = 'Global Viewer';

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('b7450001-0000-4000-8000-000000000001'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'b7300001-0000-4000-8000-000000000001'::uuid, 'Open list', 'csv_file'::public.datasets__source_type, false),
  ('b7450002-0000-4000-8000-000000000002'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'b7300001-0000-4000-8000-000000000001'::uuid, 'Restricted list', 'csv_file'::public.datasets__source_type, true)
on conflict (id) do nothing;

-- Fixture jobs in b7100001:
--   1: owner, queued, open dataset
--   2: owner, running, open dataset
--   3: owner, queued, restricted dataset
--   4: viewer, queued, open dataset
--   5: editor, queued, restricted dataset (unreadable to editor)
--   6: viewer, queued, no dataset
--   7: owner, succeeded, open dataset (already finished)
--   8: offboard-zero creator, queued, open dataset
--   9: offboard-zero creator, running, no dataset
--  10: offboard-multi creator, queued, open dataset
--  11: offboard-multi creator, running, no dataset
insert into public.background_jobs (
  id,
  workspace_id,
  created_by,
  job_type,
  dataset_id,
  status,
  attempt_count,
  started_at,
  heartbeat_at,
  finished_at
)
values
  ('b7500001-0000-4000-8000-000000000001'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'b7450001-0000-4000-8000-000000000001'::uuid, 'queued', 0, null, null, null),
  ('b7500002-0000-4000-8000-000000000002'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'b7450001-0000-4000-8000-000000000001'::uuid, 'running', 1, now(), now(), null),
  ('b7500003-0000-4000-8000-000000000003'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'b7450002-0000-4000-8000-000000000002'::uuid, 'queued', 0, null, null, null),
  ('b7500004-0000-4000-8000-000000000004'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000002-0000-4000-8000-000000000002'::uuid, 'geocode_dataset', 'b7450001-0000-4000-8000-000000000001'::uuid, 'queued', 0, null, null, null),
  ('b7500005-0000-4000-8000-000000000005'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000003-0000-4000-8000-000000000003'::uuid, 'geocode_dataset', 'b7450002-0000-4000-8000-000000000002'::uuid, 'queued', 0, null, null, null),
  ('b7500006-0000-4000-8000-000000000006'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000002-0000-4000-8000-000000000002'::uuid, 'geocode_dataset', null, 'queued', 0, null, null, null),
  ('b7500007-0000-4000-8000-000000000007'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'b7450001-0000-4000-8000-000000000001'::uuid, 'succeeded', 1, '2026-01-01 00:00:00+00'::timestamptz, '2026-01-01 00:00:00+00'::timestamptz, '2026-01-01 00:00:00+00'::timestamptz),
  ('b7500008-0000-4000-8000-000000000008'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000005-0000-4000-8000-000000000005'::uuid, 'geocode_dataset', 'b7450001-0000-4000-8000-000000000001'::uuid, 'queued', 0, null, null, null),
  ('b7500009-0000-4000-8000-000000000009'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000005-0000-4000-8000-000000000005'::uuid, 'geocode_dataset', null, 'running', 1, now(), now(), null),
  ('b7500010-0000-4000-8000-000000000010'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000006-0000-4000-8000-000000000006'::uuid, 'geocode_dataset', 'b7450001-0000-4000-8000-000000000001'::uuid, 'queued', 0, null, null, null),
  ('b7500011-0000-4000-8000-000000000011'::uuid, 'b7100001-0000-4000-8000-000000000001'::uuid, 'b7000006-0000-4000-8000-000000000006'::uuid, 'geocode_dataset', null, 'running', 1, now(), now(), null);

insert into public.background_jobs__payloads (job_id, payload)
values
  ('b7500001-0000-4000-8000-000000000001'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500002-0000-4000-8000-000000000002'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500003-0000-4000-8000-000000000003'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500004-0000-4000-8000-000000000004'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500005-0000-4000-8000-000000000005'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500006-0000-4000-8000-000000000006'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500008-0000-4000-8000-000000000008'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500009-0000-4000-8000-000000000009'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500010-0000-4000-8000-000000000010'::uuid, '{"stepCount": 1}'::jsonb),
  ('b7500011-0000-4000-8000-000000000011'::uuid, '{"stepCount": 1}'::jsonb);

/**
 * Expected error tuple for every refused or missing cancel call.
 */
create function pg_temp.expected_refusal () returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'sqlstate', '42501',
    'hint', 'cancel_not_allowed',
    'message', 'Only the person who started a job or an editor of its dataset can cancel it'
  );
$$;

/**
 * Calls `rpc_background_jobs__cancel` as one signed-in user and captures
 * its `(sqlstate, hint, message)` error tuple, or null when it succeeds.
 */
create function pg_temp.cancel_error (p_user_id uuid, p_job_id uuid) returns jsonb language plpgsql as $$
declare
  v_sqlstate text;
  v_hint text;
  v_message text;
begin
  perform set_config(
    'request.jwt.claims',
    case
      when p_user_id is null then json_build_object('role', 'authenticated')::text
      else json_build_object('sub', p_user_id, 'role', 'authenticated')::text
    end,
    true
  );
  set local role authenticated;
  perform public.rpc_background_jobs__cancel (p_job_id);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return null;
exception
  when others then
    get stacked diagnostics
      v_sqlstate = returned_sqlstate,
      v_hint = pg_exception_hint,
      v_message = message_text;
    reset role;
    perform set_config('request.jwt.claims', '', true);
    return jsonb_build_object(
      'sqlstate', v_sqlstate,
      'hint', v_hint,
      'message', v_message
    );
end;
$$;

/**
 * Calls `rpc_background_jobs__cancel` as one signed-in user and clears
 * session claims on exit.
 */
create function pg_temp.cancel_as (p_user_id uuid, p_job_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.rpc_background_jobs__cancel (p_job_id);
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

/**
 * Reads a job's status as the table owner.
 */
create function pg_temp.job_status (p_job_id uuid) returns text language sql as $$
  select status::text from public.background_jobs where id = p_job_id;
$$;

/**
 * Counts payload rows remaining for a job as the table owner.
 */
create function pg_temp.payload_count (p_job_id uuid) returns integer language sql as $$
  select count(*)::int from public.background_jobs__payloads where job_id = p_job_id;
$$;

create temporary table saved_timestamps (label text primary key, finished_at timestamptz) on commit drop;

select plan (53);

-- 1. Baseline refusal for a missing job. Every denial below must match it.
select is (
  pg_temp.cancel_error ('b7000003-0000-4000-8000-000000000003'::uuid, 'b7599999-0000-4000-8000-000000000099'::uuid),
  pg_temp.expected_refusal (),
  'A missing job raises 42501 with hint cancel_not_allowed'
);

-- 2.
select is (
  pg_temp.cancel_error ('b7000002-0000-4000-8000-000000000002'::uuid, 'b7500001-0000-4000-8000-000000000001'::uuid),
  pg_temp.expected_refusal (),
  'A dataset viewer cannot cancel someone else''s job (identical to missing job)'
);

-- 3.
select is (
  pg_temp.cancel_error ('b7000004-0000-4000-8000-000000000004'::uuid, 'b7500001-0000-4000-8000-000000000001'::uuid),
  pg_temp.expected_refusal (),
  'A user outside the workspace cannot cancel (identical to missing job)'
);

-- 4. A non-creator Global Editor without an explicit share cannot select
-- another owner's unrestricted dataset, so cancel must be refused too.
select is (
  pg_temp.cancel_error ('b7000003-0000-4000-8000-000000000003'::uuid, 'b7500001-0000-4000-8000-000000000001'::uuid),
  pg_temp.expected_refusal (),
  'A non-creator Global Editor without a share cannot cancel an unrestricted dataset job'
);

-- 5.
select is (
  pg_temp.job_status ('b7500001-0000-4000-8000-000000000001'::uuid),
  'queued',
  'Refused cancels leave the unrestricted dataset job queued'
);

-- 6.
select is (
  pg_temp.payload_count ('b7500001-0000-4000-8000-000000000001'::uuid),
  1,
  'Refused cancels leave the unrestricted dataset job payload intact'
);

-- 7.
select is (
  pg_temp.cancel_error ('b7000003-0000-4000-8000-000000000003'::uuid, 'b7500003-0000-4000-8000-000000000003'::uuid),
  pg_temp.expected_refusal (),
  'An editor without a share cannot cancel a restricted dataset job'
);

-- 8.
select is (
  pg_temp.job_status ('b7500003-0000-4000-8000-000000000003'::uuid),
  'queued',
  'Refused cancel leaves the restricted dataset job queued'
);

-- 9.
select is (
  pg_temp.payload_count ('b7500003-0000-4000-8000-000000000003'::uuid),
  1,
  'Refused cancel leaves the restricted dataset job payload intact'
);

-- 10.
select is (
  pg_temp.cancel_error ('b7000001-0000-4000-8000-000000000001'::uuid, 'b7500006-0000-4000-8000-000000000006'::uuid),
  pg_temp.expected_refusal (),
  'Another workspace member cannot cancel someone else''s dataset-less job'
);

-- 11.
select is (
  pg_temp.job_status ('b7500006-0000-4000-8000-000000000006'::uuid),
  'queued',
  'Refused cancel leaves the dataset-less job queued'
);

-- 12.
select is (
  pg_temp.payload_count ('b7500006-0000-4000-8000-000000000006'::uuid),
  1,
  'Refused cancel leaves the dataset-less job payload intact'
);

-- Grant the editor an explicit editor share on the open dataset.
insert into public.resource_shares (
  workspace_id,
  resource_type,
  resource_id,
  principal_type,
  principal_id,
  role
)
values (
  'b7100001-0000-4000-8000-000000000001'::uuid,
  'dataset'::public.resource_type,
  'b7450001-0000-4000-8000-000000000001'::uuid,
  'user'::public.share_principal_type,
  'b7000003-0000-4000-8000-000000000003'::uuid,
  'editor'::public.role_level
);

-- 13.
select lives_ok (
  $$ select pg_temp.cancel_as ('b7000003-0000-4000-8000-000000000003'::uuid, 'b7500001-0000-4000-8000-000000000001'::uuid) $$,
  'An explicitly shared dataset editor can cancel the job'
);

-- 14.
select is (
  pg_temp.job_status ('b7500001-0000-4000-8000-000000000001'::uuid),
  'cancelled',
  'Cancel sets the status to cancelled'
);

-- 15.
select ok (
  (
    select finished_at is not null
    from public.background_jobs
    where id = 'b7500001-0000-4000-8000-000000000001'::uuid
  ),
  'Cancel stamps finished_at'
);

-- 16.
select is (
  pg_temp.payload_count ('b7500001-0000-4000-8000-000000000001'::uuid),
  0,
  'Cancel deletes the payload'
);

-- 17.
select lives_ok (
  $$ select pg_temp.cancel_as ('b7000001-0000-4000-8000-000000000001'::uuid, 'b7500002-0000-4000-8000-000000000002'::uuid) $$,
  'The creator can cancel a running job'
);

-- 18.
select is (
  pg_temp.job_status ('b7500002-0000-4000-8000-000000000002'::uuid),
  'cancelled',
  'Cancelling a running job sets status to cancelled'
);

-- 19.
select ok (
  (
    select finished_at is not null
    from public.background_jobs
    where id = 'b7500002-0000-4000-8000-000000000002'::uuid
  ),
  'Cancelling a running job stamps finished_at'
);

-- 20.
select is (
  pg_temp.payload_count ('b7500002-0000-4000-8000-000000000002'::uuid),
  0,
  'Cancelling a running job deletes the payload'
);

insert into saved_timestamps (label, finished_at)
select 'job2', finished_at
from public.background_jobs
where id = 'b7500002-0000-4000-8000-000000000002'::uuid;

-- 21.
select lives_ok (
  $$ select pg_temp.cancel_as ('b7000001-0000-4000-8000-000000000001'::uuid, 'b7500002-0000-4000-8000-000000000002'::uuid) $$,
  'Cancelling an already cancelled job does nothing and raises nothing'
);

-- 22.
select ok (
  (
    select
      j.status = 'cancelled' and
      j.finished_at = s.finished_at
    from public.background_jobs j
    join saved_timestamps s on s.label = 'job2'
    where j.id = 'b7500002-0000-4000-8000-000000000002'::uuid
  ),
  'Cancelling an already cancelled job leaves status and finished_at unchanged'
);

-- 23.
select lives_ok (
  $$ select pg_temp.cancel_as ('b7000001-0000-4000-8000-000000000001'::uuid, 'b7500007-0000-4000-8000-000000000007'::uuid) $$,
  'Cancelling an already succeeded job does nothing and raises nothing'
);

-- 24.
select ok (
  (
    select
      status = 'succeeded' and
      finished_at = '2026-01-01 00:00:00+00'::timestamptz
    from public.background_jobs
    where id = 'b7500007-0000-4000-8000-000000000007'::uuid
  ),
  'Cancelling an already succeeded job leaves status and finished_at unchanged'
);

-- 25.
select lives_ok (
  $$ select pg_temp.cancel_as ('b7000002-0000-4000-8000-000000000002'::uuid, 'b7500004-0000-4000-8000-000000000004'::uuid) $$,
  'A creator who is only a dataset viewer can cancel their own job'
);

-- 26.
select is (
  pg_temp.job_status ('b7500004-0000-4000-8000-000000000004'::uuid),
  'cancelled',
  'Viewer creator cancel sets status to cancelled'
);

-- 27.
select ok (
  (
    select finished_at is not null
    from public.background_jobs
    where id = 'b7500004-0000-4000-8000-000000000004'::uuid
  ),
  'Viewer creator cancel stamps finished_at'
);

-- 28.
select is (
  pg_temp.payload_count ('b7500004-0000-4000-8000-000000000004'::uuid),
  0,
  'Viewer creator cancel deletes the payload'
);

-- 29.
select lives_ok (
  $$ select pg_temp.cancel_as ('b7000003-0000-4000-8000-000000000003'::uuid, 'b7500005-0000-4000-8000-000000000005'::uuid) $$,
  'A current member who created a job on an unreadable restricted dataset can cancel it'
);

-- 30.
select is (
  pg_temp.job_status ('b7500005-0000-4000-8000-000000000005'::uuid),
  'cancelled',
  'Restricted-dataset creator cancel sets status to cancelled'
);

-- 31.
select ok (
  (
    select finished_at is not null
    from public.background_jobs
    where id = 'b7500005-0000-4000-8000-000000000005'::uuid
  ),
  'Restricted-dataset creator cancel stamps finished_at'
);

-- 32.
select is (
  pg_temp.payload_count ('b7500005-0000-4000-8000-000000000005'::uuid),
  0,
  'Restricted-dataset creator cancel deletes the payload'
);

-- 33.
select lives_ok (
  $$ select pg_temp.cancel_as ('b7000002-0000-4000-8000-000000000002'::uuid, 'b7500006-0000-4000-8000-000000000006'::uuid) $$,
  'A current member who created a dataset-less job can cancel it'
);

-- 34.
select is (
  pg_temp.job_status ('b7500006-0000-4000-8000-000000000006'::uuid),
  'cancelled',
  'Dataset-less creator cancel sets status to cancelled'
);

-- 35.
select ok (
  (
    select finished_at is not null
    from public.background_jobs
    where id = 'b7500006-0000-4000-8000-000000000006'::uuid
  ),
  'Dataset-less creator cancel stamps finished_at'
);

-- 36.
select is (
  pg_temp.payload_count ('b7500006-0000-4000-8000-000000000006'::uuid),
  0,
  'Dataset-less creator cancel deletes the payload'
);

-- Offboard both creators from b7100001 while retaining their auth.users rows.
-- b7000005 now has 0 workspace memberships; b7000006 still belongs to b7100002.
delete from public.workspace_memberships
where
  workspace_id = 'b7100001-0000-4000-8000-000000000001'::uuid and
  user_id in (
    'b7000005-0000-4000-8000-000000000005'::uuid,
    'b7000006-0000-4000-8000-000000000006'::uuid
  );

-- 37.
select is (
  (
    select count(*)::int
    from auth.users
    where id = 'b7000005-0000-4000-8000-000000000005'::uuid
  ),
  1,
  'Zero-workspace offboarded creator still exists in auth.users'
);

-- 38.
select is (
  (
    select count(*)::int
    from auth.users
    where id = 'b7000006-0000-4000-8000-000000000006'::uuid
  ),
  1,
  'Multi-workspace offboarded creator still exists in auth.users'
);

-- 39.
select is (
  (
    select count(*)::int
    from public.workspace_memberships
    where
      workspace_id = 'b7100002-0000-4000-8000-000000000002'::uuid and
      user_id = 'b7000006-0000-4000-8000-000000000006'::uuid
  ),
  1,
  'Multi-workspace offboarded creator still belongs to the second workspace'
);

-- 40.
select is (
  pg_temp.cancel_error ('b7000005-0000-4000-8000-000000000005'::uuid, 'b7500008-0000-4000-8000-000000000008'::uuid),
  pg_temp.expected_refusal (),
  'Zero-workspace offboarded creator cannot cancel their dataset-backed job (identical to missing job)'
);

-- 41.
select is (
  pg_temp.job_status ('b7500008-0000-4000-8000-000000000008'::uuid),
  'queued',
  'Zero-workspace offboarded creator denial leaves dataset-backed job queued'
);

-- 42.
select is (
  pg_temp.payload_count ('b7500008-0000-4000-8000-000000000008'::uuid),
  1,
  'Zero-workspace offboarded creator denial leaves dataset-backed payload intact'
);

-- 43.
select is (
  pg_temp.cancel_error ('b7000005-0000-4000-8000-000000000005'::uuid, 'b7500009-0000-4000-8000-000000000009'::uuid),
  pg_temp.expected_refusal (),
  'Zero-workspace offboarded creator cannot cancel their dataset-less job (identical to missing job)'
);

-- 44.
select is (
  pg_temp.job_status ('b7500009-0000-4000-8000-000000000009'::uuid),
  'running',
  'Zero-workspace offboarded creator denial leaves dataset-less job running'
);

-- 45.
select is (
  pg_temp.payload_count ('b7500009-0000-4000-8000-000000000009'::uuid),
  1,
  'Zero-workspace offboarded creator denial leaves dataset-less payload intact'
);

-- 46.
select is (
  pg_temp.cancel_error ('b7000005-0000-4000-8000-000000000005'::uuid, 'b7500003-0000-4000-8000-000000000003'::uuid),
  pg_temp.expected_refusal (),
  'Zero-workspace offboarded user cannot cancel another user''s dataset-backed job'
);

-- 47.
select is (
  pg_temp.cancel_error ('b7000006-0000-4000-8000-000000000006'::uuid, 'b7500010-0000-4000-8000-000000000010'::uuid),
  pg_temp.expected_refusal (),
  'Multi-workspace offboarded creator cannot cancel their dataset-backed job (identical to missing job)'
);

-- 48.
select is (
  pg_temp.job_status ('b7500010-0000-4000-8000-000000000010'::uuid),
  'queued',
  'Multi-workspace offboarded creator denial leaves dataset-backed job queued'
);

-- 49.
select is (
  pg_temp.payload_count ('b7500010-0000-4000-8000-000000000010'::uuid),
  1,
  'Multi-workspace offboarded creator denial leaves dataset-backed payload intact'
);

-- 50.
select is (
  pg_temp.cancel_error ('b7000006-0000-4000-8000-000000000006'::uuid, 'b7500011-0000-4000-8000-000000000011'::uuid),
  pg_temp.expected_refusal (),
  'Multi-workspace offboarded creator cannot cancel their dataset-less job (identical to missing job)'
);

-- 51.
select is (
  pg_temp.job_status ('b7500011-0000-4000-8000-000000000011'::uuid),
  'running',
  'Multi-workspace offboarded creator denial leaves dataset-less job running'
);

-- 52.
select is (
  pg_temp.payload_count ('b7500011-0000-4000-8000-000000000011'::uuid),
  1,
  'Multi-workspace offboarded creator denial leaves dataset-less payload intact'
);

-- 53.
select is (
  pg_temp.cancel_error (null, 'b7500003-0000-4000-8000-000000000003'::uuid),
  pg_temp.expected_refusal (),
  'A caller with no sub claim is refused identically to a missing job'
);

select * from finish ();

rollback;
