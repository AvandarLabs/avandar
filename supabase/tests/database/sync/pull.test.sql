\set ON_ERROR_STOP on
/**
 * Public pull visibility, scope, versions, limits and stable comparisons.
 * Real row policies and ordinary SELECT form the independent oracle.
 */
begin;

set search_path to extensions, public;

-- Begin shared REST fixtures.
insert into auth.users (id, email, aud, role)
values
  ('c2000001-0000-4000-8000-000000000001'::uuid, 'cw_children_owner@test.dev', 'authenticated', 'authenticated'),
  ('c2000002-0000-4000-8000-000000000002'::uuid, 'cw_children_viewer@test.dev', 'authenticated', 'authenticated'),
  ('c2000003-0000-4000-8000-000000000003'::uuid, 'cw_children_editor@test.dev', 'authenticated', 'authenticated'),
  ('c2000004-0000-4000-8000-000000000004'::uuid, 'cw_children_outsider@test.dev', 'authenticated', 'authenticated'),
  ('c2000005-0000-4000-8000-000000000005'::uuid, 'cw_children_no_role@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values
  ('c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'crosswalk children ws', 'crosswalk-children-ws'),
  ('c2100002-0000-4000-8000-000000000002'::uuid, 'c2000004-0000-4000-8000-000000000004'::uuid, 'crosswalk children other', 'crosswalk-children-other')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('c2200001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid),
  ('c2200002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000002-0000-4000-8000-000000000002'::uuid),
  ('c2200003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000003-0000-4000-8000-000000000003'::uuid),
  ('c2200004-0000-4000-8000-000000000004'::uuid, 'c2100002-0000-4000-8000-000000000002'::uuid, 'c2000004-0000-4000-8000-000000000004'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('c2300001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2200001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
  ('c2300002-0000-4000-8000-000000000002'::uuid, 'c2000002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('c2300003-0000-4000-8000-000000000003'::uuid, 'c2000003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2200003-0000-4000-8000-000000000003'::uuid, 'Editor', 'Editor'),
  ('c2300004-0000-4000-8000-000000000004'::uuid, 'c2000004-0000-4000-8000-000000000004'::uuid, 'c2100002-0000-4000-8000-000000000002'::uuid, 'c2200004-0000-4000-8000-000000000004'::uuid, 'Outsider', 'Outsider')
on conflict (id) do nothing;

-- The viewer gets Global Viewer, the editor Global Editor. The owner owns
-- the workspace and every dataset.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'c2100001-0000-4000-8000-000000000001'::uuid and
  wm.user_id <> 'c2000001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'c2000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

-- A member of the workspace with no role group, so no Data Sources role.
insert into public.workspace_memberships (id, workspace_id, user_id)
values ('c2200005-0000-4000-8000-000000000005'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000005-0000-4000-8000-000000000005'::uuid)
on conflict (id) do nothing;

-- Two restricted datasets make one layout mixed and one fully hidden.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('c2450001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Kings line list', 'csv_file'::public.datasets__source_type, false),
  ('c2450002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Restricted list', 'csv_file'::public.datasets__source_type, true),
  ('c2450003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Queens line list', 'csv_file'::public.datasets__source_type, false),
  ('c2450004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Bronx line list', 'csv_file'::public.datasets__source_type, false),
  ('c2450005-0000-4000-8000-000000000005'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Staten Island line list', 'csv_file'::public.datasets__source_type, true)
on conflict (id) do nothing;

insert into public.data_dictionaries (id, workspace_id, owner_id, owner_profile_id, name)
values ('c2400001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'NYS codes');

insert into public.data_dictionaries__entries (id, workspace_id, dictionary_id, name, kind, position)
values ('c2600001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2400001-0000-4000-8000-000000000001'::uuid, 'sex', 'categorical', 0);

-- The crosswalk under test, and a second one whose layout and column the
-- composite keys must keep out of the first.
insert into public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name)
values
  ('c2700001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Kings and Queens'),
  ('c2700002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2000001-0000-4000-8000-000000000001'::uuid, 'c2300001-0000-4000-8000-000000000001'::uuid, 'Another crosswalk');

insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names, is_reference, status)
values
  ('c2710001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000001', array['case_id', 'sex'], true, 'mapped'),
  ('c2710002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000002', array['CaseNo', 'GENDER'], false, 'to_do'),
  ('c2710009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'l1.0000000000000009', array['id'], true, 'mapped'),
  ('c2710003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000005', array['STATEN_ID', 'STATEN_SEX'], false, 'to_do'),
  ('c2710004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'l1.0000000000000006', array['county'], false, 'to_do');

insert into public.crosswalks__columns (id, workspace_id, crosswalk_id, name, position, data_type, entry_id)
values
  ('c2720001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'case_id', 0, 'varchar', null),
  ('c2720002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'sex', 1, 'varchar', 'c2600001-0000-4000-8000-000000000001'::uuid),
  ('c2720009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'id', 0, 'varchar', null);

insert into public.crosswalks__datasets (id, workspace_id, crosswalk_id, dataset_id, layout_id)
values
  ('c2730001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid),
  ('c2730002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450002-0000-4000-8000-000000000002'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid),
  ('c2730003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450003-0000-4000-8000-000000000003'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid),
  ('c2730004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2450005-0000-4000-8000-000000000005'::uuid, 'c2710003-0000-4000-8000-000000000003'::uuid),
  ('c2730009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'c2450005-0000-4000-8000-000000000005'::uuid, 'c2710009-0000-4000-8000-000000000009'::uuid);

insert into public.crosswalks__mappings (id, workspace_id, crosswalk_id, layout_id, column_id, fill, status, confidence, reason)
values
  ('c2740001-0000-4000-8000-000000000001'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"column","source_column":"case_id","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null),
  ('c2740002-0000-4000-8000-000000000002'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710001-0000-4000-8000-000000000001'::uuid, 'c2720002-0000-4000-8000-000000000002'::uuid, '{"version":1,"kind":"column","source_column":"sex","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null),
  ('c2740003-0000-4000-8000-000000000003'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"column","source_column":"CaseNo","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.9, 'name_and_type'),
  ('c2740004-0000-4000-8000-000000000004'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710002-0000-4000-8000-000000000002'::uuid, 'c2720002-0000-4000-8000-000000000002'::uuid, '{"version":1,"kind":"column","source_column":"GENDER","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.5, 'same_values'),
  ('c2740005-0000-4000-8000-000000000005'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710003-0000-4000-8000-000000000003'::uuid, 'c2720001-0000-4000-8000-000000000001'::uuid, '{"version":1,"kind":"column","source_column":"STATEN_ID","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'suggested', 0.7, 'name_and_type'),
  ('c2740006-0000-4000-8000-000000000006'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700001-0000-4000-8000-000000000001'::uuid, 'c2710003-0000-4000-8000-000000000003'::uuid, 'c2720002-0000-4000-8000-000000000002'::uuid, '{"version":1,"kind":"constant","value":"U"}'::jsonb, 'confirmed', null, null),
  ('c2740009-0000-4000-8000-000000000009'::uuid, 'c2100001-0000-4000-8000-000000000001'::uuid, 'c2700002-0000-4000-8000-000000000002'::uuid, 'c2710009-0000-4000-8000-000000000009'::uuid, 'c2720009-0000-4000-8000-000000000009'::uuid, '{"version":1,"kind":"column","source_column":"id","convert":null,"code_list_id":null,"holds_labels":false}'::jsonb, 'confirmed', null, null);

-- The final layout has an output mapping but no dataset.
insert into public.crosswalks__mappings (
 id, workspace_id, crosswalk_id, layout_id, column_id, fill, status
) values (
 'c2740007-0000-4000-8000-000000000007','c2100001-0000-4000-8000-000000000001',
 'c2700001-0000-4000-8000-000000000001','c2710004-0000-4000-8000-000000000004',
 'c2720001-0000-4000-8000-000000000001','{"version":1,"kind":"empty"}','confirmed'
);

insert into public.user_groups (id, workspace_id, name, color) values
 ('c2810001-0000-4000-8000-000000000001','c2100001-0000-4000-8000-000000000001','Members','red'),
 ('c2810002-0000-4000-8000-000000000002','c2100002-0000-4000-8000-000000000002','Outside','blue');
insert into public.user_group_memberships (user_group_id, user_id) values
 ('c2810001-0000-4000-8000-000000000001','c2000002-0000-4000-8000-000000000002'),
 ('c2810002-0000-4000-8000-000000000002','c2000004-0000-4000-8000-000000000004');

-- Additional identities exercise distinct access paths in the same fixture.
insert into auth.users (id, email, aud, role) values
 ('c2000006-0000-4000-8000-000000000006','sync_admin@test.dev','authenticated','authenticated'),
 ('c2000007-0000-4000-8000-000000000007','sync_share@test.dev','authenticated','authenticated')
on conflict (id) do nothing;
insert into public.workspace_memberships (workspace_id,user_id,role_group_id)
select 'c2100001-0000-4000-8000-000000000001'::uuid, u.id, r.id
from auth.users u left join public.role_groups r
 on r.workspace_id='c2100001-0000-4000-8000-000000000001'
 and r.name=case when u.id='c2000006-0000-4000-8000-000000000006' then 'Global Admin' else 'Global Viewer' end
where u.id in ('c2000006-0000-4000-8000-000000000006','c2000007-0000-4000-8000-000000000007');

update public.workspace_memberships set role_group_id=null
 where user_id='c2000007-0000-4000-8000-000000000007';
insert into public.resource_shares (workspace_id,resource_type,resource_id,principal_type,principal_id,role)
 values ('c2100001-0000-4000-8000-000000000001','dataset','c2450001-0000-4000-8000-000000000001','user','c2000007-0000-4000-8000-000000000007','viewer');

-- A published page with its publish settings. The snapshot revision marks a
-- finished publish.
insert into public.dashboards (id, workspace_id, owner_id, owner_profile_id, name, config, visibility, snapshot_revision) values
 ('c2910001-0000-4000-8000-000000000001','c2100001-0000-4000-8000-000000000001','c2000001-0000-4000-8000-000000000001',
  'c2300001-0000-4000-8000-000000000001','Published page','{}','workspace','c2920001-0000-4000-8000-000000000001');
insert into public.data_pages__publish_settings (data_page_id, settings) values
 ('c2910001-0000-4000-8000-000000000001','{"version": 1, "slices": {}}');

-- End shared REST fixtures.

/** Builds projections from ordinary column access for the parity tests. */
create function pg_temp.pull_request(
  p_table text, p_keys jsonb default '{}', p_spec jsonb default '{}'
) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'contract', 1,
    'serverId', (select server_id from private.sync_state),
    'workspaceId', case when p_spec->>'scope' is distinct from 'account'
      then 'c2100001-0000-4000-8000-000000000001' end,
    'groups', jsonb_build_object(p_table, jsonb_build_object(
      'columns', (
        select jsonb_agg(a.attname order by a.attnum)
        from pg_attribute a
        where a.attrelid = to_regclass(format('public.%I', p_table))
          and a.attnum > 0 and not a.attisdropped
          and has_column_privilege(current_user, a.attrelid, a.attnum, 'SELECT')
      ),
      'scope', jsonb_build_object('column', 'workspace_id'),
      'digests', '{}'::jsonb
    ) || p_spec),
    'keys', jsonb_build_object(p_table, p_keys)
  );
$$;

/** Carries overrides to the public RPC for malformed and alternate scopes. */
create function pg_temp.pull_table(
  p_table text, p_keys jsonb default '{}', p_extra jsonb default '{}'
) returns jsonb language sql stable as $$
  select public.sync_pull(pg_temp.pull_request(p_table, p_keys) || p_extra);
$$;

create function pg_temp.hidden_child_count() returns integer
language plpgsql as $$
declare reply jsonb;
begin
  perform set_config('request.jwt.claims',
    '{"sub":"c2000002-0000-4000-8000-000000000002","role":"authenticated"}', true);
  set local role authenticated;
  reply := pg_temp.pull_table('crosswalks__mappings');
  reset role;
  return (select count(*)::integer
    from jsonb_array_elements(reply->'changes'->'crosswalks__mappings') r
    where r->'row'->>'layout_id' = 'c2710003-0000-4000-8000-000000000003');
end;
$$;

/** Compares one caller's entire projection in a single statement snapshot. */
create function pg_temp.parity(p_user uuid, p_table text, p_spec jsonb, p_condition text)
returns boolean language plpgsql as $$
declare
  reply jsonb;
  ordinary jsonb;
  projection text;
  request jsonb;
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
  request := pg_temp.pull_request(p_table, '{}', p_spec);
  select string_agg(format('t.%I%s as %I', a.attname,
    case when a.atttypid in ('numeric'::regtype, 'int8'::regtype)
      then '::text' else '' end, a.attname), ',' order by a.attnum)
  into projection
  from pg_attribute a
  where a.attrelid = format('public.%I', p_table)::regclass
    and a.attnum > 0 and not a.attisdropped
    and (request->'groups'->p_table->'columns') ? a.attname::text;
  execute format($query$
    select public.sync_pull($1), coalesce(
      jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text), '[]'::jsonb
    ) from (select %s from public.%I t where %s) r
  $query$, projection, p_table, p_condition)
  into reply, ordinary using request, 'c2100001-0000-4000-8000-000000000001'::uuid;
  reset role;
  return reply->>'complete' = 'true' and ordinary = (
    select coalesce(jsonb_agg(r->'row' order by (r->'row')::text), '[]'::jsonb)
    from jsonb_array_elements(reply->'changes'->p_table) r
  );
end;
$$;

-- This person belongs to no workspace.
insert into auth.users (id, email, aud, role)
values ('c2000008-0000-4000-8000-000000000008', 'sync_no_workspace@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into auth.users (id, email, aud, role)
values
  ('d6000001-0000-4000-8000-000000000001'::uuid, 'linked_lists_owner@test.dev', 'authenticated', 'authenticated'),
  ('d6000002-0000-4000-8000-000000000002'::uuid, 'linked_lists_reader@test.dev', 'authenticated', 'authenticated'),
  ('d6000003-0000-4000-8000-000000000003'::uuid, 'linked_lists_viewer@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values ('d6100001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid, 'linked lists ws', 'linked-lists-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('d6200001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid),
  ('d6200002-0000-4000-8000-000000000002'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000002-0000-4000-8000-000000000002'::uuid),
  ('d6200003-0000-4000-8000-000000000003'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000003-0000-4000-8000-000000000003'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('d6300001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6200001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
  ('d6300002-0000-4000-8000-000000000002'::uuid, 'd6000002-0000-4000-8000-000000000002'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6200002-0000-4000-8000-000000000002'::uuid, 'Reader', 'Reader'),
  ('d6300003-0000-4000-8000-000000000003'::uuid, 'd6000003-0000-4000-8000-000000000003'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6200003-0000-4000-8000-000000000003'::uuid, 'Viewer', 'Viewer')
on conflict (id) do nothing;

-- The reader has no app role at all, only shares. The viewer is a Global
-- Viewer, so the existing policy lets them read every list.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'd6100001-0000-4000-8000-000000000001'::uuid and
  wm.user_id = 'd6000003-0000-4000-8000-000000000003'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = 'Global Viewer';

-- A linked dataset (live), a dataset converted in place (pinned), its
-- source (reference), and one the reader cannot see (live).
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('d6450001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid, 'd6300001-0000-4000-8000-000000000001'::uuid, 'Kings (labeled)', 'virtual'::public.datasets__source_type, false),
  ('d6450002-0000-4000-8000-000000000002'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid, 'd6300001-0000-4000-8000-000000000001'::uuid, 'Bronx line list', 'csv_file'::public.datasets__source_type, false),
  ('d6450003-0000-4000-8000-000000000003'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid, 'd6300001-0000-4000-8000-000000000001'::uuid, 'Kings line list', 'csv_file'::public.datasets__source_type, false),
  ('d6450004-0000-4000-8000-000000000004'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid, 'd6300001-0000-4000-8000-000000000001'::uuid, 'Queens (labeled)', 'virtual'::public.datasets__source_type, true)
on conflict (id) do nothing;

insert into public.datasets__virtual (dataset_id, workspace_id, raw_sql, linked_source_dataset_id)
values
  ('d6450001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'SELECT * FROM "d6450003-0000-4000-8000-000000000003"', 'd6450003-0000-4000-8000-000000000003'::uuid),
  ('d6450004-0000-4000-8000-000000000004'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'SELECT * FROM "d6450003-0000-4000-8000-000000000003"', 'd6450003-0000-4000-8000-000000000003'::uuid);

insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values
  ('d6100001-0000-4000-8000-000000000001'::uuid, 'dataset'::public.resource_type, 'd6450001-0000-4000-8000-000000000001'::uuid, 'user'::public.share_principal_type, 'd6000002-0000-4000-8000-000000000002'::uuid, 'viewer'::public.role_level),
  ('d6100001-0000-4000-8000-000000000001'::uuid, 'dataset'::public.resource_type, 'd6450002-0000-4000-8000-000000000002'::uuid, 'user'::public.share_principal_type, 'd6000002-0000-4000-8000-000000000002'::uuid, 'viewer'::public.role_level),
  ('d6100001-0000-4000-8000-000000000001'::uuid, 'dataset'::public.resource_type, 'd6450003-0000-4000-8000-000000000003'::uuid, 'user'::public.share_principal_type, 'd6000002-0000-4000-8000-000000000002'::uuid, 'viewer'::public.role_level);

insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('d6460001-0000-4000-8000-000000000001'::uuid, 'd6450001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'GENDER', 'GENDER', 'BIGINT', 'BIGINT', 'varchar', 0),
  ('d6460002-0000-4000-8000-000000000002'::uuid, 'd6450002-0000-4000-8000-000000000002'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'GENDER', 'GENDER', 'BIGINT', 'BIGINT', 'varchar', 0),
  ('d6460003-0000-4000-8000-000000000003'::uuid, 'd6450003-0000-4000-8000-000000000003'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'GENDER', 'GENDER', 'BIGINT', 'BIGINT', 'bigint', 0),
  ('d6460004-0000-4000-8000-000000000004'::uuid, 'd6450004-0000-4000-8000-000000000004'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'GENDER', 'GENDER', 'BIGINT', 'BIGINT', 'varchar', 0);

insert into public.data_dictionaries (id, workspace_id, owner_id, owner_profile_id, name)
values ('d6400001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6000001-0000-4000-8000-000000000001'::uuid, 'd6300001-0000-4000-8000-000000000001'::uuid, 'NYS codes');

-- One list per way a list can be used, plus one nothing uses.
insert into public.data_dictionaries__code_lists (id, workspace_id, dictionary_id, name, pairs)
values
  ('d6500001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'Live', '[{"code":"1","label":"Male","accepted_spellings":[],"is_missing":false}]'::jsonb),
  ('d6500002-0000-4000-8000-000000000002'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'Pinned', '[{"code":"1","label":"Male","accepted_spellings":[],"is_missing":false}]'::jsonb),
  ('d6500003-0000-4000-8000-000000000003'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'Reference', '[{"code":"1","label":"Male","accepted_spellings":[],"is_missing":false}]'::jsonb),
  ('d6500004-0000-4000-8000-000000000004'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'Hidden live', '[{"code":"1","label":"Male","accepted_spellings":[],"is_missing":false}]'::jsonb),
  ('d6500005-0000-4000-8000-000000000005'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'Unused', '[{"code":"1","label":"Male","accepted_spellings":[],"is_missing":false}]'::jsonb);

insert into public.data_dictionaries__entries (id, workspace_id, dictionary_id, name, kind, position)
values ('d6600001-0000-4000-8000-000000000001'::uuid, 'd6100001-0000-4000-8000-000000000001'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'sex', 'categorical', 0);

insert into public.dataset_columns__dictionary_bindings (workspace_id, dataset_id, dataset_column_id, dictionary_id, entry_id, code_list_id, mode, applied_dictionary_version, pinned_pairs, pinned_is_ordered, replaced_data_type)
values
  ('d6100001-0000-4000-8000-000000000001'::uuid, 'd6450001-0000-4000-8000-000000000001'::uuid, 'd6460001-0000-4000-8000-000000000001'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'd6600001-0000-4000-8000-000000000001'::uuid, 'd6500001-0000-4000-8000-000000000001'::uuid, 'convert', 1, null, null, 'bigint'),
  ('d6100001-0000-4000-8000-000000000001'::uuid, 'd6450002-0000-4000-8000-000000000002'::uuid, 'd6460002-0000-4000-8000-000000000002'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'd6600001-0000-4000-8000-000000000001'::uuid, 'd6500002-0000-4000-8000-000000000002'::uuid, 'convert', 1, '[{"code":"1","label":"Male","accepted_spellings":[],"is_missing":false}]'::jsonb, false, 'bigint'),
  ('d6100001-0000-4000-8000-000000000001'::uuid, 'd6450003-0000-4000-8000-000000000003'::uuid, 'd6460003-0000-4000-8000-000000000003'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'd6600001-0000-4000-8000-000000000001'::uuid, 'd6500003-0000-4000-8000-000000000003'::uuid, 'reference', 1, null, null, null),
  ('d6100001-0000-4000-8000-000000000001'::uuid, 'd6450004-0000-4000-8000-000000000004'::uuid, 'd6460004-0000-4000-8000-000000000004'::uuid, 'd6400001-0000-4000-8000-000000000001'::uuid, 'd6600001-0000-4000-8000-000000000001'::uuid, 'd6500004-0000-4000-8000-000000000004'::uuid, 'convert', 1, null, null, 'bigint');

create function pg_temp.linked_code_list_count() returns integer language plpgsql as $$
declare reply jsonb;
begin
 perform set_config('request.jwt.claims','{"sub":"d6000002-0000-4000-8000-000000000002","role":"authenticated"}',true);
 set local role authenticated;
 reply:=pg_temp.pull_table('data_dictionaries__code_lists','{}','{"workspaceId":"d6100001-0000-4000-8000-000000000001"}');
 if (select count(*) from public.data_dictionaries where workspace_id='d6100001-0000-4000-8000-000000000001')<>0 then
  reset role; return -1;
 end if;
 reset role;
 return jsonb_array_length(reply->'changes'->'data_dictionaries__code_lists');
end;
$$;

select no_plan();
select is(pg_temp.hidden_child_count(), 0, 'hidden child absent');
select is(pg_temp.linked_code_list_count(),1,'code list arrives without its dictionary');

-- The test inventory stays independent of production comparison code.
-- Begin shared REST scopes.
create temporary table pull_inventory (
  relation text primary key,
  projection jsonb not null,
  ordinary_condition text not null
);
insert into pull_inventory
select relation, '{"scope":{"column":"workspace_id"}}'::jsonb, 't.workspace_id = $2'
from unnest(array[
  'activity_events',
  'attribute_mappings__dataset_column',
  'attribute_mappings__manual_entry',
  'background_jobs',
  'comment_gadget_refs',
  'comment_mentions',
  'comment_reactions',
  'comments',
  'concept_attributes',
  'concept_statuses',
  'concepts',
  'connections',
  'connections__postgres',
  'crosswalks',
  'crosswalks__columns',
  'crosswalks__datasets',
  'crosswalks__layouts',
  'crosswalks__mappings',
  'dashboards',
  'data_dictionaries',
  'data_dictionaries__code_lists',
  'data_dictionaries__entries',
  'data_dictionaries__entry_codings',
  'dataset_columns',
  'dataset_columns__dictionary_bindings',
  'datasets',
  'datasets__csv_file',
  'datasets__geocoded_addresses',
  'datasets__geocoding_bindings',
  'datasets__google_sheets',
  'datasets__open_data',
  'datasets__pdf_file',
  'datasets__postgres_table',
  'datasets__virtual',
  'datasets__xlsx_file',
  'individuals',
  'maps',
  'plugin_content_imports',
  'plugin_data_slot_bindings',
  'plugin_installations',
  'resource_shares',
  'role_groups',
  'subscriptions',
  'user_groups',
  'user_profiles',
  'workspace_invites',
  'workspace_memberships',
  'workspaces__geocoding_usage'
]) as names(relation);

insert into pull_inventory values
  ('role_group_app_roles', '{"scope":{"through":["role_group_id"],"column":"workspace_id"}}',
    't.role_group_id in (select id from public.role_groups where workspace_id = $2)'),
  ('user_group_memberships', '{"scope":{"through":["user_group_id"],"column":"workspace_id"}}',
    't.user_group_id in (select id from public.user_groups where workspace_id = $2)'),
  -- The workspace list, shared discovery catalog and personal tutorial
  -- progress apply across workspaces.
  ('workspaces', '{"scope":"account"}', 'true'),
  ('data_catalog_drives', '{"scope":"account"}', 'true'),
  ('data_catalog_listings', '{"scope":"account"}', 'true'),
  ('data_catalog_listings__relation_columns', '{"scope":"account"}', 'true'),
  ('data_catalog_facet_counts', '{"scope":"account"}', 'true'),
  ('user_nux_progress', '{"scope":"account"}', 'true'),
  -- Replacement rows can belong to workspace or account records. Their RLS
  -- requires an involved person and current read access to the source row.
  ('sync_replaced_versions', '{"scope":"account"}', 'true'),
  -- These are excluded from offline copies. Test only key visibility.
  -- Publish choices are read online, because publishing needs a connection.
  ('data_pages__publish_settings', '{"scope":{"through":["data_page_id"],"column":"workspace_id"},"columns":["data_page_id"]}',
    't.data_page_id in (select id from public.dashboards where workspace_id = $2)'),
  -- Browser database tracking has no native equivalent.
  ('dexie_dbs', '{"scope":"account","columns":["id"]}', 'true'),
  -- Analytics includes events without a workspace. It is telemetry.
  ('usage_analytics_events', '{"scope":"account","columns":["id"]}', 'true'),
  -- Neither credentials nor map secrets belong on a synced device.
  ('tokens__google', '{"scope":"account","columns":["id"]}', 'true'),
  ('map_jitter_salts', '{"scope":{"through":["map_id"],"column":"workspace_id"},"columns":["map_id"]}',
    't.map_id in (select id from public.maps where workspace_id = $2)');

-- End shared REST scopes.
select set_eq(
  'select relation from pull_inventory',
  $q$select relname::text from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r','p')
      and has_any_column_privilege('authenticated', oid, 'SELECT')$q$,
  'every readable public table has a tested scope or an explicit exclusion'
);
select ok(pg_temp.parity(person, relation, projection, ordinary_condition),
  format('%s SELECT parity: %s', role_name, relation))
from (values
 ('owner','c2000001-0000-4000-8000-000000000001'::uuid),
 ('admin','c2000006-0000-4000-8000-000000000006'::uuid),
 ('editor','c2000003-0000-4000-8000-000000000003'::uuid),
 ('viewer','c2000002-0000-4000-8000-000000000002'::uuid),
 ('single-share','c2000007-0000-4000-8000-000000000007'::uuid),
 ('stranger','c2000004-0000-4000-8000-000000000004'::uuid),
 ('no workspace','c2000008-0000-4000-8000-000000000008'::uuid)
) people(role_name,person)
cross join pull_inventory
order by role_name, relation;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"c2000002-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is((pg_temp.pull_table('crosswalks__columns')->'changes'->'crosswalks__columns') @>
 '[{"row":{"name":"case_id"}}]'::jsonb,true,'shared output columns remain visible');
select is(jsonb_array_length(pg_temp.pull_table('crosswalks__datasets')->'changes'->'crosswalks__datasets'),2,'memberships follow readable datasets');
select is((pg_temp.pull_table('crosswalks__mappings','{"missing":"1"}')->'gone'->'crosswalks__mappings'),
 '["missing"]'::jsonb,'explicit missing keys are returned');
select is(public.sync_pull('{"contract":2}') ->> 'status','update_required','unsupported contracts require update');
select throws_ok($q$select pg_temp.pull_table('crosswalks__mappings','{}',
 '{"groups":{"crosswalks__mappings":{"columns":["does_not_exist"],"scope":{"column":"workspace_id"},"digests":{}}}}');$q$,
 '22023',null,'unknown columns are rejected');
select throws_ok($q$select pg_temp.pull_table('tokens__google');$q$,
 '22023',null,'scope requires an actual workspace column');
select throws_ok($q$select pg_temp.pull_table('crosswalks__mappings','{}','{"scope":"account"}');$q$,
 '22023',null,'unknown request fields are rejected');
reset role;
select throws_ok($q$set local role anon; select public.sync_pull('{"contract":1,"groups":{},"keys":{}}');$q$,
 '42501',null,'unsigned caller cannot pull');
reset role;

-- Test-only relations are rolled back before the next schema inventory.
create table public.pull_typed (
  id uuid primary key,
  workspace_id uuid not null,
  first_part text not null,
  second_part text not null,
  amount numeric,
  tally bigint,
  at_time timestamptz,
  body jsonb,
  nullable text,
  omitted text
);
insert into public.pull_typed values (
  '33333333-3333-4333-8333-333333333331',
  'c2100001-0000-4000-8000-000000000001', 'dataset', E'é\n1',
  12345678901234567890.123456789012345678900, 9223372036854775807,
  '2026-12-29 07:34:56.789123-05', '{"nestedValue":[null,true,"é",5]}',
  null, 'not projected'
);
create view public.pull_composite with (security_invoker = true) as
  select * from public.pull_typed;
create view public.pull_repeated with (security_invoker = true) as
  select id, workspace_id from public.pull_typed
  union all select id, workspace_id from public.pull_typed;
create view public.pull_invoker_on with (security_invoker = on) as
  select id, workspace_id from public.pull_typed;
create view public.pull_invoker_off with (security_invoker = false) as
  select id, workspace_id from public.pull_typed;
create view public.pull_definer as select * from public.pull_typed;
create materialized view public.pull_materialized as select * from public.pull_typed;
create table public.pull_limited (id uuid primary key, workspace_id uuid, restricted text);
insert into public.pull_limited (id, workspace_id, restricted)
  select id, workspace_id, 'restricted' from public.pull_typed;
grant select (id, workspace_id) on public.pull_limited to authenticated;
create table public.pull_included (
  id uuid, workspace_id uuid, payload text, primary key (id) include (payload)
);
create table public.pull_ambiguous (
  id uuid primary key,
  parent_id uuid references public.pull_typed (id),
  foreign key (parent_id) references public.pull_limited (id)
);
grant select on public.pull_typed, public.pull_composite, public.pull_repeated,
  public.pull_definer, public.pull_materialized, public.pull_ambiguous,
  public.pull_included, public.pull_invoker_on, public.pull_invoker_off to authenticated;

set local role authenticated;
select is(
  (select jsonb_agg(to_jsonb(r)) from (select id, workspace_id from public.pull_limited) r),
  '[{"id":"33333333-3333-4333-8333-333333333331",
     "workspace_id":"c2100001-0000-4000-8000-000000000001"}]'::jsonb,
  'column grants permit ordinary data reads without a version grant'
);
select throws_ok($q$select pg_temp.pull_table('pull_limited')$q$,
  '22023', 'Invalid projection', 'a missing xmin grant has a stable projection error');
select throws_ok($q$
  select public.sync_pull(pg_temp.pull_request('pull_limited') || jsonb_build_object(
    'groups', (pg_temp.pull_request('crosswalks')->'groups')
      || (pg_temp.pull_request('pull_limited')->'groups')
  ))$q$,
  '22023', 'Invalid projection', 'missing version access rejects the whole comparison');
reset role;

grant select (xmin) on public.pull_limited to authenticated;
set local role authenticated;
with result as (
  select pg_temp.pull_table('pull_limited') #> '{changes,pull_limited,0}' as item
)
select unnest(array[
  is(item->'row', (select to_jsonb(r) from (select id, workspace_id from public.pull_limited) r),
    'an explicit xmin grant permits exactly the readable projection'),
  is(item->>'version', (select xmin::text from public.pull_limited),
    'a column-only projection has the ordinary xmin version'),
  matches(item->>'version', '^[0-9]+$', 'xmin versions use decimal text')
]) from result;
select throws_ok($q$select restricted from public.pull_limited$q$,
  '42501', null, 'metadata access does not grant ordinary restricted-column access');
select lives_ok($q$
  do $check$
  begin
    if public.sync_pull(pg_temp.pull_request('pull_invoker_on','{}','{"keyColumns":["id"]}'))
      #> '{changes,pull_invoker_on,0,row}' is distinct from
      (select to_jsonb(r) from public.pull_invoker_on r)
    then
      raise exception 'expected the projected row';
    end if;
  end;
  $check$;
$q$, 'security_invoker on returns the ordinary populated view row');
reset role;

set local role authenticated;
set local timezone = 'America/New_York';
select is(
  public.sync_pull(pg_temp.pull_request('pull_typed', '{}',
    '{"columns":["id","amount","tally","at_time","body","nullable"]}'))
    #> '{changes,pull_typed,0}',
  jsonb_build_object(
    'key', '33333333-3333-4333-8333-333333333331',
    'version', (select xmin::text from public.pull_typed),
    'row', '{
      "id":"33333333-3333-4333-8333-333333333331",
      "amount":"12345678901234567890.123456789012345678900",
      "tally":"9223372036854775807",
      "at_time":"2026-12-29T12:34:56.789123+00:00",
      "body":{"nestedValue":[null,true,"é",5]},
      "nullable":null
    }'::jsonb
  ),
  'table projections preserve precision, UTC, structured JSON and explicit nulls'
);
set local timezone = 'UTC';

with view_row as (
  select public.sync_pull(pg_temp.pull_request('pull_composite', '{}',
    '{"columns":["second_part","body","first_part"],"keyColumns":["first_part","second_part"]}'))
    #> '{changes,pull_composite,0}' as item
)
select unnest(array[is(item->>'key', '["dataset", "é\n1"]', 'view key uses declared order and JSON escaping'),
  is(item->>'version',
    (select encode(sha256(convert_to(to_jsonb(r)::text, 'UTF8')), 'hex')
      from (select second_part, body, first_part from public.pull_composite) r),
    'view versions cover only projected columns')])
from view_row;

select throws_ok(format(
  'select public.sync_pull(pg_temp.pull_request(%L, ''{}'', %L))', relation, spec),
  '22023', null, reason)
from (values
  ('pull_composite','{}','views require key columns'),
  ('pull_composite','{"keyColumns":["nullable"]}','null view keys fail'),
  ('pull_composite','{"keyColumns":["first_part","nullable"]}','null composite components fail'),
  ('pull_repeated','{"keyColumns":["id"]}','repeated view keys fail'),
  ('pull_invoker_off','{"keyColumns":["id"]}','explicit security_invoker false fails'),
  ('pull_definer','{"keyColumns":["id"]}','views with no security_invoker option fail'),
  ('pull_materialized','{"keyColumns":["id"]}','materialized views fail'),
  ('pull_limited','{"columns":["id","restricted"]}','xmin access does not grant restricted content through pull'),
  ('pull_typed','{"columns":["body"]}','primary key is required'),
  ('pull_typed','{"keyColumns":["id"]}','table keys cannot be overridden'),
  ('pull_typed','{"scope":{"column":"amount"}}','workspace filter must be a UUID'),
  ('pull_typed','{"scope":{"column":"workspace_id","through":["id"]}}','invented foreign keys fail'),
  ('pull_ambiguous','{"scope":{"column":"workspace_id","through":["parent_id"]}}','ambiguous foreign keys fail'),
  ('pull_composite','{"keyColumns":["id"],"scope":{"column":"workspace_id","through":["id"]}}','views cannot follow a parent'),
  ('pull_typed','{"digests":{"256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}','group numbers are bytes'),
  ('pull_typed','{"digests":{"52":"abc"}}','malformed digests fail'),
  ('pull_typed','{"unknown":true}','unknown comparison fields fail'),
  ('absent_relation','{}','unknown public relations fail')
) invalid(relation, spec, reason);

select throws_ok($q$select pg_temp.pull_table('pull_typed','{}','{"workspaceId":null}')$q$,
  '22023', null, 'workspace scope requires a workspace');
select throws_ok($q$select public.sync_pull(pg_temp.pull_request('workspaces','{}','{"scope":"account"}')
  || '{"workspaceId":"c2100001-0000-4000-8000-000000000001"}')$q$,
  '22023', null, 'account scope cannot be mixed with a workspace');
select throws_ok($q$select pg_temp.pull_table('pull_typed','{}','{"keys":{"other":{}}}')$q$,
  '22023', null, 'keys cannot name an unrequested relation');
select throws_ok($q$select pg_temp.pull_table('pull_typed','{"held":"1"}','{"serverId":null}')$q$,
  '22023', null, 'held rows require the previous server identity');
select throws_ok(format('select public.sync_pull(pg_temp.pull_request(''pull_typed'') - %L::text)', field),
  '22023', null, format('missing %s fails', field))
from unnest(array['serverId', 'workspaceId', 'keys']) field;
select lives_ok($q$select public.sync_pull(pg_temp.pull_request('pull_included','{}',
  '{"columns":["id"]}'))$q$, 'index INCLUDE columns are not part of the primary key');

with held as (
  select id::text as key, xmin::text as version,
    encode(sha256(convert_to(id::text || ' ' || xmin::text || E'\n','UTF8')), 'hex') as digest
  from public.pull_typed
), matching as (
  select key, version, jsonb_build_object('digests',jsonb_build_object('244',digest,
    '153',encode(sha256(''::bytea),'hex'))) as spec from held
)
select unnest(array[is(public.sync_pull(pg_temp.pull_request('pull_typed','{}',spec))->'more',
    '{}'::jsonb, 'matching digests include empty groups'),
  is(public.sync_pull(pg_temp.pull_request('pull_typed','{}',spec))#>'{changes,pull_typed}',
    '[]'::jsonb, 'a matching digest omits unchanged rows'),
  is(public.sync_pull(pg_temp.pull_request('pull_typed',jsonb_build_object(key,'old'),spec))
    #>>'{changes,pull_typed,0,version}',version,'listed keys override a matching digest'),
  is(public.sync_pull(pg_temp.pull_request('pull_typed',jsonb_build_object(key,version),
    jsonb_build_object('digests',jsonb_build_object('244',repeat('0',64))))) -> 'more',
    '{}'::jsonb, 'listed keys override a stale digest')])
from matching;
select is(
  public.sync_pull(pg_temp.pull_request('pull_typed','{}',
    jsonb_build_object('digests',jsonb_build_object('244',repeat('0',64),'153',repeat('0',64)))))
    #> '{more,pull_typed}', '[153,244]'::jsonb,
  'different digests request every affected group in order, including empty ones'
);
select is(
  public.sync_pull(pg_temp.pull_request('pull_composite','{}',
    jsonb_build_object('keyColumns',array['first_part','second_part'],
      'digests',jsonb_build_object('52',repeat('0',64))))) #> '{changes,pull_composite}',
  '[]'::jsonb, 'the escaped composite key belongs to group 52'
);
select is(pg_temp.pull_table('pull_typed','{}','{"serverId":null}'),
  jsonb_build_object('serverId',(select server_id from private.sync_state),
    'changes','{}'::jsonb,'gone','{}'::jsonb,'more','{}'::jsonb,'complete',false),
  'the initial request establishes the server identity without installing rows');
-- One listed key pads the request text to an exact size.
create temporary table sized as
select bytes, pg_temp.pull_request('pull_typed', jsonb_build_object('large', repeat('x',
  bytes - octet_length(pg_temp.pull_request('pull_typed', '{"large": ""}')::text)))) as request
from unnest(array[16777216, 16777217]) bytes;
select is(octet_length(request::text), bytes, format('a request of %s bytes', bytes)) from sized;
select is(public.sync_pull(request) - 'serverId' - 'changes',
  '{"gone": {"pull_typed": ["large"]}, "more": {}, "complete": true}'::jsonb, 'a request may be exactly 16 MiB')
from sized where bytes = 16777216;
select is(public.sync_pull(request), '{"status":"error","reason":"request_too_large"}'::jsonb,
  'one more byte returns a stable reason without any data')
from sized where bytes = 16777217;
reset role;


create table public.pull_page (id int primary key, workspace_id uuid not null, note text);
create table public.pull_trailer (id int primary key, workspace_id uuid not null);
insert into public.pull_page
  select n, 'c2100001-0000-4000-8000-000000000001'::uuid, 'é' from generate_series(1,1005) n;
insert into public.pull_trailer values (1, 'c2100001-0000-4000-8000-000000000001');
grant select on public.pull_page, public.pull_trailer to authenticated;

/** Both tables share a single response budget. */
create function pg_temp.page_request() returns jsonb language sql stable as $$
  select pg_temp.pull_request('pull_page') || jsonb_build_object(
    'groups', (pg_temp.pull_request('pull_trailer')->'groups') ||
      (pg_temp.pull_request('pull_page')->'groups')
  );
$$;

set local role authenticated;
with ordered as (
  select '[' || id || ']' as key,
    get_byte(sha256(convert_to('[' || id || ']', 'UTF8')),0) as bucket
  from public.pull_page
), expected as (
  select *, row_number() over (order by bucket, key collate "C") as position from ordered
), first_page as materialized (
  select public.sync_pull(pg_temp.page_request()) as reply
), continuation as (
  select reply, public.sync_pull(pg_temp.page_request() ||
    jsonb_build_object('keys',jsonb_build_object('pull_page',(
      select jsonb_object_agg(r->>'key',r->>'version')
      from jsonb_array_elements(reply#>'{changes,pull_page}') r
    )))) as next_reply
  from first_page
)
select unnest(array[
  is(jsonb_array_length(reply#>'{changes,pull_page}'),1000,'reply stops at 1000 changes'),
  is(reply#>'{changes,pull_trailer}', '[]'::jsonb, 'the limit applies across tables'),
  is((select jsonb_agg(r->>'key' order by ord)
        from jsonb_array_elements(reply#>'{changes,pull_page}') with ordinality a(r,ord)),
     (select jsonb_agg(key order by position) from expected where position<=1000),
     'the first page is ordered by group number and key bytes'),
  is(reply->'more',jsonb_build_object(
      'pull_page',(select jsonb_agg(distinct bucket order by bucket) from expected where position>1000),
      'pull_trailer', jsonb_build_array(get_byte(sha256('[1]'::bytea),0))),
    'every unfinished group is listed, including later tables'),
  is(reply->>'complete','false','a limited page is incomplete'),
  is((select jsonb_agg(r->>'key' order by ord)
        from jsonb_array_elements(next_reply#>'{changes,pull_page}') with ordinality a(r,ord)),
     (select jsonb_agg(key order by position) from expected where position>1000),
     'continuation returns only the remaining five keys'),
  is(jsonb_array_length(next_reply#>'{changes,pull_trailer}'),1,'continuation finishes the later table'),
  is(next_reply->>'complete','true','the last page completes the comparison')
]) from continuation;
reset role;

-- A copy can list every key of a large table in one request.
savepoint large_table;
create table public.pull_many (id uuid primary key default gen_random_uuid(), workspace_id uuid not null);
insert into public.pull_many (workspace_id)
  select 'c2100001-0000-4000-8000-000000000001' from generate_series(1, 100000);
grant select on public.pull_many to authenticated;
create temporary table every_key as
select pg_temp.pull_request('pull_many', jsonb_object_agg(id, xmin::text)) as request from public.pull_many;
grant select on every_key to authenticated;
set local role authenticated;
select cmp_ok(octet_length(request::text), '>', 4194304, 'listing 100,000 keys takes more than a reply may hold') from every_key;
with answer as materialized (select public.sync_pull(request) as reply from every_key)
select unnest(array[
  is(reply->'changes', '{"pull_many": []}'::jsonb, '100,000 listed keys leave nothing to send'),
  is(reply->>'complete', 'true', 'one reply completes the comparison of 100,000 keys')
]) from answer;
reset role;

-- The planner's statistics do not know a workspace that has just arrived, and
-- a row policy limits how the planner may look a row up.
alter table public.pull_many enable row level security;
create policy "Members can select" on public.pull_many for select to authenticated using (
  workspace_id = any (array(select unnest(public.util__get_auth_user_workspaces ())))
);
delete from public.pull_many;
insert into public.pull_many (workspace_id)
  select gen_random_uuid() from generate_series(1, 20000);
analyze public.pull_many;
insert into public.pull_many (workspace_id)
  select 'c2100001-0000-4000-8000-000000000001' from generate_series(1, 20000);
create temporary table held_keys as
select pg_temp.pull_request('pull_many', jsonb_object_agg(id, xmin::text)) as held,
  pg_temp.pull_request('pull_many', jsonb_object_agg(id, 'older')) as outdated
from public.pull_many where workspace_id = 'c2100001-0000-4000-8000-000000000001';
grant select on held_keys to authenticated;

/** How often a pull reads the whole table from start to end. */
create function pg_temp.count_full_reads(p_request jsonb) returns bigint language plpgsql as $$
declare v_before bigint := pg_stat_get_xact_numscans('public.pull_many'::regclass);
begin
  perform public.sync_pull(p_request);
  return pg_stat_get_xact_numscans('public.pull_many'::regclass) - v_before;
end;
$$;
set local role authenticated;
select is(jsonb_array_length(public.sync_pull(outdated)#>'{changes,pull_many}'), 1000,
  'a page of a new workspace is full') from held_keys;
select cmp_ok(pg_temp.count_full_reads(outdated), '<=', 1::bigint,
  'a page looks its rows up by key instead of searching the table for each') from held_keys;
reset role;
rollback to savepoint large_table;

-- Size two rows so their UTF-8 JSON text exactly fills the budget, including
-- the empty array for the later table. The third row then needs a new page.
delete from public.pull_page where id > 2;
update public.pull_page set note = repeat('é', 1000000);
with measurement as (
  select octet_length((public.sync_pull(pg_temp.pull_request('pull_page'))->'changes')::text)
    + octet_length(', "pull_trailer": []') as bytes
)
update public.pull_page set note = note || repeat('x',4194304 - measurement.bytes)
from measurement where id = 1;
set local role authenticated;
with boundary as materialized (select public.sync_pull(pg_temp.page_request()) as reply)
select unnest(array[
  is(octet_length((reply->'changes')::text),4194304,'changes may fill exactly 4 MiB'),
  is(jsonb_array_length(reply#>'{changes,pull_page}'),2,'two rows fit at the byte boundary'),
  is(reply->'more', jsonb_build_object('pull_trailer',jsonb_build_array(get_byte(sha256('[1]'::bytea),0))),
     'only the remaining group continues after the byte limit')
]) from boundary;
reset role;
update public.pull_page set note = note || 'x' where id = 1;
set local role authenticated;
with first_page as materialized (select public.sync_pull(pg_temp.page_request()) as reply),
continuation as (
  select reply, public.sync_pull(pg_temp.page_request() ||
    jsonb_build_object('keys',jsonb_build_object('pull_page',(
      select jsonb_object_agg(r->>'key',r->>'version')
      from jsonb_array_elements(reply#>'{changes,pull_page}') r
    )))) as next_reply
  from first_page
)
select unnest(array[
  ok(octet_length((reply->'changes')::text)<=4194304,'one extra byte cannot overrun a later table'),
  is(jsonb_array_length(reply#>'{changes,pull_page}'),1,'the first overflowing change stops the page'),
  is(jsonb_array_length(next_reply#>'{changes,pull_page}'),1,'continuation delivers the other large row'),
  is(next_reply->>'complete','true','the byte-limited continuation also delivers the smaller table')
]) from continuation;
reset role;
update public.pull_page set note = repeat('é',2097152) where id = 1;
set local role authenticated;
select is(public.sync_pull(pg_temp.page_request()),
  '{"status":"error","reason":"response_too_large"}'::jsonb,
  'a single oversized row returns an explicit error instead of looping');
select isnt(current_setting('sync.reads_in_bulk', true), 'on',
  'a pull that ends early leaves later reads of its transaction as they were');
reset role;


-- A view hashes the SQL projection, even where precision requires a string
-- for the corresponding JSON field on the wire.
set local role authenticated;
with view_row as (
  select public.sync_pull(pg_temp.pull_request('pull_composite', '{}',
    '{"scope":"account","columns":["id","amount","tally"],"keyColumns":["id"]}'))
    #> '{changes,pull_composite,0}' as item
)
select is(item->>'version',
  (select encode(sha256(convert_to(to_jsonb(r)::text, 'UTF8')), 'hex')
   from (select id, amount, tally from public.pull_composite) r),
  'account view hashes the typed SQL projection before wire encoding')
from view_row;
reset role;

create temporary table old_identity as select server_id from private.sync_state;
grant select on old_identity to authenticated;
refresh materialized view private.sync_state;
set local role authenticated;
select is(pg_temp.pull_table('pull_typed', '{"33333333-3333-4333-8333-333333333331":"1001"}',
    jsonb_build_object('serverId',(select server_id from old_identity))),
  jsonb_build_object('serverId',(select server_id from private.sync_state),'changes','{}'::jsonb,
    'gone','{}'::jsonb,'more','{}'::jsonb,'complete',false),
  'refreshing a restored server discards all comparison state and requires a full pull');
reset role;

select * from finish();
rollback;
