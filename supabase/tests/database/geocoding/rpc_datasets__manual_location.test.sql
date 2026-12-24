\set ON_ERROR_STOP on

/**
 * An editor who can see a dataset places one address by hand with
 * `rpc_datasets__set_manual_location`, over a lookup result or a missing
 * one, and removes it with `rpc_datasets__clear_manual_location`. Clearing
 * never removes a lookup result. Refusals raise a stable SQLSTATE and
 * `hint` and change nothing.
 */
begin;

set search_path to extensions, public;

/**
 * Runs a statement as the given signed-in user. Returns `SQLSTATE:hint`
 * when an error carries a hint, `SQLSTATE` when it has none, or 'no error'.
 */
create function pg_temp.error_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_hint text;
  v_state text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute p_sql;
  exception
    when others then
      get stacked diagnostics v_hint = pg_exception_hint, v_state = returned_sqlstate;
      execute 'reset role';
      if nullif(v_hint, '') is not null then
        return v_state || ':' || v_hint;
      end if;
      return v_state;
  end;
  execute 'reset role';
  return 'no error';
end;
$$;

-- Places one address by hand as the given user with explicit inputs.
create function pg_temp.set_location_raw_as (
  p_user_id uuid,
  p_dataset_id uuid,
  p_address_key text,
  p_address_text text,
  p_latitude double precision,
  p_longitude double precision,
  p_matched_label text
) returns text language sql as $$
  select pg_temp.error_as (
    p_user_id,
    format(
      'select public.rpc_datasets__set_manual_location (%L::uuid, %L, %L, %L::double precision, %L::double precision, %L)',
      p_dataset_id,
      p_address_key,
      p_address_text,
      p_latitude,
      p_longitude,
      p_matched_label
    )
  );
$$;

/**
 * Places one address by hand as the given user using title-cased address
 * text and a fixed label.
 */
create function pg_temp.set_location_as (
  p_user_id uuid,
  p_dataset_id uuid,
  p_address_key text,
  p_latitude double precision,
  p_longitude double precision
) returns text language sql as $$
  select pg_temp.set_location_raw_as (
    p_user_id,
    p_dataset_id,
    p_address_key,
    initcap(p_address_key),
    p_latitude,
    p_longitude,
    'Placed on the map'
  );
$$;

/**
 * Places one address by hand as the given user and returns a summary of
 * the row returned by the RPC.
 */
create function pg_temp.set_location_returning_as (
  p_user_id uuid,
  p_dataset_id uuid,
  p_address_key text,
  p_address_text text,
  p_latitude double precision,
  p_longitude double precision,
  p_matched_label text
) returns text language plpgsql as $$
declare
  v_row public.datasets__geocoded_addresses;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_row := public.rpc_datasets__set_manual_location (
    p_dataset_id,
    p_address_key,
    p_address_text,
    p_latitude,
    p_longitude,
    p_matched_label
  );
  execute 'reset role';
  return (
    v_row.source::text || '/' ||
    v_row.status::text || '/' ||
    v_row.latitude::text || '/' ||
    v_row.longitude::text || '/' ||
    coalesce(v_row.precision::text, 'none') || '/' ||
    coalesce(v_row.matched_level::text, 'none') || '/' ||
    coalesce(v_row.confidence::text, 'none') || '/' ||
    coalesce(v_row.matched_label, 'none')
  );
end;
$$;

-- Clears one hand-placed location as the given user.
create function pg_temp.clear_location_as (p_user_id uuid, p_dataset_id uuid, p_address_key text) returns text language sql as $$
  select pg_temp.error_as (
    p_user_id,
    format('select public.rpc_datasets__clear_manual_location (%L::uuid, %L)', p_dataset_id, p_address_key)
  );
$$;

