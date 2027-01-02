\set ON_ERROR_STOP on

/**
 * `rpc_background_jobs__start_geocode_dataset` validates visibility, editor
 * rights, lookup chains, locked location settings, running jobs, unresolved
 * dispatches, and monthly allowance before atomically inserting a queued
 * `background_jobs` row and its private `background_jobs__payloads` row.
 * Refusals raise stable SQLSTATE and hint pairs with no mutations and never
 * disclose hidden datasets or untrusted input. `geocoding_submissions` is a
 * service-role-only ledger whose constraints enforce intent and receipt
 * invariants and whose payload-deletion trigger releases only undispatched
 * reservations.
 */
begin;

set search_path to extensions, public;

/**
 * Runs a statement as the given signed-in user. Returns `SQLSTATE:hint` when
 * an error carries a hint, `SQLSTATE` when it has none, or 'no error'.
 */
create function pg_temp.error_as (p_user_id uuid, p_sql text) returns text language plpgsql as $$
declare
  v_hint text;
  v_state text;
begin
  perform set_config(
    'request.jwt.claims',
    case
      when p_user_id is null then '{}'::text
      else json_build_object('sub', p_user_id, 'role', 'authenticated')::text
    end,
    true
  );
  execute 'set local role authenticated';
  begin
    execute p_sql;
  exception
    when others then
      get stacked diagnostics
        v_hint = pg_exception_hint,
        v_state = returned_sqlstate;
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

/**
 * Runs a statement as `anon` and returns `SQLSTATE` or 'no error'.
 */
create function pg_temp.error_as_anon (p_sql text) returns text language plpgsql as $$
declare
  v_state text;
begin
  perform set_config('request.jwt.claims', '{}'::text, true);
  execute 'set local role anon';
  begin
    execute p_sql;
  exception
    when others then
      get stacked diagnostics v_state = returned_sqlstate;
      execute 'reset role';
      return v_state;
  end;
  execute 'reset role';
  return 'no error';
end;
$$;

/**
 * Invokes `rpc_background_jobs__start_geocode_dataset` as `p_user_id` and
 * returns a jsonb object describing either `{ok: true, jobId}` or
 * `{ok: false, state, hint, detail, message}`.
 */
create function pg_temp.start_result_as (
  p_user_id uuid,
  p_dataset_id uuid,
  p_chains jsonb,
  p_expected_binding jsonb
) returns jsonb language plpgsql as $$
declare
  v_job_id uuid;
  v_state text;
  v_hint text;
  v_detail text;
  v_message text;
begin
  perform set_config(
    'request.jwt.claims',
    case
      when p_user_id is null then '{}'::text
      else json_build_object('sub', p_user_id, 'role', 'authenticated')::text
    end,
    true
  );
  execute 'set local role authenticated';
  begin
    v_job_id := public.rpc_background_jobs__start_geocode_dataset (
      p_dataset_id,
      p_chains,
      p_expected_binding
    );
  exception
    when others then
      get stacked diagnostics
        v_state = returned_sqlstate,
        v_hint = pg_exception_hint,
        v_detail = pg_exception_detail,
        v_message = message_text;
      execute 'reset role';
      return jsonb_build_object(
        'ok', false,
        'state', v_state,
        'hint', coalesce(nullif(v_hint, ''), ''),
        'detail', coalesce(nullif(v_detail, ''), ''),
        'message', coalesce(v_message, '')
      );
  end;
  execute 'reset role';
  return jsonb_build_object('ok', true, 'jobId', v_job_id::text);
end;
$$;

/**
 * Convenience wrapper returning `SQLSTATE:hint` on error or 'no error'.
 */
create function pg_temp.start_error_as (
  p_user_id uuid,
  p_dataset_id uuid,
  p_chains jsonb,
  p_expected_binding jsonb
) returns text language plpgsql as $$
declare
  v_res jsonb := pg_temp.start_result_as (
    p_user_id,
    p_dataset_id,
    p_chains,
    p_expected_binding
  );
begin
  if (v_res ->> 'ok')::boolean then
    return 'no error';
  end if;
  if nullif(v_res ->> 'hint', '') is not null then
    return (v_res ->> 'state') || ':' || (v_res ->> 'hint');
  end if;
  return v_res ->> 'state';
end;
$$;

/**
 * Builds the canonical expected-binding JSON object for a dataset's current
 * row in `public.datasets__geocoding_bindings`.
 */
create function pg_temp.expected_binding_for (p_dataset_id uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'id', b.id,
    'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'datasetId', b.dataset_id,
    'workspaceId', b.workspace_id,
    'addressColumnIds', to_jsonb(b.address_column_ids),
    'countryCode', b.country_code,
    'language', b.language
  )
  from public.datasets__geocoding_bindings b
  where b.dataset_id = p_dataset_id;
$$;

/** Builds one minimal valid chain array for tests. */
create function pg_temp.sample_chains (p_key text default '10 main st, lima', p_text text default '10 Main St, Lima') returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object(
      'addressKey', p_key,
      'addressText', p_text,
      'levels', jsonb_build_array(
        jsonb_build_object('level', 0, 'text', p_text || ', Peru'),
        jsonb_build_object('level', 1, 'text', 'Lima, Peru')
      )
    )
  );
$$;

