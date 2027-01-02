\set ON_ERROR_STOP on
/**
 * Proof of deletion: who may be told that a missing record was deleted.
 *
 * Ordinary SELECT under the real row policies is the independent oracle for
 * the person-aware read rules. Refusals come from the public apply function.
 */
begin isolation level repeatable read;

set local search_path to extensions, public;

create temporary table people (name text primary key, id uuid not null);
insert into people values
  ('owner', 'd7000001-0000-4000-8000-000000000001'),
  ('admin', 'd7000002-0000-4000-8000-000000000002'),
  ('editor', 'd7000003-0000-4000-8000-000000000003'),
  ('viewer', 'd7000004-0000-4000-8000-000000000004'),
  ('single-share', 'd7000005-0000-4000-8000-000000000005'),
  ('grouped', 'd7000006-0000-4000-8000-000000000006'),
  ('no-role', 'd7000007-0000-4000-8000-000000000007'),
  ('stranger', 'd7000008-0000-4000-8000-000000000008'),
  ('newcomer', 'd7000009-0000-4000-8000-000000000009');
insert into auth.users (id, email, aud, role)
select id, 'deletion-' || name || '@test.dev', 'authenticated', 'authenticated' from people;

insert into public.workspaces (id, owner_id, name, slug) values
  ('d7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'Deletion', 'deletion-ws'),
  ('d7100002-0000-4000-8000-000000000002', 'd7000008-0000-4000-8000-000000000008', 'Elsewhere', 'deletion-elsewhere');

-- Everyone but the stranger and the newcomer belongs to the first workspace.
insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id, created_at)
select
  overlay(p.id::text placing 'd72' from 1 for 3)::uuid,
  case when p.name in ('stranger', 'newcomer')
    then 'd7100002-0000-4000-8000-000000000002'
    else 'd7100001-0000-4000-8000-000000000001' end::uuid,
  p.id,
  r.id,
  now() - interval '1 day'
from people p
left join public.role_groups r on
  r.workspace_id = 'd7100001-0000-4000-8000-000000000001' and
  r.name = case p.name
    when 'owner' then 'Global Admin'
    when 'admin' then 'Global Admin'
    when 'editor' then 'Global Editor'
    when 'viewer' then 'Global Viewer'
  end;
update public.workspace_memberships m
set role_group_id = null
from people p
where p.id = m.user_id and p.name in ('single-share', 'grouped', 'no-role');
-- Everybody got their role group before any deletion below. An ordinary update
-- of a membership sets the time of this transaction, which is never earlier.
set local session_replication_role = replica;
update public.workspace_memberships set updated_at = created_at where user_id in (select id from people);
set local session_replication_role = origin;
insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
select overlay(m.id::text placing 'd73' from 1 for 3)::uuid, m.user_id, m.workspace_id, m.id, 'Person', 'Person'
from public.workspace_memberships m
join people p on p.id = m.user_id;

insert into public.user_groups (id, workspace_id, name, color)
values ('d7400001-0000-4000-8000-000000000001', 'd7100001-0000-4000-8000-000000000001', 'Readers', 'red');
insert into public.user_group_memberships (user_group_id, user_id, created_at)
values ('d7400001-0000-4000-8000-000000000001', 'd7000006-0000-4000-8000-000000000006', now() - interval '1 day');

-- Resources differ in every fact that decides access. The editor owns one of
-- each, and shares reach one person or one group.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted) values
  ('d7500001-0000-4000-8000-000000000001', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'd7300001-0000-4000-8000-000000000001', 'Open', 'csv_file', false),
  ('d7500002-0000-4000-8000-000000000002', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'd7300001-0000-4000-8000-000000000001', 'Shared', 'csv_file', true),
  ('d7500003-0000-4000-8000-000000000003', 'd7100001-0000-4000-8000-000000000001', 'd7000003-0000-4000-8000-000000000003', 'd7300003-0000-4000-8000-000000000003', 'Private', 'csv_file', true);
insert into public.maps (id, workspace_id, owner_id, owner_profile_id, name, config, is_restricted) values
  ('d7600001-0000-4000-8000-000000000001', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'd7300001-0000-4000-8000-000000000001', 'Open', '{}', false),
  ('d7600002-0000-4000-8000-000000000002', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'd7300001-0000-4000-8000-000000000001', 'Shared', '{}', true),
  ('d7600003-0000-4000-8000-000000000003', 'd7100001-0000-4000-8000-000000000001', 'd7000003-0000-4000-8000-000000000003', 'd7300003-0000-4000-8000-000000000003', 'Private', '{}', true);
