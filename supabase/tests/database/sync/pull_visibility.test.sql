\set ON_ERROR_STOP on
/**
 * Which rows of a dataset, and of everything stored under it, each role
 * reads directly and receives from `sync_pull`.
 *
 * The rule for one dataset, `util__auth_user_can_access_resource`, is the
 * oracle: whether a policy asks it for each row or compares a whole set of
 * datasets at once, it must return exactly the rows that the rule accepts.
 */
begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
select id::uuid, name || '_visibility@test.dev', 'authenticated', 'authenticated'
from (values
  ('owner', 'e5000001-0000-4000-8000-000000000001'),
  ('admin', 'e5000002-0000-4000-8000-000000000002'),
  ('editor', 'e5000003-0000-4000-8000-000000000003'),
  ('viewer', 'e5000004-0000-4000-8000-000000000004'),
  ('single_share', 'e5000005-0000-4000-8000-000000000005'),
  ('stranger', 'e5000006-0000-4000-8000-000000000006'),
  ('no_workspace', 'e5000007-0000-4000-8000-000000000007')
) as people (name, id);

create temporary table people as
select split_part(email, '_visibility@', 1) as name, id
from auth.users
where email like '%\_visibility@test.dev';

insert into public.workspaces (id, owner_id, name, slug)
values
  ('e5100001-0000-4000-8000-000000000001', 'e5000001-0000-4000-8000-000000000001', 'Visibility', 'visibility-ws'),
  ('e5100002-0000-4000-8000-000000000002', 'e5000006-0000-4000-8000-000000000006', 'Elsewhere', 'visibility-elsewhere');

-- The person with a single share is a member without a role group.
insert into public.workspace_memberships (workspace_id, user_id, role_group_id)
select m.workspace_id, p.id, g.id
from (values
  ('owner', 'e5100001-0000-4000-8000-000000000001'::uuid, 'Global Admin'),
  ('admin', 'e5100001-0000-4000-8000-000000000001'::uuid, 'Global Admin'),
  ('editor', 'e5100001-0000-4000-8000-000000000001'::uuid, 'Global Editor'),
  ('viewer', 'e5100001-0000-4000-8000-000000000001'::uuid, 'Global Viewer'),
  ('single_share', 'e5100001-0000-4000-8000-000000000001'::uuid, null),
  ('stranger', 'e5100002-0000-4000-8000-000000000002'::uuid, 'Global Admin')
) as m (person, workspace_id, role_group)
join people p on p.name = m.person
left join public.role_groups g on g.workspace_id = m.workspace_id and g.name = m.role_group;

insert into public.user_profiles (user_id, workspace_id, membership_id, full_name, display_name)
select user_id, workspace_id, id, 'Person', 'Person'
from public.workspace_memberships
where workspace_id in ('e5100001-0000-4000-8000-000000000001', 'e5100002-0000-4000-8000-000000000002');

insert into public.user_groups (id, workspace_id, name, color)
values ('e5200001-0000-4000-8000-000000000001', 'e5100001-0000-4000-8000-000000000001', 'Team', 'red');
insert into public.user_group_memberships (user_group_id, user_id)
select 'e5200001-0000-4000-8000-000000000001', id from people where name in ('viewer', 'single_share');

-- Child rows need neither their listing, connection or account to exist, nor
-- the triggers that keep those in step.
set local session_replication_role = replica;

/** One dataset for each way that access is given or withheld. */
create temporary table dataset_cases (
  name text primary key,
  id uuid not null default gen_random_uuid(),
  owner text not null,
  is_restricted boolean not null,
  workspace_id uuid not null default 'e5100001-0000-4000-8000-000000000001'
);
insert into dataset_cases (name, owner, is_restricted)
values
  ('open', 'owner', false),
  ('restricted', 'owner', true),
  ('shared with the workspace', 'owner', true),
  ('shared with one person', 'owner', true),
  ('shared with a team', 'owner', true),
  ('shared with a team that needs app access', 'owner', true),
  ('open and editable by one person', 'owner', false),
  ('restricted and shared only with its owner', 'owner', true),
  ('restricted by the editor', 'editor', true),
  ('owned by someone who left', 'no_workspace', true);
