\set ON_ERROR_STOP on
/**
 * Conflicts: whose value wins, what is kept of the other one and who may read
 * it. Every save goes through the public apply function as a signed-in person.
 */
begin isolation level repeatable read;

set local search_path to extensions, public;
set local timezone = 'UTC';

create temporary table people (name text primary key, id uuid not null, role_group text);
insert into people values
  ('ana', 'd8000001-0000-4000-8000-000000000001', 'Global Admin'),
  ('ben', 'd8000002-0000-4000-8000-000000000002', 'Global Admin'),
  ('eve', 'd8000003-0000-4000-8000-000000000003', 'Global Editor'),
  ('kim', 'd8000004-0000-4000-8000-000000000004', 'Global Viewer');
insert into auth.users (id, email, aud, role)
select id, 'conflicts-' || name || '@test.dev', 'authenticated', 'authenticated' from people;
insert into public.workspaces (id, owner_id, name, slug)
values ('d8100001-0000-4000-8000-000000000001', 'd8000001-0000-4000-8000-000000000001', 'Conflicts', 'conflicts-ws');
insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id, created_at)
select overlay(p.id::text placing 'd82' from 1 for 3)::uuid, r.workspace_id, p.id, r.id, now() - interval '1 day'
from people p join public.role_groups r on r.name = p.role_group and r.workspace_id = 'd8100001-0000-4000-8000-000000000001'
on conflict (workspace_id, user_id) do update set id = excluded.id, role_group_id = excluded.role_group_id, created_at = excluded.created_at;
set local session_replication_role = replica;
update public.workspace_memberships set updated_at = created_at where user_id in (select id from people);
insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
select overlay(m.id::text placing 'd83' from 1 for 3)::uuid, m.user_id, m.workspace_id, m.id, 'Person', 'Person'
from public.workspace_memberships m join people p on p.id = m.user_id
on conflict do nothing;

/** Inserts one record and invents a value for each column that needs one. */
create function pg_temp.seed (p_table text, p_values jsonb default '{}') returns uuid language plpgsql as $$
declare v_row jsonb := jsonb_build_object('id', gen_random_uuid()); v_column record;
begin
  for v_column in
    select a.attname, t.typname, t.typtype, t.oid from pg_attribute a join pg_type t on t.oid = a.atttypid
    where a.attrelid = format('public.%I', p_table)::regclass and a.attnum > 0 and not a.attisdropped and a.attnotnull
      and not a.atthasdef and a.attgenerated = ''
  loop
    v_row := v_row || jsonb_build_object(v_column.attname, case
      when v_column.attname = 'workspace_id' then '"d8100001-0000-4000-8000-000000000001"'::jsonb
      when v_column.typtype = 'e' then (
        select to_jsonb(e.enumlabel::text) from pg_enum e where e.enumtypid = v_column.oid order by e.enumsortorder limit 1)
      when v_column.typname = 'uuid' then to_jsonb(gen_random_uuid())
      when v_column.typname in ('text', 'varchar') then to_jsonb('v' || left(md5(random()::text), 8))
      when v_column.typname = 'bool' then 'false'::jsonb
      when v_column.typname in ('timestamptz', 'date') then to_jsonb(now())
      when v_column.typname = 'jsonb' then '{}'::jsonb
      when v_column.typname like '\_%' then '[]'::jsonb
      else '1'::jsonb end);
  end loop;
  v_row := v_row || p_values;
  execute format('insert into public.%I (%s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)',
    p_table, (select string_agg(format('%I', k), ',') from jsonb_object_keys(v_row) k)) using v_row;
  return (v_row ->> 'id')::uuid;
end;
$$;

create temporary table seeded (name text primary key, id uuid not null);
create function pg_temp.id_of (p_name text) returns uuid language sql as $$ select id from seeded where name = p_name; $$;
do $do$
declare
  v_ana constant text := 'd8000001-0000-4000-8000-000000000001';
  v_profile constant text := 'd8300001-0000-4000-8000-000000000001';
  v_ids jsonb := '{}'; v_dataset text; v_column uuid; v_layout uuid; v_name text;