insert into auth.users (id, email, aud, role)
values
  ('e1000000-0000-4000-8000-000000000000'::uuid, 'manual_ws_owner@test.dev', 'authenticated', 'authenticated'),
  ('e1000001-0000-4000-8000-000000000001'::uuid, 'manual_owner@test.dev', 'authenticated', 'authenticated'),
  ('e1000002-0000-4000-8000-000000000002'::uuid, 'manual_viewer@test.dev', 'authenticated', 'authenticated'),
  ('e1000003-0000-4000-8000-000000000003'::uuid, 'manual_outsider@test.dev', 'authenticated', 'authenticated'),
  ('e1000004-0000-4000-8000-000000000004'::uuid, 'manual_unshared_editor@test.dev', 'authenticated', 'authenticated'),
  ('e1000005-0000-4000-8000-000000000005'::uuid, 'manual_shared_editor@test.dev', 'authenticated', 'authenticated'),
  ('e1000006-0000-4000-8000-000000000006'::uuid, 'manual_zero_member@test.dev', 'authenticated', 'authenticated'),
  ('e1000007-0000-4000-8000-000000000007'::uuid, 'manual_removed_member@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- One member owns the workspace, another owns the datasets, and an
-- outsider owns a separate workspace.
insert into public.workspaces (id, owner_id, name, slug)
values
  ('e1100001-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000000'::uuid, 'manual ws', 'manual-ws'),
  ('e1100002-0000-4000-8000-000000000002'::uuid, 'e1000003-0000-4000-8000-000000000003'::uuid, 'manual other ws', 'manual-other-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('e1200000-0000-4000-8000-000000000000'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000000'::uuid),
  ('e1200001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid),
  ('e1200002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000002-0000-4000-8000-000000000002'::uuid),
  ('e1200003-0000-4000-8000-000000000003'::uuid, 'e1100002-0000-4000-8000-000000000002'::uuid, 'e1000003-0000-4000-8000-000000000003'::uuid),
  ('e1200004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000004-0000-4000-8000-000000000004'::uuid),
  ('e1200005-0000-4000-8000-000000000005'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000005-0000-4000-8000-000000000005'::uuid),
  ('e1200007-0000-4000-8000-000000000007'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000007-0000-4000-8000-000000000007'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('e1300000-0000-4000-8000-000000000000'::uuid, 'e1000000-0000-4000-8000-000000000000'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200000-0000-4000-8000-000000000000'::uuid, 'Workspace Owner', 'Workspace Owner'),
  ('e1300001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200001-0000-4000-8000-000000000001'::uuid, 'Dataset Owner', 'Dataset Owner'),
  ('e1300002-0000-4000-8000-000000000002'::uuid, 'e1000002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('e1300003-0000-4000-8000-000000000003'::uuid, 'e1000003-0000-4000-8000-000000000003'::uuid, 'e1100002-0000-4000-8000-000000000002'::uuid, 'e1200003-0000-4000-8000-000000000003'::uuid, 'Outsider', 'Outsider'),
  ('e1300004-0000-4000-8000-000000000004'::uuid, 'e1000004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200004-0000-4000-8000-000000000004'::uuid, 'Unshared Editor', 'Unshared Editor'),
  ('e1300005-0000-4000-8000-000000000005'::uuid, 'e1000005-0000-4000-8000-000000000005'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200005-0000-4000-8000-000000000005'::uuid, 'Shared Editor', 'Shared Editor'),
  ('e1300007-0000-4000-8000-000000000007'::uuid, 'e1000007-0000-4000-8000-000000000007'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200007-0000-4000-8000-000000000007'::uuid, 'Removed Member', 'Removed Member')
on conflict (id) do nothing;

-- Assign built-in role groups. The dataset owner and unshared editor hold
-- workspace-wide Global Editor. The viewer, explicitly shared editor, and
-- removed member (e1000007, before membership removal) hold Global Viewer,
-- and only the workspace owner holds Global Admin.
update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'e1100001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'e1000000-0000-4000-8000-000000000000'::uuid then 'Global Admin'
    when 'e1000001-0000-4000-8000-000000000001'::uuid then 'Global Editor'
    when 'e1000004-0000-4000-8000-000000000004'::uuid then 'Global Editor'
    else 'Global Viewer'
  end;

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('e1400001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'London landmarks', 'csv_file'::public.datasets__source_type, false),
  ('e1400002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'Landmarks not located yet', 'csv_file'::public.datasets__source_type, false),
  ('e1400003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'Restricted shared landmarks', 'csv_file'::public.datasets__source_type, true),
  ('e1400004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'Private landmarks', 'csv_file'::public.datasets__source_type, true)
on conflict (id) do nothing;

-- Explicit direct editor shares. Unshared editor e1000004 has zero shares.
insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values
  (
    'e1450001-0000-4000-8000-000000000001'::uuid,
    'e1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'e1400001-0000-4000-8000-000000000001'::uuid,
    'user'::public.share_principal_type,
    'e1000005-0000-4000-8000-000000000005'::uuid,
    'editor'::public.role_level
  ),
  (
    'e1450002-0000-4000-8000-000000000002'::uuid,
    'e1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'e1400003-0000-4000-8000-000000000003'::uuid,
    'user'::public.share_principal_type,
    'e1000005-0000-4000-8000-000000000005'::uuid,
    'editor'::public.role_level
  ),
  (
    'e1450003-0000-4000-8000-000000000003'::uuid,
    'e1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'e1400001-0000-4000-8000-000000000001'::uuid,
    'user'::public.share_principal_type,
    'e1000007-0000-4000-8000-000000000007'::uuid,
    'editor'::public.role_level
  )
on conflict (id) do nothing;

insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('e1500001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('e1500002-0000-4000-8000-000000000002'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('e1500003-0000-4000-8000-000000000003'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('e1500004-0000-4000-8000-000000000004'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),
  ('e1500005-0000-4000-8000-000000000005'::uuid, 'e1400003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('e1500006-0000-4000-8000-000000000006'::uuid, 'e1400003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('e1500007-0000-4000-8000-000000000007'::uuid, 'e1400003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('e1500008-0000-4000-8000-000000000008'::uuid, 'e1400003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),
  ('e1500009-0000-4000-8000-000000000009'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('e1500010-0000-4000-8000-000000000010'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('e1500011-0000-4000-8000-000000000011'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('e1500012-0000-4000-8000-000000000012'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3)
on conflict (id) do nothing;

insert into public.datasets__geocoding_bindings (workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at)
values
  (
    'e1100001-0000-4000-8000-000000000001'::uuid,
    'e1400001-0000-4000-8000-000000000001'::uuid,
    array['e1500001-0000-4000-8000-000000000001']::uuid[],
    'gb',
    'en',
    'e1500002-0000-4000-8000-000000000002'::uuid,
    'e1500003-0000-4000-8000-000000000003'::uuid,
    'e1500004-0000-4000-8000-000000000004'::uuid,
    'e1000001-0000-4000-8000-000000000001'::uuid,
    now()
  ),
  (
    'e1100001-0000-4000-8000-000000000001'::uuid,
    'e1400003-0000-4000-8000-000000000003'::uuid,
    array['e1500005-0000-4000-8000-000000000005']::uuid[],
    'gb',
    'en',
    'e1500006-0000-4000-8000-000000000006'::uuid,
    'e1500007-0000-4000-8000-000000000007'::uuid,
    'e1500008-0000-4000-8000-000000000008'::uuid,
    'e1000001-0000-4000-8000-000000000001'::uuid,
    now()
  ),
  (
    'e1100001-0000-4000-8000-000000000001'::uuid,
    'e1400004-0000-4000-8000-000000000004'::uuid,
    array['e1500009-0000-4000-8000-000000000009']::uuid[],
    'gb',
    'en',
    'e1500010-0000-4000-8000-000000000010'::uuid,
    'e1500011-0000-4000-8000-000000000011'::uuid,
    'e1500012-0000-4000-8000-000000000012'::uuid,
    'e1000001-0000-4000-8000-000000000001'::uuid,
    now()
  );

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, matched_level, matched_label, confidence, source)
values
  ('e1100001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london', 'Tower of London, London', 'found', 51.5081, -0.0759, 'address', 0, 'Tower of London', 0.95, 'provider'),
  ('e1100001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'nowhere lane, london', 'Nowhere Lane, London', 'not_found', null, null, null, null, null, null, 'provider'),
  ('e1100001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'st paul cathedral, london', 'St Paul Cathedral, London', 'found', 51.5138, -0.0984, 'street', 1, 'St Pauls', 0.88, 'provider'),
  ('e1100001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'preplaced manual, london', 'Preplaced Manual, London', 'found', 51.501, -0.141, null, null, 'Preplaced', null, 'manual'),
  ('e1100001-0000-4000-8000-000000000001'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'private manual, london', 'Private Manual, London', 'found', 51.505, -0.11, null, null, 'Private', null, 'manual');

select plan (77);

-- Authorization refusals on set. None of them writes anything.

-- 1.
select is (
  pg_temp.set_location_as ('e1000002-0000-4000-8000-000000000002'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'a workspace viewer cannot place a location'
);

-- 2.
select is (
  pg_temp.set_location_as ('e1000003-0000-4000-8000-000000000003'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'someone outside the workspace cannot place a location'
);

-- 3.
select is (
  pg_temp.set_location_as ('e1000004-0000-4000-8000-000000000004'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'an unshared workspace-wide global editor cannot place on another member''s unrestricted dataset'
);

-- 4.
select is (
  pg_temp.set_location_as ('e1000000-0000-4000-8000-000000000000'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'a workspace owner and admin cannot place on a private-to-owner dataset'
);

-- 5.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1499999-0000-4000-8000-000000000099'::uuid, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'a missing dataset raises the same editor error on place'
);

-- 6.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, null, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'a null dataset id raises the same editor error on place'
);

-- 7.
select is (
  pg_temp.set_location_as ('e1000006-0000-4000-8000-000000000006'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'a user with zero workspace memberships gets the uniform editor error placing on an existing dataset'
);

-- 8.
select is (
  pg_temp.set_location_as ('e1000006-0000-4000-8000-000000000006'::uuid, 'e1499999-0000-4000-8000-000000000099'::uuid, 'unauthorized street, london', 51.5237, -0.1585),
  '42501:dataset_editor_required',
  'a user with zero workspace memberships gets the uniform editor error placing on a missing dataset'
);

-- 9.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where address_key = 'unauthorized street, london'),
  0,
  'the unauthorized place calls wrote nothing'
);

-- Binding and input validation refusals on set.

-- 10.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400002-0000-4000-8000-000000000002'::uuid, 'baker street museum, london', 51.5237, -0.1585),
  'P0002:no_binding',
  'a location cannot be placed before the dataset has location settings'
);

-- 11.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, '', 'Baker Street', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'an empty address key is refused'
);

-- 12.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, '   ', 'Baker Street', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a whitespace-only address key is refused'
);

-- 13.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, E'\t\n', 'Synth Place', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a tab and newline only address key is refused'
);

-- 14.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, repeat('a', 2001), 'Synth Place', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a 2001-byte ASCII address key is refused'
);

-- 15.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, repeat('é', 1001), 'Synth Place', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a multibyte address key over 2000 bytes is refused'
);

-- 16.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, null, 'Baker Street', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a null address key is refused'
);

-- 17.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', '', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'an empty address text is refused'
);

-- 18.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', '   ', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a whitespace-only address text is refused'
);

-- 19.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', E'\t\n', 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a tab and newline only address text is refused'
);

-- 20.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', null, 51.5237, -0.1585, 'Label'),
  '22023:location_invalid',
  'a null address text is refused'
);

-- 21.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 120, -0.1585),
  '22023:location_invalid',
  'a latitude above 90 is refused'
);

-- 22.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', -90.1, -0.1585),
  '22023:location_invalid',
  'a latitude below -90 is refused'
);

-- 23.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 51.5237, 180.1),
  '22023:location_invalid',
  'a longitude above 180 is refused'
);

-- 24.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 51.5237, -181),
  '22023:location_invalid',
  'a longitude below -180 is refused'
);