-- Many datasets with one access rule between them.
insert into dataset_cases (name, owner, is_restricted)
select 'open copy ' || n, 'owner', false from generate_series(1, 20) n;
insert into dataset_cases (name, owner, is_restricted, workspace_id)
values ('elsewhere', 'stranger', false, 'e5100002-0000-4000-8000-000000000002');

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
select c.id, c.workspace_id, p.id, coalesce(u.id, gen_random_uuid()), c.name, 'csv_file', c.is_restricted
from dataset_cases c
join people p on p.name = c.owner
left join public.user_profiles u on u.user_id = p.id and u.workspace_id = c.workspace_id;

insert into public.resource_shares
  (workspace_id, resource_type, resource_id, principal_type, principal_id, role, requires_app_access)
select c.workspace_id, 'dataset', c.id, s.principal_type::public.share_principal_type, s.principal_id,
  s.role::public.role_level, s.requires_app_access
from (values
  ('shared with the workspace', 'workspace', null, 'viewer', false),
  ('shared with one person', 'user', (select id from people where name = 'single_share'), 'viewer', false),
  ('shared with a team', 'user_group', 'e5200001-0000-4000-8000-000000000001', 'viewer', false),
  ('shared with a team that needs app access', 'user_group', 'e5200001-0000-4000-8000-000000000001', 'viewer', true),
  ('open and editable by one person', 'user', (select id from people where name = 'single_share'), 'editor', false),
  ('restricted and shared only with its owner', 'user', (select id from people where name = 'owner'), 'admin', false)
) as s (dataset, principal_type, principal_id, role, requires_app_access)
join dataset_cases c on c.name = s.dataset;

insert into public.dataset_columns (
  dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx
)
select id, workspace_id, 'column_' || n, 'column_' || n, 'VARCHAR', 'VARCHAR', 'varchar', n
from dataset_cases, generate_series(0, 4) n;
insert into public.dataset_columns__dictionary_bindings
  (workspace_id, dataset_id, dataset_column_id, applied_dictionary_version, mode)
select workspace_id, dataset_id, id, 1, 'reference' from public.dataset_columns
where dataset_id in (select id from dataset_cases) and column_idx < 2;
insert into public.datasets__csv_file (dataset_id, workspace_id, size_in_bytes, delimiter)
select id, workspace_id, 1, ',' from dataset_cases;
insert into public.datasets__google_sheets (dataset_id, workspace_id, google_account_id, google_document_id)
select id, workspace_id, 'account', 'document' from dataset_cases;
insert into public.datasets__open_data (dataset_id, workspace_id, catalog_listing_id)
select id, workspace_id, gen_random_uuid() from dataset_cases;
insert into public.datasets__pdf_file (dataset_id, workspace_id, size_in_bytes, regions, fingerprint)
select id, workspace_id, 1, '[]', '{}' from dataset_cases;
insert into public.datasets__postgres_table
  (dataset_id, workspace_id, connection_id, schema_name, table_name, relation_kind)
select id, workspace_id, gen_random_uuid(), 'public', 'cases', 'table' from dataset_cases;
insert into public.datasets__virtual (dataset_id, workspace_id, raw_sql)
select id, workspace_id, 'select 1' from dataset_cases;
insert into public.datasets__xlsx_file (dataset_id, workspace_id, size_in_bytes)
select id, workspace_id, 1 from dataset_cases;

insert into public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name)
select 'e5300001-0000-4000-8000-000000000001', workspace_id, user_id, id, 'Combined list'
from public.user_profiles
where user_id = (select id from people where name = 'owner');

/** Layouts by the datasets they hold. */
create temporary table layout_cases (
  name text primary key,
  id uuid not null default gen_random_uuid(),
  datasets text[] not null
);
insert into layout_cases (name, datasets)
values
  ('empty', '{}'),
  ('open', '{open}'),
  ('mixed', '{restricted,shared with one person,restricted by the editor}'),
  ('hidden', '{restricted and shared only with its owner}');