begin
  v_ids := v_ids || jsonb_build_object('status', pg_temp.seed('concept_statuses', '{"position": 0, "color": "#112233"}'));
  v_ids := v_ids || jsonb_build_object('concept', pg_temp.seed('concepts', jsonb_build_object('owner_id', v_ana,
    'name', 'start', 'description', 'start', 'default_status_id', v_ids ->> 'status')));
  update public.concept_statuses set concept_id = (v_ids ->> 'concept')::uuid where id = (v_ids ->> 'status')::uuid;
  foreach v_name in array array['case', 'other case', 'third case'] loop
    v_ids := v_ids || jsonb_build_object(v_name, pg_temp.seed('individuals', jsonb_build_object(
      'concept_id', v_ids ->> 'concept', 'status_id', v_ids ->> 'status', 'name', v_name, 'external_id', v_name)));
  end loop;
  v_ids := v_ids || jsonb_build_object('comment', pg_temp.seed('comments', jsonb_build_object('individual_id', v_ids ->> 'case',
    'author_user_id', (select id from people where name = 'eve'), 'body', '{"type": "doc"}'::jsonb, 'body_text', 'start')));
  v_ids := v_ids || jsonb_build_object('reaction', pg_temp.seed('comment_reactions', jsonb_build_object(
    'comment_id', v_ids ->> 'comment', 'user_id', (select id from people where name = 'kim'))));

  foreach v_name in array array['open', 'shared'] loop
    v_dataset := pg_temp.seed('datasets', jsonb_build_object('owner_id', v_ana, 'owner_profile_id', v_profile,
      'name', v_name, 'source_type', 'csv_file', 'is_restricted', v_name = 'shared'));
    v_ids := v_ids || jsonb_build_object(v_name || ' dataset', v_dataset);
  end loop;
  v_ids := v_ids || jsonb_build_object('map', pg_temp.seed('maps', jsonb_build_object('owner_id', v_ana, 'owner_profile_id', v_profile,
    'name', 'start', 'is_restricted', true, 'config', '{"title": "A", "note": null, "list": [{"gone": null, "kept": 1}]}'::jsonb)));
  insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
  select 'd8100001-0000-4000-8000-000000000001', v.type::public.resource_type, v.id::uuid, 'user', p.id, 'editor'
  from people p cross join (values ('map', v_ids ->> 'map'), ('dataset', v_ids ->> 'shared dataset')) v (type, id) where p.name = 'eve';

  v_ids := v_ids || jsonb_build_object('dictionary', pg_temp.seed('data_dictionaries', jsonb_build_object('owner_id', v_ana, 'owner_profile_id', v_profile)));
  v_ids := v_ids || jsonb_build_object('entry', pg_temp.seed('data_dictionaries__entries', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary')));
  v_ids := v_ids || jsonb_build_object('list', pg_temp.seed('data_dictionaries__code_lists', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary')));
  perform pg_temp.seed('data_dictionaries__entry_codings', jsonb_build_object('dictionary_id', v_ids ->> 'dictionary', 'entry_id', v_ids ->> 'entry', 'code_list_id', v_ids ->> 'list'));

  foreach v_name in array array['latitude', 'longitude', 'match', 'plain'] loop
    v_column := pg_temp.seed('dataset_columns', jsonb_build_object('dataset_id', v_ids ->> 'open dataset', 'name', v_name));
    v_ids := v_ids || jsonb_build_object(v_name, v_column);
  end loop;
  perform pg_temp.seed('datasets__geocoding_bindings', jsonb_build_object('dataset_id', v_ids ->> 'open dataset',
    'address_column_ids', jsonb_build_array(v_ids ->> 'plain'), 'country_code', 'us', 'language', 'en',
    'latitude_column_id', v_ids ->> 'latitude', 'longitude_column_id', v_ids ->> 'longitude',
    'match_column_id', v_ids ->> 'match', 'consented_by', v_ana));
  perform pg_temp.seed('datasets__csv_file', jsonb_build_object('dataset_id', v_ids ->> 'open dataset'));

  v_ids := v_ids || jsonb_build_object('installation', pg_temp.seed('plugin_installations', '{"plugin_id": "test.conflicts"}'));
  perform pg_temp.seed('plugin_data_slot_bindings', jsonb_build_object('installation_id', v_ids ->> 'installation',
    'slot_id', 'slot', 'source_type', 'dataset', 'dataset_id', v_ids ->> 'open dataset'));

  v_ids := v_ids || jsonb_build_object('crosswalk', pg_temp.seed('crosswalks', jsonb_build_object('owner_id', v_ana, 'owner_profile_id', v_profile)));
  v_ids := v_ids || jsonb_build_object('output', pg_temp.seed('crosswalks__columns', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk')));
  foreach v_name in array array['open', 'shared'] loop
    v_layout := pg_temp.seed('crosswalks__layouts', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'column_names', jsonb_build_array(v_name)));
    perform pg_temp.seed('crosswalks__datasets', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'layout_id', v_layout,
      'dataset_id', v_ids ->> (v_name || ' dataset')));
    v_ids := v_ids || jsonb_build_object(v_name || ' layout', v_layout, v_name || ' mapping',
      pg_temp.seed('crosswalks__mappings', jsonb_build_object('crosswalk_id', v_ids ->> 'crosswalk', 'layout_id', v_layout,
        'column_id', v_ids ->> 'output', 'fill', '{"version": 1, "kind": "empty"}'::jsonb)));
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

/** Saves changes as a person and returns the answer. */
create function pg_temp.save (p_name text, p_changes jsonb, p_operation uuid default gen_random_uuid(),
  p_workspace uuid default 'd8100001-0000-4000-8000-000000000001') returns jsonb language plpgsql as $$
declare v_reply jsonb;
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  v_reply := public.sync_apply(jsonb_build_object('contract', 1, 'operationId', p_operation,
    'workspaceId', p_workspace, 'changes', p_changes));
  reset role;
  return v_reply - 'operationId';
end;
$$;

/** Saves changes and returns only how it went. */
create function pg_temp.outcome (p_name text, p_changes jsonb, p_workspace uuid default 'd8100001-0000-4000-8000-000000000001') returns text language sql as $$
  select coalesce(reply ->> 'reason', reply ->> 'status') from pg_temp.save(p_name, p_changes, p_workspace => p_workspace) reply;
$$;

/** Each foreign key column that leads from a child table to a record's key. */
create function pg_temp.links (p_table text) returns table (child text, link text, key text, listed jsonb) language sql as $$
  select distinct c.conrelid::regclass::text, a.attname::text, private.sync_access__key_column(t.relname)::text,
    jsonb_build_array(private.sync_access__key_column(t.relname)) || case when exists (
      select 1 from pg_attribute u where u.attrelid = t.oid and u.attname = 'updated_at') then '["updated_at"]'::jsonb else '[]'::jsonb end
  from pg_constraint c
  cross join lateral unnest(c.conkey, c.confkey) k (child_no, parent_no)
  join pg_class t on t.oid = c.conrelid
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.child_no
  join pg_attribute p on p.attrelid = c.confrelid and p.attnum = k.parent_no
  where c.contype = 'f' and c.confdeltype = 'c' and c.confrelid = format('public.%I', p_table)::regclass
    and p.attname = private.sync_access__key_column(p_table) and private.sync_access__rule(t.relname) is not null
    and private.sync_access__key_column(t.relname) is not null;
$$;

/**
 * What a person saw of a record: its values and, on a desktop, the keys and
 * change times of its child records. A web page loads no child records.
 */
create function pg_temp.seen (p_name text, p_platform text, p_table text, p_key uuid) returns jsonb language plpgsql as $$
declare v_row jsonb; v_children jsonb := '[]'; v_links jsonb; v_link jsonb; v_digest text;
begin
  v_links := (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from pg_temp.links(p_table) l);
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  execute format('select to_jsonb(t) from public.%I t where id = $1', p_table) into v_row using p_key;
  for v_link in select value from jsonb_array_elements(v_links) where p_platform = 'desktop' loop
    execute format('select encode(sha256(convert_to(coalesce(jsonb_agg(r.body order by r.body::text collate "C"), ''[]'')::text, ''UTF8'')), ''hex'')
      from (select jsonb_strip_nulls(jsonb_build_object(%L, t.%2$I, ''updated_at'', to_jsonb(t) -> ''updated_at'')) as body
        from public.%3$s t where t.%4$I = $1) r',
      v_link ->> 'key', v_link ->> 'key', v_link ->> 'child', v_link ->> 'link') into v_digest using p_key;
    v_children := v_children || jsonb_build_array(jsonb_build_object('table', v_link ->> 'child', 'column', v_link ->> 'link',
      'columns', v_link -> 'listed', 'digest', v_digest));
  end loop;
  reset role;
  return jsonb_strip_nulls(jsonb_build_object('table', p_table, 'key', p_key, 'from', (v_row - 'updated_at')))
    || case when v_children = '[]' then '{}' else jsonb_build_object('children', v_children) end;
end;
$$;

/** An edit that names what the person saw of the fields they change. */
create function pg_temp.edit (p_seen jsonb, p_data jsonb, p_strict boolean default false) returns jsonb language sql as $$
  select (p_seen - 'children') || jsonb_build_object('kind', 'update', 'data', p_data, 'onlyIfUnchanged', p_strict, 'from', (
    select jsonb_object_agg(k, coalesce(p_seen -> 'from' -> k, 'null')) from jsonb_object_keys(p_data) k));
$$;

/** A delete that names everything the person saw. */
create function pg_temp.removal (p_seen jsonb, p_strict boolean default false) returns jsonb language sql as $$
  select p_seen || jsonb_build_object('kind', 'delete', 'onlyIfUnchanged', p_strict);
$$;

/** The kept versions in a readable form, as everything or as one person. */
create function pg_temp.kept (p_name text default null) returns jsonb language plpgsql as $$
declare v_rows jsonb;
begin
  if p_name is not null then perform pg_temp.sign_in(p_name); set local role authenticated; end if;
  v_rows := (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from public.sync_replaced_versions v);
  reset role;
  return (select coalesce(jsonb_agg(line order by line collate "C"), '[]') from (
    select format('%s %s by %s', v ->> 'field_name', case
      when v ->> 'field_name' like 'children:%' then (
        select string_agg(coalesce(c ->> 'name', '?'), '+' order by c ->> 'name') from jsonb_array_elements(v -> 'value') c)
      when v ->> 'field_name' = '$row' then v #>> '{value,name}'
      else v ->> 'value' end, coalesce(p.name, 'nobody')) as line
    from jsonb_array_elements(v_rows) v left join people p on p.id = (v ->> 'previous_user_id')::uuid) lines);
end;
$$;

/**
 * Lets Ana save first and Ben second, from what both saw at the start, and
 * undoes it. The result is Ben's answer, the record and what was kept.
 */
create function pg_temp.conflict (p_case text, p_first text, p_second text) returns jsonb language plpgsql as $$
declare
  v_concept constant uuid := pg_temp.id_of('concept');
  v_ana jsonb := pg_temp.seen('ana', p_first, 'concepts', v_concept);
  v_ben jsonb := pg_temp.seen('ben', p_second, 'concepts', v_concept);
  v_answer text; v_result jsonb;
begin
  begin
    v_answer := pg_temp.outcome('ana', jsonb_build_array(case p_case
      when 'rename, then describe' then pg_temp.edit(v_ana, '{"description": "early"}')
      when 'edit after a delete' then pg_temp.removal(v_ana)
      when 'case added' then jsonb_build_object('table', 'individuals', 'key', gen_random_uuid(), 'kind', 'insert',
        'data', jsonb_build_object('concept_id', v_concept, 'name', 'new case', 'external_id', 'new case'))
      when 'case edited' then pg_temp.edit(pg_temp.seen('ana', p_first, 'individuals', pg_temp.id_of('case')), '{"name": "edited case"}')
      when 'case removed' then pg_temp.removal(pg_temp.seen('ana', p_first, 'individuals', pg_temp.id_of('case')))
      else pg_temp.edit(v_ana, '{"name": "early"}') end));
    if v_answer <> 'accepted' then
      v_result := jsonb_build_object('first save', v_answer);
      raise exception using errcode = 'AV002';
    end if;
    -- Only an edited case gets a new change time in this one transaction.
    if p_case = 'case edited' then
      set local session_replication_role = replica;
      update public.individuals set updated_at = updated_at + interval '1 second' where id = pg_temp.id_of('case');
      set local session_replication_role = origin;
    end if;
    if p_case = 'rename, then describe' then
      v_answer := pg_temp.outcome('ben', jsonb_build_array(pg_temp.edit(v_ben, '{"name": "late"}')));
      if v_answer <> 'accepted' then
        v_result := jsonb_build_object('rename', v_answer);
        raise exception using errcode = 'AV002';
      end if;
    end if;
    v_answer := pg_temp.outcome('ben', jsonb_build_array(case p_case
      when 'same field' then pg_temp.edit(v_ben, '{"name": "late"}')
      when 'same value' then pg_temp.edit(v_ben, '{"name": "early"}')
      when 'other field' then pg_temp.edit(v_ben, '{"description": "late"}')
      when 'rename, then describe' then pg_temp.edit(v_ben, '{"description": "late"}')
      when 'edit after a delete' then pg_temp.edit(v_ben, '{"name": "late"}')
      when 'only if unchanged' then pg_temp.edit(v_ben, '{"name": "late"}', true)
      else pg_temp.removal(v_ben) end));
    v_result := jsonb_build_object('answer', v_answer, 'kept', pg_temp.kept(),
      'record', (select format('%s, %s', name, description) from public.concepts where id = v_concept));
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_result;
  end;
end;
$$;

create temporary table platforms (first text, second text);
insert into platforms values ('web', 'desktop'), ('desktop', 'web'), ('desktop', 'desktop'), ('web', 'web');

/** The name that stays after two edits of one name, in every platform order. */
create function pg_temp.winner () returns text language sql as $$
  select string_agg(distinct split_part(pg_temp.conflict('same field', first, second) ->> 'record', ',', 1), ' or ') from platforms;
$$;

/** Tries to review a kept version through a save and says how it went. */
create function pg_temp.review (p_name text, p_id uuid) returns text language sql as $$
  select pg_temp.outcome(p_name, jsonb_build_array(jsonb_build_object(
    'table', 'sync_replaced_versions', 'key', p_id, 'kind', 'update',
    'from', '{"reviewed_at": null}'::jsonb,
    'data', '{"reviewed_at": "2001-01-01T00:00:00Z"}'::jsonb)));
$$;

/** Tries to review a kept version with an ordinary update and counts it. */
create function pg_temp.review_directly (p_name text, p_id uuid) returns bigint language plpgsql as $$
declare v_count bigint;
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  update public.sync_replaced_versions set reviewed_at = now() where id = p_id;
  get diagnostics v_count = row_count;
  reset role;
  return v_count;
end;
$$;

/**
 * How many kept versions Eve sees of a map that is no longer shared with her.
 */
create function pg_temp.visible_versions () returns integer language plpgsql as $$
declare v_map constant uuid := pg_temp.id_of('map'); v_ana jsonb; v_before integer; v_count integer;
begin
  begin
    v_ana := pg_temp.seen('ana', 'web', 'maps', v_map);
    perform pg_temp.save('eve', jsonb_build_array(pg_temp.edit(pg_temp.seen('eve', 'desktop', 'maps', v_map), '{"name": "Eve"}')));
    perform pg_temp.save('ana', jsonb_build_array(pg_temp.edit(v_ana, '{"name": "Ana"}')));
    v_before := jsonb_array_length(pg_temp.kept('eve'));
    if v_before <> 1 then raise exception 'Eve saw % versions while the map was shared', v_before; end if;
    delete from public.resource_shares where resource_id = v_map;
    v_count := jsonb_array_length(pg_temp.kept('eve'));
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_count;
  end;
end;
$$;

/** How many versions are left when a cleanup runs so long after the review. */
create function pg_temp.remaining_after_review (p_days integer) returns integer language plpgsql as $$
declare v_ben jsonb := pg_temp.seen('ben', 'desktop', 'concepts', pg_temp.id_of('concept')); v_version uuid; v_count integer;
begin
  begin
    perform pg_temp.save('ana', jsonb_build_array(pg_temp.edit(v_ben, '{"name": "early"}')));
    perform pg_temp.save('ben', jsonb_build_array(pg_temp.edit(v_ben, '{"name": "late"}')));
    select id into strict v_version from public.sync_replaced_versions;
    if p_days is not null then
      if pg_temp.outcome('ana', jsonb_build_array(jsonb_build_object('table', 'sync_replaced_versions', 'key', v_version, 'kind', 'update',
        'from', '{"reviewed_at": null}'::jsonb, 'data', '{"reviewed_at": "2001-01-01T00:00:00Z"}'::jsonb))) <> 'accepted' then
        raise exception 'the review was refused';
      end if;
    end if;
    set local session_replication_role = replica;
    update public.sync_replaced_versions set created_at = created_at - interval '1 year', reviewed_at = reviewed_at - p_days * interval '1 day';
    set local session_replication_role = origin;
    perform private.sync_replaced_versions__cleanup();
    v_count := jsonb_array_length(pg_temp.kept());
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_count;
  end;
end;
$$;

/** Opens a second workspace that belongs to Eve alone. */
create function pg_temp.open_second_workspace () returns void language plpgsql as $$
declare
  v_workspace constant uuid := 'd8100002-0000-4000-8000-000000000002';
  v_eve constant uuid := (select id from people where name = 'eve');
  v_membership uuid;
begin
  insert into public.workspaces (id, owner_id, name, slug) values (v_workspace, v_eve, 'Second', 'conflicts-second-ws');
  insert into public.workspace_memberships (workspace_id, user_id, role_group_id)
  select v_workspace, v_eve, id from public.role_groups where workspace_id = v_workspace and name = 'Global Admin'
  on conflict (workspace_id, user_id) do update set role_group_id = excluded.role_group_id returning id into v_membership;
  set local session_replication_role = replica;
  update public.workspace_memberships set created_at = now() - interval '1 day', updated_at = now() - interval '1 day' where id = v_membership;
  insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
  values ('d8300103-0000-4000-8000-000000000003', v_eve, v_workspace, v_membership, 'Person', 'Person') on conflict do nothing;
  set local session_replication_role = origin;
end;
$$;

/** Puts a record into the second workspace, without its ordinary triggers. */
create function pg_temp.make_elsewhere (p_table text, p_values jsonb) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  set local session_replication_role = replica;
  v_id := pg_temp.seed(p_table, '{"workspace_id": "d8100002-0000-4000-8000-000000000002"}'::jsonb || p_values);
  set local session_replication_role = origin;
  return v_id;
end;
$$;

/** Dates everything that was deleted so far one hour back. */
create function pg_temp.let_an_hour_pass () returns void language sql as $$
  update private.sync_deletion_evidence set deleted_at = deleted_at - interval '1 hour';
  update private.sync_deletion_roles set deleted_at = deleted_at - interval '1 hour';
$$;

select no_plan();

select is(pg_temp.winner(), 'late', 'arrival order');
select is(pg_temp.visible_versions(), 0, 'revoked');
select is(pg_temp.remaining_after_review(30), 0, 'expired');
select is(pg_temp.remaining_after_review(29), 1, 'a version stays for thirty days after its review');
select is(pg_temp.remaining_after_review(null), 1, 'a version without a review stays');

-- The conflict table, in every platform order.
select is(
  pg_temp.conflict(c.name, p.first, p.second),
  jsonb_build_object('answer', c.answer, 'record', c.record, 'kept', case
    when p.second = 'web' and c.web_kept is not null then c.web_kept else c.kept end::jsonb),
  format('%s: %s, then %s', c.name, p.first, p.second))
from platforms p cross join (values
  ('same field', 'accepted', 'late, start', '["name early by ana"]', null),
  ('same value', 'accepted', 'early, start', '[]', null),
  ('other field', 'accepted', 'early, late', '[]', null),
  ('rename, then describe', 'accepted', 'late, late', '["description early by ana"]', null),
  ('delete after an edit', 'accepted', null, '["$row early by ana",
    "children:concept_statuses:0 STATUS by nobody", "children:individuals:0 case+other case+third case by nobody"]', null),
  ('case added', 'accepted', null, '["$row start by nobody", "children:concept_statuses:0 STATUS by nobody",
    "children:individuals:0 case+other case+third case by nobody", "children:individuals:0 new case by ana"]', '[]'),
  ('case edited', 'accepted', null, '["$row start by nobody", "children:concept_statuses:0 STATUS by nobody",
    "children:individuals:0 edited case by ana", "children:individuals:0 other case+third case by nobody"]', '[]'),
  ('case removed', 'accepted', null, '["$row start by nobody", "children:concept_statuses:0 STATUS by nobody",
    "children:individuals:0 other case+third case by nobody"]', '[]'),
  ('edit after a delete', 'deleted', null, '[]', null),
  ('only if unchanged', 'changed', 'early, start', '[]', null)
) v (name, answer, record, kept_template, web_kept)
cross join lateral (select v.name, v.answer, v.record, v.web_kept,
  replace(v.kept_template, 'STATUS', (select name from public.concept_statuses where id = pg_temp.id_of('status'))) as kept) c
order by c.name, p.first, p.second;

-- The rules of the server win as well, whoever saved first.
savepoint scenario;
select is(pg_temp.outcome('kim', jsonb_build_array(pg_temp.edit(pg_temp.seen('kim', platform, 'concepts', pg_temp.id_of('concept')), '{"name": "late"}'))),
  'unavailable', format('a viewer changes nothing from the %s', platform)) from unnest(array['web', 'desktop']) platform;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.edit(pg_temp.seen('ben', platform, 'individuals', pg_temp.id_of('case')),
  '{"external_id": "other case"}'))), 'conflict', format('a taken unique value is refused from the %s', platform)) from unnest(array['web', 'desktop']) platform;
select is(pg_temp.save('kim', jsonb_build_array(pg_temp.edit(pg_temp.seen('kim', 'web', 'concepts', pg_temp.id_of('concept')), '{"name": "late"}'))),
  '{"status": "refused", "reason": "unavailable", "change": 0}', 'a record the person still sees is not listed as missing');
select is(pg_temp.kept(), '[]', 'a refused save keeps no version');
select pg_temp.seed('subscriptions', jsonb_build_object('subscription_owner_id', (select id from people where name = 'ana'),
  'max_seats_allowed', 10));
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(pg_temp.seen('ana', platform, 'subscriptions', s.id),
  '{"max_seats_allowed": 99}'))), 'table_not_writable', format('no save changes the number of seats from the %s', platform))
from public.subscriptions s cross join unnest(array['web', 'desktop']) platform
where s.workspace_id = 'd8100001-0000-4000-8000-000000000001';
select is((select max_seats_allowed from public.subscriptions where workspace_id = 'd8100001-0000-4000-8000-000000000001'),
  10, 'the number of seats stays');
select is(pg_temp.kept(), '[]', 'a refused change of seats keeps no version');
rollback to savepoint scenario;

-- A save that waited while the table got a new column.
savepoint scenario;
create temporary table waiting as select pg_temp.seen('ben', 'desktop', 'concepts', pg_temp.id_of('concept')) as seen;
alter table public.concepts add column later_note text;
alter table public.individuals add column later_note text default 'new';
savepoint waited;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}', true) || jsonb_build_object('from', seen -> 'from'))),
  'accepted', 'a strict edit compares only the columns it names') from waiting;
rollback to savepoint waited;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(seen, true))),
  'accepted', 'a strict delete and its child digests ignore a column added since') from waiting;
rollback to savepoint waited;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"description": "early"}'))) from waiting;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}', true) || jsonb_build_object('from', seen -> 'from'))),
  'changed', 'a strict edit is refused when a value it names changed') from waiting;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(seen, true))), 'changed', 'so is a strict delete') from waiting;