-- Seed users.
insert into auth.users (id, email, aud, role)
values
  ('d1000000-0000-4000-8000-000000000000'::uuid, 'start_ws_owner@test.dev', 'authenticated', 'authenticated'),
  ('d1000001-0000-4000-8000-000000000001'::uuid, 'start_owner@test.dev', 'authenticated', 'authenticated'),
  ('d1000002-0000-4000-8000-000000000002'::uuid, 'start_viewer@test.dev', 'authenticated', 'authenticated'),
  ('d1000003-0000-4000-8000-000000000003'::uuid, 'start_outsider@test.dev', 'authenticated', 'authenticated'),
  ('d1000004-0000-4000-8000-000000000004'::uuid, 'start_unshared_editor@test.dev', 'authenticated', 'authenticated'),
  ('d1000005-0000-4000-8000-000000000005'::uuid, 'start_shared_editor@test.dev', 'authenticated', 'authenticated'),
  ('d1000006-0000-4000-8000-000000000006'::uuid, 'start_zero_member@test.dev', 'authenticated', 'authenticated'),
  ('d1000007-0000-4000-8000-000000000007'::uuid, 'start_removed_member@test.dev', 'authenticated', 'authenticated'),
  ('d1000008-0000-4000-8000-000000000008'::uuid, 'start_group_editor@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- Seed workspaces: main workspace (free = 500/mo), allowance workspace, and
-- an outsider workspace.
insert into public.workspaces (id, owner_id, name, slug)
values
  ('d1100001-0000-4000-8000-000000000001'::uuid, 'd1000000-0000-4000-8000-000000000000'::uuid, 'start ws', 'start-ws'),
  ('d1100002-0000-4000-8000-000000000002'::uuid, 'd1000003-0000-4000-8000-000000000003'::uuid, 'start other ws', 'start-other-ws'),
  ('d1100003-0000-4000-8000-000000000003'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'start quota ws', 'start-quota-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('d1200000-0000-4000-8000-000000000000'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000000-0000-4000-8000-000000000000'::uuid),
  ('d1200001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid),
  ('d1200002-0000-4000-8000-000000000002'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000002-0000-4000-8000-000000000002'::uuid),
  ('d1200003-0000-4000-8000-000000000003'::uuid, 'd1100002-0000-4000-8000-000000000002'::uuid, 'd1000003-0000-4000-8000-000000000003'::uuid),
  ('d1200004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000004-0000-4000-8000-000000000004'::uuid),
  ('d1200005-0000-4000-8000-000000000005'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000005-0000-4000-8000-000000000005'::uuid),
  ('d1200007-0000-4000-8000-000000000007'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000007-0000-4000-8000-000000000007'::uuid),
  ('d1200008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000008-0000-4000-8000-000000000008'::uuid),
  ('d1200009-0000-4000-8000-000000000009'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('d1300000-0000-4000-8000-000000000000'::uuid, 'd1000000-0000-4000-8000-000000000000'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1200000-0000-4000-8000-000000000000'::uuid, 'WS Owner', 'WS Owner'),
  ('d1300001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1200001-0000-4000-8000-000000000001'::uuid, 'DS Owner', 'DS Owner'),
  ('d1300002-0000-4000-8000-000000000002'::uuid, 'd1000002-0000-4000-8000-000000000002'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1200002-0000-4000-8000-000000000002'::uuid, 'Viewer', 'Viewer'),
  ('d1300003-0000-4000-8000-000000000003'::uuid, 'd1000003-0000-4000-8000-000000000003'::uuid, 'd1100002-0000-4000-8000-000000000002'::uuid, 'd1200003-0000-4000-8000-000000000003'::uuid, 'Outsider', 'Outsider'),
  ('d1300004-0000-4000-8000-000000000004'::uuid, 'd1000004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1200004-0000-4000-8000-000000000004'::uuid, 'Unshared Editor', 'Unshared Editor'),
  ('d1300005-0000-4000-8000-000000000005'::uuid, 'd1000005-0000-4000-8000-000000000005'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1200005-0000-4000-8000-000000000005'::uuid, 'Shared Editor', 'Shared Editor'),
  ('d1300007-0000-4000-8000-000000000007'::uuid, 'd1000007-0000-4000-8000-000000000007'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1200007-0000-4000-8000-000000000007'::uuid, 'Removed Member', 'Removed Member'),
  ('d1300008-0000-4000-8000-000000000008'::uuid, 'd1000008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1200008-0000-4000-8000-000000000008'::uuid, 'Group Editor', 'Group Editor'),
  ('d1300009-0000-4000-8000-000000000009'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'd1200009-0000-4000-8000-000000000009'::uuid, 'Quota Owner', 'Quota Owner')
on conflict (id) do nothing;

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'd1100001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = case wm.user_id
    when 'd1000000-0000-4000-8000-000000000000'::uuid then 'Global Admin'
    when 'd1000002-0000-4000-8000-000000000002'::uuid then 'Global Viewer'
    when 'd1000008-0000-4000-8000-000000000008'::uuid then 'Global Viewer'
    else 'Global Editor'
  end;

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'd1100003-0000-4000-8000-000000000003'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = 'Global Admin';

insert into public.user_groups (id, workspace_id, name, color)
values (
  'd1280001-0000-4000-8000-000000000001'::uuid,
  'd1100001-0000-4000-8000-000000000001'::uuid,
  'Field Editors',
  '#3366ff'
)
on conflict (id) do nothing;

insert into public.user_group_memberships (id, user_group_id, user_id)
values (
  'd1290001-0000-4000-8000-000000000001'::uuid,
  'd1280001-0000-4000-8000-000000000001'::uuid,
  'd1000008-0000-4000-8000-000000000008'::uuid
)
on conflict (id) do nothing;

-- Seed datasets.
-- ds1: unrestricted bound dataset (shared with d1000005 and removed d1000007)
-- ds2: restricted bound dataset (shared with d1000005 and group d1280001)
-- ds3: private-to-owner bound dataset (no shares)
-- ds4: unrestricted dataset with NO binding
-- ds5: unrestricted bound dataset for 10,000-key boundary and payload rollback
-- ds6: quota workspace primary dataset
-- ds7: quota workspace sibling dataset (for cross-dataset holds)
-- ds8: broken-input test dataset
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('d1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300001-0000-4000-8000-000000000001'::uuid, 'Main landmarks', 'csv_file'::public.datasets__source_type, false),
  ('d1400002-0000-4000-8000-000000000002'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300001-0000-4000-8000-000000000001'::uuid, 'Restricted shared', 'csv_file'::public.datasets__source_type, true),
  ('d1400003-0000-4000-8000-000000000003'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300001-0000-4000-8000-000000000001'::uuid, 'Private landmarks', 'csv_file'::public.datasets__source_type, true),
  ('d1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300001-0000-4000-8000-000000000001'::uuid, 'Unbound landmarks', 'csv_file'::public.datasets__source_type, false),
  ('d1400005-0000-4000-8000-000000000005'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300001-0000-4000-8000-000000000001'::uuid, 'Boundary landmarks', 'csv_file'::public.datasets__source_type, false),
  ('d1400006-0000-4000-8000-000000000006'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300009-0000-4000-8000-000000000009'::uuid, 'Quota primary', 'csv_file'::public.datasets__source_type, false),
  ('d1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300009-0000-4000-8000-000000000009'::uuid, 'Quota sibling', 'csv_file'::public.datasets__source_type, false),
  ('d1400008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'd1300001-0000-4000-8000-000000000001'::uuid, 'Broken inputs', 'csv_file'::public.datasets__source_type, false)
on conflict (id) do nothing;

insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
values
  (
    'd1450001-0000-4000-8000-000000000001'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    'user'::public.share_principal_type,
    'd1000005-0000-4000-8000-000000000005'::uuid,
    'editor'::public.role_level
  ),
  (
    'd1450002-0000-4000-8000-000000000002'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'd1400002-0000-4000-8000-000000000002'::uuid,
    'user'::public.share_principal_type,
    'd1000005-0000-4000-8000-000000000005'::uuid,
    'editor'::public.role_level
  ),
  (
    'd1450003-0000-4000-8000-000000000003'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'd1400002-0000-4000-8000-000000000002'::uuid,
    'user_group'::public.share_principal_type,
    'd1280001-0000-4000-8000-000000000001'::uuid,
    'editor'::public.role_level
  ),
  (
    'd1450004-0000-4000-8000-000000000004'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'dataset'::public.resource_type,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    'user'::public.share_principal_type,
    'd1000007-0000-4000-8000-000000000007'::uuid,
    'editor'::public.role_level
  )
on conflict (id) do nothing;

-- Remove membership of d1000007 while leaving the stale share row behind.
delete from public.workspace_memberships
where user_id = 'd1000007-0000-4000-8000-000000000007'::uuid;

-- Seed columns for every dataset.
insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('d1500001-0000-4000-8000-000000000001'::uuid, 'd1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('d1500002-0000-4000-8000-000000000002'::uuid, 'd1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('d1500003-0000-4000-8000-000000000003'::uuid, 'd1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('d1500004-0000-4000-8000-000000000004'::uuid, 'd1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('d1500005-0000-4000-8000-000000000005'::uuid, 'd1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4),

  ('d1520001-0000-4000-8000-000000000001'::uuid, 'd1400002-0000-4000-8000-000000000002'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('d1520002-0000-4000-8000-000000000002'::uuid, 'd1400002-0000-4000-8000-000000000002'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('d1520003-0000-4000-8000-000000000003'::uuid, 'd1400002-0000-4000-8000-000000000002'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('d1520004-0000-4000-8000-000000000004'::uuid, 'd1400002-0000-4000-8000-000000000002'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('d1530001-0000-4000-8000-000000000001'::uuid, 'd1400003-0000-4000-8000-000000000003'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('d1530002-0000-4000-8000-000000000002'::uuid, 'd1400003-0000-4000-8000-000000000003'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('d1530003-0000-4000-8000-000000000003'::uuid, 'd1400003-0000-4000-8000-000000000003'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('d1530004-0000-4000-8000-000000000004'::uuid, 'd1400003-0000-4000-8000-000000000003'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('d1540001-0000-4000-8000-000000000001'::uuid, 'd1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),

  ('d1550001-0000-4000-8000-000000000001'::uuid, 'd1400005-0000-4000-8000-000000000005'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('d1550002-0000-4000-8000-000000000002'::uuid, 'd1400005-0000-4000-8000-000000000005'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('d1550003-0000-4000-8000-000000000003'::uuid, 'd1400005-0000-4000-8000-000000000005'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('d1550004-0000-4000-8000-000000000004'::uuid, 'd1400005-0000-4000-8000-000000000005'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('d1560001-0000-4000-8000-000000000001'::uuid, 'd1400006-0000-4000-8000-000000000006'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('d1560002-0000-4000-8000-000000000002'::uuid, 'd1400006-0000-4000-8000-000000000006'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('d1560003-0000-4000-8000-000000000003'::uuid, 'd1400006-0000-4000-8000-000000000006'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('d1560004-0000-4000-8000-000000000004'::uuid, 'd1400006-0000-4000-8000-000000000006'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('d1570001-0000-4000-8000-000000000001'::uuid, 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('d1570002-0000-4000-8000-000000000002'::uuid, 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('d1570003-0000-4000-8000-000000000003'::uuid, 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('d1570004-0000-4000-8000-000000000004'::uuid, 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('d1580001-0000-4000-8000-000000000001'::uuid, 'd1400008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('d1580002-0000-4000-8000-000000000002'::uuid, 'd1400008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
  ('d1580003-0000-4000-8000-000000000003'::uuid, 'd1400008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('d1580004-0000-4000-8000-000000000004'::uuid, 'd1400008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 3),
  ('d1580005-0000-4000-8000-000000000005'::uuid, 'd1400008-0000-4000-8000-000000000008'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 4)
on conflict (id) do nothing;

-- Seed bindings with non-zero microsecond timestamps so truncation is caught.
insert into public.datasets__geocoding_bindings (id, workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at, updated_at)
values
  (
    'd1600001-0000-4000-8000-000000000001'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    array['d1500001-0000-4000-8000-000000000001', 'd1500002-0000-4000-8000-000000000002']::uuid[],
    'pe',
    'es',
    'd1500003-0000-4000-8000-000000000003'::uuid,
    'd1500004-0000-4000-8000-000000000004'::uuid,
    'd1500005-0000-4000-8000-000000000005'::uuid,
    'd1000001-0000-4000-8000-000000000001'::uuid,
    '2026-12-20T10:15:30.123456Z'::timestamptz,
    '2026-12-20T10:15:30.123456Z'::timestamptz
  ),
  (
    'd1600002-0000-4000-8000-000000000002'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'd1400002-0000-4000-8000-000000000002'::uuid,
    array['d1520001-0000-4000-8000-000000000001']::uuid[],
    'pe',
    'es',
    'd1520002-0000-4000-8000-000000000002'::uuid,
    'd1520003-0000-4000-8000-000000000003'::uuid,
    'd1520004-0000-4000-8000-000000000004'::uuid,
    'd1000001-0000-4000-8000-000000000001'::uuid,
    '2026-12-20T10:15:31.654321Z'::timestamptz,
    '2026-12-20T10:15:31.654321Z'::timestamptz
  ),
  (
    'd1600003-0000-4000-8000-000000000003'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    array['d1530001-0000-4000-8000-000000000001']::uuid[],
    'pe',
    'es',
    'd1530002-0000-4000-8000-000000000002'::uuid,
    'd1530003-0000-4000-8000-000000000003'::uuid,
    'd1530004-0000-4000-8000-000000000004'::uuid,
    'd1000001-0000-4000-8000-000000000001'::uuid,
    '2026-12-20T10:15:32.111222Z'::timestamptz,
    '2026-12-20T10:15:32.111222Z'::timestamptz
  ),
  (
    'd1600005-0000-4000-8000-000000000005'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'd1400005-0000-4000-8000-000000000005'::uuid,
    array['d1550001-0000-4000-8000-000000000001']::uuid[],
    'pe',
    'es',
    'd1550002-0000-4000-8000-000000000002'::uuid,
    'd1550003-0000-4000-8000-000000000003'::uuid,
    'd1550004-0000-4000-8000-000000000004'::uuid,
    'd1000001-0000-4000-8000-000000000001'::uuid,
    '2026-12-20T10:15:35.555666Z'::timestamptz,
    '2026-12-20T10:15:35.555666Z'::timestamptz
  ),
  (
    'd1600006-0000-4000-8000-000000000006'::uuid,
    'd1100003-0000-4000-8000-000000000003'::uuid,
    'd1400006-0000-4000-8000-000000000006'::uuid,
    array['d1560001-0000-4000-8000-000000000001']::uuid[],
    'pe',
    'es',
    'd1560002-0000-4000-8000-000000000002'::uuid,
    'd1560003-0000-4000-8000-000000000003'::uuid,
    'd1560004-0000-4000-8000-000000000004'::uuid,
    'd1000001-0000-4000-8000-000000000001'::uuid,
    '2026-12-20T10:15:36.222333Z'::timestamptz,
    '2026-12-20T10:15:36.222333Z'::timestamptz
  ),
  (
    'd1600007-0000-4000-8000-000000000007'::uuid,
    'd1100003-0000-4000-8000-000000000003'::uuid,
    'd1400007-0000-4000-8000-000000000007'::uuid,
    array['d1570001-0000-4000-8000-000000000001']::uuid[],
    'pe',
    'es',
    'd1570002-0000-4000-8000-000000000002'::uuid,
    'd1570003-0000-4000-8000-000000000003'::uuid,
    'd1570004-0000-4000-8000-000000000004'::uuid,
    'd1000001-0000-4000-8000-000000000001'::uuid,
    '2026-12-20T10:15:37.333444Z'::timestamptz,
    '2026-12-20T10:15:37.333444Z'::timestamptz
  ),
  (
    'd1600008-0000-4000-8000-000000000008'::uuid,
    'd1100001-0000-4000-8000-000000000001'::uuid,
    'd1400008-0000-4000-8000-000000000008'::uuid,
    array['d1580001-0000-4000-8000-000000000001', 'd1580002-0000-4000-8000-000000000002']::uuid[],
    'pe',
    'es',
    'd1580003-0000-4000-8000-000000000003'::uuid,
    'd1580004-0000-4000-8000-000000000004'::uuid,
    'd1580005-0000-4000-8000-000000000005'::uuid,
    'd1000001-0000-4000-8000-000000000001'::uuid,
    '2026-12-20T10:15:38.444555Z'::timestamptz,
    '2026-12-20T10:15:38.444555Z'::timestamptz
  );

-- Run assertions in a non-UTC session timezone to verify UTC instant handling.
set local timezone to 'America/New_York';

select plan (123);

-- ============================================================================
-- 1. Signature, grants, and RLS checks (1 - 13)
-- ============================================================================

-- 1.
select is (
  (
    select array_agg(pg_get_function_identity_arguments(p.oid) order by p.oid)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rpc_background_jobs__start_geocode_dataset'
  ),
  array['p_dataset_id uuid, p_chains jsonb, p_expected_binding jsonb'],
  'only the exact 3-argument start RPC overload exists'
);

-- 2.
select is (
  (
    select p.pronargdefaults
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rpc_background_jobs__start_geocode_dataset'
  ),
  0::smallint,
  'the start RPC has no parameter defaults'
);

-- 3.
select ok (
  has_function_privilege ('authenticated', 'public.rpc_background_jobs__start_geocode_dataset(uuid, jsonb, jsonb)', 'execute'),
  'authenticated can execute the start RPC'
);

-- 4.
select is (
  (
    select count(*)::integer
    from unnest(array['public', 'anon', 'service_role']) as r (role_name)
    where has_function_privilege (r.role_name, 'public.rpc_background_jobs__start_geocode_dataset(uuid, jsonb, jsonb)', 'execute')
  ),
  0,
  'public, anon, and service_role cannot execute the start RPC'
);

-- 5.
select is (
  (
    select count(*)::integer
    from unnest(
      array[
        'public.background_jobs__lock_geocode_binding(uuid, uuid, jsonb)',
        'public.geocoding_submissions__validate_row()',
        'public.background_jobs__payloads__release_reserved_submissions()'
      ]
    ) as f (sig)
    cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) as r (role_name)
    where has_function_privilege (r.role_name, f.sig, 'execute')
  ),
  0,
  'private binding helper and trigger functions have zero API grants'
);

-- 6.
select ok (
  (
    select c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'geocoding_submissions'
  ),
  'geocoding_submissions has RLS enabled'
);

-- 7.
select is (
  (
    select count(*)::integer
    from pg_policies
    where schemaname = 'public' and tablename = 'geocoding_submissions'
  ),
  0,
  'geocoding_submissions has zero RLS policies'
);

-- 8.
select is (
  pg_temp.error_as ('d1000001-0000-4000-8000-000000000001'::uuid, 'select count(*) from public.geocoding_submissions'),
  '42501',
  'authenticated users cannot read geocoding_submissions'
);

-- 9.
select is (
  pg_temp.error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), 'd1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 0, 0, array[0], 1, 1, 'reserved')$$
  ),
  '42501',
  'authenticated users cannot write geocoding_submissions'
);

-- 10.
select is (
  pg_temp.error_as_anon ('select count(*) from public.geocoding_submissions'),
  '42501',
  'anon cannot read geocoding_submissions'
);

-- 11.
select is (
  pg_temp.error_as ('d1000001-0000-4000-8000-000000000001'::uuid, 'select count(*) from public.background_jobs__payloads'),
  '42501',
  'authenticated users cannot read background_jobs__payloads'
);

-- 12.
select is (
  pg_temp.error_as_anon ('select count(*) from public.background_jobs__payloads'),
  '42501',
  'anon cannot read background_jobs__payloads'
);

-- 13.
select is (
  (
    select array_agg(privilege_type::text order by privilege_type)
    from information_schema.table_privileges
    where
      table_schema = 'public' and
      table_name = 'geocoding_submissions' and
      grantee = 'service_role'
  ),
  array['DELETE', 'INSERT', 'SELECT', 'UPDATE'],
  'service_role has exact DML grants on geocoding_submissions'
);

-- ============================================================================
-- 2. Access control & non-disclosure before validation (14 - 26)
-- ============================================================================

-- 14.
select is (
  pg_temp.start_error_as (
    'd1000004-0000-4000-8000-000000000004'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '42501:dataset_editor_required',
  'unshared workspace-wide editor cannot start on hidden unrestricted dataset'
);

-- 15.
select is (
  pg_temp.start_error_as (
    'd1000004-0000-4000-8000-000000000004'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[]'::jsonb,
    '{}'::jsonb
  ),
  '42501:dataset_editor_required',
  'hidden dataset refuses even bad chains before validation'
);

-- 16.
select is (
  pg_temp.start_error_as (
    'd1000002-0000-4000-8000-000000000002'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[]'::jsonb,
    null
  ),
  '42501:dataset_editor_required',
  'workspace viewer is refused before chain validation'
);

-- 17.
select is (
  pg_temp.start_error_as (
    'd1000003-0000-4000-8000-000000000003'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[]'::jsonb,
    null
  ),
  '42501:dataset_editor_required',
  'outsider is refused before chain validation'
);

-- 18.
select is (
  pg_temp.start_error_as (
    'd1000006-0000-4000-8000-000000000006'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[]'::jsonb,
    null
  ),
  '42501:dataset_editor_required',
  'zero-membership user is refused uniformly'
);

-- 19.
select is (
  pg_temp.start_error_as (
    'd1000007-0000-4000-8000-000000000007'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '42501:dataset_editor_required',
  'removed workspace member with stale share is refused uniformly'
);

-- 20.
select is (
  pg_temp.start_error_as (
    'd1000000-0000-4000-8000-000000000000'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    '[]'::jsonb,
    null
  ),
  '42501:dataset_editor_required',
  'workspace owner and settings admin cannot start on private-to-owner dataset'
);

-- 21.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1499999-0000-4000-8000-000000000099'::uuid,
    '[]'::jsonb,
    null
  ),
  '42501:dataset_editor_required',
  'nonexistent dataset raises uniform dataset_editor_required before chain validation'
);

-- 22.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    null,
    '[]'::jsonb,
    null
  ),
  '42501:dataset_editor_required',
  'null dataset id raises uniform dataset_editor_required'
);

-- 23.
select is (
  pg_temp.start_error_as (
    null,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '42501:dataset_editor_required',
  'missing auth sub raises uniform dataset_editor_required'
);

-- 24.
select is (
  pg_temp.start_result_as (
    'd1000004-0000-4000-8000-000000000004'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[]'::jsonb,
    null
  ) ->> 'detail',
  '',
  'authorization refusal carries no error detail'
);

-- 25.
select is (
  (select count(*)::integer from public.background_jobs where workspace_id in ('d1100001-0000-4000-8000-000000000001'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid)),
  0,
  'authorization refusals insert zero jobs'
);

-- 26.
select is (
  (
    select count(*)::integer
    from public.background_jobs__payloads p
    join public.background_jobs j on j.id = p.job_id
    where j.workspace_id in ('d1100001-0000-4000-8000-000000000001'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid)
  ),
  0,
  'authorization refusals insert zero payloads'
);

-- ============================================================================
-- 3. Chain validation & boundary cases (27 - 53)
-- ============================================================================

-- 27.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400004-0000-4000-8000-000000000004'::uuid,
    null,
    '{}'::jsonb
  ),
  '22023:chains_invalid',
  'null chains rejected before no_binding check'
);

-- 28.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '{}'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'non-array chains rejected'
);

-- 29.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'empty chains array rejected'
);

-- 30.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    (
      select jsonb_agg(
        jsonb_build_object(
          'addressKey', 'k-' || s.n::text,
          'addressText', 'Addr ' || s.n::text,
          'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Shared Lima, Peru'))
        )
      )
      from generate_series(1, 10001) as s (n)
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:too_many_addresses',
  '10,001 unique keys with shared text rejected with too_many_addresses'
);

-- 31.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[null]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'null element inside chains array rejected cleanly'
);

-- 32.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[123]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'scalar element inside chains array rejected cleanly'
);

-- 33.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":0,"text":"X"}],"extra":true}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'extra property on chain item rejected'
);

-- 34.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', E'\t\n\r',
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'tabs and newlines only addressKey rejected'
);

-- 35.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'real-key',
        'addressText', E' \t\n ',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'tabs and newlines only addressText rejected'
);

-- 36.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'real-key',
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', E'\t\n'))
      )
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'tabs and newlines only level text rejected'
);

-- 37.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', repeat('é', 1000) || 'a',
        'addressText', 'Too long key',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Lima, Peru'))
      )
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  '2,001-byte UTF-8 addressKey rejected'
);

-- 38.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":"0","text":"Lima"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'string "0" masquerading as numeric level rejected'
);

-- 39.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":1.5,"text":"Lima"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'fractional level 1.5 rejected'
);

-- 40.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":3,"text":"Lima"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'level outside 0..2 rejected'
);

-- 41.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":1,"text":"A"},{"level":1,"text":"B"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'repeated level numbers in a chain rejected'
);

-- 42.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":2,"text":"A"},{"level":1,"text":"B"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'descending levels in a chain rejected'
);

-- 43.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":0,"text":"Same"},{"level":1,"text":"Same"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'duplicate level text within a chain rejected'
);

-- 44.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"dup","addressText":"T1","levels":[{"level":0,"text":"A"}]},{"addressKey":"dup","addressText":"T2","levels":[{"level":0,"text":"B"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'duplicate addressKey across chains rejected'
);

-- 45.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'empty levels array rejected'
);

-- 46.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":0,"text":"A"},{"level":1,"text":"B"},{"level":2,"text":"C"},{"level":2,"text":"D"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'more than 3 levels in a chain rejected'
);

-- 47.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":123,"addressText":"T1","levels":[{"level":0,"text":"A"}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'non-string addressKey rejected'
);

-- 48.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    '[{"addressKey":"k1","addressText":"T1","levels":[{"level":0,"text":"A","extra":1}]}]'::jsonb,
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'extra property on level item rejected'
);

-- 49.
select ok (
  position(
    'SENTINEL_SECRET_ADDR'
    in (
      pg_temp.start_result_as (
        'd1000001-0000-4000-8000-000000000001'::uuid,
        'd1400001-0000-4000-8000-000000000001'::uuid,
        '[{"addressKey":"SENTINEL_SECRET_ADDR","addressText":"SENTINEL_SECRET_ADDR","levels":[{"level":"SENTINEL_SECRET_ADDR","text":"SENTINEL_SECRET_ADDR"}]}]'::jsonb,
        pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
      )::text
    )
  ) = 0,
  'chain validation failure never echoes untrusted input in message or detail'
);

-- ============================================================================
-- 4. Binding & snapshot validation (50 - 67)
-- ============================================================================

-- 50.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400004-0000-4000-8000-000000000004'::uuid,
    pg_temp.sample_chains (),
    '{"invalid":true}'::jsonb
  ),
  '23514:no_binding',
  'absent binding raises 23514:no_binding before expected binding check'
);

-- 51.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    null
  ),
  '23514:geocoding_settings_changed',
  'null expected binding rejected'
);

-- 52.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid) || '{"extra":1}'::jsonb
  ),
  '23514:geocoding_settings_changed',
  'expected binding with extra key rejected'
);

-- 53.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid) - 'language'
  ),
  '23514:geocoding_settings_changed',
  'expected binding missing a key rejected'
);

-- 54.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{id}',
      '"SENTINEL_BAD_UUID"'::jsonb
    )
  ),
  '23514:geocoding_settings_changed',
  'malformed binding id rejected cleanly without cast error'
);