insert into public.dashboards (id, workspace_id, owner_id, owner_profile_id, name, config, is_restricted, visibility, snapshot_revision) values
  ('d7700001-0000-4000-8000-000000000001', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'd7300001-0000-4000-8000-000000000001', 'Draft', '{}', false, 'draft', null),
  ('d7700002-0000-4000-8000-000000000002', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'd7300001-0000-4000-8000-000000000001', 'Shared', '{}', true, 'workspace', gen_random_uuid()),
  ('d7700003-0000-4000-8000-000000000003', 'd7100001-0000-4000-8000-000000000001', 'd7000003-0000-4000-8000-000000000003', 'd7300003-0000-4000-8000-000000000003', 'Private', '{}', true, 'draft', null),
  ('d7700004-0000-4000-8000-000000000004', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001', 'd7300001-0000-4000-8000-000000000001', 'Public', '{}', true, 'public', gen_random_uuid());
insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
select 'd7100001-0000-4000-8000-000000000001', v.type::public.resource_type, v.id::uuid, v.principal::public.share_principal_type, v.person::uuid, 'editor'
from (values
  ('dataset', 'd7500002-0000-4000-8000-000000000002', 'user', 'd7000005-0000-4000-8000-000000000005'),
  ('dataset', 'd7500002-0000-4000-8000-000000000002', 'user_group', 'd7400001-0000-4000-8000-000000000001'),
  ('map', 'd7600002-0000-4000-8000-000000000002', 'user', 'd7000005-0000-4000-8000-000000000005'),
  ('map', 'd7600002-0000-4000-8000-000000000002', 'user_group', 'd7400001-0000-4000-8000-000000000001'),
  ('dashboard', 'd7700002-0000-4000-8000-000000000002', 'user', 'd7000005-0000-4000-8000-000000000005'),
  ('dashboard', 'd7700002-0000-4000-8000-000000000002', 'user_group', 'd7400001-0000-4000-8000-000000000001')
) v (type, id, principal, person);

/**
 * Inserts one record into any table. It invents a value for each column that
 * needs one, so the coverage checks below reach every synced table.
 */
create function pg_temp.seed (p_table text, p_values jsonb default '{}')
returns uuid language plpgsql as $$
declare
  v_row jsonb := '{}';
  v_column record;
  v_id uuid := gen_random_uuid();
begin
  for v_column in
    select a.attname, t.typname, t.typtype, t.oid
    from pg_attribute a
    join pg_type t on t.oid = a.atttypid
    where a.attrelid = format('public.%I', p_table)::regclass
      and a.attnum > 0 and not a.attisdropped and a.attnotnull
      and not a.atthasdef and a.attgenerated = '' and a.attidentity = ''
  loop
    v_row := v_row || jsonb_build_object(v_column.attname, case
      when v_column.attname = 'workspace_id' then to_jsonb('d7100001-0000-4000-8000-000000000001'::text)
      when v_column.typtype = 'e' then (
        select to_jsonb(e.enumlabel::text) from pg_enum e where e.enumtypid = v_column.oid order by e.enumsortorder limit 1)
      when v_column.typname = 'uuid' then to_jsonb(gen_random_uuid())
      when v_column.typname in ('text', 'varchar') then to_jsonb('v' || left(md5(random()::text), 8))
      when v_column.typname = 'bool' then 'false'::jsonb
      when v_column.typname in ('timestamptz', 'date') then to_jsonb(now())
      when v_column.typname = 'jsonb' then '{}'::jsonb
      when v_column.typname like '\_%' then '[]'::jsonb
      else '1'::jsonb
    end);
  end loop;
  if exists (select 1 from pg_attribute where attrelid = format('public.%I', p_table)::regclass and attname = 'id' and atttypid = 'uuid'::regtype) then
    v_row := v_row || jsonb_build_object('id', v_id);
  end if;
  v_row := v_row || p_values;
  execute format(
    'insert into public.%I (%s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)',
    p_table, (select string_agg(format('%I', k), ',') from jsonb_object_keys(v_row) k)
  ) using v_row;
  return coalesce((v_row ->> 'id')::uuid, v_id);
end;
$$;

-- Parents are real records, so deletes cascade as they do in use.
set local session_replication_role = replica;
create temporary table seeded (name text primary key, id uuid not null);
do $do$
declare
  v_workspace constant text := 'd7100001-0000-4000-8000-000000000001';
  v_open constant text := 'd7500001-0000-4000-8000-000000000001';
  v_owner constant text := 'd7000001-0000-4000-8000-000000000001';
  v_viewer constant text := 'd7000004-0000-4000-8000-000000000004';
  v_profile constant text := 'd7300001-0000-4000-8000-000000000001';
  v_dataset text;
  v_ids jsonb := '{}';
  v_id uuid;
  v_table text;
begin
  v_ids := v_ids || jsonb_build_object('status', pg_temp.seed('concept_statuses', jsonb_build_object('position', 0, 'color', '#112233')));
  v_ids := v_ids || jsonb_build_object('concept', pg_temp.seed('concepts', jsonb_build_object('owner_id', v_owner, 'default_status_id', v_ids ->> 'status')));
  update public.concept_statuses set concept_id = (v_ids ->> 'concept')::uuid where id = (v_ids ->> 'status')::uuid;
  v_ids := v_ids || jsonb_build_object('attribute', pg_temp.seed('concept_attributes', jsonb_build_object('concept_id', v_ids ->> 'concept')));
  v_ids := v_ids || jsonb_build_object('case', pg_temp.seed('individuals', jsonb_build_object('concept_id', v_ids ->> 'concept', 'status_id', v_ids ->> 'status')));
  v_ids := v_ids || jsonb_build_object('comment', pg_temp.seed('comments', jsonb_build_object('body', '{"type":"doc"}'::jsonb, 'body_text', '', 'individual_id', v_ids ->> 'case', 'author_user_id', v_viewer)));
  v_ids := v_ids || jsonb_build_object('reaction', pg_temp.seed('comment_reactions', jsonb_build_object('comment_id', v_ids ->> 'comment', 'user_id', v_viewer)));
  perform pg_temp.seed('comment_gadget_refs', jsonb_build_object('comment_id', v_ids ->> 'comment', 'display', 'link'));
  perform pg_temp.seed('comment_mentions', jsonb_build_object('comment_id', v_ids ->> 'comment', 'mentioned_user_id', v_owner));
  perform pg_temp.seed('activity_events', jsonb_build_object('individual_id', v_ids ->> 'case'));
  perform pg_temp.seed('attribute_mappings__manual_entry', jsonb_build_object('concept_attribute_id', v_ids ->> 'attribute'));

  v_ids := v_ids || jsonb_build_object('dictionary', pg_temp.seed('data_dictionaries', jsonb_build_object('owner_id', v_owner, 'owner_profile_id', v_profile)));
  v_ids := v_ids || jsonb_build_object('entry', pg_temp.seed('data_dictionaries__entries', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary')));
  v_ids := v_ids || jsonb_build_object('list', pg_temp.seed('data_dictionaries__code_lists', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary')));
  perform pg_temp.seed('data_dictionaries__code_lists', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary'));
  perform pg_temp.seed('data_dictionaries__entry_codings', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary', 'entry_id', v_ids ->> 'entry', 'code_list_id', v_ids ->> 'list'));

  v_ids := v_ids || jsonb_build_object('installation', pg_temp.seed('plugin_installations', '{"plugin_id": "test.deletion"}'));
  perform pg_temp.seed('plugin_data_slot_bindings', jsonb_build_object('installation_id', v_ids ->> 'installation', 'slot_id', 'slot', 'source_type', 'dataset', 'dataset_id', v_open));
  v_ids := v_ids || jsonb_build_object('connection', pg_temp.seed('connections', jsonb_build_object('created_by', v_owner)));
  perform pg_temp.seed('connections__postgres', jsonb_build_object('connection_id', v_ids ->> 'connection'));
  v_ids := v_ids || jsonb_build_object('drive', pg_temp.seed('data_catalog_drives'));
  v_ids := v_ids || jsonb_build_object('listing', pg_temp.seed('data_catalog_listings', jsonb_build_object('drive_id', v_ids ->> 'drive', 'parquet_file_name', 'file', 'pipeline_name', 'pipeline', 'pipeline_run_id', 'run')));
  perform pg_temp.seed('data_catalog_listings__relation_columns', jsonb_build_object('catalog_listing_id', v_ids ->> 'listing'));
  perform pg_temp.seed('data_catalog_facet_counts');
  perform pg_temp.seed('user_nux_progress', jsonb_build_object('user_id', v_viewer, 'tutorial_key', 'deletion'));
  perform pg_temp.seed('workspace_invites', jsonb_build_object('invited_by', v_viewer, 'email', 'invited@test.dev'));
  perform pg_temp.seed('workspaces__geocoding_usage');
  delete from public.subscriptions where workspace_id = v_workspace::uuid;
  perform pg_temp.seed('subscriptions', jsonb_build_object('subscription_owner_id', v_owner));

  v_ids := v_ids || jsonb_build_object('crosswalk', pg_temp.seed('crosswalks', jsonb_build_object('owner_id', v_owner, 'owner_profile_id', v_profile)));
  v_ids := v_ids || jsonb_build_object('output', pg_temp.seed('crosswalks__columns', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk')));
  -- An empty layout is open to every Data Sources viewer.
  v_id := pg_temp.seed('crosswalks__layouts', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'column_names', jsonb_build_array('a')));
  perform pg_temp.seed('crosswalks__mappings', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'layout_id', v_id, 'column_id', v_ids ->> 'output', 'fill', '{"version":1,"kind":"empty"}'::jsonb));

  -- Every table that follows a dataset gets a record on an open, a shared and
  -- a private one.
  foreach v_dataset in array array[v_open, 'd7500002-0000-4000-8000-000000000002', 'd7500003-0000-4000-8000-000000000003'] loop
    v_id := pg_temp.seed('dataset_columns', jsonb_build_object('dataset_id', v_dataset));
    if v_dataset = v_open then
      perform pg_temp.seed('attribute_mappings__dataset_column', jsonb_build_object(
        'concept_attribute_id', v_ids ->> 'attribute', 'dataset_id', v_dataset, 'dataset_column_id', v_id));
    end if;
    perform pg_temp.seed('dataset_columns__dictionary_bindings', jsonb_build_object(
      'dataset_id', v_dataset, 'dataset_column_id', v_id, 'mode', 'convert', 'replaced_data_type', 'varchar',
      'dictionary_id', v_ids ->> 'dictionary', 'entry_id', v_ids ->> 'entry', 'code_list_id', (
        pg_temp.seed('data_dictionaries__code_lists', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary')))));
    perform pg_temp.seed('datasets__geocoding_bindings', jsonb_build_object(
      'dataset_id', v_dataset, 'address_column_ids', jsonb_build_array(v_id), 'country_code', 'us', 'language', 'en',
      'latitude_column_id', pg_temp.seed('dataset_columns', jsonb_build_object('dataset_id', v_dataset)),
      'longitude_column_id', pg_temp.seed('dataset_columns', jsonb_build_object('dataset_id', v_dataset)),
      'match_column_id', pg_temp.seed('dataset_columns', jsonb_build_object('dataset_id', v_dataset)),
      'consented_by', v_owner));
    foreach v_table in array array['datasets__csv_file', 'datasets__geocoded_addresses', 'datasets__google_sheets',
      'datasets__open_data', 'datasets__pdf_file', 'datasets__postgres_table', 'datasets__virtual',
      'datasets__xlsx_file', 'plugin_content_imports'] loop
      perform pg_temp.seed(v_table, jsonb_build_object('dataset_id', v_dataset)
        || case v_table
          when 'datasets__geocoded_addresses' then '{"status": "not_found", "source": "provider"}'::jsonb
          when 'plugin_content_imports' then jsonb_build_object('plugin_id', 'test.deletion', 'content_id', left(v_dataset, 8))
          when 'datasets__open_data' then jsonb_build_object('catalog_listing_id', v_ids ->> 'listing')
          when 'datasets__postgres_table' then jsonb_build_object('connection_id', v_ids ->> 'connection')
          else '{}'::jsonb end);
    end loop;
    perform pg_temp.seed('background_jobs', jsonb_build_object('dataset_id', v_dataset, 'created_by', v_viewer));
    v_id := pg_temp.seed('crosswalks__layouts', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'column_names', jsonb_build_array('a')));
    perform pg_temp.seed('crosswalks__datasets', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'layout_id', v_id, 'dataset_id', v_dataset));
    v_ids := v_ids || jsonb_build_object('layout ' || left(v_dataset, 8), v_id, 'mapping ' || left(v_dataset, 8),
      pg_temp.seed('crosswalks__mappings', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'layout_id', v_id, 'column_id', v_ids ->> 'output', 'fill', '{"version":1,"kind":"empty"}'::jsonb)));
  end loop;
  insert into seeded select key, value::uuid from jsonb_each_text(v_ids);
end;
$do$;
set local session_replication_role = origin;
/** The signed-in person for the statements that follow. */
create function pg_temp.sign_in (p_name text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', (select id from people where name = p_name), 'role', 'authenticated')::text, true);
$$;

/** Sends one change through the public function as a person. */
create function pg_temp.apply_as (p_name text, p_change jsonb, p_workspace text default 'd7100001-0000-4000-8000-000000000001')
returns jsonb language plpgsql as $$
declare v_reply jsonb;
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  v_reply := public.sync_apply(jsonb_build_object('contract', 1, 'operationId', gen_random_uuid(),
    'workspaceId', p_workspace, 'changes', jsonb_build_array(p_change)));
  reset role;
  return v_reply;
end;
$$;

/**
 * Why a record is missing, as the public function answers it to a person. It
 * asks with a delete, which every table accepts: that counts as done for a
 * record with proof of its deletion, and is refused for any other.
 */
create function pg_temp.reason_for (p_name text, p_table text, p_key uuid) returns text language sql as $$
  select case when reply ->> 'status' = 'accepted' then 'deleted' else reply ->> 'reason' end
  from pg_temp.apply_as(p_name, jsonb_build_object('table', p_table, 'key', p_key, 'kind', 'delete')) reply;
$$;

/** Deletes a record through the public function and requires success. */
create function pg_temp.delete_as (p_name text, p_table text, p_key uuid) returns void language plpgsql as $$
declare v_reply jsonb := pg_temp.apply_as(p_name, jsonb_build_object('table', p_table, 'key', p_key, 'kind', 'delete'));
begin
  if v_reply ->> 'status' <> 'accepted' then
    raise exception 'fixture deletion of % was refused: %', p_table, v_reply;
  end if;
end;
$$;

/**
 * The viewer and the shared reader both edit a dataset offline. The owner
 * deletes it. The viewer then loses their membership, so they may not learn
 * that it was deleted, while the reader who still has access must.
 */
create function pg_temp.refusal_for_revoked_writer () returns text language plpgsql as $$
declare v_dataset constant uuid := 'd7500002-0000-4000-8000-000000000002';
begin
  perform pg_temp.delete_as('owner', 'datasets', v_dataset);
  if pg_temp.reason_for('single-share', 'datasets', v_dataset) <> 'deleted' then
    return 'no proof for a person who kept access';
  end if;
  if pg_temp.reason_for('grouped', 'datasets', v_dataset) <> 'deleted' then
    return 'no proof for a person who kept access through a group';
  end if;
  delete from public.user_group_memberships where user_id = 'd7000006-0000-4000-8000-000000000006';
  return pg_temp.reason_for('grouped', 'datasets', v_dataset);
end;
$$;

select no_plan();

savepoint scenario;
select is(pg_temp.refusal_for_revoked_writer(), 'unavailable', 'no evidence disclosed');
rollback to savepoint scenario;

-- Coverage. A synced table without a rule gives nobody access, so a new table
-- must be added to `private.sync_access__rule` or named here with a reason.
create temporary table unsynced (table_id text primary key, reason text not null);
insert into unsynced values
  ('data_pages__publish_settings', 'publish choices are read online'),
  ('dexie_dbs', 'browser database tracking'),
  ('map_jitter_salts', 'a secret that never leaves the server'),
  ('sync_replaced_versions', 'follows the record it belongs to'),
  ('tokens__google', 'provider credentials'),
  ('usage_analytics_events', 'telemetry');
create temporary table synced as
select c.relname::text as table_id, private.sync_access__key_column(c.relname) as key
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  and has_any_column_privilege('authenticated', c.oid, 'SELECT')
  and c.relname not in (select table_id from unsynced);
select is_empty(
  $q$select table_id from synced where private.sync_access__rule(table_id) is null$q$,
  'every synced table has a read rule');
select is_empty(
  $q$select table_id from unsynced where private.sync_access__rule(table_id) is not null$q$,
  'no rule covers a table that is not synced');
select is_empty(
  $q$select c.conrelid::regclass, c.confrelid::regclass from pg_constraint c
    join pg_class child on child.oid = c.conrelid join pg_class parent on parent.oid = c.confrelid
    where c.contype = 'f' and c.confdeltype = 'c' and parent.relnamespace = 'public'::regnamespace
      and private.sync_access__rule(child.relname) is not null and private.sync_access__rule(parent.relname) is null$q$,
  'no synced table is deleted through a table the proof does not follow');
-- A delete keeps no child records of a table without a read rule. Workspaces
-- are left out, because everything of a workspace goes with it.
select set_eq(
  $q$select format('%s > %s', parent.relname, child.relname) from pg_constraint c
    join pg_class child on child.oid = c.conrelid join pg_class parent on parent.oid = c.confrelid
    where c.contype = 'f' and c.confdeltype = 'c' and parent.relnamespace = 'public'::regnamespace
      and child.relnamespace = 'public'::regnamespace and parent.relname <> 'workspaces'
      and has_any_column_privilege('authenticated', child.oid, 'SELECT')
      and private.sync_access__rule(parent.relname) is not null and private.sync_access__rule(child.relname) is null$q$,
  $q$values ('dashboards > data_pages__publish_settings'), ('maps > map_jitter_salts')$q$,
  'only these child records go with their parent and are not kept');
-- With the rules named here the workspace or the person alone decides who reads
-- a record. In any other table the record itself does.
select is_empty(
  $q$select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'sync_replaced_versions'
      and has_any_column_privilege('authenticated', c.oid, 'UPDATE')
      and coalesce(private.sync_access__rule(c.relname), 'none') not in (
        'anyone', 'member', 'member_or_owner', 'own', 'own_or_member', 'data_editor', 'data_viewer')
      and not exists (select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
        -- `tgtype` 8 is after delete, for each statement.
        where t.tgrelid = c.oid and t.tgoldtable = 'removed' and t.tgtype = 8
          and p.proname = 'sync_replaced_versions__remove_unproven')$q$,
  'every table whose records decide who reads them removes the kept versions that go without proof');

/** Rows of one table, as an ordinary read or as the person-aware rule. */
create function pg_temp.readable (p_name text, p_table text, p_ordinary boolean) returns text[] language plpgsql as $$
declare v_rows text[];
begin
  perform pg_temp.sign_in(p_name);
  if p_ordinary then set local role authenticated; end if;
  execute format('select array_agg(to_jsonb(t) ->> %L order by to_jsonb(t) ->> %1$L) from public.%I t where %s',
    case p_table when 'comment_mentions' then 'comment_id' when 'workspaces__geocoding_usage' then 'workspace_id'
      else coalesce((select key from synced where table_id = p_table), 'id') end, p_table,
    case when p_ordinary then 'true' else 'private.sync_access__may_read($1, $2, to_jsonb(t))' end)
  into v_rows using (select id from people where name = p_name), p_table;
  reset role;
  return coalesce(v_rows, '{}');
end;
$$;
grant select on synced, people to authenticated;

select ok(cardinality(pg_temp.readable('owner', table_id, false) || pg_temp.readable('viewer', table_id, false)) > 0,
  format('%s has a record to compare', table_id))
from synced order by table_id;
select is(pg_temp.readable(p.name, s.table_id, false), pg_temp.readable(p.name, s.table_id, true),
  format('%s reads the same %s as an ordinary select', p.name, s.table_id))
from people p cross join synced s order by p.name, s.table_id;
select is(private.sync_access__may_read(null, table_id, '{}'), false, format('nobody signed in reads no %s', table_id))
from synced order by table_id;
select is(private.sync_access__may_read('d7000001-0000-4000-8000-000000000001', 'unknown', '{"id": "d7000001-0000-4000-8000-000000000001"}'),
  false, 'an unknown table gives no access');

/**
 * Deletes each record of a table alone, then compares who has proof with who
 * could read it before and still belongs to its workspace. Every deletion is
 * undone. Returns the first difference.
 */
create function pg_temp.proof_difference (p_table text) returns text language plpgsql as $$
declare
  v_key name := (select key from synced where table_id = p_table);
  v_id uuid;
  v_person record;
  v_before jsonb;
  v_difference text;
  v_proof private.sync_deletion_evidence;
begin
  for v_id in execute format('select %I from public.%I', v_key, p_table) loop
    select jsonb_object_agg(name, v_id::text = any (pg_temp.readable(name, p_table, true))) into v_before from people;
    begin
      perform private.sync_deletion_evidence__capture(p_table, array[v_id]);
      set local session_replication_role = replica;
      execute format('delete from public.%I where %I = $1', p_table, v_key) using v_id;
      set local session_replication_role = origin;
      select * into strict v_proof from private.sync_deletion_evidence where table_id = p_table and row_id = v_id;
      for v_person in select * from people loop
        if private.sync_deletion_evidence__allows(v_person.id, v_proof) is distinct from (
          (v_before ->> v_person.name)::boolean
          and (v_proof.workspace_id is null or public.util__is_workspace_member(v_proof.workspace_id, v_person.id))
        ) then
          v_difference := format('%s %s: %s could%s read it', p_table, v_id, v_person.name,
            case when (v_before ->> v_person.name)::boolean then '' else ' not' end);
        end if;
      end loop;
      raise exception using errcode = 'AV002';
    exception when sqlstate 'AV002' then null;
    end;
    exit when v_difference is not null;
  end loop;
  return v_difference;
end;
$$;
select is(pg_temp.proof_difference(table_id), null, format('proof for %s matches who could read it', table_id))
from synced where key is not null and table_id <> 'workspaces' order by table_id;

-- Cascades. The reader learns about every record that went with its parent.
create function pg_temp.children_of (p_condition text) returns table (table_id text, row_id uuid) language plpgsql as $$
begin
  return query execute 'select e.table_id, e.row_id from private.sync_deletion_evidence e where ' || p_condition;
end;
$$;

savepoint scenario;
select pg_temp.delete_as('owner', 'datasets', 'd7500002-0000-4000-8000-000000000002');
select set_eq(
  'select distinct table_id from private.sync_deletion_evidence',
  $q$select unnest(array['datasets', 'background_jobs', 'crosswalks__datasets', 'dataset_columns',
    'dataset_columns__dictionary_bindings', 'datasets__csv_file', 'datasets__geocoded_addresses',
    'datasets__geocoding_bindings', 'datasets__google_sheets', 'datasets__open_data', 'datasets__pdf_file',
    'datasets__postgres_table', 'datasets__virtual', 'datasets__xlsx_file', 'plugin_content_imports'])$q$,
  'a deleted dataset leaves proof for everything deleted with it');
select is((select count(*) from private.sync_deletion_evidence e where e.facts #> '{datasets,0,facts}' is not null), 0::bigint,
  'a child deleted with its dataset relies on the proof of the dataset');
select is(pg_temp.reason_for('single-share', 'dataset_columns', row_id), 'deleted', 'a column deleted with its dataset is proved')
from private.sync_deletion_evidence where table_id = 'dataset_columns' limit 1;
select is(pg_temp.reason_for('no-role', 'dataset_columns', row_id), 'unavailable', 'a column of a closed dataset stays unavailable')
from private.sync_deletion_evidence where table_id = 'dataset_columns' limit 1;
rollback to savepoint scenario;

savepoint scenario;
select pg_temp.delete_as('owner', 'individuals', id) from seeded where name = 'case';
select is(pg_temp.reason_for('viewer', 'comment_reactions', id), 'deleted', 'proof follows a case to its comments and their reactions')
from seeded where name = 'reaction';
rollback to savepoint scenario;

savepoint scenario;
select pg_temp.delete_as('owner', 'crosswalks', id) from seeded where name = 'crosswalk';
select is(private.sync_deletion_evidence__allows('d7000004-0000-4000-8000-000000000004', e), true,
  'a mapping of an open layout is proved to a viewer') from seeded s join private.sync_deletion_evidence e on e.row_id = s.id where s.name = 'mapping d7500001';
select is(private.sync_deletion_evidence__allows('d7000004-0000-4000-8000-000000000004', e), false,
  'a visible crosswalk does not prove a mapping of a closed layout') from seeded s join private.sync_deletion_evidence e on e.row_id = s.id where s.name = 'mapping d7500003';
-- The dataset closes to the viewer. Neither the layout nor its proof changes.
update public.datasets set is_restricted = true where id = 'd7500001-0000-4000-8000-000000000001';
select is(private.sync_deletion_evidence__allows('d7000004-0000-4000-8000-000000000004', e), false,
  'losing the dataset later withdraws proof of the mapping') from seeded s join private.sync_deletion_evidence e on e.row_id = s.id where s.name = 'mapping d7500001';
select is(private.sync_deletion_evidence__allows('d7000001-0000-4000-8000-000000000001', e), true,
  'a person who can still open the dataset keeps proof of the mapping') from seeded s join private.sync_deletion_evidence e on e.row_id = s.id where s.name = 'mapping d7500001';
rollback to savepoint scenario;

-- A live record never counts as deleted, even when the person cannot see it.
select is(pg_temp.reason_for('viewer', 'datasets', 'd7500003-0000-4000-8000-000000000003'), 'unavailable',
  'a hidden record is unavailable');
select is(pg_temp.reason_for('viewer', 'datasets', gen_random_uuid()), 'unavailable', 'an unknown record is unavailable');

-- Access that ended before the deletion, or changed after it.
savepoint scenario;
delete from public.resource_shares where resource_id = 'd7500002-0000-4000-8000-000000000002' and principal_type = 'user';
select pg_temp.delete_as('owner', 'datasets', 'd7500002-0000-4000-8000-000000000002');
select is(pg_temp.reason_for('single-share', 'datasets', 'd7500002-0000-4000-8000-000000000002'), 'unavailable',
  'access that ended before the deletion proves nothing');
insert into public.user_group_memberships (user_group_id, user_id, created_at)
values ('d7400001-0000-4000-8000-000000000001', 'd7000007-0000-4000-8000-000000000007', now() + interval '1 second');
select is(pg_temp.reason_for('no-role', 'datasets', 'd7500002-0000-4000-8000-000000000002'), 'unavailable',
  'joining the group after the deletion proves nothing');
rollback to savepoint scenario;

savepoint scenario;
select pg_temp.delete_as('owner', 'datasets', 'd7500001-0000-4000-8000-000000000001');
select is(pg_temp.reason_for('viewer', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'deleted', 'a role that still opens datasets keeps the proof');
insert into public.workspace_memberships (workspace_id, user_id, role_group_id, created_at)
select 'd7100001-0000-4000-8000-000000000001', 'd7000009-0000-4000-8000-000000000009', role_group_id, now() + interval '1 second'
from public.workspace_memberships where user_id = 'd7000004-0000-4000-8000-000000000004';
select is(pg_temp.reason_for('newcomer', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'unavailable',
  'joining the workspace after the deletion proves nothing');
update public.workspace_memberships set role_group_id = null where user_id = 'd7000004-0000-4000-8000-000000000004';
select is(pg_temp.reason_for('viewer', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'unavailable', 'a role lost later withdraws the proof');
select is(pg_temp.reason_for('stranger', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'unavailable', 'a stranger learns nothing');
rollback to savepoint scenario;

savepoint scenario;
select pg_temp.delete_as('owner', 'datasets', 'd7500001-0000-4000-8000-000000000001');
delete from public.workspace_memberships where user_id = 'd7000004-0000-4000-8000-000000000004';
insert into public.workspace_memberships (workspace_id, user_id)
values ('d7100002-0000-4000-8000-000000000002', 'd7000004-0000-4000-8000-000000000004');
select is(pg_temp.reason_for('viewer', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'unavailable',
  'leaving the workspace withdraws the proof');
rollback to savepoint scenario;

-- A person loses their only workspace after they edited a case there.
savepoint scenario;
select is(pg_temp.apply_as('admin', jsonb_build_object('table', 'individuals', 'key', id, 'kind', 'update',
  'data', '{"name": "Theirs"}'::jsonb)) ->> 'status', 'accepted', 'a member edits a case') from seeded where name = 'case';
select is(pg_temp.apply_as('owner', jsonb_build_object('table', 'individuals', 'key', id, 'kind', 'update',
  'from', '{"name": "Older"}'::jsonb, 'data', '{"name": "Mine"}'::jsonb)) ->> 'status', 'accepted', 'a later edit replaces it')
from seeded where name = 'case';
select is((select count(*) from public.sync_replaced_versions where previous_user_id = 'd7000002-0000-4000-8000-000000000002'), 1::bigint,
  'their version was kept');
delete from public.workspace_memberships where user_id = 'd7000002-0000-4000-8000-000000000002';
select is(pg_temp.reason_for('admin', 'individuals', id), 'unavailable', 'a case that still exists is unavailable to them')
from seeded where name = 'case';
select pg_temp.sign_in('admin');
create temporary table account_pull as select null::jsonb as reply;
grant select, update on account_pull to authenticated;
set local role authenticated;
update account_pull set reply = public.sync_pull(jsonb_build_object(
  'contract', 1, 'serverId', null, 'workspaceId', null, 'groups', '{}'::jsonb, 'keys', '{}'::jsonb));
update account_pull set reply = public.sync_pull(jsonb_build_object(
  'contract', 1, 'serverId', reply ->> 'serverId', 'workspaceId', null,
  'groups', jsonb_build_object(
    'workspaces', '{"columns": ["id", "name"], "scope": "account", "digests": {}}'::jsonb,
    'sync_replaced_versions', '{"columns": ["id", "value"], "scope": "account", "digests": {}}'::jsonb),
  'keys', '{"workspaces": {"d7100001-0000-4000-8000-000000000001": "1"}}'::jsonb));
reset role;
select is(reply #> '{gone,workspaces}', '["d7100001-0000-4000-8000-000000000001"]'::jsonb, 'one account pull reports the workspace gone')
from account_pull;
select is(coalesce(jsonb_array_length(reply #> '{changes,sync_replaced_versions}'), 0), 0, 'the same pull returns no kept version')
from account_pull;
select is(reply ->> 'complete', 'true', 'the same pull is complete') from account_pull;
select pg_temp.delete_as('owner', 'individuals', id) from seeded where name = 'case';
select is(pg_temp.reason_for('admin', 'individuals', id), 'unavailable', 'its later deletion stays unavailable to them')
from seeded where name = 'case';
rollback to savepoint scenario;

-- Access through a role, at the deletion and today. Both must hold.

/** Captures and deletes one record without its ordinary triggers. */
create function pg_temp.remove (p_table text, p_key uuid) returns void language plpgsql as $$
begin
  perform private.sync_deletion_evidence__capture(p_table, array[p_key]);
  set local session_replication_role = replica;
  execute format('delete from public.%I where %I = $1', p_table, private.sync_access__key_column(p_table)) using p_key;
  set local session_replication_role = origin;
end;
$$;

/** Asks the proof itself, also for a table that no client may write. */
create function pg_temp.has_proof (p_name text, p_table text, p_key uuid) returns boolean language sql as $$
  select coalesce(bool_or(private.sync_deletion_evidence__allows((select id from people where name = p_name), e)), false)
  from private.sync_deletion_evidence e where e.table_id = p_table and e.row_id = p_key;
$$;

/** Moves a person to a role group, or out of every one. */
create function pg_temp.move_to (p_name text, p_role_group text) returns void language sql as $$
  update public.workspace_memberships
  set role_group_id = (select id from public.role_groups
    where workspace_id = 'd7100001-0000-4000-8000-000000000001' and name = p_role_group)
  where user_id = (select id from people where name = p_name);
$$;

/** Sets what a role group may do in Data Sources, or removes its access. */
create function pg_temp.set_data_role (p_role_group text, p_role public.role_level) returns void language sql as $$
  delete from public.role_group_app_roles a using public.role_groups g
  where g.id = a.role_group_id and a.app = 'data_sources' and g.name = p_role_group
    and g.workspace_id = 'd7100001-0000-4000-8000-000000000001';
  insert into public.role_group_app_roles (role_group_id, app, role)
  select id, 'data_sources', p_role from public.role_groups
  where name = p_role_group and workspace_id = 'd7100001-0000-4000-8000-000000000001' and p_role is not null;
$$;

-- The time a person got their role does not depend on the time zone of the
-- session that stored it.
savepoint scenario;
set local timezone = 'Asia/Tokyo';
select pg_temp.move_to('viewer', 'Global Editor');
set local timezone = 'America/New_York';
select pg_temp.move_to('editor', 'Global Viewer');
set local timezone = 'UTC';
select is(m.updated_at, now(), format('a role stored %s UTC has the time it was stored', v.session))
from (values ('viewer', 'ahead of'), ('editor', 'behind')) v (name, session)
join people p on p.name = v.name
join public.workspace_memberships m on m.user_id = p.id;
rollback to savepoint scenario;

savepoint scenario;
set local session_replication_role = replica;
update public.dashboards set visibility = 'workspace', snapshot_revision = gen_random_uuid()
where id = 'd7700001-0000-4000-8000-000000000001';
set local session_replication_role = origin;
create temporary table by_role as
select 'datasets' as table_id, 'd7500001-0000-4000-8000-000000000001'::uuid as id
union all select 'maps', 'd7600001-0000-4000-8000-000000000001'
union all select 'dashboards', 'd7700001-0000-4000-8000-000000000001'
union all select 'crosswalks', id from seeded where name = 'crosswalk'
union all select 'data_dictionaries', id from seeded where name = 'dictionary'
union all select 'connections', id from seeded where name = 'connection'
union all select 'workspace_invites', id from public.workspace_invites where email = 'invited@test.dev';
select pg_temp.remove(table_id, id) from by_role;
select is(pg_temp.has_proof('admin', table_id, id), true, format('a role held at the deletion proves %s', table_id)) from by_role;
select is(pg_temp.has_proof('no-role', table_id, id), false, format('%s stay unavailable without a role', table_id)) from by_role;
select pg_temp.move_to('no-role', 'Global Viewer');
select is(pg_temp.has_proof('no-role', table_id, id), false, format('a viewer role gained later does not prove %s', table_id)) from by_role;
select pg_temp.move_to('no-role', 'Global Editor');
select is(pg_temp.has_proof('no-role', table_id, id), false, format('an editor role gained later does not prove %s', table_id)) from by_role;
select pg_temp.move_to('no-role', 'Global Admin');
select is(pg_temp.has_proof('no-role', table_id, id), false, format('an admin role gained later does not prove %s', table_id)) from by_role;
rollback to savepoint scenario;

-- The rights of a role group change, and nobody moves.
savepoint scenario;
select pg_temp.set_data_role('Global Viewer', null);
select pg_temp.remove('crosswalks', id) from seeded where name = 'crosswalk';
select pg_temp.remove('datasets', 'd7500001-0000-4000-8000-000000000001');
select pg_temp.set_data_role('Global Viewer', 'viewer');
select is(pg_temp.reason_for('viewer', 'crosswalks', id), 'unavailable', 'rights given to a role group later prove no crosswalk')
from seeded where name = 'crosswalk';
select is(pg_temp.reason_for('viewer', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'unavailable',
  'rights given to a role group later prove no dataset');
rollback to savepoint scenario;

savepoint scenario;
create temporary table open_column as
select id from public.dataset_columns where dataset_id = 'd7500001-0000-4000-8000-000000000001' limit 1;
select pg_temp.delete_as('owner', 'datasets', 'd7500001-0000-4000-8000-000000000001');
select pg_temp.set_data_role('Global Editor', 'viewer');
select is(pg_temp.reason_for('editor', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'unavailable',
  'an editor whose role is lowered later gets no proof of a dataset they could not list');
select is(pg_temp.reason_for('editor', 'dataset_columns', id), 'deleted', 'the same editor keeps proof of a column they could read')
from open_column;
rollback to savepoint scenario;

savepoint scenario;
select pg_temp.remove('crosswalks', id) from seeded where name = 'crosswalk';
update public.role_groups set name = 'Readers' where name = 'Global Viewer' and workspace_id = 'd7100001-0000-4000-8000-000000000001';
select pg_temp.set_data_role('Readers', 'viewer');
select is(pg_temp.reason_for('viewer', 'crosswalks', id), 'deleted', 'a role group renamed and saved again keeps the proof')
from seeded where name = 'crosswalk';
select pg_temp.move_to('viewer', 'Global Editor');
select is(pg_temp.reason_for('viewer', 'crosswalks', id), 'unavailable', 'a person who moved to another role group cannot show past access')
from seeded where name = 'crosswalk';
rollback to savepoint scenario;

-- The workspace changes hands.
savepoint scenario;
set local session_replication_role = replica;
update public.workspace_memberships set role_group_id = null where user_id = 'd7000001-0000-4000-8000-000000000001';
set local session_replication_role = origin;
select pg_temp.remove('crosswalks', id) from seeded where name = 'crosswalk';
select is(pg_temp.reason_for('owner', 'crosswalks', id), 'deleted', 'owning the workspace at the deletion proves the record')
from seeded where name = 'crosswalk';
set local session_replication_role = replica;
update public.workspaces set owner_id = 'd7000007-0000-4000-8000-000000000007' where id = 'd7100001-0000-4000-8000-000000000001';
set local session_replication_role = origin;
select is(pg_temp.reason_for('no-role', 'crosswalks', id), 'unavailable', 'owning the workspace only since the deletion proves nothing')
from seeded where name = 'crosswalk';
select is(pg_temp.reason_for('owner', 'crosswalks', id), 'unavailable', 'a former owner without a role has no access today')
from seeded where name = 'crosswalk';
rollback to savepoint scenario;

-- Access that never came from a role does not depend on one.
savepoint scenario;
insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, role)
values ('d7100001-0000-4000-8000-000000000001', 'map', 'd7600002-0000-4000-8000-000000000002', 'workspace', 'viewer');
select pg_temp.remove('datasets', 'd7500002-0000-4000-8000-000000000002');
select pg_temp.remove('datasets', 'd7500003-0000-4000-8000-000000000003');
select pg_temp.remove('maps', 'd7600002-0000-4000-8000-000000000002');
select pg_temp.remove('comment_reactions', id) from seeded where name = 'reaction';
select pg_temp.move_to(name, 'Global Viewer') from people where name in ('single-share', 'grouped', 'no-role', 'editor');
select is(pg_temp.reason_for('single-share', 'datasets', 'd7500002-0000-4000-8000-000000000002'), 'deleted',
  'a direct share proves the record after a move to another role group');
select is(pg_temp.reason_for('grouped', 'datasets', 'd7500002-0000-4000-8000-000000000002'), 'deleted', 'a group share still proves deletion after a role-group move');
select is(pg_temp.reason_for('no-role', 'maps', 'd7600002-0000-4000-8000-000000000002'), 'deleted', 'a workspace share still proves deletion after a role-group move');
select is(pg_temp.reason_for('editor', 'datasets', 'd7500003-0000-4000-8000-000000000003'), 'deleted', 'ownership still proves deletion after a role-group move');
select is(pg_temp.reason_for('no-role', 'comment_reactions', id), 'deleted', 'workspace membership still proves deletion after a role-group move')
from seeded where name = 'reaction';
rollback to savepoint scenario;

savepoint scenario;
update public.resource_shares set requires_app_access = true where principal_type = 'user_group';
select pg_temp.remove('datasets', 'd7500002-0000-4000-8000-000000000002');
select pg_temp.move_to('grouped', 'Global Viewer');
select is(pg_temp.reason_for('grouped', 'datasets', 'd7500002-0000-4000-8000-000000000002'), 'unavailable',
  'a group share that needs an app role proves nothing with a role gained later');
rollback to savepoint scenario;

-- Role facts belong to the deletion, not to each record it removed.
savepoint scenario;
select pg_temp.delete_as('owner', 'datasets', 'd7500001-0000-4000-8000-000000000001');
select ok((select count(*) from private.sync_deletion_evidence) > 1, 'a deleted dataset takes other records with it');
select is((select count(*) from private.sync_deletion_roles), 1::bigint, 'the roles are stored once for all of them');
select is((select workspace_owner_id from private.sync_deletion_roles), 'd7000001-0000-4000-8000-000000000001'::uuid,
  'the workspace owner is stored by id');
select is(
  (select app_roles from private.sync_deletion_roles),
  (select jsonb_object_agg(g.id, g.roles) from (
    select rg.id, jsonb_object_agg(a.app, a.role) as roles
    from public.role_groups rg join public.role_group_app_roles a on a.role_group_id = rg.id
    where rg.workspace_id = 'd7100001-0000-4000-8000-000000000001' group by rg.id) g),
  'each role group is stored by id with its app roles, and no person');
select is((select array_agg(distinct facts ->> 'deleted_by') from private.sync_deletion_evidence), array['d7000001-0000-4000-8000-000000000001'],
  'the proof of each record names the person who deleted it by id');
rollback to savepoint scenario;

/** One stored request, so a repeat can send the same bytes again. */
create temporary table sent (name text primary key, request jsonb not null);
create function pg_temp.remember (p_name text, p_changes jsonb) returns void language sql as $$
  insert into sent values (p_name, jsonb_build_object('contract', 1, 'operationId', gen_random_uuid(),
    'workspaceId', 'd7100001-0000-4000-8000-000000000001', 'changes', p_changes));
$$;
create function pg_temp.send (p_person text, p_name text) returns jsonb language plpgsql as $$
declare v_request jsonb := (select request from sent where name = p_name); v_reply jsonb;
begin
  perform pg_temp.sign_in(p_person);
  set local role authenticated;
  v_reply := public.sync_apply(v_request);
  reset role;
  return v_reply - 'operationId';
end;
$$;
/** Every stored field of the receipt, to show that a repeat writes nothing. */
create function pg_temp.receipt_of (p_name text) returns text language sql as $$
  select r.xmin::text || ' ' || to_jsonb(r)::text from private.sync_receipts r
  where r.operation_id = (select (request ->> 'operationId')::uuid from sent where name = p_name);
$$;
create function pg_temp.edit (p_table text, p_key uuid) returns jsonb language sql as $$
  select jsonb_build_object('table', p_table, 'key', p_key, 'kind', 'update', 'data', '{"name": "Offline"}'::jsonb);
$$;

-- A repeated request. "deleted" is checked again, every other answer stays.
savepoint scenario;
select pg_temp.remember('dataset', jsonb_build_array(pg_temp.edit('datasets', 'd7500002-0000-4000-8000-000000000002')));
select pg_temp.remember('other id', jsonb_build_array(pg_temp.edit('datasets', 'd7500002-0000-4000-8000-000000000002')));
select pg_temp.delete_as('owner', 'datasets', 'd7500002-0000-4000-8000-000000000002');
select is(pg_temp.send('single-share', 'dataset'), '{"status": "refused", "reason": "deleted", "change": 0, "missing": [{"change": 0, "reason": "deleted"}]}'::jsonb,
  'a proved deletion names the refused change');
create temporary table receipts as select pg_temp.receipt_of('dataset') as before;
select is(pg_temp.send('single-share', 'dataset'), '{"status": "refused", "reason": "deleted", "change": 0, "missing": [{"change": 0, "reason": "deleted"}]}'::jsonb,
  format('repeat %s with nothing changed gets the same answer', n)) from generate_series(1, 3) n;

savepoint repeat;
delete from public.workspace_memberships where user_id = 'd7000005-0000-4000-8000-000000000005';
select is(pg_temp.send('single-share', 'dataset'), '{"status": "refused", "reason": "unavailable", "change": 0, "missing": [{"change": 0, "reason": "unavailable"}]}'::jsonb,
  'a repeat after the person lost access is unavailable');
select is(pg_temp.receipt_of('dataset'), (select before from receipts), 'the repeat leaves the receipt as it was');
rollback to savepoint repeat;

delete from private.sync_deletion_evidence;
select is(pg_temp.send('single-share', 'dataset'), '{"status": "refused", "reason": "unavailable", "change": 0, "missing": [{"change": 0, "reason": "unavailable"}]}'::jsonb,
  'a repeat after the proof was erased is unavailable');
select is(pg_temp.receipt_of('dataset'), (select before from receipts), 'erased proof does not change the receipt either');
rollback to savepoint repeat;

set local session_replication_role = replica;
delete from public.subscriptions where workspace_id = 'd7100001-0000-4000-8000-000000000001';
set local session_replication_role = origin;
delete from public.data_dictionaries where workspace_id = 'd7100001-0000-4000-8000-000000000001';
delete from public.workspaces where id = 'd7100001-0000-4000-8000-000000000001';
select is(pg_temp.send('single-share', 'dataset'), '{"status": "refused", "reason": "unavailable", "change": 0, "missing": [{"change": 0, "reason": "unavailable"}]}'::jsonb,
  'a repeat after the workspace was removed is unavailable');
select is(pg_temp.receipt_of('dataset'), (select before from receipts), 'removing the workspace does not change the receipt');
rollback to savepoint repeat;

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type)
values ('d7500002-0000-4000-8000-000000000002', 'd7100001-0000-4000-8000-000000000001', 'd7000005-0000-4000-8000-000000000005',
  'd7300005-0000-4000-8000-000000000005', 'Again', 'csv_file');
select is(pg_temp.send('single-share', 'dataset') ->> 'reason', 'unavailable', 'a record that exists again is not called deleted');
select is((select name from public.datasets where id = 'd7500002-0000-4000-8000-000000000002'), 'Again', 'the repeat does not apply the edit to it');
rollback to savepoint repeat;

-- A receipt without a position cannot say which record it means.
update private.sync_receipts set refused_change = null where user_id = 'd7000005-0000-4000-8000-000000000005';
select is(pg_temp.send('single-share', 'dataset'), '{"status": "refused", "reason": "unavailable", "missing": [{"change": 0, "reason": "deleted"}]}'::jsonb,
  'a receipt without a position answers unavailable');
rollback to savepoint repeat;

update sent set request = jsonb_set(request, '{changes,0,data,name}', '"Different"') where name = 'dataset';
select is(pg_temp.send('single-share', 'dataset'), '{"status": "refused", "reason": "id_reused"}'::jsonb,
  'different bytes under the same id are refused before any proof is checked');
rollback to savepoint repeat;

select is(pg_temp.send('no-role', 'other id'), '{"status": "refused", "reason": "unavailable", "change": 0, "missing": [{"change": 0, "reason": "unavailable"}]}'::jsonb,
  'a person without access gets unavailable');
insert into public.user_group_memberships (user_group_id, user_id, created_at)
values ('d7400001-0000-4000-8000-000000000001', 'd7000007-0000-4000-8000-000000000007', now() - interval '1 day');
select is(pg_temp.reason_for('no-role', 'datasets', 'd7500002-0000-4000-8000-000000000002'), 'deleted',
  'the same person now has proof for a new request');
select is(pg_temp.send('no-role', 'other id'), '{"status": "refused", "reason": "unavailable", "change": 0, "missing": [{"change": 0, "reason": "unavailable"}]}'::jsonb,
  'a stored unavailable never becomes deleted');
rollback to savepoint scenario;

-- Other refusals keep the stored reason and name no change.
savepoint scenario;
select pg_temp.remember('strict', jsonb_build_array(pg_temp.edit('datasets', 'd7500002-0000-4000-8000-000000000002')
  || '{"onlyIfUnchanged": true, "from": {"name": "Stale"}}'));
select is(pg_temp.send('single-share', 'strict'), '{"status": "refused", "reason": "changed"}'::jsonb, 'a stale strict edit is refused as changed');
delete from public.workspace_memberships where user_id = 'd7000005-0000-4000-8000-000000000005';
select is(pg_temp.send('single-share', 'strict'), '{"status": "refused", "reason": "changed"}'::jsonb, 'its repeat keeps the stored reason');
rollback to savepoint scenario;

-- A save of three records whose second one was deleted.
savepoint scenario;
select pg_temp.remember('three', jsonb_build_array(
  pg_temp.edit('maps', 'd7600002-0000-4000-8000-000000000002'),
  pg_temp.edit('datasets', 'd7500002-0000-4000-8000-000000000002'),
  pg_temp.edit('maps', 'd7600001-0000-4000-8000-000000000001')));
select pg_temp.delete_as('owner', 'datasets', 'd7500002-0000-4000-8000-000000000002');
select is(pg_temp.send('single-share', 'three'), '{"status": "refused", "reason": "deleted", "change": 1,
  "missing": [{"change": 1, "reason": "deleted"}, {"change": 2, "reason": "unavailable"}]}'::jsonb,
  'the answer names the second of three changes');
select is((select name from public.maps where id = 'd7600002-0000-4000-8000-000000000002'), 'Shared', 'nothing before the refused change is written');
-- The first record is deleted later and stays provable. The second does not.
select pg_temp.delete_as('owner', 'maps', 'd7600002-0000-4000-8000-000000000002');
delete from private.sync_deletion_evidence where table_id = 'datasets';
select is(pg_temp.reason_for('single-share', 'maps', 'd7600002-0000-4000-8000-000000000002'), 'deleted', 'the first record has proof of its own');
select is(pg_temp.send('single-share', 'three'), '{"status": "refused", "reason": "unavailable", "change": 1,
  "missing": [{"change": 0, "reason": "deleted"}, {"change": 1, "reason": "unavailable"}, {"change": 2, "reason": "unavailable"}]}'::jsonb,
  'proof of another record in the save does not answer for the refused one');
rollback to savepoint scenario;

-- The same id can return as a record the person may not see.
savepoint scenario;
select pg_temp.delete_as('owner', 'datasets', 'd7500001-0000-4000-8000-000000000001');
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values ('d7500001-0000-4000-8000-000000000001', 'd7100001-0000-4000-8000-000000000001', 'd7000001-0000-4000-8000-000000000001',
  'd7300001-0000-4000-8000-000000000001', 'Again', 'csv_file', true);
select is(pg_temp.reason_for('viewer', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'unavailable',
  'an old proof says nothing about a record that exists again');
rollback to savepoint scenario;

-- A refused deletion leaves nothing behind.
savepoint scenario;
select is(pg_temp.apply_as('viewer', '{"table": "datasets", "key": "d7500001-0000-4000-8000-000000000001", "kind": "delete"}') ->> 'reason',
  'unavailable', 'a viewer cannot delete a dataset');
select is((select count(*) from private.sync_deletion_evidence), 0::bigint, 'a refused deletion stores no proof');
rollback to savepoint scenario;

-- Location settings own three columns. Deleting one removes the settings, and
-- the settings take the other two with them.
savepoint scenario;
create temporary table location_columns as
select c.name, c.id
from public.datasets__geocoding_bindings b
cross join lateral (values
  ('latitude', b.latitude_column_id), ('longitude', b.longitude_column_id), ('match', b.match_column_id)
) c (name, id)
where b.dataset_id = 'd7500001-0000-4000-8000-000000000001';
create temporary table location_settings as
select id from public.datasets__geocoding_bindings where dataset_id = 'd7500001-0000-4000-8000-000000000001';
grant select on location_columns to authenticated;

/**
 * Deletes one location column as the owner and returns the answers a person
 * gets for waiting edits of the other two. Everything is undone.
 */
create function pg_temp.answers_beside (p_deleted text, p_person text) returns text[] language plpgsql as $$
declare v_answers text[];
begin
  begin
    perform pg_temp.delete_as('owner', 'dataset_columns', id) from location_columns where name = p_deleted;
    select array_agg(pg_temp.apply_as(p_person, pg_temp.edit('dataset_columns', id)) ->> 'reason') into v_answers
    from location_columns where name <> p_deleted;
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_answers;
  end;
end;
$$;
select is(pg_temp.answers_beside(name, 'editor'), array['deleted', 'deleted'],
  format('an editor is told that the columns beside a deleted %s column are deleted', name)) from location_columns;
select is(pg_temp.answers_beside(name, 'no-role'), array['unavailable', 'unavailable'],
  format('a person without access learns nothing about the columns beside a deleted %s column', name)) from location_columns;

savepoint location;
select pg_temp.delete_as('owner', 'dataset_columns', id) from location_columns where name = 'latitude';
select set_eq(
  'select table_id, row_id from private.sync_deletion_evidence',
  $q$select 'dataset_columns', id from location_columns union all select 'datasets__geocoding_bindings', id from location_settings$q$,
  'a deleted location column leaves proof for the settings and all three columns, and for nothing else');
rollback to savepoint location;

select pg_temp.delete_as('owner', 'dataset_columns', id) from public.dataset_columns
where dataset_id = 'd7500001-0000-4000-8000-000000000001' and id not in (select id from location_columns);
select is((select count(*) from private.sync_deletion_evidence where table_id = 'dataset_columns'), 1::bigint,
  'an ordinary column leaves proof for itself alone');
select is((select count(*) from public.dataset_columns where id in (select id from location_columns)), 3::bigint,
  'an ordinary column leaves the location columns in place');
rollback to savepoint location;

select is(pg_temp.apply_as('editor', jsonb_build_object('table', 'dataset_columns', 'key', id, 'kind', 'delete')) ->> 'status',
  'refused', 'an editor cannot delete a location column') from location_columns where name = 'latitude';
select is((select count(*) from private.sync_deletion_evidence), 0::bigint,
  'a refused deletion of a location column stores no proof');
rollback to savepoint location;

select pg_temp.sign_in('owner');
set local role authenticated;
delete from public.dataset_columns where id = (select id from location_columns where name = 'latitude');
reset role;
select is((select count(*) from public.dataset_columns where id in (select id from location_columns)), 0::bigint,
  'an ordinary delete of a location column removes all three');
select is((select count(*) from private.sync_deletion_evidence), 0::bigint,
  'an ordinary delete of a location column stores no proof');
rollback to savepoint scenario;

-- Previous writers, judged just before the record disappears.
savepoint scenario;
insert into public.sync_replaced_versions (workspace_id, table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
select 'd7100001-0000-4000-8000-000000000001', 'datasets', 'd7500002-0000-4000-8000-000000000002', 'name', '"Kept"', id,
  'd7000001-0000-4000-8000-000000000001', gen_random_uuid()
from people where name in ('single-share', 'no-role');
select pg_temp.delete_as('owner', 'datasets', 'd7500002-0000-4000-8000-000000000002');
select is((select previous_writer_ids from private.sync_deletion_evidence where table_id = 'datasets'),
  array['d7000005-0000-4000-8000-000000000005'::uuid], 'only a previous writer who could still read the record is kept');
select is((select count(*) from private.sync_deletion_evidence where table_id <> 'datasets' and previous_writer_ids <> '{}'), 0::bigint,
  'records without a kept version name no writer');
rollback to savepoint scenario;

/** Whether the person who wrote a kept version may read each record. */
create function pg_temp.writer_difference (p_table text) returns text language plpgsql as $$
declare v_key name := (select key from synced where table_id = p_table); v_id uuid; v_expected uuid[]; v_actual uuid[]; v_difference text;
begin
  for v_id in execute format('select %I from public.%I', v_key, p_table) loop
    select coalesce(array_agg(id order by id), '{}') into v_expected from people
    where v_id::text = any (pg_temp.readable(name, p_table, true));
    begin
      insert into public.sync_replaced_versions (table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
      select p_table, v_id, 'field', '""', id, id, gen_random_uuid() from people;
      perform private.sync_deletion_evidence__capture(p_table, array[v_id]);
      select array(select unnest(previous_writer_ids) order by 1) into v_actual
      from private.sync_deletion_evidence where table_id = p_table and row_id = v_id;
      raise exception using errcode = 'AV002';
    exception when sqlstate 'AV002' then null;
    end;
    if v_actual is distinct from v_expected then return format('%s: %s instead of %s', v_id, v_actual, v_expected); end if;
  end loop;
  return null;
end;
$$;
select is(pg_temp.writer_difference(table_id), null, format('the previous writer check of %s matches ordinary reads', table_id))
from synced where key is not null and table_id <> 'workspaces' order by table_id;

-- Proof holds no names or content, and lasts until erasure.
savepoint scenario;
select pg_temp.delete_as('viewer', 'comment_reactions', id) from seeded where name = 'reaction';
select pg_temp.delete_as('owner', 'datasets', 'd7500001-0000-4000-8000-000000000001');
select pg_temp.delete_as('owner', 'crosswalks', id) from seeded where name = 'crosswalk';
select is_empty(
  $q$select jsonb_path_query(facts, '$.** ? (@.type() == "object").keyvalue().key') #>> '{}' as key from private.sync_deletion_evidence
    except select unnest(array['resource', 'datasets', 'layout_id', 'deleted_by', 'id', 'facts', 'workspace_id', 'owner_id', 'is_restricted',
      'is_public', 'is_draft', 'shares', 'principal_type', 'principal_id', 'role', 'requires_app_access'])$q$,
  'proof names only ids, flags and roles');
update private.sync_deletion_evidence set deleted_at = deleted_at - interval '10 years';
update private.sync_deletion_roles set deleted_at = deleted_at - interval '10 years';
set local session_replication_role = replica;
update public.workspace_memberships set created_at = created_at - interval '11 years', updated_at = updated_at - interval '11 years';
set local session_replication_role = origin;
select is(pg_temp.reason_for('viewer', 'datasets', 'd7500001-0000-4000-8000-000000000001'), 'deleted', 'proof does not expire');
update private.sync_deletion_roles set workspace_owner_id = 'd7000004-0000-4000-8000-000000000004';
delete from auth.users where id = 'd7000004-0000-4000-8000-000000000004';
select is((select count(*) from private.sync_deletion_evidence where table_id = 'comment_reactions'), 0::bigint,
  'erasing a person removes proof of their own records');
select is((select count(*) from private.sync_deletion_roles where workspace_owner_id is null), 1::bigint,
  'erasing a past workspace owner removes their id and keeps the roles');
rollback to savepoint scenario;

savepoint scenario;
-- Kept versions go with their workspace, including those of the workspace's
-- own record.
select is(pg_temp.apply_as('owner', jsonb_build_object('table', 'individuals', 'key', id, 'kind', 'update',
  'from', '{"name": "Older"}'::jsonb, 'data', '{"name": "Mine"}'::jsonb)) ->> 'status', 'accepted', 'an edit replaces a case name')
from seeded where name = 'case';
select is(pg_temp.apply_as(name, jsonb_build_object('table', 'workspaces', 'key', id, 'kind', 'update',
  'from', '{"name": "Older"}'::jsonb, 'data', '{"name": "Mine"}'::jsonb), null) ->> 'status', 'accepted',
  format('%s renames their workspace', name))
from (values ('owner', 'd7100001-0000-4000-8000-000000000001'), ('stranger', 'd7100002-0000-4000-8000-000000000002')) v (name, id);
insert into public.sync_replaced_versions (workspace_id, table_id, row_id, field_name, value, replacing_user_id, operation_id)
values ('d7100002-0000-4000-8000-000000000002', 'individuals', gen_random_uuid(), 'name', '"Kept"',
  'd7000008-0000-4000-8000-000000000008', gen_random_uuid());
select results_eq(
  $q$select table_id, workspace_id is null, count(*)::int from public.sync_replaced_versions group by 1, 2 order by 1$q$,
  $q$values ('individuals', false, 2), ('workspaces', false, 2)$q$, 'each workspace has a kept version of a case and of itself');
create temporary table elsewhere as
select id from public.sync_replaced_versions
where workspace_id = 'd7100002-0000-4000-8000-000000000002' or row_id = 'd7100002-0000-4000-8000-000000000002';
select pg_temp.delete_as('owner', 'individuals', id) from seeded where name = 'case';
set local session_replication_role = replica;
delete from public.subscriptions where workspace_id = 'd7100001-0000-4000-8000-000000000001';
set local session_replication_role = origin;
delete from public.data_dictionaries where workspace_id = 'd7100001-0000-4000-8000-000000000001';
delete from public.workspaces where id = 'd7100001-0000-4000-8000-000000000001';
select is((select count(*) from private.sync_deletion_evidence), 0::bigint, 'removing a workspace removes its proof');
select is((select count(*) from private.sync_deletion_roles), 0::bigint, 'removing a workspace removes its stored deletion roles');
select set_eq('select id from public.sync_replaced_versions', 'select id from elsewhere',
  'removing a workspace removes its kept versions and no others');
rollback to savepoint scenario;

-- A kept version belongs to the workspace of its record, whatever scope the
-- request names.
savepoint scenario;
update public.workspace_memberships set role_group_id = (select id from public.role_groups
  where workspace_id = 'd7100001-0000-4000-8000-000000000001' and name = 'Global Admin')
where user_id = 'd7000001-0000-4000-8000-000000000001';
insert into public.workspace_memberships (workspace_id, user_id, role_group_id)
select workspace_id, 'd7000002-0000-4000-8000-000000000002', id from public.role_groups
where workspace_id = 'd7100002-0000-4000-8000-000000000002' and name = 'Global Admin';
insert into public.role_groups (id, workspace_id, name) values
  ('d7800001-0000-4000-8000-000000000001', 'd7100001-0000-4000-8000-000000000001', 'Custom'),
  ('d7800002-0000-4000-8000-000000000002', 'd7100002-0000-4000-8000-000000000002', 'Elsewhere');
insert into public.role_group_app_roles (id, role_group_id, app, role)
values ('d7810001-0000-4000-8000-000000000001', 'd7800001-0000-4000-8000-000000000001', 'data_sources', 'viewer');
insert into public.data_pages__publish_settings (data_page_id, settings)
values ('d7700001-0000-4000-8000-000000000001', '{"version": 1, "slices": {"now": {}}}');
create temporary table scopes (position int, name text, workspace text);
insert into scopes values
  (1, 'its own workspace', 'd7100001-0000-4000-8000-000000000001'), (2, 'no scope', null),
  (3, 'another workspace', 'd7100002-0000-4000-8000-000000000002'), (4, 'an unknown scope', 'd71fffff-0000-4000-8000-00000000000f');
create temporary table conflicts (position int, name text, person text, change jsonb);
insert into conflicts values
  (1, 'a role right', 'admin', '{"table": "role_group_app_roles", "key": "d7810001-0000-4000-8000-000000000001", "kind": "update",
    "from": {"role": "admin"}, "data": {"role": "editor"}}'),
  (3, 'a workspace name', 'owner', '{"table": "workspaces", "key": "d7100001-0000-4000-8000-000000000001", "kind": "update",
    "from": {"name": "Older"}, "data": {"name": "Mine"}}'),
  (5, 'publish settings', 'owner', '{"table": "data_pages__publish_settings", "key": "d7700001-0000-4000-8000-000000000001", "kind": "update",
    "from": {"settings": {"version": 1, "slices": {"before": {}}}}, "data": {"settings": {"version": 1, "slices": {"after": {}}}}}');
insert into conflicts
select 2, 'a group membership', 'admin', jsonb_build_object('table', 'user_group_memberships', 'key', id, 'kind', 'delete',
  'from', '{"created_at": "2020-01-01T00:00:00Z"}'::jsonb) from public.user_group_memberships;
insert into conflicts
select 4, 'tutorial progress', 'viewer', jsonb_build_object('table', 'user_nux_progress', 'key', id, 'kind', 'update',
  'from', '{"completed_milestones": ["one"]}'::jsonb, 'data', '{"completed_milestones": ["two"]}'::jsonb)
from public.user_nux_progress where tutorial_key = 'deletion';

/** Removes a workspace and returns how many kept versions remain. */
create function pg_temp.versions_without (p_workspace uuid) returns bigint language plpgsql as $$
declare v_count bigint;
begin
  begin
    set local session_replication_role = replica;
    delete from public.subscriptions where workspace_id = p_workspace;
    set local session_replication_role = origin;
    delete from public.data_dictionaries where workspace_id = p_workspace;
    delete from public.workspaces where id = p_workspace;
    select count(*) into v_count from public.sync_replaced_versions;
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_count;
  end;
end;
$$;

/** Sends one conflicting save, reports on its version and undoes it. */
create function pg_temp.kept_version (p_person text, p_workspace text, p_change jsonb) returns jsonb language plpgsql as $$
declare v_reply jsonb; v_result jsonb;
begin
  begin
    v_reply := pg_temp.apply_as(p_person, p_change, p_workspace);
    select jsonb_build_object('answer', coalesce(v_reply ->> 'reason', v_reply ->> 'status'), 'versions', count(*),
      'workspaces', jsonb_agg(distinct w.name)) into v_result
    from public.sync_replaced_versions v left join public.workspaces w on w.id = v.workspace_id;
    v_result := v_result || jsonb_build_object(
      'without first', pg_temp.versions_without('d7100001-0000-4000-8000-000000000001'),
      'without second', pg_temp.versions_without('d7100002-0000-4000-8000-000000000002'));
    raise exception using errcode = 'AV003';
  exception when sqlstate 'AV003' then return v_result;
  end;
end;
$$;
update public.workspaces set name = 'First' where id = 'd7100001-0000-4000-8000-000000000001';
select is(
  pg_temp.kept_version(c.person, s.workspace, c.change),
  case c.name
    when 'tutorial progress' then
      '{"answer": "accepted", "versions": 1, "workspaces": [null], "without first": 1, "without second": 1}'::jsonb
    when 'a workspace name' then
      '{"answer": "accepted", "versions": 1, "workspaces": ["Mine"], "without first": 0, "without second": 1}'::jsonb
    else '{"answer": "accepted", "versions": 1, "workspaces": ["First"], "without first": 0, "without second": 1}'::jsonb
  end,
  format('a version of %s, saved with %s, follows its record', c.name, s.name))
from scopes s cross join conflicts c order by s.position, c.position;
select is(
  pg_temp.kept_version('admin', workspace, '{"table": "user_groups", "key": "d7400001-0000-4000-8000-000000000001", "kind": "update",
    "from": {"name": "Older"}, "data": {"name": "Mine"}}') - 'workspaces' - 'without first' - 'without second',
  jsonb_build_object('answer', case when workspace is null then 'invalid_workspace' else 'unavailable' end, 'versions', 0),
  format('a table with its own workspace still refuses %s', name))
from scopes where position > 1 order by position;
select is(
  pg_temp.kept_version('owner', 'd7100001-0000-4000-8000-000000000001', jsonb_build_object('table', 'individuals', 'key', id,
    'kind', 'delete', 'from', '{"name": "Older"}'::jsonb)) - 'versions',
  '{"answer": "accepted", "workspaces": ["First"], "without first": 0, "without second": 3}'::jsonb,
  'every part of a deleted case is kept with its workspace')
from seeded where name = 'case';
rollback to savepoint scenario;

-- Clients cannot reach the proof, the rules or the hooks.
select pg_temp.sign_in('owner');
select is_empty(
  $q$select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'private'::regnamespace
      and (p.proname like 'sync\_access\_\_%' or p.proname like 'sync\_deletion\_%' or p.proname like 'util\_\_person\_%'
        or p.proname in ('util__resource_access_facts', 'sync_replaced_versions__set_workspace', 'sync_replaced_versions__remove_unproven'))
      and (has_function_privilege('authenticated', p.oid, 'EXECUTE') or has_function_privilege('anon', p.oid, 'EXECUTE')
        or has_function_privilege('service_role', p.oid, 'EXECUTE'))$q$,
  'no client role can ask what another person may read');
set local role authenticated;
select throws_ok($q$select private.sync_before_delete('datasets', gen_random_uuid())$q$, '42501', null,
  'a signed-in person cannot call the deletion hook');
select throws_ok($q$select private.sync_missing_reason(null, 'datasets', gen_random_uuid())$q$, '42501', null,
  'a signed-in person cannot ask why a record is missing');
select throws_ok($q$do $f$ declare v text; begin v := private.sync_missing_reason(null, 'datasets', gen_random_uuid()); end $f$ $q$, '42501', null,
  'an assignment outside the apply function is refused too');
select throws_ok($q$select * from private.sync_deletion_evidence$q$, '42501', null, 'a signed-in person cannot read the proof');
select throws_ok($q$select * from private.sync_deletion_roles$q$, '42501', null, 'a signed-in person cannot read stored roles');
reset role;
set local role anon;
select throws_ok($q$select private.sync_before_delete('datasets', gen_random_uuid())$q$, '42501', null, 'an anonymous caller cannot call the deletion hook');
select throws_ok($q$select private.sync_missing_reason(null, 'datasets', gen_random_uuid())$q$, '42501', null, 'an anonymous caller cannot ask why a record is missing');
select throws_ok($q$select * from private.sync_deletion_evidence$q$, '42501', null, 'an anonymous caller cannot read the proof');
select throws_ok($q$select * from private.sync_deletion_roles$q$, '42501', null, 'an anonymous caller cannot read stored roles');
reset role;

select finish();
rollback;