-- 25.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', null, -0.1585),
  '22023:location_invalid',
  'a null latitude is refused'
);

-- 26.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 51.5237, null),
  '22023:location_invalid',
  'a null longitude is refused'
);

-- 27.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 'NaN'::double precision, -0.1585),
  '22023:location_invalid',
  'a NaN latitude is refused'
);

-- 28.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 51.5237, 'NaN'::double precision),
  '22023:location_invalid',
  'a NaN longitude is refused'
);

-- 29.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 'Infinity'::double precision, -0.1585),
  '22023:location_invalid',
  'an infinite latitude is refused'
);

-- 30.
select is (
  pg_temp.set_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'valid key, london', 51.5237, '-Infinity'::double precision),
  '22023:location_invalid',
  'a negative infinite longitude is refused'
);

-- 31.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses
    where dataset_id in ('e1400001-0000-4000-8000-000000000001'::uuid, 'e1400002-0000-4000-8000-000000000002'::uuid)
  ),
  4,
  'the validation refusals wrote no rows'
);

-- Authorization refusals on clear. None of them deletes anything.

-- 32.
select is (
  pg_temp.clear_location_as ('e1000002-0000-4000-8000-000000000002'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'a workspace viewer cannot clear a location'
);

-- 33.
select is (
  pg_temp.clear_location_as ('e1000003-0000-4000-8000-000000000003'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'someone outside the workspace cannot clear a location'
);

-- 34.
select is (
  pg_temp.clear_location_as ('e1000004-0000-4000-8000-000000000004'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'an unshared workspace-wide global editor cannot clear on another member''s unrestricted dataset'
);

-- 35.
select is (
  pg_temp.clear_location_as ('e1000000-0000-4000-8000-000000000000'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'private manual, london'),
  '42501:dataset_editor_required',
  'a workspace owner and admin cannot clear on a private-to-owner dataset'
);

-- 36.
select is (
  pg_temp.clear_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1499999-0000-4000-8000-000000000099'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'a missing dataset raises the same editor error on clear'
);

-- 37.
select is (
  pg_temp.clear_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, null, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'a null dataset id raises the same editor error on clear'
);

-- 38.
select is (
  pg_temp.clear_location_as ('e1000006-0000-4000-8000-000000000006'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'a user with zero workspace memberships gets the uniform editor error clearing on an existing dataset'
);

-- 39.
select is (
  pg_temp.clear_location_as ('e1000006-0000-4000-8000-000000000006'::uuid, 'e1499999-0000-4000-8000-000000000099'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'a user with zero workspace memberships gets the uniform editor error clearing on a missing dataset'
);

-- 40.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses
    where address_key in ('preplaced manual, london', 'private manual, london')
  ),
  2,
  'the unauthorized clear calls deleted nothing'
);

-- Placing by hand: dataset owner and explicitly shared editor.

-- 41.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'baker street museum, london', 'Baker Street Museum, London', 51.5237, -0.1585, '  Placed on the map  '),
  'no error',
  'the dataset owner places a new address by hand'
);

-- 42.
select is (
  (
    select
      a.source::text || '/' ||
      a.status::text || '/' ||
      coalesce(a.precision::text, 'none') || '/' ||
      coalesce(a.matched_level::text, 'none') || '/' ||
      coalesce(a.confidence::text, 'none') || '/' ||
      coalesce(a.matched_label, 'none')
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'baker street museum, london'
  ),
  'manual/found/none/none/none/Placed on the map',
  'a hand-placed location is found, manual, trims its label, and has no lookup metadata'
);

-- 43.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'south pole station', 'South Pole Station', -90, 180, '   '),
  'no error',
  'boundary coordinates and a blank label are accepted'
);