-- 55.
select ok (
  position(
    'SENTINEL_BAD_UUID'
    in (
      pg_temp.start_result_as (
        'd1000001-0000-4000-8000-000000000001'::uuid,
        'd1400001-0000-4000-8000-000000000001'::uuid,
        pg_temp.sample_chains (),
        jsonb_set(
          pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
          '{id}',
          '"SENTINEL_BAD_UUID"'::jsonb
        )
      )::text
    )
  ) = 0,
  'malformed binding snapshot never leaks input text'
);

-- 56.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{updatedAt}',
      '"2026-12-20T10:15:30.123456"'::jsonb
    )
  ),
  '23514:geocoding_settings_changed',
  'updatedAt without explicit timezone offset rejected'
);

-- 57.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{updatedAt}',
      '"2026-12-20T10:15:30.123Z"'::jsonb
    )
  ),
  '23514:geocoding_settings_changed',
  'updatedAt truncated to millisecond precision rejected'
);

-- 58.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{updatedAt}',
      '"2026-02-30T10:15:30Z"'::jsonb
    )
  ),
  '23514:geocoding_settings_changed',
  'invalid calendar date in updatedAt rejected cleanly'
);

-- 59.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{updatedAt}',
      '"now"'::jsonb
    )
  ),
  '23514:geocoding_settings_changed',
  'Postgres special timestamp literal in updatedAt rejected'
);