rollback to savepoint waited;
set local session_replication_role = replica;
update public.individuals set updated_at = updated_at + interval '1 second' where id = pg_temp.id_of('case');
set local session_replication_role = origin;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(seen, true))), 'changed', 'and a strict delete whose child record changed') from waiting;
rollback to savepoint scenario;

-- In a JSON value an empty name and a missing one are the same.
savepoint scenario;
create temporary table drawn as
select jsonb_build_object('table', 'maps', 'key', pg_temp.id_of('map'), 'from', '{"config": {"title": "A", "list": [{"kept": 1}]}}'::jsonb) as seen;
savepoint drawn;
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "B"}}', true))),
  'accepted', 'a strict edit without the empty name is accepted') from drawn;
select is(pg_temp.kept(), '[]', 'and keeps nothing');
rollback to savepoint drawn;
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "B"}}'))), 'accepted', 'an ordinary edit is accepted too') from drawn;
select is(pg_temp.kept(), '[]', 'and keeps nothing either');
rollback to savepoint drawn;
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(seen, true))), 'accepted', 'a strict delete without the empty name is accepted') from drawn;
select is(pg_temp.kept(), '[]', 'and keeps nothing');
rollback to savepoint drawn;
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(jsonb_set(seen, '{from,config,title}', '"Older"'), '{"config": {"title": "B"}}', true))),
  'changed', 'a name with another value is still a change') from drawn;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "A", "list": [{"kept": 1}]}}'))), 'accepted',
  'a save can drop an empty name') from drawn;
select is((select count(*) from private.sync_last_writers where row_id = pg_temp.id_of('map')), 0::bigint, 'and then wrote no new value');
rollback to savepoint scenario;

-- The list of child records.
savepoint scenario;
create function pg_temp.child_answer (p_children jsonb) returns text language plpgsql as $$
declare v_answer text;
begin
  begin
    v_answer := pg_temp.outcome('ben', jsonb_build_array(jsonb_build_object('table', 'crosswalks', 'key', pg_temp.id_of('crosswalk'),
      'kind', 'delete', 'from', jsonb_build_object('id', pg_temp.id_of('crosswalk')), 'children', p_children)));
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_answer;
  end;
end;
$$;
create temporary table listing as select jsonb_build_object('table', 'crosswalks__columns', 'column', 'crosswalk_id',
  'columns', '["id", "updated_at"]'::jsonb, 'digest', repeat('0', 64)) as child;
select is(pg_temp.child_answer(jsonb_build_array(child)), 'accepted', 'a key inside a foreign key of two columns is accepted') from listing;
select is(pg_temp.child_answer(jsonb_build_array(child - 'columns')), 'invalid_children', 'the columns must be listed') from listing;
select is(pg_temp.child_answer(jsonb_build_array(child || '{"columns": []}')), 'invalid_children', 'an empty list is refused') from listing;
select is(pg_temp.child_answer(jsonb_build_array(child || '{"columns": ["id", "unknown"]}')), 'invalid_children', 'an unknown column is refused') from listing;
select is(pg_temp.child_answer(jsonb_build_array(child || unnamed)), 'invalid_children', format('a child needs names: %s', unnamed))
from listing, unnest(array['{"table": null}', '{"column": null}', '{"columns": null}', '{"digest": null}']::jsonb[]) unnamed;
select is(pg_temp.child_answer(jsonb_build_array(child || '{"columns": ["id", 1]}')), 'invalid_children', 'so is a column that is no name') from listing;
select is(pg_temp.child_answer(jsonb_build_array(child || '{"column": "workspace_id"}')), 'invalid_children',
  'a column that does not hold the key is refused') from listing;
select is(pg_temp.child_answer(jsonb_build_array(child, child)), 'invalid_children', 'one column cannot be listed twice') from listing;
revoke select on public.crosswalks__columns from authenticated;
grant select (id, crosswalk_id, workspace_id, created_at) on public.crosswalks__columns to authenticated;
select is(pg_temp.child_answer(jsonb_build_array(child)), 'invalid_children', 'a column the person may not read is refused') from listing;
select is(pg_temp.child_answer(jsonb_build_array(child || '{"columns": ["id"]}')), 'accepted', 'the readable ones are accepted') from listing;
rollback to savepoint scenario;

/** Rows that Ana reads in each child table of a record. */
create function pg_temp.child_rows (p_table text, p_key uuid) returns jsonb language plpgsql as $$
declare v_link record; v_rows jsonb; v_result jsonb := '{}';
begin
  for v_link in select child, string_agg(format('t.%I = $1', link), ' or ') as condition from pg_temp.links(p_table) group by child loop
    perform pg_temp.sign_in('ana');
    set local role authenticated;
    execute format('select count(*) from public.%s t where %s', v_link.child, v_link.condition) into v_rows using p_key;
    reset role;
    if v_rows <> '0' then v_result := v_result || jsonb_build_object(v_link.child, v_rows); end if;
  end loop;
  return v_result;
end;
$$;

/** Deletes a record whose child records changed, and counts what is kept. */
create function pg_temp.kept_children (p_table text, p_key uuid, p_strict boolean) returns jsonb language plpgsql as $$
declare v_seen jsonb := pg_temp.seen('ana', 'desktop', p_table, p_key); v_result jsonb; v_link record;
begin
  begin
    if not p_strict then
      set local session_replication_role = replica;
      for v_link in select distinct child from pg_temp.links(p_table) where listed ? 'updated_at' loop
        execute format('update public.%s set updated_at = updated_at + interval ''1 second''', v_link.child);
      end loop;
      set local session_replication_role = origin;
    end if;
    if pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(v_seen, p_strict))) <> 'accepted' then
      v_result := '{"delete": "refused"}';
      raise exception using errcode = 'AV002';
    end if;
    select coalesce(jsonb_object_agg(child, rows), '{}') into v_result from (
      select split_part(field_name, ':', 2) as child, sum(jsonb_array_length(value)) as rows
      from public.sync_replaced_versions where field_name like 'children:%' group by 1) v;
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_result;
  end;
end;
$$;
create temporary table parents (table_id text, name text, child_tables integer);
insert into parents values ('crosswalks', 'crosswalk', 4), ('data_dictionaries', 'dictionary', 3), ('datasets', 'open dataset', 4),
  ('dataset_columns', 'latitude', 1), ('plugin_installations', 'installation', 1);
select is(pg_temp.kept_children(table_id, pg_temp.id_of(name), true), '{}', format('a strict delete of %s with every child digest keeps nothing', table_id)) from parents;
select is(pg_temp.kept_children(table_id, pg_temp.id_of(name), false), pg_temp.child_rows(table_id, pg_temp.id_of(name)),
  format('a delete of %s keeps the changed child records', table_id)) from parents;
select is((select count(*)::integer from jsonb_object_keys(pg_temp.child_rows(table_id, pg_temp.id_of(name)))), child_tables,
  format('%s has child records in each table', table_id)) from parents;
select is((select count(*) from pg_temp.links('dataset_columns') where child = 'datasets__geocoding_bindings'), 3::bigint,
  'location settings are listed once for each of their columns');

/**
 * The digest text. These examples are `children.examples` of
 * packages/shared/sync/sql/contract.json. The REST suite compares both copies.
 */
create temporary table digest_examples as select value as example from jsonb_array_elements($examples$
[
  {
    "name": "keys and change times, sorted by text",
    "columns": [
      "id",
      "updated_at"
    ],
    "rows": [
      {
        "id": "0b000000-0000-4000-8000-00000000000a",
        "updated_at": "2026-12-31T10:00:00.120000+00:00"
      },
      {
        "id": "0a000000-0000-4000-8000-00000000000b",
        "updated_at": "2026-12-31T10:00:00.000000+00:00"
      },
      {
        "id": "0c000000-0000-4000-8000-00000000000c",
        "updated_at": "2026-12-31T10:00:00.123456+00:00"
      }
    ],
    "text": "[{\"id\": \"0a000000-0000-4000-8000-00000000000b\", \"updated_at\": \"2026-12-31T10:00:00+00:00\"}, {\"id\": \"0b000000-0000-4000-8000-00000000000a\", \"updated_at\": \"2026-12-31T10:00:00.12+00:00\"}, {\"id\": \"0c000000-0000-4000-8000-00000000000c\", \"updated_at\": \"2026-12-31T10:00:00.123456+00:00\"}]",
    "digest": "5b838c1a63984779d38e8d46bd95b75f1dad77b92e6b98c0ee95d7850f822c5c"
  },
  {
    "name": "keys only",
    "columns": [
      "id"
    ],
    "rows": [
      {
        "id": "0b000000-0000-4000-8000-00000000000a"
      },
      {
        "id": "0a000000-0000-4000-8000-00000000000b"
      }
    ],
    "text": "[{\"id\": \"0a000000-0000-4000-8000-00000000000b\"}, {\"id\": \"0b000000-0000-4000-8000-00000000000a\"}]",
    "digest": "38c3ad9bce0dd81c071f79477bc5c91be3ebb3b34f092c797d2b4549f93bbd1b"
  },
  {
    "name": "no child records",
    "columns": [
      "id",
      "updated_at"
    ],
    "rows": [],
    "text": "[]",
    "digest": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
  }
]
$examples$::jsonb);
create table public.sync_digest_parents (id uuid primary key);
create table public.sync_digest_children (id uuid primary key, updated_at timestamptz not null,
  parent_id uuid not null references public.sync_digest_parents (id) on delete cascade);
grant select, delete on public.sync_digest_parents, public.sync_digest_children to authenticated;
create function pg_temp.digest_answer (p_example jsonb) returns text language plpgsql as $$
declare v_parent constant uuid := gen_random_uuid(); v_answer text;
begin
  begin
    insert into public.sync_digest_parents values (v_parent);
    insert into public.sync_digest_children
    select r.id, coalesce(r.updated_at, now()), v_parent from jsonb_populate_recordset(null::public.sync_digest_children, p_example -> 'rows') r;
    v_answer := pg_temp.outcome('ana', jsonb_build_array(jsonb_build_object('table', 'sync_digest_parents', 'key', v_parent, 'kind', 'delete',
      'onlyIfUnchanged', true, 'from', jsonb_build_object('id', v_parent), 'children', jsonb_build_array(jsonb_build_object(
        'table', 'sync_digest_children', 'column', 'parent_id', 'columns', p_example -> 'columns', 'digest', p_example -> 'digest')))));
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_answer;
  end;
end;
$$;
select is(encode(sha256(convert_to(example ->> 'text', 'UTF8')), 'hex'), example ->> 'digest', format('the digest covers the text of: %s', example ->> 'name')) from digest_examples;
select is(pg_temp.digest_answer(example), 'accepted', format('the server writes the same text for: %s', example ->> 'name')) from digest_examples;
select is(pg_temp.digest_answer(example || jsonb_build_object('digest', repeat('0', 64))), 'changed', 'and notices another one') from digest_examples limit 1;

-- Two authors in one child table, a case added by one of them and one case
-- that nobody is known to have written.
savepoint scenario;
create temporary table stale as select pg_temp.seen('ben', 'desktop', 'concepts', pg_temp.id_of('concept')) as seen;
create temporary table answers as
select pg_temp.outcome(person, jsonb_build_array(change)) as answer from (values
  (1, 'ana', pg_temp.edit(pg_temp.seen('ana', 'web', 'individuals', pg_temp.id_of('case')), '{"name": "case 1"}')),
  (2, 'eve', pg_temp.edit(pg_temp.seen('eve', 'web', 'individuals', pg_temp.id_of('case')), '{"external_id": "case 1"}')),
  (3, 'eve', pg_temp.edit(pg_temp.seen('eve', 'web', 'individuals', pg_temp.id_of('other case')), '{"name": "case 2"}')),
  (4, 'eve', jsonb_build_object('table', 'individuals', 'key', gen_random_uuid(), 'kind', 'insert', 'data', jsonb_build_object(
    'concept_id', pg_temp.id_of('concept'), 'name', 'case 4', 'external_id', 'case 4'))),
  (5, 'ana', pg_temp.edit(pg_temp.seen('ana', 'web', 'concepts', pg_temp.id_of('concept')), '{"name": "early"}')),
  (6, 'eve', pg_temp.edit(pg_temp.seen('eve', 'web', 'concepts', pg_temp.id_of('concept')), '{"description": "early"}'))
) v (position, person, change) order by position;
select is((select count(*) from answers where answer = 'accepted'), 6::bigint, 'two people change a case type and its cases');
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'a stale delete wins') from stale;
create function pg_temp.without_status (p_kept jsonb) returns jsonb language sql as $$
  select coalesce(jsonb_agg(value), '[]') from jsonb_array_elements(p_kept) where value #>> '{}' not like 'children:concept_statuses:%';
$$;
select is(pg_temp.without_status(pg_temp.kept('ben')), '["$row early by ana", "$row early by eve",
  "children:individuals:0 case 1 by ana", "children:individuals:0 case 1+case 2+case 4 by eve",
  "children:individuals:0 third case by nobody"]', 'the person who deleted reads every part, each with its author');