-- 44.
select is (
  (
    select a.latitude::text || '/' || a.longitude::text || '/' || coalesce(a.matched_label, 'null')
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'south pole station'
  ),
  '-90/180/null',
  'a blank matched label is stored as null'
);

-- 45.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'nowhere lane, london', 'Nowhere Lane, London', 51.5, -0.12, null),
  'no error',
  'an editor places an address the lookup did not find'
);

-- 46.
select is (
  (
    select a.source::text || '/' || a.status::text || '/' || a.latitude::text || '/' || coalesce(a.matched_label, 'null')
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'nowhere lane, london'
  ),
  'manual/found/51.5/null',
  'placing by hand replaces an unfound lookup result and stores null label as null'
);

-- 47.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'st paul cathedral, london', 'St Paul Cathedral, London', 51.514, -0.099, 'Hand-placed St Pauls'),
  'no error',
  'an editor overwrites a found lookup result by hand'
);

-- 48.
select is (
  (
    select
      a.source::text || '/' ||
      a.status::text || '/' ||
      a.latitude::text || '/' ||
      a.longitude::text || '/' ||
      coalesce(a.precision::text, 'none') || '/' ||
      coalesce(a.matched_level::text, 'none') || '/' ||
      coalesce(a.confidence::text, 'none') || '/' ||
      coalesce(a.matched_label, 'none')
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'st paul cathedral, london'
  ),
  'manual/found/51.514/-0.099/none/none/none/Hand-placed St Pauls',
  'overwriting a lookup result clears precision, matched_level, and confidence'
);