insert into public.crosswalks__layouts (id, workspace_id, crosswalk_id, signature, column_names)
select id, 'e5100001-0000-4000-8000-000000000001', 'e5300001-0000-4000-8000-000000000001',
  'l1.' || lpad(to_hex(row_number() over ()), 16, '0'), array['case_id']
from layout_cases;
insert into public.crosswalks__datasets (workspace_id, crosswalk_id, dataset_id, layout_id)
select 'e5100001-0000-4000-8000-000000000001', 'e5300001-0000-4000-8000-000000000001', d.id, l.id
from layout_cases l
cross join unnest(l.datasets) as held (dataset)
join dataset_cases d on d.name = held.dataset;
insert into public.crosswalks__columns (id, workspace_id, crosswalk_id, name, position, data_type)
values ('e5400001-0000-4000-8000-000000000001', 'e5100001-0000-4000-8000-000000000001',
  'e5300001-0000-4000-8000-000000000001', 'case_id', 0, 'varchar');
insert into public.crosswalks__mappings (workspace_id, crosswalk_id, layout_id, column_id, fill)
select 'e5100001-0000-4000-8000-000000000001', 'e5300001-0000-4000-8000-000000000001', id,
  'e5400001-0000-4000-8000-000000000001', '{"version":1,"kind":"empty"}'
from layout_cases;

-- A dashboard shows a map whose points and boundaries are separate datasets.
insert into public.maps (id, workspace_id, owner_id, owner_profile_id, name, config)
select 'e5500001-0000-4000-8000-000000000001', u.workspace_id, u.user_id, u.id, 'Cases by county',
  jsonb_build_object('layers', jsonb_build_array(jsonb_build_object(
    'sourceDatasetId', (select id from dataset_cases where name = 'open'),
    'boundaryDatasetId', (select id from dataset_cases where name = 'shared with one person')
  )))
from public.user_profiles u
where u.user_id = (select id from people where name = 'owner');
insert into public.dashboards
  (id, workspace_id, owner_id, owner_profile_id, name, config, visibility, snapshot_revision)
select 'e5600001-0000-4000-8000-000000000001', u.workspace_id, u.user_id, u.id, 'Overview',
  '{"mapId": "e5500001-0000-4000-8000-000000000001"}', 'workspace', gen_random_uuid()
from public.user_profiles u
where u.user_id = (select id from people where name = 'owner');
set local session_replication_role = origin;

/** Every table whose rows follow the access to one dataset. */
create temporary table child_tables as
select unnest(array[
  'crosswalks__datasets',
  'dataset_columns',
  'dataset_columns__dictionary_bindings',
  'datasets__csv_file',
  'datasets__google_sheets',
  'datasets__open_data',
  'datasets__pdf_file',
  'datasets__postgres_table',
  'datasets__virtual',
  'datasets__xlsx_file'
]) as name;

grant select on people, dataset_cases, layout_cases, child_tables to authenticated;

create function pg_temp.act_as(p_person text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', (select id from people where name = p_person), 'role', 'authenticated'
  )::text, true);
$$;

/**
 * IDs of one table's rows that a person reads under the row policies.
 *
 * @param p_in_bulk Whether the policies compare the whole set of datasets.
 * @param p_id Reads only the row with this ID.
 */
create function pg_temp.after_rows(
  p_person text, p_table text, p_in_bulk boolean, p_id uuid default null
) returns uuid[] language plpgsql as $$
declare v_ids uuid[];
begin
  perform pg_temp.act_as(p_person);
  perform set_config('sync.reads_in_bulk', case when p_in_bulk then 'on' else 'off' end, true);
  set local role authenticated;
  execute format('select coalesce(array_agg(t.id order by t.id), ''{}'') from public.%I t where %s', p_table,
    case when p_id is null then 't.workspace_id in (select workspace_id from dataset_cases)'
      else format('t.id = %L', p_id) end) into v_ids;
  reset role;
  perform set_config('sync.reads_in_bulk', 'off', true);
  return v_ids;
end;
$$;

/**
 * IDs that asking the access rule separately for every row returns.
 *
 * @param p_workspace_id Asks only about the rows of this workspace.
 */