select is(pg_temp.kept('ana'), '["$row early by ana", "children:individuals:0 case 1 by ana"]', 'an author reads the record and their cases');
select is(pg_temp.kept('eve'), '["$row early by eve", "children:individuals:0 case 1+case 2+case 4 by eve"]', 'so does the other author');
select is(pg_temp.kept('kim'), '[]', 'nobody else reads any of it');
savepoint later;
update public.workspace_memberships set role_group_id = null where user_id = (select id from people where name = 'eve');
select is(jsonb_array_length(pg_temp.kept('eve')), 2, 'a member without a role still reads case types');
delete from public.workspace_memberships where user_id = (select id from people where name = 'eve');
select is(pg_temp.kept('eve'), '[]', 'leaving the workspace hides the kept versions of a deleted record');
rollback to savepoint later;
delete from public.workspace_memberships where user_id = (select id from people where name = 'ben');
select is(pg_temp.kept('ben'), '[]', 'also from the person who deleted it');
rollback to savepoint later;
-- Only a person who wrote or replaced a value, and may still read it, reviews
-- its kept version.
create temporary table eve_versions as select id from public.sync_replaced_versions
where field_name = '$row' and previous_user_id = (select id from people where name = 'eve');
savepoint reviewers;
select is(pg_temp.review_directly('eve', id), 1::bigint, 'an author who is a member reviews their version') from eve_versions;
rollback to savepoint reviewers;
select isnt(pg_temp.review('kim', id), 'accepted', 'another member cannot review it through a save') from eve_versions;
select is(pg_temp.review_directly('kim', id), 0::bigint, 'nor with an ordinary update') from eve_versions;
delete from public.workspace_memberships where user_id = (select id from people where name = 'eve');
select isnt(pg_temp.review('eve', id), 'accepted', 'an author who left the workspace cannot review it through a save') from eve_versions;
select is(pg_temp.review_directly('eve', id), 0::bigint, 'nor with an ordinary update') from eve_versions;
select is((select count(*) from public.sync_replaced_versions where reviewed_at is not null), 0::bigint, 'so no version is reviewed');
rollback to savepoint reviewers;
create temporary table row_versions as select id from public.sync_replaced_versions
where field_name = '$row' and previous_user_id = (select id from people where name = 'ana');
select is(pg_temp.outcome('ana', jsonb_build_array(jsonb_build_object('table', 'sync_replaced_versions', 'key', id, 'kind', 'update',
  'from', '{"reviewed_at": null}'::jsonb, 'data', '{"reviewed_at": "2001-01-01T00:00:00Z"}'::jsonb))), 'accepted',
  'a kept version of a deleted record can be reviewed') from row_versions;
select is((select count(*) from public.sync_replaced_versions where reviewed_at is not null), 1::bigint, 'one review starts one clock');
rollback to savepoint scenario;

-- An earlier replaced value, when its record is deleted without a conflict.
savepoint scenario;
create temporary table stale as select pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('map')) as seen;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ana"}'))) from stale;
savepoint replaced;
select pg_temp.save('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('map')))));
select is(pg_temp.kept('eve'), '["name Eve by eve"]', 'the author still reads their replaced value after the record was deleted');
rollback to savepoint replaced;
delete from public.resource_shares where resource_id = pg_temp.id_of('map');
select pg_temp.save('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('map')))));
select is(pg_temp.kept('eve'), '[]', 'an author who lost the record before it was deleted does not');
select isnt(pg_temp.review('eve', id), 'accepted', 'and cannot review it through a save')
from public.sync_replaced_versions;
select is(pg_temp.review_directly('eve', id), 0::bigint, 'nor with an ordinary update')
from public.sync_replaced_versions;
select is((select count(*) from public.sync_replaced_versions where reviewed_at is not null), 0::bigint, 'so it stays unreviewed');
rollback to savepoint replaced;
select pg_temp.sign_in('ana');
set local role authenticated;
delete from public.maps where id = (select row_id from public.sync_replaced_versions);
reset role;
select is(pg_temp.kept('eve') || pg_temp.kept('ana'), '[]', 'without proof of the deletion nobody reads it');
rollback to savepoint scenario;

-- The person who deleted a record reads what they replaced in it before.
savepoint scenario;
insert into seeded select 'plan', pg_temp.seed('maps', jsonb_build_object('owner_id', p.id,
  'owner_profile_id', 'd8300003-0000-4000-8000-000000000003', 'name', 'start')) from people p where p.name = 'eve';
create temporary table stale as select pg_temp.seen('ben', 'web', 'maps', pg_temp.id_of('plan')) as seen;
create temporary table answers as
select pg_temp.outcome(person, jsonb_build_array(pg_temp.edit(seen || p_from, format('{"name": "%s"}', person)::jsonb))) as answer
from stale, (values (1, 'ana', '{}'::jsonb), (2, 'ben', '{}'), (3, 'eve', '{"from": {"name": "ben"}}')) v (position, person, p_from) order by position;
select is((select count(*) from answers where answer = 'accepted'), 3::bigint, 'three people rename a map');
select is(pg_temp.kept(), '["name ana by ana"]', 'one of them replaces a name they did not see');
savepoint replaced;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(pg_temp.seen('ben', 'web', 'maps', pg_temp.id_of('plan'))))), 'accepted',
  'they delete the map as it is');
select is(pg_temp.kept('ben'), '["name ana by ana"]', 'the person who deleted a record reads what they replaced in it');
select is(pg_temp.kept('ana'), '["name ana by ana"]', 'so does its author');
select is(pg_temp.kept('eve'), '[]', 'a person who neither wrote nor replaced it does not');
savepoint removed;
update public.workspace_memberships set role_group_id = null where user_id = (select id from people where name = 'ben');
select is(pg_temp.kept('ben'), '[]', 'nor does the person who deleted it once their role is gone');
rollback to savepoint removed;
delete from public.workspace_memberships where user_id = (select id from people where name = 'ben');
select is(pg_temp.kept('ben'), '[]', 'or once they left the workspace');
rollback to savepoint removed;
delete from auth.users where id = (select id from people where name = 'eve');
select is(pg_temp.kept(), '[]', 'erasing the owner of the map erases what two other people could read');
rollback to savepoint removed;
delete from auth.users where id = (select id from people where name = 'ben');
select is(pg_temp.kept(), '[]', 'erasing the person who deleted it erases what they replaced');
rollback to savepoint replaced;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'they delete the map without the name of another person') from stale;
select is(pg_temp.kept('ben'), '["$row eve by eve", "name ana by ana"]', 'the person who deleted it reads the map and what they replaced before');
select is(pg_temp.kept('ana'), '["name ana by ana"]', 'the earlier author reads their own name');
select is(pg_temp.kept('eve'), '["$row eve by eve"]', 'the later author reads the map');
delete from public.workspace_memberships where user_id = (select id from people where name = 'ben');
select is(pg_temp.kept('ben'), '[]', 'leaving the workspace hides both from the person who deleted it');
rollback to savepoint replaced;
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('plan'))))), 'accepted',
  'somebody else deletes the map');
select is(pg_temp.kept('ben'), '[]', 'a person who only replaced a value does not read it after that');
rollback to savepoint scenario;

-- Kept mappings follow their layout, not only their crosswalk.
savepoint scenario;
insert into private.sync_last_writers (table_id, row_id, field_name, user_id, operation_id, value_digest)
select t.table_id, t.id, t.field_name, (select id from people where name = 'eve'), gen_random_uuid(), private.sync_last_writers__digest(t.value) from (
  select 'crosswalks__mappings' as table_id, id, 'id' as field_name, to_jsonb(id) as value
  from public.crosswalks__mappings where crosswalk_id = pg_temp.id_of('crosswalk')
  union all select 'crosswalks', id, 'name', to_jsonb(name) from public.crosswalks where id = pg_temp.id_of('crosswalk')) t;
create function pg_temp.mappings_of (p_name text) returns text[] language plpgsql as $$
declare v_ids text[];
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  select array_agg(m ->> 'id') into v_ids from public.sync_replaced_versions v cross join lateral jsonb_array_elements(v.value) m
  where v.field_name like 'children:crosswalks\_\_mappings:%';
  reset role;
  return (select array_agg(s.name order by s.name) from seeded s where s.id::text = any (v_ids));
end;
$$;
savepoint mapped;
select pg_temp.save('ana', jsonb_build_array(jsonb_build_object('table', 'crosswalks', 'key', pg_temp.id_of('crosswalk'), 'kind', 'delete',
  'from', '{"name": "Older"}'::jsonb)));
select is(pg_temp.mappings_of('eve'), array['open mapping', 'shared mapping'], 'an author reads the kept mappings of both layouts');
delete from public.resource_shares where resource_id = pg_temp.id_of('shared dataset');
select is(pg_temp.mappings_of('eve'), array['open mapping'], 'and loses one with the dataset of its layout');
select is((select count(*) from jsonb_array_elements_text(pg_temp.kept('eve')) line where line like '$row%'), 1::bigint,
  'while the crosswalk itself stays readable');
select is(pg_temp.mappings_of('ana'), array['open mapping', 'shared mapping'], 'the person who deleted it keeps both');
-- A layout and a mapping of Eve's own workspace with the same keys.
select pg_temp.open_second_workspace();
select pg_temp.make_elsewhere('crosswalks__layouts', jsonb_build_object('id', pg_temp.id_of('shared layout'), 'column_names', '["own"]'::jsonb,
  'crosswalk_id', pg_temp.make_elsewhere('crosswalks', '{}')));
select is(pg_temp.mappings_of('eve'), array['open mapping'], 'a layout with the same key in another workspace opens no kept mapping');
select pg_temp.make_elsewhere('crosswalks__mappings', jsonb_build_object('id', pg_temp.id_of('shared mapping'),
  'layout_id', pg_temp.id_of('shared layout'), 'fill', '{"version": 1, "kind": "empty"}'::jsonb));
select is(pg_temp.mappings_of('eve'), array['open mapping'], 'nor does a mapping with the same key');
select is(pg_temp.mappings_of('ana'), array['open mapping', 'shared mapping'], 'and the person who deleted it still keeps both');
insert into private.sync_deletion_evidence (table_id, row_id, workspace_id, deleted_at) values
  ('crosswalks__mappings', pg_temp.id_of('open mapping'), 'd8100002-0000-4000-8000-000000000002', now() - interval '1 hour'),
  ('maps', gen_random_uuid(), 'd8100001-0000-4000-8000-000000000001', now() - interval '1 hour')
on conflict do nothing;
delete from private.sync_deletion_evidence where deleted_at < now();
select is(pg_temp.mappings_of('ana'), array['open mapping', 'shared mapping'], 'erasing the proof of another workspace erases no part');
rollback to savepoint mapped;
-- The layout outlives its mapping and then holds other datasets.
insert into public.sync_replaced_versions (table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
select 'crosswalks__mappings', pg_temp.id_of('open mapping'), 'fill', '{"name": "fill"}', e.id, a.id, gen_random_uuid()
from people e, people a where e.name = 'eve' and a.name = 'ana';
select is(jsonb_array_length(pg_temp.kept('eve')), 1, 'the author reads a replaced fill of a mapping that exists');
savepoint filled;
set local session_replication_role = replica;
delete from public.crosswalks__datasets where layout_id = pg_temp.id_of('shared layout');
update public.crosswalks__datasets set dataset_id = pg_temp.id_of('shared dataset') where layout_id = pg_temp.id_of('open layout');
set local session_replication_role = origin;
delete from public.resource_shares where resource_id = pg_temp.id_of('shared dataset');
select is(pg_temp.kept('eve'), '[]', 'a closed layout hides it');
rollback to savepoint filled;
select pg_temp.save('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'crosswalks', pg_temp.id_of('crosswalk')))));
select is(pg_temp.kept('ana'), '["fill {\"name\": \"fill\"} by eve"]', 'the person who deleted the crosswalk reads what they replaced in its mapping');
rollback to savepoint filled;
select private.sync_deletion_evidence__capture('crosswalks__mappings', array[pg_temp.id_of('open mapping')]);
delete from public.crosswalks__mappings where id = pg_temp.id_of('open mapping');
select is(jsonb_array_length(pg_temp.kept('eve')), 1, 'the author reads it after the mapping was deleted');
set local session_replication_role = replica;
delete from public.crosswalks__datasets where layout_id = pg_temp.id_of('shared layout');
update public.crosswalks__datasets set dataset_id = pg_temp.id_of('shared dataset') where layout_id = pg_temp.id_of('open layout');
set local session_replication_role = origin;
select is(jsonb_array_length(pg_temp.kept('eve')), 1, 'and while the layout that is left stays open to them');
delete from public.resource_shares where resource_id = pg_temp.id_of('shared dataset');
select is(pg_temp.kept('eve'), '[]', 'a layout that closed later hides a deleted mapping too');
rollback to savepoint scenario;

-- A key belongs to its workspace. The same key in another workspace names
-- another record, whoever made it and whatever happens to it there.
savepoint scenario;
select pg_temp.open_second_workspace();
create temporary table stale as select pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('map')) as seen;
create temporary table own as select jsonb_build_object('table', 'maps', 'key', pg_temp.id_of('map'), 'kind', 'insert', 'data', jsonb_build_object(
  'owner_id', id, 'owner_profile_id', (select id from public.user_profiles where user_id = people.id and workspace_id = 'd8100002-0000-4000-8000-000000000002'),
  'name', 'Own', 'config', '{}'::jsonb)) as map from people where name = 'eve';
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
select pg_temp.save('ana', jsonb_build_array(pg_temp.removal(seen))) from stale;
select is(pg_temp.kept('eve'), '["$row Eve by eve"]', 'an author reads their map after it was deleted');
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}'))), 'deleted', 'and is told in its workspace that it was') from stale;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}')), 'd8100002-0000-4000-8000-000000000002'), 'unavailable',
  'but not in another workspace') from stale;
delete from public.workspace_memberships where workspace_id = 'd8100001-0000-4000-8000-000000000001' and user_id = (select id from people where name = 'eve');
select is(pg_temp.kept('eve'), '[]', 'leaving the workspace hides the map');
select is(pg_temp.outcome('eve', jsonb_build_array(map), 'd8100002-0000-4000-8000-000000000002'), 'accepted', 'another workspace can use the same key') from own;
select is(pg_temp.kept('eve'), '[]', 'a map with the same key elsewhere opens nothing');
select is(pg_temp.kept('ana'), '["$row Eve by eve"]', 'and closes nothing to the person who deleted the first one');
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}'))), 'deleted', 'who is still told that it was deleted') from stale;
select pg_temp.let_an_hour_pass();
savepoint made;
select private.sync_deletion_evidence__capture('maps', array[pg_temp.id_of('map')]);
select is((select previous_writer_ids from private.sync_deletion_evidence where workspace_id = 'd8100002-0000-4000-8000-000000000002' and table_id = 'maps'),
  '{}'::uuid[], 'an author of the first map is no earlier writer of the second');