-- 49.
select is (
  pg_temp.set_location_returning_as ('e1000005-0000-4000-8000-000000000005'::uuid, 'e1400003-0000-4000-8000-000000000003'::uuid, 'greenwich observatory, london', 'Greenwich Observatory, London', 51.4769, -0.0005, 'Royal Observatory'),
  'manual/found/51.4769/-0.0005/none/none/none/Royal Observatory',
  'an explicitly shared editor places a location on a restricted dataset and receives the saved row'
);

-- 50.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses a
    where
      a.dataset_id = 'e1400003-0000-4000-8000-000000000003'::uuid and
      a.address_key = 'greenwich observatory, london' and
      a.source = 'manual'::public.datasets__geocoded_addresses__source
  ),
  1,
  'the shared editor''s hand-placed row is persisted on the restricted dataset'
);

-- 51.
select is (
  pg_temp.set_location_as ('e1000005-0000-4000-8000-000000000005'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'shared pin, london', 51.5074, -0.1278),
  'no error',
  'an explicitly shared editor places a location on an unrestricted dataset'
);

-- 52.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, repeat('a', 2000), 'Synth Max Key', 10.5, 20.5, 'Max key label'),
  'no error',
  'a 2000-byte address key is accepted when placing a location'
);

-- 53.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'synth-label-blank', 'Synth Label Blank', 11.5, 21.5, E' \t\n\r '),
  'no error',
  'a control-whitespace matched label is accepted'
);