-- 60.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{addressColumnIds}',
      jsonb_build_array(
        'd1500002-0000-4000-8000-000000000002',
        'd1500001-0000-4000-8000-000000000001'
      )
    )
  ),
  '23514:geocoding_settings_changed',
  'reordered addressColumnIds rejected'
);

-- 61.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{language}',
      '"en"'::jsonb
    )
  ),
  '23514:geocoding_settings_changed',
  'mismatched language rejected'
);

-- 62.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{countryCode}',
      '"gb"'::jsonb
    )
  ),
  '23514:geocoding_settings_changed',
  'mismatched countryCode rejected'
);

-- 63.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    jsonb_set(
      pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
      '{id}',
      to_jsonb(gen_random_uuid()::text)
    )
  ),
  '23514:geocoding_settings_changed',
  'mismatched binding id rejected'
);

-- 64.
-- Delete one input column of ds8 to verify broken input detection.
delete from public.dataset_columns
where id = 'd1580002-0000-4000-8000-000000000002'::uuid;

select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400008-0000-4000-8000-000000000008'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400008-0000-4000-8000-000000000008'::uuid)
  ),
  '23514:geocoding_settings_changed',
  'missing bound input column rejected with geocoding_settings_changed'
);

-- 65.
-- Move remaining input column of ds8 to ds4 (different dataset).
insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values ('d1580002-0000-4000-8000-000000000002'::uuid, 'd1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'moved', 'moved', 'VARCHAR', 'VARCHAR', 'varchar', 9);

select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400008-0000-4000-8000-000000000008'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400008-0000-4000-8000-000000000008'::uuid)
  ),
  '23514:geocoding_settings_changed',
  'input column belonging to another dataset rejected with geocoding_settings_changed'
);