rollback to savepoint made;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.removal(pg_temp.seen('eve', 'web', 'maps', pg_temp.id_of('map')) || '{"from": {"name": "Older"}}')),
  'd8100002-0000-4000-8000-000000000002'), 'accepted', 'the second map is deleted too');
select is(pg_temp.kept('eve'), '["$row Own by eve"]', 'its author reads only that one');
select is(pg_temp.kept('ana'), '["$row Eve by eve"]', 'and the first one stays with its own people');
select is((select count(*) from private.sync_deletion_evidence where table_id = 'maps' and row_id = pg_temp.id_of('map')), 2::bigint, 'each deletion has its own proof');
delete from public.workspaces where id = 'd8100002-0000-4000-8000-000000000002';
select is(pg_temp.kept(), '["$row Eve by eve"]', 'removing the second workspace erases only what belongs to it');
select is(pg_temp.kept('ana'), '["$row Eve by eve"]', 'and the first map stays readable');
delete from private.sync_deletion_evidence where workspace_id = 'd8100001-0000-4000-8000-000000000001';
select is(pg_temp.kept(), '[]', 'until its own proof is erased');
rollback to savepoint scenario;

-- The same key in the same workspace. Each kept version stays with the record
-- it was kept of, whoever makes a new record with that key.

/** An insert that makes a map with the same key again, as one person. */
create function pg_temp.made_again (p_name text, p_key uuid) returns jsonb language sql as $$
  select jsonb_build_object('table', 'maps', 'key', p_key, 'kind', 'insert', 'data', jsonb_build_object('owner_id', id,
    'owner_profile_id', overlay(id::text placing 'd83' from 1 for 3), 'name', p_name || ' again', 'is_restricted', true, 'config', '{}'::jsonb,
    'workspace_id', 'd8100001-0000-4000-8000-000000000001'))
  from people where name = p_name;
$$;
/** Makes the record of an insert without a save, as a page or a script can. */
create function pg_temp.insert_directly (p_name text, p_change jsonb) returns void language plpgsql as $$
declare
  v_table constant text := p_change ->> 'table';
  v_row jsonb := p_change -> 'data' || jsonb_build_object(private.sync_access__key_column(v_table), p_change -> 'key');
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)',
    v_table, (select string_agg(format('%I', k), ',') from jsonb_object_keys(v_row) k)) using v_row;
  reset role;
end;
$$;
/** Changes fields of a record without a save, which records no writer. */
create function pg_temp.update_directly (p_name text, p_table text, p_key uuid, p_data jsonb) returns void language plpgsql as $$
declare v_count bigint;
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  execute format('update public.%1$I t set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1)) where t.id = $2',
    p_table, (select string_agg(format('%I', k), ',') from jsonb_object_keys(p_data) k)) using p_data, p_key;
  get diagnostics v_count = row_count;
  reset role;
  if v_count <> 1 then raise exception '% could not change the record', p_name; end if;
end;
$$;
/** Deletes a record without a save, which leaves no proof. */
create function pg_temp.delete_directly (p_name text, p_table text, p_key uuid) returns void language plpgsql as $$
declare v_count bigint;
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  execute format('delete from public.%I where id = $1', p_table) using p_key;
  get diagnostics v_count = row_count;
  reset role;
  if v_count <> 1 then raise exception '% could not delete the record', p_name; end if;
end;
$$;
/** How many kept versions name no deletion. */
create function pg_temp.unproven () returns bigint language sql as $$
  select count(*) from public.sync_replaced_versions where deletion_id is null;
$$;
savepoint scenario;
create temporary table stale as select pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('map')) as seen;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
savepoint shared;
delete from public.resource_shares where resource_id = pg_temp.id_of('map');
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "later"}}'))) from stale;
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'a map is deleted after an author lost it') from stale;
select is(pg_temp.kept('ana'), '["$row Eve by ana", "$row Eve by eve"]', 'the person who deleted it reads what was kept');
select is(pg_temp.kept('eve'), '[]', 'the author does not');
savepoint deleted;
select pg_temp.insert_directly('eve', pg_temp.made_again('eve', pg_temp.id_of('map')));
select is(pg_temp.kept('eve'), '[]', 'an ordinary insert with the same key opens nothing');
rollback to savepoint deleted;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.made_again('eve', pg_temp.id_of('map')))), 'accepted', 'that author makes a map with the same key');
select is(pg_temp.kept('eve'), '[]', 'which opens nothing of the deleted one');
select is(pg_temp.kept('ana'), '["$row Eve by ana", "$row Eve by eve"]', 'and takes nothing from the person who deleted it');
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}'))), 'deleted', 'who is still told that it was deleted') from stale;
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'and can delete it twice') from stale;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "second"}'))), 'accepted', 'an edit replaces a name of the new map') from stale;
select is(pg_temp.kept('eve'), '["name eve again by eve"]', 'which is read like that of any other map');
select pg_temp.let_an_hour_pass();
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'the new map is deleted too') from stale;
select is(pg_temp.kept('eve'), '["$row second by eve", "name eve again by eve"]', 'its author reads what was kept of it and no more');
select is(pg_temp.kept('ana'), '["$row Eve by ana", "$row Eve by eve"]', 'the first one stays with the person who deleted it');
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}'))), 'deleted', 'who is told the same as before') from stale;
select is((select array_agg(previous_writer_ids order by deleted_at) from private.sync_deletion_evidence where table_id = 'maps'),
  array[array[(select id from people where name = 'ana')], array[(select id from people where name = 'eve')]], 'each deletion names its own earlier writers');
rollback to savepoint shared;

-- The first map goes by an ordinary delete, which leaves no proof.
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "Ana"}}'))) from stale;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "Eve"}}'))) from stale;
select is(pg_temp.kept('eve'), '["config {\"title\": \"Ana\"} by ana"]', 'a person reads what they replaced in a shared map');
delete from public.resource_shares where resource_id = pg_temp.id_of('map');
select is(pg_temp.kept('eve'), '[]', 'and loses it with the map');
select pg_temp.delete_directly('ana', 'maps', pg_temp.id_of('map'));
select is(pg_temp.unproven(), 0::bigint, 'an ordinary delete of a map leaves no version without a deletion');
savepoint deleted;
select pg_temp.insert_directly('eve', pg_temp.made_again('eve', pg_temp.id_of('map')));
select is(pg_temp.kept('eve') || pg_temp.kept('ana'), '[]', 'an ordinary insert with the key of that map opens nothing');
rollback to savepoint deleted;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.made_again('eve', pg_temp.id_of('map')))), 'accepted', 'the key is used again after an ordinary delete');
select is(pg_temp.kept('eve') || pg_temp.kept('ana'), '[]', 'nobody reads the replaced value through the new map');
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}'))), 'unavailable', 'and nobody is told of a deletion') from stale;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "second"}'))) from stale;
select is(pg_temp.kept('eve'), '["name eve again by eve"]', 'a replaced value of the new map is read as usual');
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'the new map is deleted with proof') from stale;
select is(pg_temp.kept('eve'), '["$row second by eve", "name eve again by eve"]', 'which opens only its own versions');
rollback to savepoint scenario;

-- The same for a dataset column that is added to another dataset.
savepoint scenario;
insert into seeded select 'inner', pg_temp.seed('dataset_columns', jsonb_build_object('dataset_id', pg_temp.id_of('shared dataset'), 'name', 'inner'));
create temporary table stale as select pg_temp.seen('ana', 'web', 'dataset_columns', pg_temp.id_of('inner')) as seen;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ana"}'))) from stale;
select is(pg_temp.kept('eve'), '["name Eve by eve"]', 'an author reads their name of a shared column');
create temporary table again as select jsonb_build_object('table', 'dataset_columns', 'key', id,
  'data', to_jsonb(c) || jsonb_build_object('dataset_id', pg_temp.id_of('open dataset'))) as made
from public.dataset_columns c where id = pg_temp.id_of('inner');
delete from public.resource_shares where resource_id = pg_temp.id_of('shared dataset');
select pg_temp.delete_directly('ana', 'dataset_columns', pg_temp.id_of('inner'));
select is(pg_temp.unproven(), 0::bigint, 'an ordinary delete of a column leaves no version without a deletion');
select pg_temp.insert_directly('eve', made) from again;
select is(pg_temp.kept('eve') || pg_temp.kept('ana'), '[]', 'a column of another dataset with its key opens nothing');
rollback to savepoint scenario;

-- For a workspace invite.
savepoint scenario;
insert into seeded select 'invite', pg_temp.seed('workspace_invites', jsonb_build_object('invited_by', id, 'email', 'start@test.dev')) from people where name = 'ana';
create temporary table stale as select pg_temp.seen('ana', 'web', 'workspace_invites', pg_temp.id_of('invite')) as seen;
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"email": "ben@test.dev"}'))) from stale;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"email": "ana@test.dev"}'))) from stale;
select is(pg_temp.kept('ben'), '["email ben@test.dev by ben"]', 'an author reads their address of an invite');
create temporary table again as select jsonb_build_object('table', 'workspace_invites', 'key', i.id,
  'data', to_jsonb(i) || jsonb_build_object('invited_by', p.id)) as made
from public.workspace_invites i, people p where i.id = pg_temp.id_of('invite') and p.name = 'ben';
update public.workspace_memberships set role_group_id = null where user_id = (select id from people where name = 'ben');
select pg_temp.delete_directly('ana', 'workspace_invites', pg_temp.id_of('invite'));
select is(pg_temp.unproven(), 0::bigint, 'an ordinary delete of an invite leaves no version without a deletion');
select pg_temp.insert_directly('ben', made) from again;
select is(pg_temp.kept('ben') || pg_temp.kept('ana'), '[]', 'an invite with its key opens nothing');
rollback to savepoint scenario;

-- And for publish settings. They have no read rule, so they leave no proof
-- either when a save deletes their page.
savepoint scenario;
insert into seeded select 'page', pg_temp.seed('dashboards', jsonb_build_object('owner_id', id,
  'owner_profile_id', 'd8300001-0000-4000-8000-000000000001', 'name', 'start', 'is_restricted', true)) from people where name = 'ana';
insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
select 'd8100001-0000-4000-8000-000000000001', 'dashboard', pg_temp.id_of('page'), 'user', id, 'editor' from people where name = 'eve';
create function pg_temp.settings (p_author text) returns jsonb language sql as $$
  select jsonb_build_object('settings', jsonb_build_object('version', 1, 'slices', jsonb_build_object(p_author, '{}'::jsonb)));
$$;
create function pg_temp.settings_change (p_name text, p_kind text) returns jsonb language sql as $$
  select jsonb_build_object('table', 'data_pages__publish_settings', 'key', pg_temp.id_of('page'), 'kind', p_kind, 'data', pg_temp.settings(p_name));
$$;
select pg_temp.insert_directly('ana', pg_temp.settings_change('start', 'insert'));
select is(pg_temp.outcome(name, jsonb_build_array(pg_temp.settings_change(name, 'update') || jsonb_build_object('from', pg_temp.settings('start')))),
  'accepted', format('%s chooses what a page publishes', name)) from (values (1, 'eve'), (2, 'ana')) v (position, name) order by position;
select is(pg_temp.kept('eve'), jsonb_build_array(format('settings %s by eve', pg_temp.settings('eve') -> 'settings')), 'an author reads their settings of a shared page');
delete from public.resource_shares where resource_id = pg_temp.id_of('page');
-- A page has to claim its deletion first.
update public.dashboards set snapshot_transition_kind = 'delete', snapshot_transition_revision = gen_random_uuid(),
  snapshot_transition_prior_visibility = visibility where id = pg_temp.id_of('page');
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'dashboards', pg_temp.id_of('page'))))), 'accepted', 'a save deletes the page');
select is(pg_temp.unproven(), 0::bigint, 'the delete leaves no version without a deletion');
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.made_again('eve', pg_temp.id_of('page')) || '{"table": "dashboards"}')), 'accepted', 'a page is made with the same key');
select pg_temp.insert_directly('eve', pg_temp.settings_change('eve', 'insert'));
select is(pg_temp.kept('eve') || pg_temp.kept('ana'), '[]', 'its settings open nothing');
rollback to savepoint scenario;

-- A save that uses a key again removes what was kept of a record that went
-- without proof.
savepoint scenario;
create temporary table stale as select pg_temp.seen('ana', 'web', 'individuals', pg_temp.id_of('case')) as seen;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ana"}'))) from stale;
select is(pg_temp.kept(), '["name Eve by eve"]', 'a replaced name of a case is kept');
select pg_temp.delete_directly('ana', 'individuals', pg_temp.id_of('case'));
select is(pg_temp.outcome('ana', jsonb_build_array(jsonb_build_object('table', 'individuals', 'key', pg_temp.id_of('case'), 'kind', 'insert',
  'data', jsonb_build_object('concept_id', pg_temp.id_of('concept'), 'name', 'case again', 'external_id', 'again')))), 'accepted', 'a save makes a case with the same key');
select is(pg_temp.kept(), '[]', 'nothing is left of the first case');
rollback to savepoint scenario;

-- A new record with that key has only its own writers.
savepoint scenario;
create temporary table stale as select pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('map')) as seen;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"description": "Eve"}'))) from stale;
select pg_temp.save('ana', jsonb_build_array(pg_temp.removal(seen))) from stale;
select pg_temp.let_an_hour_pass();
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.made_again('ana', pg_temp.id_of('map')))), 'accepted', 'a map without a description gets the key of one that had it');
select is((select jsonb_object_agg(field_name, p.name) from private.sync_last_writers w left join people p on p.id = w.user_id
  where row_id = pg_temp.id_of('map') and field_name in ('name', 'description')), '{"name": "ana"}', 'only the values it was made with have a writer');
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"description": "second"}') || '{"from": {"description": "Older"}}')) from stale;
select is((select array_agg(previous_user_id) from public.sync_replaced_versions where field_name = 'description'), array[null::uuid],
  'its empty description is kept as the work of nobody');
