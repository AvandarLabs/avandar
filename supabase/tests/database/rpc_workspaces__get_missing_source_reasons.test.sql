\set ON_ERROR_STOP on

/**
 * Missing-source classifications expose only IDs and reasons within a
 * member's workspace. Private rows stay unreadable for every app role.
 */
begin;

set search_path to extensions, public;

select plan (20);

insert into auth.users (id, email, aud, role)
values
  ('b5000000-0000-4000-8000-000000000001', 'missing_source_owner@test.dev', 'authenticated', 'authenticated'),
  ('b5000000-0000-4000-8000-000000000002', 'missing_source_member@test.dev', 'authenticated', 'authenticated'),
  ('b5000000-0000-4000-8000-000000000003', 'missing_source_viewer@test.dev', 'authenticated', 'authenticated'),
  ('b5000000-0000-4000-8000-000000000004', 'missing_source_editor@test.dev', 'authenticated', 'authenticated'),
  ('b5000000-0000-4000-8000-000000000005', 'missing_source_admin@test.dev', 'authenticated', 'authenticated'),
  ('b5000000-0000-4000-8000-000000000006', 'missing_source_outsider@test.dev', 'authenticated', 'authenticated');

insert into public.workspaces (id, owner_id, name, slug)
values
  ('b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'Missing sources 1', 'missing-sources-1'),
  ('b5100000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-000000000006', 'Missing sources 2', 'missing-sources-2');

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('b5200000-0000-4000-8000-000000000001', 'b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001'),
  ('b5200000-0000-4000-8000-000000000002', 'b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000002'),
  ('b5200000-0000-4000-8000-000000000003', 'b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000003'),
  ('b5200000-0000-4000-8000-000000000004', 'b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000004'),
  ('b5200000-0000-4000-8000-000000000005', 'b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000005'),
  ('b5200000-0000-4000-8000-000000000006', 'b5100000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-000000000006');

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('b5300000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b5100000-0000-4000-8000-000000000001', 'b5200000-0000-4000-8000-000000000001', 'Source owner 1', 'Owner 1'),
  ('b5300000-0000-4000-8000-000000000006', 'b5000000-0000-4000-8000-000000000006', 'b5100000-0000-4000-8000-000000000002', 'b5200000-0000-4000-8000-000000000006', 'Source owner 6', 'Owner 6');

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'b5100000-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'b5000000-0000-4000-8000-000000000003'::uuid then 'Global Viewer'
    when 'b5000000-0000-4000-8000-000000000004'::uuid then 'Global Editor'
    when 'b5000000-0000-4000-8000-000000000005'::uuid then 'Global Admin'
  end;

-- The member has membership alone, with no app role.
update public.workspace_memberships
set role_group_id = null
where user_id = 'b5000000-0000-4000-8000-000000000002'::uuid;

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('b5400000-0000-4000-8000-000000000001', 'b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b5300000-0000-4000-8000-000000000001', 'Hidden dataset 1', 'csv_file', true),
  ('b5400000-0000-4000-8000-000000000003', 'b5100000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-000000000006', 'b5300000-0000-4000-8000-000000000006', 'Hidden dataset 3', 'csv_file', true);

insert into public.maps (id, workspace_id, owner_id, owner_profile_id, name, config, is_restricted)
values
  ('b5500000-0000-4000-8000-000000000001', 'b5100000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b5300000-0000-4000-8000-000000000001', 'Hidden map 1', '{}'::jsonb, true),
  ('b5500000-0000-4000-8000-000000000003', 'b5100000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-000000000006', 'b5300000-0000-4000-8000-000000000006', 'Hidden map 3', '{}'::jsonb, true);

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is (
  (select count(*) from public.datasets where id = 'b5400000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the member with no app role cannot read the restricted dataset'
);

select is (
  (select count(*) from public.maps where id = 'b5500000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the member with no app role cannot read the private map'
);

select is (
  (select jsonb_agg(to_jsonb(reasons) order by source_id) from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    ) as reasons),
  '[{"source_id": "b5400000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5400000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5400000-0000-4000-8000-000000000003", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5500000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000003", "reason": "deleted"}]'::jsonb,
  'the member with no app role gets only IDs and reasons, with absent and foreign sources deleted'
);
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000003", "role": "authenticated"}';

select is (
  (select count(*) from public.datasets where id = 'b5400000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the viewer cannot read the restricted dataset'
);

select is (
  (select count(*) from public.maps where id = 'b5500000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the viewer cannot read the private map'
);

select is (
  (select jsonb_agg(to_jsonb(reasons) order by source_id) from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    ) as reasons),
  '[{"source_id": "b5400000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5400000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5400000-0000-4000-8000-000000000003", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5500000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000003", "reason": "deleted"}]'::jsonb,
  'the viewer gets only IDs and reasons, with absent and foreign sources deleted'
);
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000004", "role": "authenticated"}';

select is (
  (select count(*) from public.datasets where id = 'b5400000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the editor cannot read the restricted dataset'
);

select is (
  (select count(*) from public.maps where id = 'b5500000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the editor cannot read the private map'
);

select is (
  (select jsonb_agg(to_jsonb(reasons) order by source_id) from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    ) as reasons),
  '[{"source_id": "b5400000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5400000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5400000-0000-4000-8000-000000000003", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5500000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000003", "reason": "deleted"}]'::jsonb,
  'the editor gets only IDs and reasons, with absent and foreign sources deleted'
);
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000005", "role": "authenticated"}';

select is (
  (select count(*) from public.datasets where id = 'b5400000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the admin cannot read the restricted dataset'
);

select is (
  (select count(*) from public.maps where id = 'b5500000-0000-4000-8000-000000000001'::uuid),
  0::bigint,
  'the admin cannot read the private map'
);

select is (
  (select jsonb_agg(to_jsonb(reasons) order by source_id) from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    ) as reasons),
  '[{"source_id": "b5400000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5400000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5400000-0000-4000-8000-000000000003", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000001", "reason": "restricted"}, {"source_id": "b5500000-0000-4000-8000-000000000002", "reason": "deleted"}, {"source_id": "b5500000-0000-4000-8000-000000000003", "reason": "deleted"}]'::jsonb,
  'the admin gets only IDs and reasons, with absent and foreign sources deleted'
);
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000006", "role": "authenticated"}';

select throws_ok (
  $$select * from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    )$$,
  '42501',
  'Not a member of this workspace',
  'an outsider cannot classify sources in this workspace'
);
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select throws_ok (
  $$select * from public.rpc_workspaces__get_missing_source_reasons (
    'b5100000-0000-4000-8000-000000000002'::uuid, array[]::uuid[], array[]::uuid[]
  )$$,
  '42501',
  'Not a member of this workspace',
  'a member cannot classify sources in another workspace, even with empty IDs'
);

select throws_ok (
  $$select * from public.rpc_workspaces__get_missing_source_reasons (
    'b5100000-0000-4000-8000-000000000003'::uuid, array[]::uuid[], array[]::uuid[]
  )$$,
  '42501',
  'Not a member of this workspace',
  'a member cannot classify sources in a nonexistent workspace, even with empty IDs'
);

select is (
  (select count(*) from public.rpc_workspaces__get_missing_source_reasons (
    'b5100000-0000-4000-8000-000000000001'::uuid, array[]::uuid[], array[]::uuid[]
  )),
  0::bigint,
  'empty source lists return no classifications'
);

select is (
  (select count(*) from public.rpc_workspaces__get_missing_source_reasons (
    'b5100000-0000-4000-8000-000000000001'::uuid, null::uuid[], null::uuid[]
  )),
  0::bigint,
  'null source lists return no classifications'
);

set local "request.jwt.claims" to '{"role":"authenticated"}';
select throws_ok (
  $$select * from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    )$$,
  '42501',
  'Not a member of this workspace',
  'an authenticated role with no subject cannot classify sources'
);
reset role;

set local role anon;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000002", "role": "anon"}';

select throws_ok (
  $$select * from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    )$$,
  '42501',
  'permission denied for function rpc_workspaces__get_missing_source_reasons',
  'anon cannot execute the function, even with a member subject'
);
reset role;

set local role service_role;
set local "request.jwt.claims" to '{"sub": "b5000000-0000-4000-8000-000000000002", "role": "service_role"}';

select throws_ok (
  $$select * from public.rpc_workspaces__get_missing_source_reasons (
      'b5100000-0000-4000-8000-000000000001'::uuid,
      array['b5400000-0000-4000-8000-000000000001', 'b5400000-0000-4000-8000-000000000002', 'b5400000-0000-4000-8000-000000000003']::uuid[],
      array['b5500000-0000-4000-8000-000000000001', 'b5500000-0000-4000-8000-000000000002', 'b5500000-0000-4000-8000-000000000003']::uuid[]
    )$$,
  '42501',
  'permission denied for function rpc_workspaces__get_missing_source_reasons',
  'service_role cannot execute the function, even with a member subject'
);
reset role;

select * from finish ();

rollback;