-- 66.
-- Zero mutations after all validation and binding refusals.
select is (
  (
    select
      (select count(*)::integer from public.background_jobs where workspace_id in ('d1100001-0000-4000-8000-000000000001'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid)) +
      (select count(*)::integer from public.workspaces__geocoding_usage where workspace_id in ('d1100001-0000-4000-8000-000000000001'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid)) +
      (select count(*)::integer from public.datasets__geocoded_addresses where workspace_id in ('d1100001-0000-4000-8000-000000000001'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid))
  ),
  0,
  'refusals left zero jobs, usage, or found location mutations'
);

-- 67.
-- Forced payload insert failure rolls back the background_jobs insert.
create function pg_temp.fail_payload_insert () returns trigger language plpgsql as $$
begin
  if new.payload ->> 'datasetId' = 'd1400005-0000-4000-8000-000000000005' then
    raise exception 'forced payload insert failure' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger tr__background_jobs__payloads__test_fail_payload_insert before insert on public.background_jobs__payloads for each row
execute function pg_temp.fail_payload_insert ();

select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400005-0000-4000-8000-000000000005'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400005-0000-4000-8000-000000000005'::uuid)
  ),
  'P0001',
  'forced payload insert failure propagates out of the start RPC'
);

drop trigger tr__background_jobs__payloads__test_fail_payload_insert on public.background_jobs__payloads;

-- 68.
select is (
  (select count(*)::integer from public.background_jobs where dataset_id = 'd1400005-0000-4000-8000-000000000005'::uuid),
  0,
  'forced payload insert failure leaves zero orphaned background_jobs rows'
);

-- ============================================================================
-- 5. Successful enqueue, canonical payload, boundaries, permissions (69 - 81)
-- ============================================================================

-- 69.
-- Owner starts with non-UTC offset matching the exact microsecond instant,
-- 2,000-byte UTF-8 key, preserved whitespace/case, and a level-2-only chain.
do $$
declare
  v_expected jsonb := jsonb_set(
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid),
    '{updatedAt}',
    '"2026-12-20T05:15:30.123456-05:00"'::jsonb
  );
  v_chains jsonb := jsonb_build_array(
    jsonb_build_object(
      'addressKey', repeat('é', 1000),
      'addressText', '  Preserved Text  ',
      'levels', jsonb_build_array(
        jsonb_build_object('level', 0, 'text', '  Preserved Level 0  '),
        jsonb_build_object('level', 1, 'text', 'Lima, Peru')
      )
    ),
    jsonb_build_object(
      'addressKey', '  Level-2 Key  ',
      'addressText', 'Peru',
      'levels', jsonb_build_array(
        jsonb_build_object('level', 2, 'text', 'Peru')
      )
    )
  );
  v_res jsonb;
begin
  v_res := pg_temp.start_result_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    v_chains,
    v_expected
  );
  create temp table pg_temp.owner_start_res (res jsonb, chains jsonb) on commit drop;
  insert into pg_temp.owner_start_res values (v_res, v_chains);
end;
$$;

select ok (
  (select (res ->> 'ok')::boolean from pg_temp.owner_start_res),
  'owner starts with 2,000-byte key, level-2-only chain, and explicit -05:00 offset'
);

-- 70.
select is (
  (
    select
      j.created_by::text || '/' ||
      j.job_type::text || '/' ||
      j.status::text || '/' ||
      j.progress_current::text || '/' ||
      j.progress_total::text
    from public.background_jobs j
    where j.id = (select (res ->> 'jobId')::uuid from pg_temp.owner_start_res)
  ),
  'd1000001-0000-4000-8000-000000000001/geocode_dataset/queued/0/2',
  'inserted background_jobs row stores creator, type, queued status, and total'
);

-- 71.
select is (
  (
    select p.payload ->> 'updatedAt'
    from public.background_jobs__payloads p
    where p.job_id = (select (res ->> 'jobId')::uuid from pg_temp.owner_start_res)
  ),
  '2026-12-20T10:15:30.123456Z',
  'canonical payload serializes updatedAt in UTC with full microsecond precision'
);

-- 72.
select is (
  (
    select public.background_jobs__lock_geocode_binding (
      'd1400001-0000-4000-8000-000000000001'::uuid,
      'd1100001-0000-4000-8000-000000000001'::uuid,
      p.payload - 'chains'
    )
    from public.background_jobs__payloads p
    where p.job_id = (select (res ->> 'jobId')::uuid from pg_temp.owner_start_res)
  ),
  'ok',
  'stored payload minus chains validates cleanly through lock_geocode_binding'
);

-- 73.
select is (
  (
    select p.payload -> 'chains' = r.chains and p.state = '{}'::jsonb
    from public.background_jobs__payloads p
    cross join pg_temp.owner_start_res r
    where p.job_id = (r.res ->> 'jobId')::uuid
  ),
  true,
  'payload preserves exact chains verbatim and initializes empty state'
);