rollback to savepoint scenario;

-- Erasing a person erases what was kept of their own record and no other.
savepoint scenario;
insert into seeded select 'plan', pg_temp.seed('maps', jsonb_build_object('owner_id', p.id,
  'owner_profile_id', 'd8300003-0000-4000-8000-000000000003', 'name', 'start')) from people p where p.name = 'eve';
create temporary table stale as select pg_temp.seen('ben', 'web', 'maps', pg_temp.id_of('plan')) as seen;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ana"}'))) from stale;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(seen))) from stale;
select is(pg_temp.kept(), '["$row Ana by ana"]', 'a map of one person is kept for another');
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}'))), 'deleted', 'who is told that it was deleted') from stale;
select pg_temp.let_an_hour_pass();
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.made_again('ben', pg_temp.id_of('plan')))), 'accepted', 'somebody else makes a map with its key');
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "second"}'))) from stale;
savepoint again;
delete from auth.users where id = (select id from people where name = 'eve');
select is(pg_temp.kept(), '["name ben again by ben"]', 'erasing the owner of the first map leaves the versions of the new one');
select is(pg_temp.kept('ben'), '["name ben again by ben"]', 'and they stay readable');
rollback to savepoint again;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(seen))) from stale;
select is(pg_temp.kept(), '["$row Ana by ana", "$row second by ben", "name ben again by ben"]', 'the new map is deleted as well');
select is(pg_temp.outcome(person, jsonb_build_array(pg_temp.edit(seen, '{"name": "late"}'))), answer, format('an edit could mean either map, so only the person who deleted them is told: %s', person))
from stale, (values ('ana', 'unavailable'), ('ben', 'deleted')) v (person, answer);
delete from auth.users where id = (select id from people where name = 'eve');
select is(pg_temp.kept(), '["$row second by ben", "name ben again by ben"]', 'erasing the owner of the first map still erases its content');
rollback to savepoint scenario;

-- A deleted record follows the dataset it had, not a new one with its key.
savepoint scenario;
insert into seeded select 'inner', pg_temp.seed('dataset_columns', jsonb_build_object('dataset_id', pg_temp.id_of('shared dataset'), 'name', 'inner'));
insert into public.sync_replaced_versions (table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
select 'dataset_columns', pg_temp.id_of('inner'), 'name', '"early"', e.id, a.id, gen_random_uuid() from people e, people a where e.name = 'eve' and a.name = 'ana';
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'dataset_columns', pg_temp.id_of('inner'))))), 'accepted', 'a column is deleted');
select is(pg_temp.kept('eve'), '["name early by eve"]', 'an author with its dataset reads a replaced name');
select pg_temp.let_an_hour_pass();
delete from public.resource_shares where resource_id = pg_temp.id_of('shared dataset');
select is(pg_temp.kept('eve'), '[]', 'and loses it with the dataset');
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'datasets', pg_temp.id_of('shared dataset'))))), 'accepted', 'which is deleted later');
select is(pg_temp.outcome('eve', jsonb_build_array(jsonb_build_object('table', 'datasets', 'kind', 'insert', 'key', pg_temp.id_of('shared dataset'),
  'data', jsonb_build_object('owner_id', id, 'owner_profile_id', 'd8300003-0000-4000-8000-000000000003', 'name', 'Own', 'source_type', 'csv_file')))),
  'accepted', 'that author makes a dataset with its key') from people where name = 'eve';
select is(pg_temp.kept('eve'), '[]', 'which does not bring the name back');
select is(pg_temp.kept('ana'), '["name early by eve"]', 'the person who deleted both still reads it');
rollback to savepoint scenario;

-- The same for a dataset that decides who reads its columns.
savepoint scenario;
select pg_temp.open_second_workspace();
insert into public.sync_replaced_versions (table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
select 'dataset_columns', pg_temp.id_of('plain'), 'name', '"early"', e.id, a.id, gen_random_uuid() from people e, people a where e.name = 'eve' and a.name = 'ana';
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'datasets', pg_temp.id_of('open dataset'))))), 'accepted', 'a dataset is deleted');
select is(pg_temp.kept('eve'), '["name early by eve"]', 'an author reads a replaced name of its column');
set local session_replication_role = replica;
delete from public.role_group_app_roles r using public.workspace_memberships m
where r.role_group_id = m.role_group_id and r.app = 'data_sources' and m.workspace_id = 'd8100001-0000-4000-8000-000000000001'
  and m.user_id = (select id from people where name = 'eve');
set local session_replication_role = origin;
select is(pg_temp.kept('eve'), '[]', 'and loses it with their role');
select pg_temp.make_elsewhere('datasets', jsonb_build_object('id', pg_temp.id_of('open dataset'), 'owner_id', id,
  'owner_profile_id', 'd8300103-0000-4000-8000-000000000003', 'source_type', 'csv_file')) from people where name = 'eve';
select is(pg_temp.kept('eve'), '[]', 'a dataset with the same key elsewhere does not bring it back');
select private.sync_deletion_evidence__capture('dataset_columns',
  array[pg_temp.make_elsewhere('dataset_columns', jsonb_build_object('dataset_id', pg_temp.id_of('open dataset')))]);
select isnt((select facts #> '{datasets,0,facts}' from private.sync_deletion_evidence
  where workspace_id = 'd8100002-0000-4000-8000-000000000002' and table_id = 'dataset_columns'), null, 'the proof of a column there names its own dataset');
select pg_temp.let_an_hour_pass();
select private.sync_deletion_evidence__capture('datasets', array[pg_temp.id_of('open dataset')]);
delete from public.datasets where id = pg_temp.id_of('open dataset');
select is(pg_temp.kept('eve'), '[]', 'nor does deleting that dataset');
rollback to savepoint scenario;

-- And for a record that has its workspace from its parent.
savepoint scenario;
select pg_temp.open_second_workspace();
create temporary table rights as select r.id, r.app, r.role from public.role_group_app_roles r join public.role_groups g on g.id = r.role_group_id
where g.workspace_id = 'd8100001-0000-4000-8000-000000000001' and g.name = 'Global Viewer' order by r.app limit 1;
insert into public.sync_replaced_versions (table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
select 'role_group_app_roles', r.id, 'role', '"early"', e.id, a.id, gen_random_uuid() from rights r, people e, people a where e.name = 'eve' and a.name = 'ana';
select is(pg_temp.kept('eve'), '["role early by eve"]', 'a member reads a replaced right of a role group');
delete from public.workspace_memberships where workspace_id = 'd8100001-0000-4000-8000-000000000001' and user_id = (select id from people where name = 'eve');
set local session_replication_role = replica;
delete from public.role_group_app_roles where id = (select id from rights);
insert into public.role_groups (id, workspace_id, name)
values ('d8400001-0000-4000-8000-000000000001', 'd8100002-0000-4000-8000-000000000002', 'Custom');
insert into public.role_group_app_roles (id, role_group_id, app, role) select id, 'd8400001-0000-4000-8000-000000000001', app, role from rights;
set local session_replication_role = origin;
select is(pg_temp.kept('eve'), '[]', 'a right with the same key in a group elsewhere opens nothing');
rollback to savepoint scenario;

-- A record outside every workspace, whatever workspace the request names.
savepoint scenario;
insert into seeded select 'tour', pg_temp.seed('user_nux_progress', jsonb_build_object('user_id', id, 'tutorial_key', 'start')) from people where name = 'kim';
create temporary table stale as select pg_temp.seen('kim', 'web', 'user_nux_progress', pg_temp.id_of('tour')) as seen;
select is(pg_temp.outcome('kim', jsonb_build_array(pg_temp.edit(seen, format('{"tutorial_key": "%s"}', tutorial_key)::jsonb)), workspace_id::uuid), 'accepted',
  format('a person saves their own progress: %s', tutorial_key))
from stale, (values ('first', 'd8100001-0000-4000-8000-000000000001'), ('second', null)) v (tutorial_key, workspace_id);
select is((select array_agg(workspace_id) from public.sync_replaced_versions), array[null::uuid], 'its replaced value has no workspace');
select is(pg_temp.kept('kim'), '["tutorial_key first by kim"]', 'and they read it');
insert into public.sync_replaced_versions (table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
select 'user_nux_progress', pg_temp.id_of('tour'), 'tutorial_key', '"other"', e.id, a.id, gen_random_uuid() from people e, people a where e.name = 'eve' and a.name = 'ana';
select pg_temp.sign_in('kim');
select private.sync_deletion_evidence__capture('user_nux_progress', array[pg_temp.id_of('tour')]);
delete from public.user_nux_progress where id = pg_temp.id_of('tour');
select is(pg_temp.kept('kim'), '["tutorial_key first by kim"]', 'they still read it after the record was deleted');
select is(pg_temp.kept('eve'), '[]', 'nobody else does');
select is(pg_temp.outcome('kim', jsonb_build_array(pg_temp.edit(seen, '{"tutorial_key": "late"}')), workspace_id), 'deleted',
  format('the deletion is told in the scope: %s', coalesce(workspace_id::text, 'none')))
from stale, unnest(array['d8100001-0000-4000-8000-000000000001', null]::uuid[]) workspace_id;
delete from auth.users where id = (select id from people where name = 'kim');
select is(pg_temp.kept(), '[]', 'erasing the account erases every kept value of its record');
rollback to savepoint scenario;

-- Child records that nobody could read after the delete are not kept.
savepoint scenario;
create table public.sync_unruled_children (id uuid primary key, map_id uuid not null references public.maps (id) on delete cascade);
grant select on public.sync_unruled_children to authenticated;
insert into public.sync_unruled_children values (gen_random_uuid(), pg_temp.id_of('map'));
select is(pg_temp.outcome('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'maps', pg_temp.id_of('map')) || '{"from": {"name": "Older"}}'))),
  'accepted', 'a map is deleted with child records that have no read rule');
select is(pg_temp.kept(), '["$row start by nobody"]', 'only the map is kept');
rollback to savepoint scenario;

-- Deleting what is already deleted.
savepoint scenario;
create temporary table gone as select
  pg_temp.seen('ben', 'desktop', 'individuals', pg_temp.id_of('case')) as item, pg_temp.seen('ben', 'desktop', 'concepts', pg_temp.id_of('concept')) as concept;
select pg_temp.save('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'individuals', pg_temp.id_of('case')))));
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(item, strict), pg_temp.edit(concept, format('{"name": "after %s"}', strict)::jsonb))),
  'accepted', format('a second delete is done, strict: %s', strict)) from gone, unnest(array[false, true]) strict;
select is((select name from public.concepts where id = pg_temp.id_of('concept')), 'after t', 'and the rest of the save is applied');
select is(pg_temp.save('ben', jsonb_build_array(pg_temp.removal(item),
  jsonb_build_object('table', 'maps', 'key', gen_random_uuid(), 'kind', 'delete', 'from', '{"name": "never there"}'::jsonb))),
  '{"status": "refused", "reason": "unavailable", "change": 1, "missing": [{"change": 0, "reason": "deleted"}, {"change": 1, "reason": "unavailable"}]}',
  'a record without proof still refuses the delete') from gone;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(concept || '{"from": {"description": "start"}}'),
  pg_temp.removal(pg_temp.seen('ben', 'desktop', 'individuals', pg_temp.id_of('other case'))))), 'accepted',
  'one save can delete a record and a child record that went with it') from gone;
rollback to savepoint scenario;

-- One save that deletes a record and, in any order, records that go with it.
savepoint scenario;
create temporary table gone as select pg_temp.seen('ben', 'web', 'individuals', pg_temp.id_of('case')) as item,
  pg_temp.seen('ben', 'web', 'concepts', pg_temp.id_of('concept')) as concept,
  pg_temp.seen('ben', 'web', 'dataset_columns', pg_temp.id_of('latitude')) as latitude,
  pg_temp.seen('ben', 'web', 'dataset_columns', pg_temp.id_of('longitude')) as longitude;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(item, '{"name": "newer"}'), pg_temp.edit(longitude, '{"name": "newer"}'))) from gone;
create function pg_temp.kept_after (p_changes jsonb) returns jsonb language plpgsql as $$
declare v_result jsonb;
begin
  begin
    v_result := jsonb_build_array(pg_temp.outcome('ben', p_changes), pg_temp.kept('ben'), pg_temp.kept('ana'), pg_temp.kept());
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_result;
  end;
end;
$$;
/**
 * What Ben sees of a record once his changes are saved, without saving them.
 */
create function pg_temp.seen_after (p_changes jsonb, p_table text, p_key uuid) returns jsonb language plpgsql as $$
declare v_seen jsonb;
begin
  begin
    if pg_temp.outcome('ben', p_changes) <> 'accepted' then raise exception 'the save was refused'; end if;
    v_seen := pg_temp.seen('ben', 'desktop', p_table, p_key);
    raise exception using errcode = 'AV002';
  exception when sqlstate 'AV002' then return v_seen;
  end;
end;
$$;
create temporary table listed_cases as select concept, pg_temp.seen('ben', 'desktop', 'individuals', pg_temp.id_of('case')) as listed from gone;
create temporary table expected as select jsonb_build_array('accepted', kept, '["$row newer by ana"]'::jsonb, kept) as answer
from (select '["$row newer by ana", "children:comments:0 ? by nobody"]'::jsonb as kept) v;
savepoint renamed;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(item), pg_temp.removal(concept))), answer, 'a case and then its case type keep the newer case') from gone, expected;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(concept), pg_temp.removal(item))), answer, 'so do the case type and then the case') from gone, expected;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(concept), pg_temp.removal(item, true))), '["changed", [], [], []]',
  'a strict delete of the case is refused after its case type too') from gone;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(concept), pg_temp.removal(item || '{"from": {"name": "newer"}}', true))), 'accepted',
  'and accepted when it names the newer case') from gone;