-- 54.
select is (
  (
    select coalesce(a.matched_label, 'null')
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'synth-label-blank'
  ),
  'null',
  'a control-whitespace matched label is normalized to null'
);

-- 55.
select is (
  pg_temp.set_location_raw_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'synth-label-trim', 'Synth Label Trim', 12.5, 22.5, E'\t\n Placed on map \r\n'),
  'no error',
  'a matched label with surrounding control whitespace is accepted'
);

-- 56.
select is (
  (
    select a.matched_label
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'synth-label-trim'
  ),
  'Placed on map',
  'leading and trailing control whitespace is trimmed from matched_label'
);

-- Clearing by hand: dataset owner and explicitly shared editor.

-- 57.
select is (
  pg_temp.clear_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'nowhere lane, london'),
  'no error',
  'the dataset owner clears a hand-placed location'
);

-- 58.
select is (
  (select count(*)::integer from public.datasets__geocoded_addresses where address_key = 'nowhere lane, london'),
  0,
  'a cleared address is removed so the next run looks it up'
);

-- 59.
select is (
  pg_temp.clear_location_as ('e1000005-0000-4000-8000-000000000005'::uuid, 'e1400003-0000-4000-8000-000000000003'::uuid, 'greenwich observatory, london'),
  'no error',
  'an explicitly shared editor clears a hand-placed location on a restricted dataset'
);

-- 60.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses
    where dataset_id = 'e1400003-0000-4000-8000-000000000003'::uuid and address_key = 'greenwich observatory, london'
  ),
  0,
  'the shared editor''s cleared hand-placed location is removed'
);

-- 61.
select is (
  pg_temp.clear_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'tower of london, london'),
  'no error',
  'clearing an address that was not placed by hand is not an error'
);