-- 74.
-- Queued job blocks a second start on the same dataset with already_running.
select is (
  pg_temp.start_error_as (
    'd1000005-0000-4000-8000-000000000005'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '23514:already_running',
  'queued job refuses a second start with 23514:already_running'
);

-- 75.
-- Running job also blocks with already_running (precedes reconciliation check).
update public.background_jobs
set status = 'running'
where id = (select (res ->> 'jobId')::uuid from pg_temp.owner_start_res);

insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, deadline_at)
values (
  (select (res ->> 'jobId')::uuid from pg_temp.owner_start_res),
  'd1400001-0000-4000-8000-000000000001'::uuid,
  'd1100001-0000-4000-8000-000000000001'::uuid,
  0,
  0,
  array[0],
  1,
  1,
  'ambiguous',
  now(),
  now() + interval '30 minutes'
);

select is (
  pg_temp.start_error_as (
    'd1000005-0000-4000-8000-000000000005'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '23514:already_running',
  'running job refuses with already_running ahead of reconciliation'
);

-- 76.
-- Mark prior job failed (terminal): unresolved ambiguous submission still
-- blocks a new run on this dataset with geocoding_reconciliation_required.
update public.background_jobs
set status = 'failed', error_code = 'provider_failed', finished_at = now()
where id = (select (res ->> 'jobId')::uuid from pg_temp.owner_start_res);

select is (
  pg_temp.start_error_as (
    'd1000005-0000-4000-8000-000000000005'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '23514:geocoding_reconciliation_required',
  'ambiguous submission on a prior terminal job blocks new start with reconciliation required'
);

-- 77.
-- Settle the ambiguous submission as refused; now explicitly shared editor
-- can start a new run on ds1.
update public.geocoding_submissions
set status = 'refused'
where dataset_id = 'd1400001-0000-4000-8000-000000000001'::uuid;

select is (
  pg_temp.start_error_as (
    'd1000005-0000-4000-8000-000000000005'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  'no error',
  'explicitly shared editor starts a run after reconciliation resolves'
);

-- 78.
-- Explicitly shared editor starts on restricted dataset ds2.
select is (
  pg_temp.start_error_as (
    'd1000005-0000-4000-8000-000000000005'::uuid,
    'd1400002-0000-4000-8000-000000000002'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400002-0000-4000-8000-000000000002'::uuid)
  ),
  'no error',
  'explicitly shared editor starts on restricted shared dataset'
);

-- Cancel ds2 job so user-group editor can also start on ds2.
update public.background_jobs
set status = 'cancelled', finished_at = now()
where dataset_id = 'd1400002-0000-4000-8000-000000000002'::uuid;

-- 79.
select is (
  pg_temp.start_error_as (
    'd1000008-0000-4000-8000-000000000008'::uuid,
    'd1400002-0000-4000-8000-000000000002'::uuid,
    pg_temp.sample_chains (),
    pg_temp.expected_binding_for ('d1400002-0000-4000-8000-000000000002'::uuid)
  ),
  'no error',
  'user-group shared editor starts on restricted dataset'
);

-- 80.
-- Exact 10,000 unique keys with shared first-level texts succeeds on ds5.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400005-0000-4000-8000-000000000005'::uuid,
    (
      select jsonb_agg(
        jsonb_build_object(
          'addressKey', 'k10k-' || s.n::text,
          'addressText', 'Addr ' || s.n::text,
          'levels', jsonb_build_array(
            jsonb_build_object('level', 0, 'text', 'Shared Bucket ' || (s.n % 2)::text)
          )
        )
      )
      from generate_series(1, 10000) as s (n)
    ),
    pg_temp.expected_binding_for ('d1400005-0000-4000-8000-000000000005'::uuid)
  ),
  'no error',
  '10,000 unique keys with shared texts succeeds'
);

-- 81.
select is (
  (select progress_total from public.background_jobs where dataset_id = 'd1400005-0000-4000-8000-000000000005'::uuid),
  10000,
  '10,000-key job records progress_total = 10000'
);

-- ============================================================================
-- 6. Allowance, holds, covered keys, and first-text deduplication (82 - 89)
-- ============================================================================

-- Seed quota workspace (free = 500):
--   400 used in current UTC month (plus 450 in previous UTC month, ignored)
--   holds on sibling dataset ds7: reserved(30), dispatching(20), ambiguous(10)
--   settled on ds7 (not holds): accepted(15), refused(25), released(35)
-- Remaining room = 500 - 400 - (30 + 20 + 10) = 40.
insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values
  ('d1100003-0000-4000-8000-000000000003'::uuid, date_trunc('month', clock_timestamp() at time zone 'UTC')::date, 400),
  ('d1100003-0000-4000-8000-000000000003'::uuid, (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '1 day')::date, 450);

insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id)
values
  (gen_random_uuid(), 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 0, 0, (select array_agg(i) from generate_series(0, 29) as i), 30, 30, 'reserved', null, null, null, null, null),
  (gen_random_uuid(), 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 0, 0, (select array_agg(i) from generate_series(0, 19) as i), 20, 20, 'dispatching', now(), null, now() + interval '30 minutes', null, null),
  (gen_random_uuid(), 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 0, 0, (select array_agg(i) from generate_series(0, 9) as i), 10, 10, 'ambiguous', now(), null, now() + interval '30 minutes', null, null),
  (gen_random_uuid(), 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 0, 0, (select array_agg(i) from generate_series(0, 14) as i), 15, 15, 'accepted', now(), now(), now() + interval '30 minutes', (clock_timestamp() at time zone 'UTC')::date, 'batch_settled_1'),
  (gen_random_uuid(), 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 0, 0, (select array_agg(i) from generate_series(0, 24) as i), 25, 25, 'refused', now(), null, now() + interval '30 minutes', null, null),
  (gen_random_uuid(), 'd1400007-0000-4000-8000-000000000007'::uuid, 'd1100003-0000-4000-8000-000000000003'::uuid, 0, 0, (select array_agg(i) from generate_series(0, 34) as i), 35, 35, 'released', null, null, null, null, null);

-- Seed already-covered rows on ds6: found(provider), found(manual), not_found.
insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, precision, matched_level, matched_label, confidence, source)
values
  ('d1100003-0000-4000-8000-000000000003'::uuid, 'd1400006-0000-4000-8000-000000000006'::uuid, 'covered-provider', 'Covered Provider', 'found', -12.0464, -77.0428, 'address', 0, 'Lima', 0.95, 'provider'),
  ('d1100003-0000-4000-8000-000000000003'::uuid, 'd1400006-0000-4000-8000-000000000006'::uuid, 'covered-manual', 'Covered Manual', 'found', -12.05, -77.04, null, null, 'Manual Pin', null, 'manual'),
  ('d1100003-0000-4000-8000-000000000003'::uuid, 'd1400006-0000-4000-8000-000000000006'::uuid, 'covered-miss', 'Covered Miss', 'not_found', null, null, null, null, null, null, 'provider');

-- 82.
-- 41 distinct missing first texts exceed remaining = 40 and report detail.
do $$
declare
  v_res jsonb;
begin
  v_res := pg_temp.start_result_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400006-0000-4000-8000-000000000006'::uuid,
    (
      select jsonb_agg(
        jsonb_build_object(
          'addressKey', 'need-' || s.n::text,
          'addressText', 'Need ' || s.n::text,
          'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Unique First ' || s.n::text))
        )
      )
      from generate_series(1, 41) as s (n)
    ),
    pg_temp.expected_binding_for ('d1400006-0000-4000-8000-000000000006'::uuid)
  );
  create temp table pg_temp.quota_exceeded_res (res jsonb) on commit drop;
  insert into pg_temp.quota_exceeded_res values (v_res);
end;
$$;

select is (
  (select (res ->> 'state') || ':' || (res ->> 'hint') from pg_temp.quota_exceeded_res),
  '23514:allowance_exceeded',
  '41 distinct first texts exceed 40 remaining after subtracting holds'
);

-- 83.
select is (
  (select (res ->> 'detail')::jsonb from pg_temp.quota_exceeded_res),
  '{"remaining": 40}'::jsonb,
  'allowance_exceeded detail reports exact remaining room including holds'
);

-- 84.
-- Precedence: reconciliation required on ds7 beats allowance_exceeded.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400007-0000-4000-8000-000000000007'::uuid,
    (
      select jsonb_agg(
        jsonb_build_object(
          'addressKey', 'ds7-' || s.n::text,
          'addressText', 'DS7 ' || s.n::text,
          'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'DS7 First ' || s.n::text))
        )
      )
      from generate_series(1, 41) as s (n)
    ),
    pg_temp.expected_binding_for ('d1400007-0000-4000-8000-000000000007'::uuid)
  ),
  '23514:geocoding_reconciliation_required',
  'reconciliation required precedes allowance_exceeded'
);