select is(pg_temp.kept(), '[]', 'which keeps nothing');
rollback to savepoint renamed;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(concept), pg_temp.removal(listed, true))) -> 0, '"accepted"',
  'or when it also lists the comments of the case') from listed_cases;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(concept), pg_temp.removal(jsonb_set(listed, '{children,0,digest}', to_jsonb(repeat('0', 64))), true))),
  '["changed", [], [], []]', 'but not when it lists other comments') from listed_cases;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(listed), pg_temp.removal(pg_temp.seen_after(
  jsonb_build_array(pg_temp.removal(listed)), 'concepts', pg_temp.id_of('concept')), true))), '["accepted", [], [], []]',
  'a case and then a strict delete of its case type without that case are accepted') from listed_cases;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(listed), pg_temp.removal(pg_temp.seen('ben', 'desktop', 'concepts', pg_temp.id_of('concept')), true))) -> 0,
  '"changed"', 'a strict delete that still lists the deleted case is refused') from listed_cases;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(latitude), pg_temp.removal(item, true))), '["changed", [], [], []]',
  'a strict delete of a newer case is refused after any other delete') from gone;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(latitude), pg_temp.removal(longitude))) -> 1,
  '["$row newer by ana", "children:datasets__geocoding_bindings:0 ? by nobody"]',
  'a column that goes with its sibling is kept as well') from gone;
select is(pg_temp.kept_after(jsonb_build_array(pg_temp.removal(latitude), pg_temp.removal(item))) -> 3, expected.answer -> 3,
  'a record that stays until its own delete is kept once') from gone, expected;
select is(pg_temp.kept_after(jsonb_build_array(
  pg_temp.removal(latitude),
  jsonb_build_object('table', 'individuals', 'key', pg_temp.id_of('other case'), 'kind', 'update', 'from', '{"name": "other case"}'::jsonb, 'data', '{"name": "mine"}'::jsonb),
  pg_temp.removal(concept || '{"from": {"name": "Older"}}'))) -> 3 ->> 2, 'children:individuals:0 mine by ben',
  'a record is kept as it is when its own delete comes') from gone;
rollback to savepoint scenario;

-- Every missing record of a refused save gets its own answer.
savepoint scenario;
create temporary table offline as select jsonb_build_array(
  pg_temp.edit(pg_temp.seen('eve', 'desktop', 'maps', pg_temp.id_of('map')), '{"name": "late"}'),
  pg_temp.edit(pg_temp.seen('eve', 'desktop', 'concepts', pg_temp.id_of('concept')), '{"name": "late"}'),
  pg_temp.edit(pg_temp.seen('eve', 'desktop', 'individuals', pg_temp.id_of('case')), '{"name": "late"}'),
  pg_temp.edit(pg_temp.seen('eve', 'desktop', 'data_dictionaries', pg_temp.id_of('dictionary')), '{"name": "late"}')) as changes;
select pg_temp.save('ana', jsonb_build_array(pg_temp.removal(pg_temp.seen('ana', 'web', 'concepts', pg_temp.id_of('concept')))));
select is(pg_temp.save('eve', changes, 'd8900001-0000-4000-8000-000000000001'),
  '{"status": "refused", "reason": "deleted", "change": 1, "missing": [{"change": 1, "reason": "deleted"}, {"change": 2, "reason": "deleted"}]}',
  'a deleted record and its child record are both answered') from offline;
delete from public.resource_shares where resource_id = pg_temp.id_of('map');
select is(pg_temp.save('eve', changes), '{"status": "refused", "reason": "unavailable", "change": 0, "missing": [
  {"change": 0, "reason": "unavailable"}, {"change": 1, "reason": "deleted"}, {"change": 2, "reason": "deleted"}]}',
  'a withdrawn record and a deleted one are told apart') from offline;
select is(pg_temp.save('eve', changes, 'd8900001-0000-4000-8000-000000000001'),
  '{"status": "refused", "reason": "deleted", "change": 1, "missing": [
  {"change": 0, "reason": "unavailable"}, {"change": 1, "reason": "deleted"}, {"change": 2, "reason": "deleted"}]}',
  'a repeat judges every record again') from offline;
delete from public.workspace_memberships where user_id = (select id from people where name = 'eve');
select is(pg_temp.save('eve', changes, 'd8900001-0000-4000-8000-000000000001'),
  '{"status": "refused", "reason": "unavailable", "change": 1, "missing": [{"change": 0, "reason": "unavailable"},
  {"change": 1, "reason": "unavailable"}, {"change": 2, "reason": "unavailable"}, {"change": 3, "reason": "unavailable"}]}',
  'a repeat after access ended proves nothing') from offline;
rollback to savepoint scenario;

-- A refusal brings back what an earlier change of the same save removed, so
-- that record is neither deleted nor unavailable.
savepoint scenario;
create temporary table pairs as select pg_temp.seen('ana', 'desktop', 'dataset_columns', pg_temp.id_of('latitude')) as latitude,
  pg_temp.edit(pg_temp.seen('ana', 'desktop', 'dataset_columns', pg_temp.id_of('longitude')), '{"name": "late"}') as longitude,
  pg_temp.seen('ana', 'desktop', 'concepts', pg_temp.id_of('concept')) as concept,
  pg_temp.edit(pg_temp.seen('ana', 'desktop', 'individuals', pg_temp.id_of('case')), '{"name": "late"}') as item;
select is(pg_temp.save('ana', jsonb_build_array(pg_temp.removal(latitude), longitude), 'd8900002-0000-4000-8000-000000000002'),
  '{"status": "refused", "reason": "invalid_changes"}', 'an edit of a column that the same save removes with its sibling is refused') from pairs;
select is(pg_temp.save('ana', jsonb_build_array(pg_temp.removal(latitude), longitude), 'd8900002-0000-4000-8000-000000000002'),
  '{"status": "refused", "reason": "invalid_changes"}', 'its repeat gets the same answer') from pairs;
select is(pg_temp.save('ana', jsonb_build_array(pg_temp.removal(concept), item)),
  '{"status": "refused", "reason": "invalid_changes"}', 'so is an edit of a child record of a record that it deletes') from pairs;
select is((select count(*) from public.dataset_columns where dataset_id = pg_temp.id_of('open dataset')), 4::bigint, 'the columns are all there');
select is((select count(*) from private.sync_deletion_evidence), 0::bigint, 'and no proof of a deletion is left');
rollback to savepoint scenario;

-- The message and the hint of a database rule, in the first answer only.
savepoint scenario;
create temporary table ruled as select
  pg_temp.edit(pg_temp.seen('ana', 'web', 'dataset_columns', pg_temp.id_of('latitude')), jsonb_build_object('dataset_id', pg_temp.id_of('shared dataset'))) as moved,
  pg_temp.edit(pg_temp.seen('ana', 'web', 'individuals', pg_temp.id_of('case')), '{"external_id": "other case"}') as taken;
select is(pg_temp.save('ana', jsonb_build_array(moved), 'd8900003-0000-4000-8000-000000000003'), '{"status": "refused",
  "reason": "constraint_violation", "message": "A bound location column cannot change its identity or parent", "hint": "location_column_identity_immutable"}',
  'the texts of a trigger are returned') from ruled;
select is(pg_temp.save('ana', jsonb_build_array(moved), 'd8900003-0000-4000-8000-000000000003'),
  '{"status": "refused", "reason": "constraint_violation"}', 'a repeat has only the reason') from ruled;
select is(pg_temp.save('ana', jsonb_build_array(taken)), '{"status": "refused", "reason": "conflict",
  "message": "duplicate key value violates unique constraint \"individuals__concept_external_id_unique\""}',
  'a taken unique value is not repeated from the detail') from ruled;
select is(pg_temp.save('ana', jsonb_build_array(taken || '{"table": "unknown"}')), '{"status": "refused", "reason": "unsupported_table"}',
  'a reason of the function itself has no text') from ruled;
rollback to savepoint scenario;

-- Erasing content erases its kept versions.
savepoint scenario;
create temporary table written as select pg_temp.seen('eve', 'desktop', 'comments', pg_temp.id_of('comment')) as comment;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(comment, format('{"body_text": "%s"}', body_text)::jsonb)))
from written, unnest(array['first', 'second']) body_text;
select is(jsonb_array_length(pg_temp.kept()), 1, 'an edit from another device replaces a comment');
savepoint replaced;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(comment, '{"deleted_at": "2026-01-01T00:00:00Z"}'))), 'accepted', 'the author deletes the comment') from written;
select is(pg_temp.kept(), '[]', 'its kept versions are erased');
rollback to savepoint replaced;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(comment, '{"deleted_at": "2026-01-01T00:00:00Z", "body": null, "body_text": null}'))),
  'accepted', 'a delete can also clear a text that the author did not see') from written;
select is(pg_temp.kept(), '[]', 'and keeps none of it');
rollback to savepoint replaced;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(pg_temp.seen('ben', 'web', 'individuals', pg_temp.id_of('case')))));
select pg_temp.open_second_workspace();
select pg_temp.make_elsewhere('comments', jsonb_build_object('id', pg_temp.id_of('comment'), 'individual_id', pg_temp.make_elsewhere('individuals', '{}'),
  'author_user_id', id, 'body', '{"type": "doc"}'::jsonb, 'body_text', 'own')) from people where name = 'eve';
update public.comments set deleted_at = now(), body = null, body_text = null where id = pg_temp.id_of('comment');
select is(pg_temp.kept(), '["body_text first by eve"]', 'deleting a comment with the same key in another workspace erases nothing here');
rollback to savepoint replaced;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(pg_temp.seen('ben', 'web', 'individuals', pg_temp.id_of('case')))));
set local session_replication_role = replica;
select pg_temp.seed('comments', jsonb_build_object('id', pg_temp.id_of('comment'), 'individual_id', pg_temp.id_of('other case'),
  'author_user_id', id, 'body', '{"type": "doc"}'::jsonb, 'body_text', 'again')) from people where name = 'eve';
set local session_replication_role = origin;
update public.comments set deleted_at = now(), body = null, body_text = null where id = pg_temp.id_of('comment');
select is(pg_temp.kept('eve'), '["body_text first by eve"]', 'nor does deleting a new comment with its key in the same workspace');
rollback to savepoint replaced;
insert into public.sync_replaced_versions (table_id, row_id, field_name, value, previous_user_id, replacing_user_id, operation_id)
select 'comment_reactions', pg_temp.id_of('reaction'), 'kind', '"like"', e.id, a.id, gen_random_uuid() from people e, people a where e.name = 'eve' and a.name = 'ana';
select is(pg_temp.outcome('kim', jsonb_build_array(pg_temp.removal(pg_temp.seen('kim', 'web', 'comment_reactions', pg_temp.id_of('reaction'))))),
  'accepted', 'a person deletes their reaction');
select is(jsonb_array_length(pg_temp.kept()), 2, 'its replaced value is kept');
delete from auth.users where id = (select id from people where name = 'kim');
select is(jsonb_array_length(pg_temp.kept()), 1, 'erasing the account removes the proof and the kept value with it');
rollback to savepoint replaced;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(pg_temp.seen('ben', 'web', 'individuals', pg_temp.id_of('case')) || '{"from": {"name": "Older"}}'))),
  'accepted', 'a case is deleted with the comment of another person');
select is((select count(*) from public.sync_replaced_versions where field_name like 'children:comments:%'), 1::bigint, 'the comment is kept with it');
update public.sync_replaced_versions set previous_user_id = null where field_name like 'children:comments:%';
delete from auth.users where id = (select id from people where name = 'eve');
select is((select count(*) from public.sync_replaced_versions where field_name like 'children:comments:%'), 0::bigint,
  'erasing the author of a comment erases it from a kept case, whoever it was kept for');
select is((select count(*) from public.sync_replaced_versions where field_name = '$row'), 1::bigint, 'and leaves the case');
rollback to savepoint scenario;

-- A kept version names an author only if the stored value is the one that they
-- saved.
savepoint scenario;
create function pg_temp.share_map (p_name text, p_role public.role_level) returns void language sql as $$
  insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
  select 'd8100001-0000-4000-8000-000000000001', 'map', pg_temp.id_of('map'), 'user', id, p_role from people where name = p_name;