-- 62.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses
    where address_key = 'tower of london, london' and source = 'provider'::public.datasets__geocoded_addresses__source
  ),
  1,
  'clearing never removes a lookup result'
);

-- 63.
select is (
  pg_temp.clear_location_as ('e1000001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'absent address, london'),
  'no error',
  'clearing an absent address key is a no-op'
);

-- Membership removal.

-- 64.
select is (
  pg_temp.set_location_as ('e1000007-0000-4000-8000-000000000007'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'synth-removed-member-pin', 13.5, 23.5),
  'no error',
  'an explicitly shared editor places a location before membership removal'
);

-- 65.
select is (
  pg_temp.clear_location_as ('e1000007-0000-4000-8000-000000000007'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'synth-removed-member-pin'),
  'no error',
  'an explicitly shared editor clears a location before membership removal'
);

delete from public.workspace_memberships
where user_id = 'e1000007-0000-4000-8000-000000000007'::uuid;

-- 66.
select is (
  pg_temp.set_location_as ('e1000007-0000-4000-8000-000000000007'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'synth-removed-member-after', 13.5, 23.5),
  '42501:dataset_editor_required',
  'a formerly authorized editor gets the uniform editor error placing on an existing dataset after membership removal'
);

-- 67.
select is (
  pg_temp.set_location_as ('e1000007-0000-4000-8000-000000000007'::uuid, 'e1499999-0000-4000-8000-000000000099'::uuid, 'synth-removed-member-after', 13.5, 23.5),
  '42501:dataset_editor_required',
  'a formerly authorized editor gets the uniform editor error placing on a missing dataset after membership removal'
);

-- 68.
select is (
  pg_temp.clear_location_as ('e1000007-0000-4000-8000-000000000007'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'a formerly authorized editor gets the uniform editor error clearing on an existing dataset after membership removal'
);

-- 69.
select is (
  pg_temp.clear_location_as ('e1000007-0000-4000-8000-000000000007'::uuid, 'e1499999-0000-4000-8000-000000000099'::uuid, 'preplaced manual, london'),
  '42501:dataset_editor_required',
  'a formerly authorized editor gets the uniform editor error clearing on a missing dataset after membership removal'
);

-- Privileges.

-- 70.
select ok (
  not has_function_privilege ('public', 'public.rpc_datasets__set_manual_location(uuid, text, text, double precision, double precision, text)', 'execute'),
  'public cannot execute rpc_datasets__set_manual_location'
);

-- 71.
select ok (
  not has_function_privilege ('anon', 'public.rpc_datasets__set_manual_location(uuid, text, text, double precision, double precision, text)', 'execute'),
  'signed-out visitors cannot place a location'
);

-- 72.
select ok (
  has_function_privilege ('authenticated', 'public.rpc_datasets__set_manual_location(uuid, text, text, double precision, double precision, text)', 'execute'),
  'signed-in users can call the place RPC, which checks edit rights itself'
);

-- 73.
select ok (
  not has_function_privilege ('service_role', 'public.rpc_datasets__set_manual_location(uuid, text, text, double precision, double precision, text)', 'execute'),
  'service_role has no execute grant on rpc_datasets__set_manual_location'
);

-- 74.
select ok (
  not has_function_privilege ('public', 'public.rpc_datasets__clear_manual_location(uuid, text)', 'execute'),
  'public cannot execute rpc_datasets__clear_manual_location'
);

-- 75.
select ok (
  not has_function_privilege ('anon', 'public.rpc_datasets__clear_manual_location(uuid, text)', 'execute'),
  'signed-out visitors cannot clear a location'
);

-- 76.
select ok (
  has_function_privilege ('authenticated', 'public.rpc_datasets__clear_manual_location(uuid, text)', 'execute'),
  'signed-in users can call the clear RPC, which checks edit rights itself'
);

-- 77.
select ok (
  not has_function_privilege ('service_role', 'public.rpc_datasets__clear_manual_location(uuid, text)', 'execute'),
  'service_role has no execute grant on rpc_datasets__clear_manual_location'
);

select * from finish ();

rollback;