-- 85.
-- 3 covered keys (provider, manual, not_found) + 39 unique missing texts +
-- 2 missing chains sharing the same text at different first levels (0 and 2)
-- = 40 distinct first texts needed, matching remaining = 40 exactly!
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400006-0000-4000-8000-000000000006'::uuid,
    (
      select jsonb_agg(item)
      from (
        select jsonb_build_object('addressKey', 'covered-provider', 'addressText', 'Covered Provider', 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Never Needed 1'))) as item
        union all
        select jsonb_build_object('addressKey', 'covered-manual', 'addressText', 'Covered Manual', 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Never Needed 2')))
        union all
        select jsonb_build_object('addressKey', 'covered-miss', 'addressText', 'Covered Miss', 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Never Needed 3')))
        union all
        select jsonb_build_object('addressKey', 'shared-lvl-0', 'addressText', 'Shared 0', 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Shared Across Levels')))
        union all
        select jsonb_build_object('addressKey', 'shared-lvl-2', 'addressText', 'Shared 2', 'levels', jsonb_build_array(jsonb_build_object('level', 2, 'text', 'Shared Across Levels')))
        union all
        select jsonb_build_object('addressKey', 'fit-' || s.n::text, 'addressText', 'Fit ' || s.n::text, 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Fit First ' || s.n::text)))
        from generate_series(1, 39) as s (n)
      ) as all_items
    ),
    pg_temp.expected_binding_for ('d1400006-0000-4000-8000-000000000006'::uuid)
  ),
  'no error',
  'covered rows excluded and shared text across different first levels counted once'
);

-- 86.
select is (
  (select progress_total from public.background_jobs where dataset_id = 'd1400006-0000-4000-8000-000000000006'::uuid),
  44,
  'progress_total counts all supplied chains including already-covered rows'
);

-- Cancel ds6 job and overdraw monthly usage so remaining clamps to 0.
update public.background_jobs
set status = 'cancelled', finished_at = now()
where dataset_id = 'd1400006-0000-4000-8000-000000000006'::uuid;

update public.workspaces__geocoding_usage
set lookup_count = 600
where
  workspace_id = 'd1100003-0000-4000-8000-000000000003'::uuid and
  usage_date = date_trunc('month', clock_timestamp() at time zone 'UTC')::date;

-- 87.
select is (
  (
    pg_temp.start_result_as (
      'd1000001-0000-4000-8000-000000000001'::uuid,
      'd1400006-0000-4000-8000-000000000006'::uuid,
      pg_temp.sample_chains ('new-overdrawn-key', 'New Overdrawn'),
      pg_temp.expected_binding_for ('d1400006-0000-4000-8000-000000000006'::uuid)
    ) ->> 'detail'
  )::jsonb,
  '{"remaining": 0}'::jsonb,
  'overdrawn workspace clamps remaining detail to 0'
);

-- 88.
-- All-covered job succeeds even when remaining = 0!
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400006-0000-4000-8000-000000000006'::uuid,
    jsonb_build_array(
      jsonb_build_object('addressKey', 'covered-provider', 'addressText', 'Covered Provider', 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'X'))),
      jsonb_build_object('addressKey', 'covered-manual', 'addressText', 'Covered Manual', 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Y'))),
      jsonb_build_object('addressKey', 'covered-miss', 'addressText', 'Covered Miss', 'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Z')))
    ),
    pg_temp.expected_binding_for ('d1400006-0000-4000-8000-000000000006'::uuid)
  ),
  'no error',
  'all-covered valid job succeeds with 0 needed lookups even at 0 remaining'
);

-- 89.
select is (
  (
    select progress_total
    from public.background_jobs
    where dataset_id = 'd1400006-0000-4000-8000-000000000006'::uuid and status = 'queued'
  ),
  3,
  'all-covered job records full chain count in progress_total'
);

-- ============================================================================
-- 7. geocoding_submissions constraints & payload delete trigger (90 - 108)
-- ============================================================================

-- 90.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), -1, 0, array[0], 1, 1, 'reserved')$$,
  '23514',
  null,
  'negative sequence_no rejected'
);

-- 91.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 3, array[0], 1, 1, 'reserved')$$,
  '23514',
  null,
  'level outside 0..2 rejected'
);

-- 92.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, '{}'::integer[], 1, 1, 'reserved')$$,
  '23514',
  null,
  'empty text_refs rejected'
);

-- 93.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[array[0]], 1, 1, 'reserved')$$,
  '23514',
  null,
  'multidimensional text_refs rejected cleanly'
);

-- 94.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[0, null]::integer[], 2, 1, 'reserved')$$,
  '23514',
  null,
  'null element in text_refs rejected'
);

-- 95.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[-1], 1, 1, 'reserved')$$,
  '23514',
  null,
  'negative element in text_refs rejected'
);

-- 96.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[1, 1], 2, 1, 'reserved')$$,
  '23514',
  null,
  'duplicate element in text_refs rejected'
);

-- 97.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[0, 1], 1, 1, 'reserved')$$,
  '23514',
  null,
  'lookup_count mismatched with cardinality(text_refs) rejected'
);

-- 98.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[0], 1, 2, 'reserved')$$,
  '23514',
  null,
  'first_count exceeding lookup_count rejected'
);

-- 99.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[0], 1, 1, 'accepted', now(), now(), now() + interval '30 minutes', current_date, 'https://evil.example/batch')$$,
  '23514',
  null,
  'URL-shaped provider_batch_id rejected'
);

-- 100.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[0], 1, 1, 'accepted', now(), now(), now() + interval '30 minutes', current_date, 'bad\batch')$$,
  '23514',
  null,
  'backslash in provider_batch_id rejected'
);

-- 101.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[0], 1, 1, 'reserved', now())$$,
  '23514',
  null,
  'reserved submission with authorized_at violates state consistency'
);

-- 102.
-- One active pre-acceptance intent per job via partial unique index.
insert into public.geocoding_submissions (submission_id, job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status)
values (
  'd1900001-0000-4000-8000-000000000001'::uuid,
  'd1800001-0000-4000-8000-000000000001'::uuid,
  'd1400001-0000-4000-8000-000000000001'::uuid,
  'd1100001-0000-4000-8000-000000000001'::uuid,
  0,
  0,
  array[0],
  1,
  1,
  'reserved'
);

select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, deadline_at) values ('d1800001-0000-4000-8000-000000000001'::uuid, 'd1400001-0000-4000-8000-000000000001'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 1, 0, array[1], 1, 1, 'dispatching', now(), now() + interval '30 minutes')$$,
  '23505',
  null,
  'partial unique index allows at most one active pre-acceptance intent per job'
);

-- 103.
-- Immutable identity fields cannot be updated.
select throws_ok (
  $$update public.geocoding_submissions set job_id = gen_random_uuid() where submission_id = 'd1900001-0000-4000-8000-000000000001'::uuid$$,
  '23514',
  null,
  'immutable job_id on geocoding_submissions cannot be altered'
);