create function pg_temp.before_rows(
  p_person text, p_table text, p_workspace_id uuid default null
) returns uuid[] language plpgsql as $$
declare v_ids uuid[]; v_rule text;
begin
  perform pg_temp.act_as(p_person);
  v_rule := case p_table
    when 'datasets' then 't.owner_id = auth.uid() or public.util__auth_user_may_select_dataset(t.id)'
    when 'crosswalks__datasets' then
      $r$public.util__auth_user_meets_min_app_role(t.workspace_id, 'data_sources', 'viewer')
        and public.util__auth_user_can_access_resource('dataset', t.dataset_id, 'viewer')$r$
    when 'crosswalks__layouts' then
      $r$public.util__auth_user_meets_min_app_role(t.workspace_id, 'data_sources', 'viewer')
        and public.crosswalks__can_view_layout(t.id)$r$
    when 'crosswalks__mappings' then
      $r$public.util__auth_user_meets_min_app_role(t.workspace_id, 'data_sources', 'viewer')
        and public.crosswalks__can_view_layout(t.layout_id)$r$
    else $r$public.util__auth_user_can_access_resource('dataset', t.dataset_id, 'viewer')$r$
  end;
  execute format('select coalesce(array_agg(t.id order by t.id), ''{}'') from public.%I t
    where t.workspace_id in (select workspace_id from dataset_cases)
      and t.workspace_id = coalesce($1, t.workspace_id) and (%s)', p_table, v_rule)
    into v_ids using p_workspace_id;
  return v_ids;
end;
$$;

/** Rows of one table that a person receives on an empty computer. */
create function pg_temp.pulled(p_person text, p_table text) returns setof jsonb language plpgsql as $$
declare v_reply jsonb;
begin
  perform pg_temp.act_as(p_person);
  set local role authenticated;
  select public.sync_pull(jsonb_build_object(
    'contract', 1,
    'serverId', (select server_id from private.sync_state),
    'workspaceId', 'e5100001-0000-4000-8000-000000000001',
    'groups', jsonb_build_object(p_table, jsonb_build_object(
      'columns', (select jsonb_agg(attname) from pg_attribute
        where attrelid = to_regclass('public.' || p_table) and attnum > 0 and not attisdropped
          and has_column_privilege(attrelid, attnum, 'SELECT')),
      'scope', '{"column": "workspace_id"}'::jsonb,
      'digests', '{}'::jsonb
    )),
    'keys', '{}'::jsonb
  )) into v_reply;
  reset role;
  if v_reply->>'complete' <> 'true' then
    raise exception 'the pull is incomplete';
  end if;
  return query select change->'row' from jsonb_array_elements(v_reply->'changes'->p_table) change;
end;
$$;

/** Names of the datasets that a person receives rows of `p_table` for. */
create function pg_temp.pulled_datasets(p_person text, p_table text) returns text[] language sql as $$
  select coalesce(array_agg(distinct c.name order by c.name), '{}')
  from pg_temp.pulled(p_person, p_table) as pulled (body)
  join dataset_cases c on c.id = (body->>case p_table when 'datasets' then 'id' else 'dataset_id' end)::uuid
  where c.name not like 'open copy %';
$$;

/**
 * Rows of the unreadable boundary dataset that arrive with the visible map.
 */
create function pg_temp.leaked_children() returns integer language sql as $$
  select count(*)::integer
  from (select name from child_tables union all select 'datasets') t
  cross join lateral pg_temp.pulled('viewer', t.name) as pulled (body)
  where 'shared with one person' = (
    select c.name from dataset_cases c
    where c.id = (body->>case t.name when 'datasets' then 'id' else 'dataset_id' end)::uuid
  );
$$;

-- Count evaluations of the access rule. This comes before the first read,
-- because a session keeps using the functions it has already looked up.
create sequence pg_temp.rule_evaluations;
alter function private.util__person_resource_role (uuid, public.resource_type, jsonb) rename to uncounted_role;
create function private.util__person_resource_role (
  p_user_id uuid, p_resource_type public.resource_type, p_facts jsonb
) returns public.role_level language plpgsql stable as $$
begin
  perform nextval('pg_temp.rule_evaluations');
  return private.uncounted_role(p_user_id, p_resource_type, p_facts);
end;
$$;

/** How often the viewer's read of a table evaluates the access rule. */
create function pg_temp.count_evaluations(
  p_table text, p_in_bulk boolean, p_id uuid default null
) returns bigint language plpgsql as $$
declare v_before bigint := nextval('pg_temp.rule_evaluations');
begin
  perform pg_temp.after_rows('viewer', p_table, p_in_bulk, p_id);
  return nextval('pg_temp.rule_evaluations') - v_before - 1;
end;
$$;

/** How often the viewer's first pull of a table evaluates the access rule. */
create function pg_temp.count_pull_evaluations(p_table text) returns bigint language plpgsql as $$
declare v_before bigint := nextval('pg_temp.rule_evaluations');
begin
  perform pg_temp.pulled('viewer', p_table);
  return nextval('pg_temp.rule_evaluations') - v_before - 1;
end;
$$;

/** The row of `p_table` stored under the open dataset, or that dataset. */
create function pg_temp.open_row(p_table text) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  execute format('select t.id from public.%I t join dataset_cases c on c.id = t.%I
    where c.name = ''open'' order by t.id limit 1', p_table,
    case p_table when 'datasets' then 'id' else 'dataset_id' end) into strict v_id;
  return v_id;
end;
$$;

select no_plan();

-- Callers that read one row at a time never pay for the other datasets.
select is(pg_temp.count_evaluations(t.name, false, pg_temp.open_row(t.name)), 1::bigint,
  format('reading one row of %s checks one dataset', t.name))
from (select name from child_tables union all select 'datasets') t
order by t.name;

-- The copies all have the same owner, restriction and shares.
select cmp_ok(pg_temp.count_evaluations(t.name, true), '<=',
  (select count(*) from dataset_cases where name not like 'open copy %'),
  format('datasets with the same access are checked together for %s', t.name))
from (select name from child_tables where name <> 'crosswalks__datasets' union all select 'datasets') t
order by t.name;

-- A pull compares every row, then reads those that it sends.
select cmp_ok(pg_temp.count_pull_evaluations(t.name), '<=',
  (select 2 * count(*) from dataset_cases where name not like 'open copy %'),
  format('a pull checks datasets with the same access together for %s', t.name))
from (select name from child_tables where name <> 'crosswalks__datasets' union all select 'datasets') t
order by t.name;
select is(current_setting('sync.reads_in_bulk', true), 'off',
  'a pull leaves later reads of its transaction as they were');

-- The map is readable, its points are, and its boundaries are not.
select is(pg_temp.leaked_children(), 0, 'map and dataset checks independent');
select is((select array_agg(body->>'name') from pg_temp.pulled('viewer', 'maps') as pulled (body)),
  array['Cases by county'], 'a map arrives although its boundaries cannot be read');
select is((select array_agg(body->>'name') from pg_temp.pulled('viewer', 'dashboards') as pulled (body)),
  array['Overview'], 'a dashboard arrives although a dataset behind it cannot be read');
select ok('open' = any (pg_temp.pulled_datasets('viewer', 'datasets')),
  'the readable source of the map arrives');
select is((select count(*) from pg_temp.pulled('single_share', 'maps'))
    + (select count(*) from pg_temp.pulled('single_share', 'dashboards')), 0::bigint,
  'a share of the boundaries opens neither the map nor the dashboard');
select ok('shared with one person' = any (pg_temp.pulled_datasets('single_share', 'dataset_columns')),
  'a share of the boundaries brings their columns');

select is(pg_temp.after_rows(p.name, t.name, r.in_bulk), pg_temp.before_rows(p.name, t.name),
  format('access parity: %s reads %s %s', p.name, t.name, r.name))
from people p
cross join (select name from child_tables union all select 'datasets') t
cross join (values (false, 'row by row'), (true, 'in bulk')) as r (in_bulk, name)
order by p.name, t.name, r.in_bulk;

/** Datasets that each role receives. */
create temporary table expected_datasets (person text, datasets text[]);
insert into expected_datasets
values
  (
    'owner',
    '{open,open and editable by one person,restricted,restricted and shared only with its owner,shared with a team,shared with a team that needs app access,shared with one person,shared with the workspace}'
  ),
  (
    'admin',
    '{open,open and editable by one person,shared with a team,shared with a team that needs app access,shared with one person,shared with the workspace}'
  ),
  ('editor', '{restricted by the editor,shared with the workspace}'),
  (
    'viewer',
    '{open,open and editable by one person,shared with a team,shared with a team that needs app access,shared with the workspace}'
  ),
  (
    'single_share',
    '{open and editable by one person,shared with a team,shared with one person,shared with the workspace}'
  ),
  ('stranger', '{}'),
  ('no_workspace', '{owned by someone who left}');
select is(pg_temp.pulled_datasets(person, 'datasets'), datasets, format('%s receives these datasets', person))
from expected_datasets order by person;

/** IDs of one table's rows that a person receives on an empty computer. */
create function pg_temp.pulled_rows(p_person text, p_table text) returns uuid[] language sql as $$
  select coalesce(array_agg((body->>'id')::uuid order by (body->>'id')::uuid), '{}')
  from pg_temp.pulled(p_person, p_table) as pulled (body);
$$;
select is(pg_temp.pulled_rows(p.name, t.name),
  pg_temp.before_rows(p.name, t.name, 'e5100001-0000-4000-8000-000000000001'),
  format('%s receives the rows of %s that the rule accepts', p.name, t.name))
from people p
cross join (
  select name from child_tables
  union all
  select unnest(array['datasets', 'crosswalks__layouts', 'crosswalks__mappings'])
) t
order by p.name, t.name;
select isnt(pg_temp.pulled_rows('owner', name), '{}', format('the owner receives rows of %s', name))
from child_tables order by name;

/** Whether a person receives a table's rows for the mixed layout. */
create function pg_temp.receives_mixed_layout(p_person text, p_table text) returns boolean language sql as $$
  select exists (
    select from pg_temp.pulled(p_person, p_table) as pulled (body)
    join layout_cases l on l.id = (body->>case p_table when 'crosswalks__layouts' then 'id' else 'layout_id' end)::uuid
    where l.name = 'mixed'
  );
$$;
select ok(pg_temp.receives_mixed_layout('editor', t.name),
  format('one readable dataset is enough to receive a layout''s %s', t.name))
from (values ('crosswalks__layouts'), ('crosswalks__mappings')) as t (name);

-- The layout still holds datasets, but none that the editor can read. A
-- computer that sees no membership must not take it for an empty layout.
delete from public.crosswalks__datasets
where dataset_id = (select id from dataset_cases where name = 'restricted by the editor');
select ok(not pg_temp.receives_mixed_layout('editor', t.name),
  format('the last readable dataset takes the layout out of %s', t.name))
from (values ('crosswalks__layouts'), ('crosswalks__mappings')) as t (name);

-- The planner weighs both forms of a policy, although only one of them runs.
-- The form for bulk reads must not make a few lookups seem to cost more than
-- reading the whole table.
set local session_replication_role = replica;
insert into public.datasets (workspace_id, owner_id, owner_profile_id, name, source_type)
select workspace_id, user_id, id, 'Listed ' || n, 'csv_file'
from public.user_profiles, generate_series(1, 2000) n
where user_id = (select id from people where name = 'owner');
set local session_replication_role = origin;
create temporary table listed_datasets as select id from public.datasets where name like 'Listed %' limit 50;
grant select on listed_datasets to authenticated;
analyze public.datasets;
analyze listed_datasets;

/** The plan for a query that a person runs one row at a time. */
create function pg_temp.plan_for(p_person text, p_query text) returns text language plpgsql as $$
declare v_line text; v_plan text := '';
begin
  perform pg_temp.act_as(p_person);
  set local role authenticated;
  for v_line in execute 'explain (costs off) ' || p_query loop
    v_plan := v_plan || v_line || E'\n';
  end loop;
  reset role;
  return v_plan;
end;
$$;
select matches(
  pg_temp.plan_for('viewer', 'select d.id from listed_datasets join public.datasets d on d.id = listed_datasets.id'),
  'Index Scan using datasets_pkey', 'a few datasets are looked up by ID');

select * from finish();
rollback;