$$;
select pg_temp.share_map('ben', 'admin');
create temporary table stale as select pg_temp.seen('ben', 'web', 'maps', pg_temp.id_of('map')) as seen;
savepoint unsaved;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))), 'accepted', 'a person saves the name of a map') from stale;
savepoint saved;
select pg_temp.update_directly('ana', 'maps', pg_temp.id_of('map'), '{"name": "Ana"}');
savepoint changed;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ben"}'))), 'accepted', 'a name saved elsewhere is replaced') from stale;
select is(pg_temp.kept('ben'), '["name Ana by nobody"]', 'a name saved elsewhere is kept as the work of nobody');
select is(pg_temp.kept('eve'), '[]', 'the person who saved the name before it does not read it');
rollback to savepoint changed;
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'a map with a name saved elsewhere is deleted') from stale;
select is(pg_temp.kept('ben'), '["$row Ana by nobody"]', 'a map with a name saved elsewhere is kept as the work of nobody');
select is(pg_temp.kept('eve'), '[]', 'the person who saved its name before does not read it');
rollback to savepoint saved;
delete from public.resource_shares where resource_id = pg_temp.id_of('map') and principal_id = (select id from people where name = 'eve');
select pg_temp.update_directly('ana', 'maps', pg_temp.id_of('map'), '{"name": "Ana"}');
savepoint changed;
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ben"}'))) from stale;
select pg_temp.share_map('eve', 'editor');
select is(pg_temp.seen('eve', 'web', 'maps', pg_temp.id_of('map')) #>> '{from,name}', 'Ben', 'a person who gets a map back reads its name');
select is(pg_temp.kept('eve'), '[]', 'and not the one that was written in between');
rollback to savepoint changed;
select pg_temp.share_map('eve', 'editor');
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(seen))) from stale;
select is(pg_temp.kept('ben'), '["$row Ana by nobody"]', 'a deleted map that a person got back is kept as the work of nobody');
select is(pg_temp.kept('eve'), '[]', 'and they read none of it');
rollback to savepoint saved;
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ben"}'))) from stale;
select is(pg_temp.kept('eve'), '["name Eve by eve"]', 'a name that is still as its author saved it is kept as their work');
rollback to savepoint saved;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(seen))) from stale;
select is(pg_temp.kept('eve'), '["$row Eve by eve"]', 'so is a deleted map with that name');
rollback to savepoint saved;
select pg_temp.update_directly('ana', 'maps', pg_temp.id_of('map'), '{"name": "Eve"}');
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ben"}'))) from stale;
select is(pg_temp.kept('eve'), '["name Eve by eve"]', 'a name keeps its author when somebody writes the same one again');
rollback to savepoint unsaved;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "B", "note": null}}'))) from stale;
select pg_temp.update_directly('ana', 'maps', pg_temp.id_of('map'), '{"config": {"title": "B"}}');
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"config": {"title": "C"}}'))) from stale;
select is(pg_temp.kept('eve'), '["config {\"title\": \"B\"} by eve"]', 'a JSON value keeps its author without an empty name');
rollback to savepoint unsaved;
create function pg_temp.capitalize_name () returns trigger language plpgsql as $$ begin new.name := upper(new.name); return new; end; $$;
create trigger tr__maps__capitalize_name before update on public.maps for each row execute function pg_temp.capitalize_name();
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ben"}'))) from stale;
select is(pg_temp.kept('eve'), '["name EVE by eve"]', 'a name that a trigger sets during a save is the work of the person who saved');
rollback to savepoint unsaved;
create function pg_temp.rename_later () returns trigger language plpgsql as $$
begin
  update public.maps set name = 'Later' where id = new.id;
  return null;
end;
$$;
create constraint trigger tr__maps__rename_later after update on public.maps deferrable initially deferred
  for each row when (new.name = 'Eve') execute function pg_temp.rename_later();
set constraints all deferred;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ben"}'))) from stale;
select is(pg_temp.kept('ben'), '["name Later by nobody"]', 'a name that a trigger sets after a save is kept as the work of nobody');
select is(pg_temp.kept('eve'), '[]', 'the person who saved does not read it');
rollback to savepoint scenario;

-- The same for child records that a delete takes along.
savepoint scenario;
/** Gives records a new change time, as in a transaction of their own. */
create function pg_temp.touch (p_table text) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  execute format('update public.%I set updated_at = updated_at + interval ''1 second''', p_table);
  set local session_replication_role = origin;
end;
$$;
create temporary table stale as select pg_temp.seen('ben', 'desktop', 'individuals', pg_temp.id_of('case')) as item,
  pg_temp.seen('ben', 'desktop', 'concepts', pg_temp.id_of('concept')) as concept;
savepoint unsaved;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(pg_temp.seen('eve', 'web', 'comments', pg_temp.id_of('comment')), '{"body_text": "Eve"}'))),
  'accepted', 'a person saves a comment');
select pg_temp.touch('comments');
savepoint saved;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(item))) from stale;
select is(pg_temp.kept('eve'), '["children:comments:0 ? by eve"]', 'a comment that is still as its author saved it is kept as their work');
rollback to savepoint saved;
select pg_temp.update_directly('eve', 'comments', pg_temp.id_of('comment'), '{"body_text": "elsewhere"}');
select pg_temp.touch('comments');
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(item))) from stale;
select ok(pg_temp.kept('ben') ? 'children:comments:0 ? by nobody', 'a comment changed elsewhere is kept as the work of nobody');
select is(pg_temp.kept('eve'), '[]', 'the person who saved it before does not read it');
rollback to savepoint unsaved;
select is(pg_temp.outcome('eve', jsonb_build_array(
  pg_temp.edit(pg_temp.seen('eve', 'web', 'individuals', pg_temp.id_of('case')), '{"name": "Eve 1", "external_id": "eve 1"}'),
  pg_temp.edit(pg_temp.seen('eve', 'web', 'individuals', pg_temp.id_of('other case')), '{"name": "Eve 2"}'))), 'accepted', 'a person saves two cases');
select pg_temp.update_directly('ana', 'individuals', pg_temp.id_of('case'), '{"name": "Ana 1"}');
select pg_temp.update_directly('ana', 'individuals', pg_temp.id_of('other case'), '{"name": "Ana 2"}');
select pg_temp.touch('individuals');
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(concept))) from stale;
select is(pg_temp.kept('eve'), '["children:individuals:0 Ana 1 by eve"]', 'a case is kept for the person who wrote a value that is still in it');
select ok(pg_temp.kept('ben') ? 'children:individuals:0 Ana 2+third case by nobody', 'and for nobody when every value they wrote was changed elsewhere');
rollback to savepoint unsaved;
-- A child record stays with the person who added it, if they could read it when
-- it was deleted.
create temporary table added as select gen_random_uuid() as id;
select is(pg_temp.outcome('eve', jsonb_build_array(jsonb_build_object('table', 'individuals', 'key', id, 'kind', 'insert', 'data',
  jsonb_build_object('concept_id', pg_temp.id_of('concept'), 'name', 'Eve', 'external_id', 'eve')))), 'accepted', 'a person adds a case') from added;
select pg_temp.update_directly('ana', 'individuals', id, '{"name": "Ana", "external_id": "ana"}') from added;
select pg_temp.touch('individuals');
-- Only the writer of the ID is left, so nothing else can name the person.
delete from private.sync_last_writers where row_id = (select id from added) and field_name <> 'id';
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(concept))) from stale;
select is(pg_temp.kept('eve'), '["children:individuals:0 Ana by eve"]', 'the case is kept for the person who added it, with its last values');
rollback to savepoint unsaved;
insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
select 'd8100001-0000-4000-8000-000000000001', 'dataset', pg_temp.id_of('shared dataset'), 'user', id, 'admin' from people where name = 'ben';
create temporary table dataset as select pg_temp.seen('ben', 'desktop', 'datasets', pg_temp.id_of('shared dataset')) as seen;
create temporary table added as select gen_random_uuid() as id;
select is(pg_temp.outcome('eve', jsonb_build_array(jsonb_build_object('table', 'dataset_columns', 'key', added.id, 'kind', 'insert', 'data',
  to_jsonb(c) - array['id', 'created_at', 'updated_at'] || jsonb_build_object('dataset_id', pg_temp.id_of('shared dataset'), 'name', 'Eve')))),
  'accepted', 'a person adds a column to a dataset') from added, public.dataset_columns c where c.id = pg_temp.id_of('plain');
create temporary table share as select * from public.resource_shares
where resource_id = pg_temp.id_of('shared dataset') and principal_id = (select id from people where name = 'eve');
delete from public.resource_shares where id in (select id from share);
select pg_temp.update_directly('ana', 'dataset_columns', id, '{"name": "Ana"}') from added;
select pg_temp.touch('dataset_columns');
savepoint closed;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(seen))) from dataset;
select is(pg_temp.kept('eve'), '[]', 'a person who lost the dataset before its delete reads none of its columns');
rollback to savepoint closed;
insert into public.resource_shares select * from share;
select is(pg_temp.seen('eve', 'web', 'dataset_columns', id) #>> '{from,name}', 'Ana', 'a person who got the dataset back reads the column') from added;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(seen))) from dataset;
select is(pg_temp.kept('eve'), '["children:dataset_columns:0 Ana by eve"]', 'and reads the same values of it after the delete');
rollback to savepoint scenario;

-- A writer without the digest of a value.
savepoint scenario;
create temporary table stale as select pg_temp.seen('ben', 'web', 'maps', pg_temp.id_of('map')) as seen;
select pg_temp.save('eve', jsonb_build_array(pg_temp.edit(seen, '{"name": "Eve"}'))) from stale;
select is(pg_temp.outcome('eve', jsonb_build_array(pg_temp.edit(pg_temp.seen('eve', 'web', 'comments', pg_temp.id_of('comment')), '{"body_text": "Eve"}'))),
  'accepted', 'a person saves a comment');
update private.sync_last_writers set value_digest = null;
savepoint saved;
select pg_temp.save('ben', jsonb_build_array(pg_temp.edit(seen, '{"name": "Ben"}'))) from stale;
select is(pg_temp.kept(), '["name Eve by nobody"]', 'without a digest a name is kept as the work of nobody');
rollback to savepoint saved;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(seen))) from stale;
select is(pg_temp.kept(), '["$row Eve by nobody"]', 'so is a deleted map');
rollback to savepoint saved;
select pg_temp.save('ben', jsonb_build_array(pg_temp.removal(pg_temp.seen('ben', 'web', 'individuals', pg_temp.id_of('case')) || '{"from": {"name": "Older"}}')));
select ok(pg_temp.kept() ? 'children:comments:0 ? by nobody', 'and a comment of a deleted case');
rollback to savepoint scenario;

-- A case type with 10,000 cases, half of them last written by each person.
savepoint scenario;
set local session_replication_role = replica;
insert into public.individuals (workspace_id, concept_id, status_id, name, external_id)
select 'd8100001-0000-4000-8000-000000000001', pg_temp.id_of('concept'), pg_temp.id_of('status'), 'Large case ' || n, 'large-' || n
from generate_series(1, 9997) n;
insert into private.sync_last_writers (table_id, row_id, field_name, user_id, operation_id, value_digest)
select 'individuals', i.id, f.name, p.id, gen_random_uuid(), private.sync_last_writers__digest(f.value)
from (select *, row_number() over (order by id) as position from public.individuals where concept_id = pg_temp.id_of('concept')) i
join people p on p.name = case i.position % 2 when 0 then 'ana' else 'eve' end
cross join lateral (values ('name', to_jsonb(i.name)), ('external_id', to_jsonb(i.external_id)), ('status_id', to_jsonb(i.status_id))) f (name, value);
set local session_replication_role = origin;
analyze public.individuals;
analyze private.sync_last_writers;
create temporary table large_types as select pg_temp.seen('ben', 'desktop', 'concepts', pg_temp.id_of('concept')) as seen;
select pg_temp.save('ana', jsonb_build_array(pg_temp.edit(seen, '{"name": "early"}'))) from large_types;
set local statement_timeout = '8s';
select is(pg_temp.outcome('ben', jsonb_build_array(pg_temp.removal(seen))), 'accepted', 'a delete of 10,000 cases ends in the time of one request') from large_types;
select is((select count(*) from public.individuals where concept_id = pg_temp.id_of('concept')), 0::bigint, 'the cases are gone');
select ok((select max(octet_length(value::text)) from public.sync_replaced_versions) < 1100000, 'no part is much larger than 1 MiB');
create temporary table parts as select split_part(field_name, ':', 3)::integer as part from public.sync_replaced_versions
where field_name like 'children:individuals:%' and previous_user_id = (select id from people where name = 'ana');
select ok((select count(*) > 1 from parts), 'the cases of one author need several parts');
select results_eq('select part from parts order by part', 'select generate_series(0, (select count(*)::integer - 1 from parts))', 'the parts of one author are counted from 0');

/** Downloads a person's kept versions page by page and counts their cases. */
create function pg_temp.pulled_cases (p_name text) returns bigint language plpgsql as $$
declare v_keys jsonb := '{}'; v_reply jsonb; v_cases bigint := 0;
begin
  perform pg_temp.sign_in(p_name);
  set local role authenticated;
  for page in 1..10 loop
    v_reply := public.sync_pull(jsonb_build_object('contract', 1, 'workspaceId', 'd8100001-0000-4000-8000-000000000001',
      'serverId', (select server_id from private.sync_state),
      'groups', '{"sync_replaced_versions": {"columns": ["id", "field_name", "value"], "scope": {"column": "workspace_id"}, "digests": {}}}'::jsonb,
      'keys', jsonb_build_object('sync_replaced_versions', v_keys)));
    if v_reply ? 'status' then raise exception 'the download failed: %', v_reply; end if;
    select v_cases + coalesce(sum(jsonb_array_length(c #> '{row,value}')) filter (where c #>> '{row,field_name}' like 'children:individuals:%'), 0),
      v_keys || coalesce(jsonb_object_agg(c ->> 'key', c -> 'version'), '{}')
    into v_cases, v_keys from jsonb_array_elements(v_reply #> '{changes,sync_replaced_versions}') c;
    exit when (v_reply ->> 'complete')::boolean;
  end loop;
  reset role;
  return v_cases;
end;
$$;
select is(pg_temp.pulled_cases('ben'), 10000::bigint, 'the person who deleted them downloads all of them');
select is(pg_temp.pulled_cases('ana'), 5000::bigint, 'an author downloads the ones they last wrote');
set local statement_timeout = 0;
rollback to savepoint scenario;

-- The functions behind this answer nobody who calls them directly.
select pg_temp.sign_in('ana');
set local role authenticated;
select throws_ok($q$select private.sync_version_access(null, 'maps', gen_random_uuid(), gen_random_uuid())$q$, '42501', 'Direct sync metadata access is not permitted',
  'a signed-in person cannot ask for the proof of a deletion');
select throws_ok($q$select private.sync_replaced_versions__record_children(null, 'maps', gen_random_uuid(), 'comments', '[]', gen_random_uuid())$q$,
  '42501', 'Direct sync metadata access is not permitted', 'nor store a kept version');
select throws_ok($q$select private.sync_replaced_versions__discard('maps', gen_random_uuid(), gen_random_uuid())$q$,
  '42501', 'Direct sync metadata access is not permitted', 'nor remove one');
select throws_ok($q$select private.sync_replaced_versions__close('maps', gen_random_uuid())$q$,
  '42501', 'Direct sync metadata access is not permitted', 'nor close those of a record');
select throws_ok($q$select private.sync_read_scope('maps', '{}')$q$, '42501', null, 'nor learn who reads a record');
reset role;

select * from finish();
rollback;