-- 104 - 108.
-- Payload cleanup trigger: deleting payload releases reserved, keeps
-- dispatching, ambiguous, and accepted, and never touches other jobs.
insert into public.background_jobs (id, workspace_id, created_by, job_type, dataset_id, status)
values
  ('d1800010-0000-4000-8000-000000000010'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'd1400004-0000-4000-8000-000000000004'::uuid, 'running'),
  ('d1800011-0000-4000-8000-000000000011'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'd1400004-0000-4000-8000-000000000004'::uuid, 'running'),
  ('d1800012-0000-4000-8000-000000000012'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'd1400004-0000-4000-8000-000000000004'::uuid, 'running'),
  ('d1800013-0000-4000-8000-000000000013'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 'd1000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'd1400004-0000-4000-8000-000000000004'::uuid, 'running');

insert into public.background_jobs__payloads (job_id, payload)
values
  ('d1800010-0000-4000-8000-000000000010'::uuid, '{}'::jsonb),
  ('d1800011-0000-4000-8000-000000000011'::uuid, '{}'::jsonb),
  ('d1800012-0000-4000-8000-000000000012'::uuid, '{}'::jsonb),
  ('d1800013-0000-4000-8000-000000000013'::uuid, '{}'::jsonb);

insert into public.geocoding_submissions (submission_id, job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id)
values
  ('d1900010-0000-4000-8000-000000000010'::uuid, 'd1800010-0000-4000-8000-000000000010'::uuid, 'd1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 0, 0, array[0], 1, 1, 'accepted', now(), now(), now() + interval '30 minutes', current_date, 'batch_trigger_keep_1'),
  ('d1900011-0000-4000-8000-000000000011'::uuid, 'd1800010-0000-4000-8000-000000000010'::uuid, 'd1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 1, 0, array[1], 1, 1, 'reserved', null, null, null, null, null),
  ('d1900012-0000-4000-8000-000000000012'::uuid, 'd1800011-0000-4000-8000-000000000011'::uuid, 'd1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 0, 0, array[0], 1, 1, 'dispatching', now(), null, now() + interval '30 minutes', null, null),
  ('d1900013-0000-4000-8000-000000000013'::uuid, 'd1800012-0000-4000-8000-000000000012'::uuid, 'd1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 0, 0, array[0], 1, 1, 'ambiguous', now(), null, now() + interval '30 minutes', null, null),
  ('d1900014-0000-4000-8000-000000000014'::uuid, 'd1800013-0000-4000-8000-000000000013'::uuid, 'd1400004-0000-4000-8000-000000000004'::uuid, 'd1100001-0000-4000-8000-000000000001'::uuid, 0, 0, array[0], 1, 1, 'reserved', null, null, null, null, null);

delete from public.background_jobs__payloads
where job_id in (
  'd1800010-0000-4000-8000-000000000010'::uuid,
  'd1800011-0000-4000-8000-000000000011'::uuid,
  'd1800012-0000-4000-8000-000000000012'::uuid
);

-- Delete jobs as well to verify ledger evidence survives job deletion.
delete from public.background_jobs
where id in (
  'd1800010-0000-4000-8000-000000000010'::uuid,
  'd1800011-0000-4000-8000-000000000011'::uuid,
  'd1800012-0000-4000-8000-000000000012'::uuid
);

-- 104.
select is (
  (select status from public.geocoding_submissions where submission_id = 'd1900011-0000-4000-8000-000000000011'::uuid),
  'released',
  'deleting payload releases provably undispatched reserved submission'
);

-- 105.
select is (
  (select status from public.geocoding_submissions where submission_id = 'd1900010-0000-4000-8000-000000000010'::uuid),
  'accepted',
  'deleting payload and job preserves accepted submission receipt'
);

-- 106.
select is (
  (select status from public.geocoding_submissions where submission_id = 'd1900012-0000-4000-8000-000000000012'::uuid),
  'dispatching',
  'deleting payload and job retains dispatching submission for reconciliation'
);

-- 107.
select is (
  (select status from public.geocoding_submissions where submission_id = 'd1900013-0000-4000-8000-000000000013'::uuid),
  'ambiguous',
  'deleting payload and job retains ambiguous submission for reconciliation'
);

-- 108.
select is (
  (select status from public.geocoding_submissions where submission_id = 'd1900014-0000-4000-8000-000000000014'::uuid),
  'reserved',
  'deleting payloads for other jobs leaves unrelated reserved submissions intact'
);

-- ============================================================================
-- 8. ASCII whitespace and non-breaking spaces in chain text (109 - 112)
-- ============================================================================

-- 109.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', chr(160),
        'addressText', chr(160),
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', chr(160)))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  'no error',
  'non-breaking space chr(160) is accepted as non-blank chain text'
);

-- 110.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', E' \t\r\n' || chr(11) || E'\f',
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'ASCII whitespace-only addressKey with vertical tab and form feed rejected'
);

-- 111.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'real-key',
        'addressText', E' \t\r\n' || chr(11) || E'\f',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'ASCII whitespace-only addressText with vertical tab and form feed rejected'
);

-- 112.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'real-key',
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', E' \t\r\n' || chr(11) || E'\f'))
      )
    ),
    pg_temp.expected_binding_for ('d1400001-0000-4000-8000-000000000001'::uuid)
  ),
  '22023:chains_invalid',
  'ASCII whitespace-only level text with vertical tab and form feed rejected'
);

-- ============================================================================
-- 9. Lookup text and addressText 2,500-byte UTF-8 limits (113 - 116)
-- ============================================================================

-- Clear prior ds3 job so zero-row assertions on ds3 start from 0.
delete from public.background_jobs
where dataset_id = 'd1400003-0000-4000-8000-000000000003'::uuid;

-- 113.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'k-addr-2501',
        'addressText', repeat('é', 1250) || 'a',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Lima, Peru'))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  '2,501-byte UTF-8 addressText rejected with chains_invalid'
);

-- 114.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'k-lvl-2501',
        'addressText', 'Lima',
        'levels', jsonb_build_array(
          jsonb_build_object(
            'level', 0,
            'text', repeat('é', 1231) || ', United States Minor Outlying Islands' || 'a'
          )
        )
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  '2,501-byte UTF-8 level text rejected with chains_invalid'
);

-- 115.
select is (
  (
    select
      (select count(*)::integer from public.background_jobs where dataset_id = 'd1400003-0000-4000-8000-000000000003'::uuid) +
      (
        select count(*)::integer
        from public.background_jobs__payloads p
        join public.background_jobs j on j.id = p.job_id
        where j.dataset_id = 'd1400003-0000-4000-8000-000000000003'::uuid
      ) +
      (select count(*)::integer from public.geocoding_submissions where dataset_id = 'd1400003-0000-4000-8000-000000000003'::uuid)
  ),
  0,
  'oversized text refusals create zero jobs, payloads, or submissions'
);

-- 116.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', repeat('é', 1000),
        'addressText', repeat('é', 1250),
        'levels', jsonb_build_array(
          jsonb_build_object(
            'level', 0,
            'text', repeat('é', 1231) || ', United States Minor Outlying Islands'
          )
        )
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  'no error',
  'exact 2,000-byte key with 2,500-byte addressText and suffixed level text enqueues cleanly'
);

-- ============================================================================
-- 10. Storage-aligned Unicode blank checks for keys and texts (117 - 123)
-- ============================================================================

-- Clear prior ds3 job so zero-row assertions on ds3 start from 0.
delete from public.background_jobs
where dataset_id = 'd1400003-0000-4000-8000-000000000003'::uuid;

-- 117.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', chr(8195),
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  'Unicode EM SPACE U+2003 addressKey rejected with chains_invalid'
);

-- 118.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', chr(8232),
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  'Unicode LINE SEPARATOR U+2028 addressKey rejected with chains_invalid'
);

-- 119.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', chr(8233),
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  'Unicode PARAGRAPH SEPARATOR U+2029 addressKey rejected with chains_invalid'
);

-- 120.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', chr(12288),
        'addressText', 'Real text',
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  'Unicode IDEOGRAPHIC SPACE U+3000 addressKey rejected with chains_invalid'
);

-- 121.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'real-key-u2028',
        'addressText', chr(8232),
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  'Unicode LINE SEPARATOR U+2028 addressText rejected with chains_invalid'
);

-- 122.
select is (
  pg_temp.start_error_as (
    'd1000001-0000-4000-8000-000000000001'::uuid,
    'd1400003-0000-4000-8000-000000000003'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'real-key-u3000',
        'addressText', chr(12288),
        'levels', jsonb_build_array(jsonb_build_object('level', 0, 'text', 'Real'))
      )
    ),
    pg_temp.expected_binding_for ('d1400003-0000-4000-8000-000000000003'::uuid)
  ),
  '22023:chains_invalid',
  'Unicode IDEOGRAPHIC SPACE U+3000 addressText rejected with chains_invalid'
);

-- 123.
select is (
  (
    select
      (select count(*)::integer from public.background_jobs where dataset_id = 'd1400003-0000-4000-8000-000000000003'::uuid) +
      (
        select count(*)::integer
        from public.background_jobs__payloads p
        join public.background_jobs j on j.id = p.job_id
        where j.dataset_id = 'd1400003-0000-4000-8000-000000000003'::uuid
      )
  ),
  0,
  'Unicode blank stored addressKey and addressText refusals create zero jobs or payloads'
);

select * from finish ();

rollback;
