\set ON_ERROR_STOP on

/**
 * Service-role accounting, quota math, UTC rollover, and privilege contract
 * for batch geocoding submissions (`geocoding_submissions__*` and
 * `workspaces__geocoding_usage`).
 *
 * Verifies:
 * - exact overloads and service-role-only execute grants on all 6 service
 *   RPCs, zero API grants on private helpers, and absence of standalone
 *   `workspaces__geocoding_usage__add` / `__global_today` mutators/readers,
 * - immutable text dictionary ordinals without trimming or recasing,
 * - repeated acceptance receipt charges once and conflicting batch IDs
 *   cannot overwrite or double-charge,
 * - first-lookup vs pure-fallback arithmetic including sparse chains
 *   starting at level 1 or 2 and mixed texts shared between first lookup
 *   and fallback,
 * - UTC yesterday, previous UTC month, non-UTC session timezone
 *   (`America/Lima`), carried pending holds across rollover, immutable
 *   charge buckets on retry, and no rollover release of ambiguities,
 * - dataset deletion does not refund usage and workspace deletion does not
 *   reopen global daily capacity.
 */
begin;

set search_path to extensions, public;

/**
 * Runs a statement as a given role and returns SQLSTATE:hint, SQLSTATE, or
 * 'no error'.
 */
create function pg_temp.error_as_role (
  p_role text,
  p_user_id uuid,
  p_sql text
) returns text language plpgsql as $$
declare
  v_state text;
  v_hint text;
begin
  perform set_config(
    'request.jwt.claims',
    case
      when p_user_id is null then '{}'::text
      else json_build_object('sub', p_user_id, 'role', p_role)::text
    end,
    true
  );
  execute format('set local role %I', p_role);
  begin
    execute p_sql;
  exception
    when others then
      get stacked diagnostics
        v_state = returned_sqlstate,
        v_hint = pg_exception_hint;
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

/** Builds the canonical binding snapshot JSON for a dataset. */
create function pg_temp.binding_snapshot (p_dataset_id uuid) returns jsonb language sql as $$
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

/**
 * Seeds a running `geocode_dataset` job, its active claim token, and its
 * canonical payload directly for service-role tests.
 */
create function pg_temp.seed_running_job (
  p_job_id uuid,
  p_claim_id uuid,
  p_workspace_id uuid,
  p_dataset_id uuid,
  p_user_id uuid,
  p_chains jsonb
) returns void language plpgsql as $$
declare
  v_payload jsonb;
begin
  v_payload := pg_temp.binding_snapshot (p_dataset_id) || jsonb_build_object('chains', p_chains);

  insert into public.background_jobs (
    id,
    workspace_id,
    created_by,
    job_type,
    dataset_id,
    status,
    progress_current,
    progress_total,
    attempt_count,
    started_at,
    heartbeat_at
  )
  values (
    p_job_id,
    p_workspace_id,
    p_user_id,
    'geocode_dataset'::public.background_jobs__type,
    p_dataset_id,
    'running'::public.background_jobs__status,
    0,
    jsonb_array_length(p_chains),
    1,
    clock_timestamp(),
    clock_timestamp()
  );

  insert into public.background_jobs__claims (job_id, claim_id)
  values (p_job_id, p_claim_id);

  insert into public.background_jobs__payloads (job_id, payload, state)
  values (p_job_id, v_payload, '{}'::jsonb);
end;
$$;

/** Runs a service-role query returning jsonb. */
create function pg_temp.call_service_jsonb (p_sql text) returns jsonb language plpgsql as $$
declare
  v_res jsonb;
begin
  execute 'set local role service_role';
  execute p_sql into v_res;
  execute 'reset role';
  return v_res;
end;
$$;

-- Seed users.
insert into auth.users (id, email, aud, role)
values
  ('f1000001-0000-4000-8000-000000000001'::uuid, 'cnt_owner_a@test.dev', 'authenticated', 'authenticated'),
  ('f1000002-0000-4000-8000-000000000002'::uuid, 'cnt_owner_b@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- Seed 5 workspaces:
-- ws1: main accounting / receipt / dictionary workspace (free = 500/mo)
-- ws2: first-vs-fallback & mixed-text arithmetic workspace (free = 500/mo)
-- ws3: UTC rollover & non-UTC session timezone workspace (free = 500/mo)
-- ws4: workspace to be deleted after acceptance (vanished workspace test)
-- ws5: observer workspace checking global daily ceiling after ws4 deletion
insert into public.workspaces (id, owner_id, name, slug)
values
  ('f1100001-0000-4000-8000-000000000001'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'count ws 1', 'count-ws-1'),
  ('f1100002-0000-4000-8000-000000000002'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'count ws 2', 'count-ws-2'),
  ('f1100003-0000-4000-8000-000000000003'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'count ws 3', 'count-ws-3'),
  ('f1100004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'count ws 4 vanish', 'count-ws-4-vanish'),
  ('f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'count ws 5 observer', 'count-ws-5-observer')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values
  ('f1200001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid),
  ('f1200002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid),
  ('f1200003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid),
  ('f1200004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid),
  ('f1200005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values
  ('f1300001-0000-4000-8000-000000000001'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'f1200001-0000-4000-8000-000000000001'::uuid, 'Owner A', 'Owner A'),
  ('f1300002-0000-4000-8000-000000000002'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'f1200002-0000-4000-8000-000000000002'::uuid, 'Owner A2', 'Owner A2'),
  ('f1300003-0000-4000-8000-000000000003'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'f1200003-0000-4000-8000-000000000003'::uuid, 'Owner A3', 'Owner A3'),
  ('f1300004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'f1200004-0000-4000-8000-000000000004'::uuid, 'Owner B4', 'Owner B4'),
  ('f1300005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1200005-0000-4000-8000-000000000005'::uuid, 'Owner B5', 'Owner B5')
on conflict (id) do nothing;

-- Seed datasets: ds1 (ws1), ds2a/ds2b (ws2), ds3 (ws3), ds4 (ws4), ds5 (ws5).
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('f1400001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1300001-0000-4000-8000-000000000001'::uuid, 'DS1', 'csv_file', false),
  ('f1400002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1300002-0000-4000-8000-000000000002'::uuid, 'DS2A', 'csv_file', false),
  ('f1400022-0000-4000-8000-000000000022'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1300002-0000-4000-8000-000000000002'::uuid, 'DS2B', 'csv_file', false),
  ('f1400003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, 'f1300003-0000-4000-8000-000000000003'::uuid, 'DS3', 'csv_file', false),
  ('f1400004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1300004-0000-4000-8000-000000000004'::uuid, 'DS4', 'csv_file', false),
  ('f1400005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1300005-0000-4000-8000-000000000005'::uuid, 'DS5', 'csv_file', false)
on conflict (id) do nothing;

-- Seed columns for every dataset (1 input + 3 outputs).
insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('f1500001-0000-4000-8000-000000000001'::uuid, 'f1400001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1500002-0000-4000-8000-000000000002'::uuid, 'f1400001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1500003-0000-4000-8000-000000000003'::uuid, 'f1400001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1500004-0000-4000-8000-000000000004'::uuid, 'f1400001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1520001-0000-4000-8000-000000000001'::uuid, 'f1400002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1520002-0000-4000-8000-000000000002'::uuid, 'f1400002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1520003-0000-4000-8000-000000000003'::uuid, 'f1400002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1520004-0000-4000-8000-000000000004'::uuid, 'f1400002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1522001-0000-4000-8000-000000000001'::uuid, 'f1400022-0000-4000-8000-000000000022'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1522002-0000-4000-8000-000000000002'::uuid, 'f1400022-0000-4000-8000-000000000022'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1522003-0000-4000-8000-000000000003'::uuid, 'f1400022-0000-4000-8000-000000000022'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1522004-0000-4000-8000-000000000004'::uuid, 'f1400022-0000-4000-8000-000000000022'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1530001-0000-4000-8000-000000000001'::uuid, 'f1400003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1530002-0000-4000-8000-000000000002'::uuid, 'f1400003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1530003-0000-4000-8000-000000000003'::uuid, 'f1400003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1530004-0000-4000-8000-000000000004'::uuid, 'f1400003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1540001-0000-4000-8000-000000000001'::uuid, 'f1400004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1540002-0000-4000-8000-000000000002'::uuid, 'f1400004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1540003-0000-4000-8000-000000000003'::uuid, 'f1400004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1540004-0000-4000-8000-000000000004'::uuid, 'f1400004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1550001-0000-4000-8000-000000000001'::uuid, 'f1400005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1550002-0000-4000-8000-000000000002'::uuid, 'f1400005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1550003-0000-4000-8000-000000000003'::uuid, 'f1400005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1550004-0000-4000-8000-000000000004'::uuid, 'f1400005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3)
on conflict (id) do nothing;

insert into public.datasets__geocoding_bindings (id, workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at, updated_at)
values
  ('f1600001-0000-4000-8000-000000000001'::uuid, 'f1100001-0000-4000-8000-000000000001'::uuid, 'f1400001-0000-4000-8000-000000000001'::uuid, array['f1500001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1500002-0000-4000-8000-000000000002'::uuid, 'f1500003-0000-4000-8000-000000000003'::uuid, 'f1500004-0000-4000-8000-000000000004'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, '2026-12-20T10:00:00.123456Z'::timestamptz, '2026-12-20T10:00:00.123456Z'::timestamptz),
  ('f1600002-0000-4000-8000-000000000002'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'f1400002-0000-4000-8000-000000000002'::uuid, array['f1520001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1520002-0000-4000-8000-000000000002'::uuid, 'f1520003-0000-4000-8000-000000000003'::uuid, 'f1520004-0000-4000-8000-000000000004'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, '2026-12-20T10:00:01.123456Z'::timestamptz, '2026-12-20T10:00:01.123456Z'::timestamptz),
  ('f1600022-0000-4000-8000-000000000022'::uuid, 'f1100002-0000-4000-8000-000000000002'::uuid, 'f1400022-0000-4000-8000-000000000022'::uuid, array['f1522001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1522002-0000-4000-8000-000000000002'::uuid, 'f1522003-0000-4000-8000-000000000003'::uuid, 'f1522004-0000-4000-8000-000000000004'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, '2026-12-20T10:00:02.123456Z'::timestamptz, '2026-12-20T10:00:02.123456Z'::timestamptz),
  ('f1600003-0000-4000-8000-000000000003'::uuid, 'f1100003-0000-4000-8000-000000000003'::uuid, 'f1400003-0000-4000-8000-000000000003'::uuid, array['f1530001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1530002-0000-4000-8000-000000000002'::uuid, 'f1530003-0000-4000-8000-000000000003'::uuid, 'f1530004-0000-4000-8000-000000000004'::uuid, 'f1000001-0000-4000-8000-000000000001'::uuid, '2026-12-20T10:00:03.123456Z'::timestamptz, '2026-12-20T10:00:03.123456Z'::timestamptz),
  ('f1600004-0000-4000-8000-000000000004'::uuid, 'f1100004-0000-4000-8000-000000000004'::uuid, 'f1400004-0000-4000-8000-000000000004'::uuid, array['f1540001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1540002-0000-4000-8000-000000000002'::uuid, 'f1540003-0000-4000-8000-000000000003'::uuid, 'f1540004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, '2026-12-20T10:00:04.123456Z'::timestamptz, '2026-12-20T10:00:04.123456Z'::timestamptz),
  ('f1600005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1400005-0000-4000-8000-000000000005'::uuid, array['f1550001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1550002-0000-4000-8000-000000000002'::uuid, 'f1550003-0000-4000-8000-000000000003'::uuid, 'f1550004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, '2026-12-20T10:00:05.123456Z'::timestamptz, '2026-12-20T10:00:05.123456Z'::timestamptz);

-- Run assertions in a non-UTC session timezone to prove UTC bucket math is
-- unaffected by local session timezone.
set local timezone to 'America/Lima';

select plan (86);

-- ============================================================================
-- 1. Privilege, overload, and non-existence checks (1 - 10)
-- ============================================================================

-- 1.
select is (
  (
    select count(*)::integer
    from unnest(
      array[
        'public.geocoding_submissions__inspect(uuid, uuid)',
        'public.geocoding_submissions__reserve(uuid, uuid, smallint, integer[], integer)',
        'public.geocoding_submissions__authorize(uuid, uuid, uuid, integer)',
        'public.geocoding_submissions__settle(uuid, uuid, uuid, text, text)',
        'public.geocoding_submissions__claim_read_retry(uuid, uuid, uuid)',
        'public.geocoding_submissions__reconcile(uuid, text, text)'
      ]
    ) as f (sig)
    where has_function_privilege ('service_role', f.sig, 'execute')
  ),
  6,
  'service_role can execute all 6 geocoding submission service RPCs'
);

-- 2.
select is (
  (
    select count(*)::integer
    from unnest(
      array[
        'public.geocoding_submissions__inspect(uuid, uuid)',
        'public.geocoding_submissions__reserve(uuid, uuid, smallint, integer[], integer)',
        'public.geocoding_submissions__authorize(uuid, uuid, uuid, integer)',
        'public.geocoding_submissions__settle(uuid, uuid, uuid, text, text)',
        'public.geocoding_submissions__claim_read_retry(uuid, uuid, uuid)',
        'public.geocoding_submissions__reconcile(uuid, text, text)'
      ]
    ) as f (sig)
    cross join unnest(array['public', 'anon', 'authenticated']) as r (role_name)
    where has_function_privilege (r.role_name, f.sig, 'execute')
  ),
  0,
  'public, anon, and authenticated cannot execute any geocoding submission RPC'
);

-- 3.
select is (
  (
    select count(*)::integer
    from unnest(
      array[
        'public.background_jobs__lock_geocode_run(uuid, uuid)',
        'public.geocoding_submissions__payload_dictionary(uuid, uuid, jsonb, jsonb)',
        'public.geocoding_submissions__quota_room(uuid, integer, uuid)',
        'public.geocoding_submissions__settle_locked(uuid, uuid, text, text)'
      ]
    ) as f (sig)
    cross join unnest(array['public', 'anon', 'authenticated', 'service_role']) as r (role_name)
    where has_function_privilege (r.role_name, f.sig, 'execute')
  ),
  0,
  'private lock, dictionary, quota, and settlement helpers have zero API grants'
);

-- 4.
select is (
  (
    select count(*)::integer
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where
      n.nspname = 'public' and
      p.proname in (
        'workspaces__geocoding_usage__add',
        'workspaces__geocoding_usage__global_today'
      )
  ),
  0,
  'no standalone workspaces__geocoding_usage__add or __global_today function exists'
);

-- 5.
select is (
  split_part(
    pg_temp.error_as_role (
      'service_role',
      null,
      $$select public.workspaces__geocoding_usage__add ('f1100001-0000-4000-8000-000000000001'::uuid, 1)$$
    ),
    ':',
    1
  ),
  '42883',
  'service_role cannot invoke a standalone usage increment helper'
);

-- 6.
select is (
  pg_temp.error_as_role (
    'authenticated',
    'f1000001-0000-4000-8000-000000000001'::uuid,
    $$select public.geocoding_submissions__inspect (gen_random_uuid(), gen_random_uuid())$$
  ),
  '42501',
  'authenticated role is denied calling geocoding_submissions__inspect'
);

-- 7.
select is (
  pg_temp.error_as_role (
    'authenticated',
    'f1000001-0000-4000-8000-000000000001'::uuid,
    $$select public.geocoding_submissions__reconcile (gen_random_uuid(), 'refused', null)$$
  ),
  '42501',
  'authenticated role is denied calling geocoding_submissions__reconcile'
);

-- 8.
select is (
  pg_temp.error_as_role (
    'anon',
    null,
    $$select public.geocoding_submissions__reserve (gen_random_uuid(), gen_random_uuid(), 0::smallint, array[0], 2400)$$
  ),
  '42501',
  'anon role is denied calling geocoding_submissions__reserve'
);

-- 9.
select is (
  pg_temp.error_as_role (
    'service_role',
    null,
    $$select public.background_jobs__lock_geocode_run (gen_random_uuid(), gen_random_uuid())$$
  ),
  '42501',
  'service_role is denied calling private background_jobs__lock_geocode_run'
);

-- 10.
select ok (
  has_function_privilege ('authenticated', 'public.rpc_workspaces__get_geocoding_allowance(uuid)', 'execute'),
  'existing rpc_workspaces__get_geocoding_allowance remains executable by authenticated'
);

-- ============================================================================
-- 2. Immutable dictionary, exact inspect, and receipt idempotency (11 - 26)
-- ============================================================================

-- Seed prior usage on ws1 (10 today) to prove inspect lookupCount is job-only.
insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values ('f1100001-0000-4000-8000-000000000001'::uuid, (clock_timestamp() at time zone 'UTC')::date, 10);

-- Seed one already-covered manual row and one not_found provider row on ds1.
insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source)
values
  ('f1100001-0000-4000-8000-000000000001'::uuid, 'f1400001-0000-4000-8000-000000000001'::uuid, 'k-manual', 'Manual Addr', 'found', -12.0464, -77.0428, 'Lima', 'manual'),
  ('f1100001-0000-4000-8000-000000000001'::uuid, 'f1400001-0000-4000-8000-000000000001'::uuid, 'k-miss', 'Miss Addr', 'not_found', null, null, null, 'provider');

-- Chains for job 1 on ds1:
-- chain 0 (k-manual, covered manual): flat 0="Manual, PE" (lvl 0),
--   flat 1="Lima, PE" (lvl 1)
-- chain 1 (k-exact-1, uncovered): flat 2="Lima, PE" (lvl 0 -> ref 1),
--   flat 3="lima, pe" (lvl 1 -> ref 3)
-- chain 2 (k-exact-2, uncovered): flat 4=" Lima, PE " (lvl 0 -> ref 4),
--   flat 5="Peru" (lvl 1 -> ref 5)
-- chain 3 (k-miss, covered provider): flat 6="Miss, PE" (lvl 0 -> ref 6)
select pg_temp.seed_running_job (
  'f1700001-0000-4000-8000-000000000001'::uuid,
  'f1800001-0000-4000-8000-000000000001'::uuid,
  'f1100001-0000-4000-8000-000000000001'::uuid,
  'f1400001-0000-4000-8000-000000000001'::uuid,
  'f1000001-0000-4000-8000-000000000001'::uuid,
  '[
    {"addressKey":"k-manual","addressText":"Manual Addr","levels":[{"level":0,"text":"Manual, PE"},{"level":1,"text":"Lima, PE"}]},
    {"addressKey":"k-exact-1","addressText":"Exact 1","levels":[{"level":0,"text":"Lima, PE"},{"level":1,"text":"lima, pe"}]},
    {"addressKey":"k-exact-2","addressText":"Exact 2","levels":[{"level":0,"text":" Lima, PE "},{"level":1,"text":"Peru"}]},
    {"addressKey":"k-miss","addressText":"Miss Addr","levels":[{"level":0,"text":"Miss, PE"}]}
  ]'::jsonb
);

-- 11.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__inspect ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid)$$
  ),
  '{
    "kind": "ok",
    "covered": [
      {"chainIndex": 0, "status": "found", "source": "manual"},
      {"chainIndex": 3, "status": "not_found", "source": "provider"}
    ],
    "submissions": [],
    "lookupCount": 0
  }'::jsonb,
  'inspect reports ordered covered chain indexes and zero job lookupCount without leaking prior workspace usage'
);

-- 12.
select is (
  pg_temp.error_as_role (
    'service_role',
    null,
    $$select public.geocoding_submissions__reserve ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[2], 2400)$$
  ),
  '22023:reservation_invalid',
  'non-canonical flat ordinal (2 instead of min ordinal 1) is rejected as invalid'
);

-- 13.
select is (
  pg_temp.error_as_role (
    'service_role',
    null,
    $$select public.geocoding_submissions__reserve ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[3], 2400)$$
  ),
  '22023:reservation_invalid',
  'text_ref belonging only to level 1 is rejected when reserving level 0'
);

-- 14.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0], 2400)$$
  ),
  '{"kind": "refresh"}'::jsonb,
  'reserving an already-covered chain text returns refresh with no row created'
);

-- 15 - 26: Reserve exact-text refs [1, 4] (proving "Lima, PE" and " Lima, PE "
-- are distinct dictionary entries), authorize, accept, repeat, conflict.
create temporary table counting_state (
  k text primary key,
  j jsonb
) on commit drop;

insert into counting_state
values (
  'res1',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[1, 4], 2400)$$
  )
);

-- 15.
select is (
  (select j ->> 'kind' from counting_state where k = 'res1'),
  'reserved',
  'exact distinct texts with whitespace differences reserve cleanly at min flat ordinals [1, 4]'
);

-- 16.
select is (
  (select j -> 'textRefs' from counting_state where k = 'res1'),
  '[1, 4]'::jsonb,
  'reserved textRefs preserve canonical dictionary ordinals in input order'
);

insert into counting_state
values (
  'auth1',
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__authorize ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res1')
    )
  )
);

-- 17.
select is (
  (select j ->> 'kind' from counting_state where k = 'auth1'),
  'dispatch',
  'first authorize transitions reserved to dispatching and returns dispatch'
);

-- 18.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__authorize ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res1')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'second authorize on dispatching submission never returns dispatch again'
);

-- 19.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'https://evil.example/batch/1')$$,
      (select j ->> 'submissionId' from counting_state where k = 'res1')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'URL-shaped provider batch ID is rejected without settling or charging'
);

insert into counting_state
values (
  'acc1',
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'batch_opaque_001')$$,
      (select j ->> 'submissionId' from counting_state where k = 'res1')
    )
  )
);

insert into counting_state
values (
  'acc1_repeat',
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'batch_opaque_001')$$,
      (select j ->> 'submissionId' from counting_state where k = 'res1')
    )
  )
);

-- 20.
select is (
  (select j ->> 'kind' from counting_state where k = 'acc1'),
  'accepted',
  'valid opaque batch ID settles dispatching submission as accepted'
);

-- 21.
select is (
  (select j from counting_state where k = 'acc1_repeat'),
  (select j from counting_state where k = 'acc1'),
  'repeating identical acceptance receipt returns identical receipt JSON'
);

-- 22.
select is (
  (
    select (u.lookup_count - 10) / 2
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  1,
  'repeated receipt charges once'
);

-- 23.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'batch_conflict_999')$$,
      (select j ->> 'submissionId' from counting_state where k = 'res1')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'conflicting batch ID on accepted submission returns reconciliation required'
);

-- 24.
select is (
  (
    select gs.provider_batch_id
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res1')
  ),
  'batch_opaque_001',
  'conflicting batch ID cannot overwrite the stored provider_batch_id'
);

-- 25.
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100001-0000-4000-8000-000000000001'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  12,
  'conflicting receipt does not charge again (10 prior + 2 accepted = 12)'
);

-- 26.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700001-0000-4000-8000-000000000001'::uuid, 'f1800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[1], 2400)$$
  ),
  '{"kind": "refresh"}'::jsonb,
  'already-accepted text_ref cannot be reserved again under a different batch split'
);

-- ============================================================================
-- 3. First-lookup vs pure-fallback & mixed-text arithmetic (27 - 39)
-- ============================================================================

-- ws2 (free = 500/mo): seed 500 used today so monthly_room = 0!
insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values ('f1100002-0000-4000-8000-000000000002'::uuid, (clock_timestamp() at time zone 'UTC')::date, 500);

-- Chains for job 2a on ds2a:
-- chain 0: lvl0="S0" (ref 0, first), lvl1="MixedL1" (ref 1),
--   lvl2="PureL2" (ref 2)
-- chain 1 (sparse start at lvl 1): lvl1="MixedL1" (ref 1, first),
--   lvl2="PureL2" (ref 2)
-- chain 2: lvl0="S2" (ref 5, first), lvl1="PureL1" (ref 6, pure fallback)
-- chain 3 (sparse start at lvl 2): lvl2="SparseL2First" (ref 7 -> FIRST!)
select pg_temp.seed_running_job (
  'f1700002-0000-4000-8000-000000000002'::uuid,
  'f1800002-0000-4000-8000-000000000002'::uuid,
  'f1100002-0000-4000-8000-000000000002'::uuid,
  'f1400002-0000-4000-8000-000000000002'::uuid,
  'f1000001-0000-4000-8000-000000000001'::uuid,
  '[
    {"addressKey":"c0","addressText":"C0","levels":[{"level":0,"text":"S0"},{"level":1,"text":"MixedL1"},{"level":2,"text":"PureL2"}]},
    {"addressKey":"c1","addressText":"C1","levels":[{"level":1,"text":"MixedL1"},{"level":2,"text":"PureL2"}]},
    {"addressKey":"c2","addressText":"C2","levels":[{"level":0,"text":"S2"},{"level":1,"text":"PureL1"}]},
    {"addressKey":"c3","addressText":"C3","levels":[{"level":2,"text":"SparseL2First"}]}
  ]'::jsonb
);

-- Seed accepted level-0 lookups and non-matching checkpoint results for S0 and
-- S2 so Section 3 exercises genuine eligible fallbacks rather than blocked
-- chains. Usage for ws2 is already accounted in workspaces__geocoding_usage.
insert into public.geocoding_submissions (
  job_id,
  dataset_id,
  workspace_id,
  sequence_no,
  level,
  text_refs,
  lookup_count,
  first_count,
  status,
  authorized_at,
  accepted_at,
  deadline_at,
  usage_date,
  provider_batch_id
)
values (
  'f1700002-0000-4000-8000-000000000002'::uuid,
  'f1400002-0000-4000-8000-000000000002'::uuid,
  'f1100002-0000-4000-8000-000000000002'::uuid,
  0,
  0,
  array[0, 5],
  2,
  2,
  'accepted',
  clock_timestamp() - interval '1 minute',
  clock_timestamp() - interval '1 minute',
  clock_timestamp() + interval '29 minutes',
  (clock_timestamp() at time zone 'UTC')::date,
  'batch_ws2_l0_seed'
);

update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object(
    'S0', jsonb_build_object('text', 'S0', 'isFound', false),
    'S2', jsonb_build_object('text', 'S2', 'isFound', false)
  )
)
where job_id = 'f1700002-0000-4000-8000-000000000002'::uuid;

-- 27. Monthly room is 0: mixed text [1] blocks with allowance_reached.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, 1::smallint, array[1], 2400)$$
  ),
  '{"kind": "allowance_reached"}'::jsonb,
  'mixed text shared with a sparse level-1 first lookup is blocked when monthly room is 0'
);

-- 28. Monthly room is 0: sparse level-2 first text [7] blocks with
-- allowance_reached.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, 2::smallint, array[7], 2400)$$
  ),
  '{"kind": "allowance_reached"}'::jsonb,
  'sparse level-2 chain first lookup consumes first budget and blocks at 0 monthly room'
);

-- 29. Monthly room is 0: requesting [1 (mixed), 6 (pure fallback)] defers
-- mixed [1] and reserves ONLY unrelated pure fallback [6] with first_count = 0.
insert into counting_state
values (
  'res_pure_fb',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, 1::smallint, array[1, 6], 2400)$$
  )
);

select is (
  (select j -> 'textRefs' from counting_state where k = 'res_pure_fb'),
  '[6]'::jsonb,
  'when monthly room is 0, mixed text is deferred while unrelated pure fallback proceeds'
);

-- 30.
select is (
  (
    select row(gs.lookup_count, gs.first_count)::text
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_pure_fb')
  ),
  '(1,0)',
  'pure fallback reservation records lookup_count = 1 and first_count = 0'
);

-- 31. Held fallback (lookup_count = 1) still reduces monthly room for sibling
-- dataset ds2b's first lookups. Lower ws2 usage to 499 so
-- monthly_room = 500 - 499 - 1(held) = 0.
update public.workspaces__geocoding_usage
set lookup_count = 499
where workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid;

select pg_temp.seed_running_job (
  'f1700022-0000-4000-8000-000000000022'::uuid,
  'f1800022-0000-4000-8000-000000000022'::uuid,
  'f1100002-0000-4000-8000-000000000002'::uuid,
  'f1400022-0000-4000-8000-000000000022'::uuid,
  'f1000001-0000-4000-8000-000000000001'::uuid,
  '[{"addressKey":"sib0","addressText":"Sib 0","levels":[{"level":0,"text":"Sib First"}]}]'::jsonb
);

select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700022-0000-4000-8000-000000000022'::uuid, 'f1800022-0000-4000-8000-000000000022'::uuid, 0::smallint, array[0], 2400)$$
  ),
  '{"kind": "allowance_reached"}'::jsonb,
  'held fallback on ds2a counts against workspace monthly room for ds2b first lookups'
);

-- 32. Authorize + settle pure fallback [6] as accepted; verify monthly usage
-- increased by 1 (500 total), and daily_room = 0 blocks even pure fallback.
do $$
begin
  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, %L::uuid, 2400)$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_pure_fb')
    )
  );

  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__settle ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, %L::uuid, 'accepted', 'batch_pure_fb_1')$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_pure_fb')
    )
  );
end;
$$;

select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  500,
  'accepted pure fallback is counted once in workspaces__geocoding_usage'
);

-- 33 - 34: Coverage drift on mixed text between reserve and authorize!
-- Temporarily lower ws2 usage to 499 (monthly_room = 1), reserve [1] (mixed
-- text, first_count = 1 because chain c1 is uncovered), then cover chain c1
-- manually so [1] becomes pure fallback (recomputed first_count = 0 != 1 while
-- chain c0 still keeps [1] eligible). Authorize must release and return
-- refresh.
update public.workspaces__geocoding_usage
set lookup_count = 499
where workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid;

insert into counting_state
values (
  'res_mixed_drift',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, 1::smallint, array[1], 2400)$$
  )
);

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source)
values ('f1100002-0000-4000-8000-000000000002'::uuid, 'f1400002-0000-4000-8000-000000000002'::uuid, 'c1', 'C1', 'found', -12.0, -77.0, 'Lima', 'manual');

-- 33.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__authorize ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, %L::uuid, 2400)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_mixed_drift')
    )
  ),
  '{"kind": "refresh"}'::jsonb,
  'authorize releases reservation when covering a chain changes recomputed first_count'
);

-- 34.
select is (
  (
    select gs.status
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_mixed_drift')
  ),
  'released',
  'first_count drift transitions the undispatched reservation to released'
);

-- Seed accepted level-1 submission and non-matching checkpoint result for
-- MixedL1 so chain c0 makes PureL2 ([2]) a genuine eligible level-2 fallback.
insert into public.geocoding_submissions (
  job_id,
  dataset_id,
  workspace_id,
  sequence_no,
  level,
  text_refs,
  lookup_count,
  first_count,
  status,
  authorized_at,
  accepted_at,
  deadline_at,
  usage_date,
  provider_batch_id
)
values (
  'f1700002-0000-4000-8000-000000000002'::uuid,
  'f1400002-0000-4000-8000-000000000002'::uuid,
  'f1100002-0000-4000-8000-000000000002'::uuid,
  (
    select coalesce(max(gs.sequence_no), -1) + 1
    from public.geocoding_submissions gs
    where gs.job_id = 'f1700002-0000-4000-8000-000000000002'::uuid
  ),
  1,
  array[1],
  1,
  0,
  'accepted',
  clock_timestamp() - interval '30 seconds',
  clock_timestamp() - interval '30 seconds',
  clock_timestamp() + interval '29 minutes',
  (clock_timestamp() at time zone 'UTC')::date,
  'batch_ws2_l1_mixed_seed'
);

update public.background_jobs__payloads
set state = jsonb_set(
  state,
  '{resultsByText,MixedL1}',
  jsonb_build_object('text', 'MixedL1', 'isFound', false)
)
where job_id = 'f1700002-0000-4000-8000-000000000002'::uuid;

-- 35. With ws2 usage at 500 and daily_ceiling = 512 (global used today =
-- 12 + 500 = 512), daily_room = 0: even eligible pure fallback [2] returns
-- daily_capacity_reached.
update public.workspaces__geocoding_usage
set lookup_count = 500
where workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid;

select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, 2::smallint, array[2], 512)$$
  ),
  '{"kind": "daily_capacity_reached"}'::jsonb,
  'zero daily room blocks pure fallback with daily_capacity_reached'
);

-- 36 - 39: First-before-fallback priority in same batch:
-- Lower ws2 usage to 499 (monthly_room = 1). Global used = 12 + 499 = 511.
-- Set daily_ceiling = 512 (daily_room = 1). Request [2 (pure fallback),
-- 7 (sparse level-2 first)]. First text [7] must be admitted BEFORE [2].
update public.workspaces__geocoding_usage
set lookup_count = 499
where workspace_id = 'f1100002-0000-4000-8000-000000000002'::uuid;

insert into counting_state
values (
  'res_priority',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, 2::smallint, array[2, 7], 512)$$
  )
);

-- 36.
select is (
  (select j -> 'textRefs' from counting_state where k = 'res_priority'),
  '[7]'::jsonb,
  'first text [7] is admitted before pure fallback [2] when only 1 daily slot remains'
);

-- 37.
select is (
  (
    select row(gs.lookup_count, gs.first_count)::text
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_priority')
  ),
  '(1,1)',
  'sparse level-2 first reservation records lookup_count = 1 and first_count = 1'
);

-- 38. Plan/room shrinkage before authorize: if daily_ceiling drops to 511
-- (daily_room excluding own hold = 0), authorize releases the reserved row
-- and returns refresh.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__authorize ('f1700002-0000-4000-8000-000000000002'::uuid, 'f1800002-0000-4000-8000-000000000002'::uuid, %L::uuid, 511)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_priority')
    )
  ),
  '{"kind": "refresh"}'::jsonb,
  'authorize releases reservation and returns refresh when daily room shrank'
);

-- 39.
select is (
  (
    select gs.status
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_priority')
  ),
  'released',
  'failed authorize revalidation marks the undispatched reservation released'
);

-- ============================================================================
-- 4. UTC yesterday, last month, rollover holds, and immutable bucket (40 - 49)
-- ============================================================================

-- Seed ws3 (free = 500/mo) with:
-- - previous UTC month usage: 480 (must be ignored for BOTH daily & monthly!)
-- - yesterday UTC usage: 1500 on ws1 (ignored for today's daily ceiling;
--   kept off ws3 so the test stays valid on day 1 of any month).
insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values
  ('f1100003-0000-4000-8000-000000000003'::uuid, (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '1 day')::date, 480),
  ('f1100001-0000-4000-8000-000000000001'::uuid, ((clock_timestamp() at time zone 'UTC')::date - interval '1 day')::date, 1500);

-- Seed a prior-day ambiguous hold (lookup_count = 30) on ws3 (different
-- dataset UUID) with reserved_at and authorized_at backdated to previous UTC
-- month: must still count against today's daily room and ws3's monthly room.
insert into public.geocoding_submissions (
  submission_id,
  job_id,
  dataset_id,
  workspace_id,
  sequence_no,
  level,
  text_refs,
  lookup_count,
  first_count,
  status,
  reserved_at,
  authorized_at,
  deadline_at
)
values (
  'f1900003-0000-4000-8000-000000000001'::uuid,
  'f1799903-0000-4000-8000-000000000001'::uuid,
  'f1499903-0000-4000-8000-000000000001'::uuid,
  'f1100003-0000-4000-8000-000000000003'::uuid,
  0,
  0,
  (select array_agg(i) from generate_series(0, 29) as i),
  30,
  30,
  'ambiguous',
  (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '2 days')::timestamptz,
  (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '2 days')::timestamptz,
  (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '2 days' + interval '30 minutes')::timestamptz
);

-- Seed today's usage on ws3 = 469 so monthly_room = 500 - 469 - 30 = 1.
insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values ('f1100003-0000-4000-8000-000000000003'::uuid, (clock_timestamp() at time zone 'UTC')::date, 469);

select pg_temp.seed_running_job (
  'f1700003-0000-4000-8000-000000000003'::uuid,
  'f1800003-0000-4000-8000-000000000003'::uuid,
  'f1100003-0000-4000-8000-000000000003'::uuid,
  'f1400003-0000-4000-8000-000000000003'::uuid,
  'f1000001-0000-4000-8000-000000000001'::uuid,
  '[
    {"addressKey":"u0","addressText":"U0","levels":[{"level":0,"text":"UTC Text 0"}]},
    {"addressKey":"u1","addressText":"U1","levels":[{"level":0,"text":"UTC Text 1"}]}
  ]'::jsonb
);

-- Today global load right now:
--   ws1 today = 12 (ws1 yesterday 1500 is IGNORED!)
--   ws2 today = 499
--   ws3 today = 469 (ws3 last month 480 is IGNORED!)
--   global held = 30 (old ambiguous hold on ws3!)
-- Total today global = 12 + 499 + 469 + 30 = 1010.
-- With daily_ceiling = 1015 (daily_room = 5) and ws3 monthly_room = 1,
-- requesting [0, 1] must trim to [0] (proving yesterday/last-month ignored AND
-- old ambiguous hold still deducted from monthly room!).
insert into counting_state
values (
  'res_utc',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700003-0000-4000-8000-000000000003'::uuid, 'f1800003-0000-4000-8000-000000000003'::uuid, 0::smallint, array[0, 1], 1015)$$
  )
);

-- 40.
select is (
  (select j -> 'textRefs' from counting_state where k = 'res_utc'),
  '[0]'::jsonb,
  'previous UTC month and UTC yesterday usage are ignored while prior-month ambiguous hold stays deducted'
);

-- 41. Prior-month ambiguous hold stays deducted from today's daily ceiling:
-- total global is 1010 + 1(reserved) = 1011, so ceiling 1011 leaves 0 room.
-- Check via ds2b (ws2 has 1 monthly room left): requesting [0] at ceiling
-- 1011 must hit daily_capacity_reached.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700022-0000-4000-8000-000000000022'::uuid, 'f1800022-0000-4000-8000-000000000022'::uuid, 0::smallint, array[0], 1011)$$
  ),
  '{"kind": "daily_capacity_reached"}'::jsonb,
  'prior-month ambiguous hold carries into today global daily ceiling without rollover release'
);

-- 42 - 45: Late acceptance of the old ambiguous hold (backdated to last month)
-- on today's new UTC day under America/Lima timezone:
-- Must stamp usage_date = current UTC date, add 30 to ws3 today (469 -> 499),
-- and NOT double-count (global load stays 1011)!
insert into counting_state
values (
  'reconcile_old_ambig',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reconcile ('f1900003-0000-4000-8000-000000000001'::uuid, 'accepted', 'batch_rollover_1')$$
  )
);

-- 42.
select is (
  (select j ->> 'kind' from counting_state where k = 'reconcile_old_ambig'),
  'accepted',
  'prior-month ambiguous hold settles cleanly as accepted on the new UTC day'
);

-- 43.
select is (
  (
    select gs.usage_date
    from public.geocoding_submissions gs
    where gs.submission_id = 'f1900003-0000-4000-8000-000000000001'::uuid
  ),
  (clock_timestamp() at time zone 'UTC')::date,
  'late acceptance under America/Lima stamps the current UTC date as usage_date'
);

-- 44.
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100003-0000-4000-8000-000000000003'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  499,
  'late acceptance converts carried hold into today UTC usage row (469 + 30 = 499)'
);

-- 45. Global daily load is STILL 1011 (12 + 499 + 499 + 1 reserved = 1011):
-- ceiling 1012 gives 1 slot on ds2b!
insert into counting_state
values (
  'res_after_convert',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700022-0000-4000-8000-000000000022'::uuid, 'f1800022-0000-4000-8000-000000000022'::uuid, 0::smallint, array[0], 1012)$$
  )
);

select is (
  (select j ->> 'kind' from counting_state where k = 'res_after_convert'),
  'reserved',
  'converting a carried hold into today accepted usage does not double-count daily capacity'
);

-- 46 - 49: Immutable charge bucket on retry across a later month!
-- Backdate an already-accepted row's usage_date to last month and repeat
-- reconcile with identical batch ID: usage_date stays last month and today's
-- usage row does NOT change!
update public.geocoding_submissions
set usage_date = (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '1 day')::date
where submission_id = 'f1900003-0000-4000-8000-000000000001'::uuid;

insert into counting_state
values (
  'reconcile_old_ambig_repeat',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reconcile ('f1900003-0000-4000-8000-000000000001'::uuid, 'accepted', 'batch_rollover_1')$$
  )
);

-- 46.
select is (
  (select j from counting_state where k = 'reconcile_old_ambig_repeat'),
  (select j from counting_state where k = 'reconcile_old_ambig'),
  'repeating identical acceptance on a later month returns the same receipt'
);

-- 47.
select is (
  (
    select gs.usage_date
    from public.geocoding_submissions gs
    where gs.submission_id = 'f1900003-0000-4000-8000-000000000001'::uuid
  ),
  (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '1 day')::date,
  'repeating identical acceptance keeps the original usage_date bucket immutable'
);

-- 48.
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100003-0000-4000-8000-000000000003'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  499,
  'repeating identical acceptance adds zero lookups to today UTC usage'
);

-- 49.
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100003-0000-4000-8000-000000000003'::uuid and
      u.usage_date = (date_trunc('month', clock_timestamp() at time zone 'UTC') - interval '1 day')::date
  ),
  480,
  'repeating identical acceptance adds zero lookups to the previous month usage row'
);

-- ============================================================================
-- 5. Dataset deletion & workspace deletion accounting invariants (50 - 59)
-- ============================================================================

-- Seed job on ds4 (ws4), reserve 2, authorize, settle accepted!
select pg_temp.seed_running_job (
  'f1700004-0000-4000-8000-000000000004'::uuid,
  'f1800004-0000-4000-8000-000000000004'::uuid,
  'f1100004-0000-4000-8000-000000000004'::uuid,
  'f1400004-0000-4000-8000-000000000004'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  '[
    {"addressKey":"v0","addressText":"V0","levels":[{"level":0,"text":"Vanish 0"}]},
    {"addressKey":"v1","addressText":"V1","levels":[{"level":0,"text":"Vanish 1"}]}
  ]'::jsonb
);

insert into counting_state
values (
  'res_ws4',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700004-0000-4000-8000-000000000004'::uuid, 'f1800004-0000-4000-8000-000000000004'::uuid, 0::smallint, array[0, 1], 2400)$$
  )
);

do $$
begin
  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize ('f1700004-0000-4000-8000-000000000004'::uuid, 'f1800004-0000-4000-8000-000000000004'::uuid, %L::uuid, 2400)$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_ws4')
    )
  );

  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__settle ('f1700004-0000-4000-8000-000000000004'::uuid, 'f1800004-0000-4000-8000-000000000004'::uuid, %L::uuid, 'accepted', 'batch_ws4_today')$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_ws4')
    )
  );
end;
$$;

-- Also seed a YESTERDAY accepted submission on ws4 (lookup_count = 50): must
-- NOT count against today's daily room even after ws4 is deleted!
insert into public.geocoding_submissions (
  job_id,
  dataset_id,
  workspace_id,
  sequence_no,
  level,
  text_refs,
  lookup_count,
  first_count,
  status,
  authorized_at,
  accepted_at,
  deadline_at,
  usage_date,
  provider_batch_id
)
values (
  'f1799904-0000-4000-8000-000000000004'::uuid,
  'f1400004-0000-4000-8000-000000000004'::uuid,
  'f1100004-0000-4000-8000-000000000004'::uuid,
  0,
  0,
  (select array_agg(i) from generate_series(0, 49) as i),
  50,
  50,
  'accepted',
  clock_timestamp() - interval '2 days',
  clock_timestamp() - interval '2 days',
  clock_timestamp() - interval '2 days' + interval '30 minutes',
  ((clock_timestamp() at time zone 'UTC')::date - interval '1 day')::date,
  'batch_ws4_yesterday'
);

-- Delete ds4 (dataset deletion must NOT refund usage or remove ledger row!).
delete from public.datasets where id = 'f1400004-0000-4000-8000-000000000004'::uuid;

-- 50.
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100004-0000-4000-8000-000000000004'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  2,
  'deleting the dataset does not refund accepted workspaces__geocoding_usage'
);

-- 51.
select is (
  (
    select gs.status
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_ws4')
  ),
  'accepted',
  'deleting the dataset preserves the accepted geocoding_submissions ledger row'
);

-- Now delete ws4 entirely! Its workspaces__geocoding_usage row cascades away,
-- while its geocoding_submissions rows survive.
delete from public.workspaces where id = 'f1100004-0000-4000-8000-000000000004'::uuid;

-- 52.
select is (
  (
    select count(*)::integer
    from public.workspaces__geocoding_usage u
    where u.workspace_id = 'f1100004-0000-4000-8000-000000000004'::uuid
  ),
  0,
  'deleting ws4 cascades away its workspaces__geocoding_usage rows'
);

-- 53.
select is (
  (
    select gs.status
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_ws4')
  ),
  'accepted',
  'deleting ws4 preserves its accepted geocoding_submissions row'
);

-- Compute exact global daily total today across all surviving + vanished:
--   ws1 today = 12
--   ws2 today = 499
--   ws3 today = 499
--   held = 1 (ds3 res_utc) + 1 (ds2b res_after_convert) = 2
--   vanished ws4 accepted today = 2 (ws4 yesterday 50 MUST NOT count!)
-- Total global today = 12 + 499 + 499 + 2 + 2 = 1014!
select pg_temp.seed_running_job (
  'f1700005-0000-4000-8000-000000000005'::uuid,
  'f1800005-0000-4000-8000-000000000005'::uuid,
  'f1100005-0000-4000-8000-000000000005'::uuid,
  'f1400005-0000-4000-8000-000000000005'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  '[
    {"addressKey":"o0","addressText":"O0","levels":[{"level":0,"text":"Obs 0"}]},
    {"addressKey":"o1","addressText":"O1","levels":[{"level":0,"text":"Obs 1"}]}
  ]'::jsonb
);

-- 54. At ceiling = 1014, daily_room = 0 (vanished ws4's 2 still count).
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, 0::smallint, array[0, 1], 1014)$$
  ),
  '{"kind": "daily_capacity_reached"}'::jsonb,
  'deleting ws4 does not reopen today global daily capacity'
);

-- 55. At ceiling = 1015, daily_room = 1 trims [0, 1] to [0] (proving vanished
-- ws4 counted once for today and its 50 from yesterday did not count).
insert into counting_state
values (
  'res_ws5',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, 0::smallint, array[0, 1], 1015)$$
  )
);

select is (
  (select j -> 'textRefs' from counting_state where k = 'res_ws5'),
  '[0]'::jsonb,
  'vanished workspace today accepted usage counts exactly once and yesterday usage does not count'
);

-- 56 - 59: Refusal & unknown verdict edge cases on settle.
-- 56. Refused with non-null batch ID rejected without mutation.
do $$
begin
  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 1015)$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_ws5')
    )
  );
end;
$$;

select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 'refused', 'unexpected_batch')$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_ws5')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'refused verdict with non-null batch ID returns reconciliation required without mutation'
);

-- 57. Unknown verdict returns reconciliation required without throwing.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 'bogus_verdict', null)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_ws5')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'unknown settle verdict returns reconciliation required instead of raising'
);

-- 58. Valid refused verdict transitions dispatching to refused with no charge.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 'refused', null)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_ws5')
    )
  ),
  '{"kind": "refused"}'::jsonb,
  'refused verdict with null batch ID settles dispatching submission as refused'
);

-- 59. Refused submission charged zero usage to ws5.
select is (
  (
    select coalesce(sum(u.lookup_count), 0)::integer
    from public.workspaces__geocoding_usage u
    where u.workspace_id = 'f1100005-0000-4000-8000-000000000005'::uuid
  ),
  0,
  'refused submission incurs zero charge in workspaces__geocoding_usage'
);

-- ============================================================================
-- 6. Polish checks, plan downgrade, cross-job, duplicate ID, 1,001 refs (60-74)
-- ============================================================================

-- 60. Refused row without deadline_at violates state consistency.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, deadline_at)
    values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[0], 1, 1, 'refused', clock_timestamp(), null)$$,
  '23514',
  null,
  'refused submission requires non-null deadline_at'
);

-- 61. 2D text_refs fails trigger with 23514 rather than 2202E.
select throws_ok (
  $$insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status)
    values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 0, 0, array[[0, 1]], 2, 2, 'reserved')$$,
  '23514',
  null,
  '2D text_refs array raises clean 23514 instead of 2202E'
);

-- 62. 2D p_text_refs in reserve raises clean 22023:reservation_invalid.
select is (
  pg_temp.error_as_role (
    'service_role',
    null,
    $$select public.geocoding_submissions__reserve ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, 0::smallint, array[[0, 1]], 2400)$$
  ),
  '22023:reservation_invalid',
  '2D p_text_refs in reserve raises clean 22023:reservation_invalid'
);

-- 63. JSON scalar expected_binding returns geocoding_settings_changed cleanly.
select is (
  public.background_jobs__lock_geocode_binding (
    'f1400005-0000-4000-8000-000000000005'::uuid,
    'f1100005-0000-4000-8000-000000000005'::uuid,
    '123'::jsonb
  ),
  'geocoding_settings_changed',
  'JSON scalar expected_binding returns geocoding_settings_changed cleanly'
);

-- 64. Cross-job authorize, settle, and claim_read_retry refuse job 1's
-- submission when invoked with job 5's claim.
select is (
  jsonb_build_object(
    'authorize', pg_temp.call_service_jsonb (
      format(
        $$select public.geocoding_submissions__authorize ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 2400)$$,
        (select j ->> 'submissionId' from counting_state where k = 'res1')
      )
    ) ->> 'kind',
    'settle', pg_temp.call_service_jsonb (
      format(
        $$select public.geocoding_submissions__settle ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 'accepted', 'batch_opaque_001')$$,
        (select j ->> 'submissionId' from counting_state where k = 'res1')
      )
    ) ->> 'kind',
    'retry', pg_temp.call_service_jsonb (
      format(
        $$select public.geocoding_submissions__claim_read_retry ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid)$$,
        (select j ->> 'submissionId' from counting_state where k = 'res1')
      )
    ) ->> 'kind'
  ),
  '{"authorize":"refresh","settle":"geocoding_reconciliation_required","retry":"exhausted"}'::jsonb,
  'cross-job authorize, settle, and claim_read_retry refuse another job submission'
);

-- 65 - 66: Plan downgrade between reserve and authorize on ws5!
-- Upgrade ws5 to active basic (5,000/mo), seed 500 used today, reserve [0, 1]
-- (first_count = 2), then cancel subscription (falls back to free = 500/mo ->
-- monthly room = 0!) -> authorize must release and return refresh!
insert into public.subscriptions (id, workspace_id, subscription_owner_id, feature_plan_type, subscription_status, max_seats_allowed)
values ('f1350005-0000-4000-8000-000000000005'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'basic', 'active', 5);

insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values ('f1100005-0000-4000-8000-000000000005'::uuid, (clock_timestamp() at time zone 'UTC')::date, 500);

insert into counting_state
values (
  'res_plan_drop',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, 0::smallint, array[0, 1], 5000)$$
  )
);

update public.subscriptions
set subscription_status = 'canceled'::public.subscriptions__status
where id = 'f1350005-0000-4000-8000-000000000005'::uuid;

-- 65.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__authorize ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 5000)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_plan_drop')
    )
  ),
  '{"kind": "refresh"}'::jsonb,
  'plan downgrade between reserve and authorize releases reservation and returns refresh'
);

-- 66. Duplicate provider_batch_id across two DIFFERENT submissions returns
-- reconciliation required without throwing unique violation or charging.
update public.subscriptions
set subscription_status = 'active'::public.subscriptions__status
where id = 'f1350005-0000-4000-8000-000000000005'::uuid;

insert into counting_state
values (
  'res_dup_bid',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, 0::smallint, array[0], 5000)$$
  )
);

do $$
begin
  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 5000)$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_dup_bid')
    )
  );
end;
$$;

select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__settle ('f1700005-0000-4000-8000-000000000005'::uuid, 'f1800005-0000-4000-8000-000000000005'::uuid, %L::uuid, 'accepted', 'batch_opaque_001')$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_dup_bid')
    )
  ),
  '{"kind": "geocoding_reconciliation_required"}'::jsonb,
  'reusing another submission provider_batch_id returns reconciliation required instead of raising'
);

-- 67. Duplicate provider_batch_id did not charge ws5 (still 500).
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'f1100005-0000-4000-8000-000000000005'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  500,
  'rejected duplicate provider_batch_id incurs zero usage charge'
);

-- 68. Public rpc_workspaces__get_geocoding_allowance reflects ws1 usage.
select is (
  (
    select pg_temp.error_as_role (
      'authenticated',
      'f1000001-0000-4000-8000-000000000001'::uuid,
      $$do $chk$
        declare
          v_row record;
        begin
          select * into strict v_row
          from public.rpc_workspaces__get_geocoding_allowance ('f1100001-0000-4000-8000-000000000001'::uuid);
          if v_row.monthly_allowance <> 500 or v_row.used_this_month < 12 then
            raise exception 'unexpected allowance';
          end if;
        end;
        $chk$;$$
    )
  ),
  'no error',
  'public rpc_workspaces__get_geocoding_allowance reflects accepted usage cleanly'
);

-- 69 - 74: Requesting 1,001 unique dictionary refs at one level selects the
-- first 1,000 cleanly, retries idempotently with 1,001 refs, reserves the
-- trailing 1 after acceptance, and still rejects > 10,000 refs.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values ('f1400055-0000-4000-8000-000000000055'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1300005-0000-4000-8000-000000000005'::uuid, 'DS5 Big', 'csv_file', false);

insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('f1555001-0000-4000-8000-000000000001'::uuid, 'f1400055-0000-4000-8000-000000000055'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1555002-0000-4000-8000-000000000002'::uuid, 'f1400055-0000-4000-8000-000000000055'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1555003-0000-4000-8000-000000000003'::uuid, 'f1400055-0000-4000-8000-000000000055'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1555004-0000-4000-8000-000000000004'::uuid, 'f1400055-0000-4000-8000-000000000055'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3);

insert into public.datasets__geocoding_bindings (id, workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at, updated_at)
values ('f1600055-0000-4000-8000-000000000055'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1400055-0000-4000-8000-000000000055'::uuid, array['f1555001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1555002-0000-4000-8000-000000000002'::uuid, 'f1555003-0000-4000-8000-000000000003'::uuid, 'f1555004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, '2026-12-20T10:00:06.123456Z'::timestamptz, '2026-12-20T10:00:06.123456Z'::timestamptz);

select pg_temp.seed_running_job (
  'f1700055-0000-4000-8000-000000000055'::uuid,
  'f1800055-0000-4000-8000-000000000055'::uuid,
  'f1100005-0000-4000-8000-000000000005'::uuid,
  'f1400055-0000-4000-8000-000000000055'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  (
    select jsonb_agg(
      jsonb_build_object(
        'addressKey', 'big-k-' || i::text,
        'addressText', 'Big ' || i::text,
        'levels', jsonb_build_array(
          jsonb_build_object('level', 0, 'text', 'Big Text ' || i::text)
        )
      )
      order by i
    )
    from generate_series(0, 1000) as i
  )
);

insert into counting_state
values (
  'res_1001',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700055-0000-4000-8000-000000000055'::uuid, 'f1800055-0000-4000-8000-000000000055'::uuid, 0::smallint, (select array_agg(i order by i) from generate_series(0, 1000) as i), 5000)$$
  )
);

-- 69.
select is (
  (select j ->> 'kind' from counting_state where k = 'res_1001'),
  'reserved',
  'requesting 1,001 valid refs reserves a batch cleanly without rejecting'
);

-- 70.
select is (
  (
    select jsonb_array_length(j -> 'textRefs')
    from counting_state
    where k = 'res_1001'
  ),
  1000,
  'requesting 1,001 refs caps the reserved batch at 1,000 texts'
);

-- 71.
select is (
  (
    select row((j -> 'textRefs' ->> 0)::integer, (j -> 'textRefs' ->> 999)::integer)::text
    from counting_state
    where k = 'res_1001'
  ),
  '(0,999)',
  'requesting 1,001 refs selects the first 1,000 in stable order (0..999)'
);

-- 72. Retrying reserve with all 1,001 refs returns the existing 1,000-ref
-- reservation idempotently without creating a second row.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700055-0000-4000-8000-000000000055'::uuid, 'f1800055-0000-4000-8000-000000000055'::uuid, 0::smallint, (select array_agg(i order by i) from generate_series(0, 1000) as i), 5000)$$
  ) ->> 'submissionId',
  (select j ->> 'submissionId' from counting_state where k = 'res_1001'),
  'retrying reserve with 1,001 refs idempotently returns the 1,000-ref hold'
);

-- 73. After accepting 0..999, reserving the remaining ref [1000] succeeds.
do $$
begin
  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__authorize ('f1700055-0000-4000-8000-000000000055'::uuid, 'f1800055-0000-4000-8000-000000000055'::uuid, %L::uuid, 5000)$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_1001')
    )
  );
  perform pg_temp.call_service_jsonb (
    format(
      $sql$select public.geocoding_submissions__settle ('f1700055-0000-4000-8000-000000000055'::uuid, 'f1800055-0000-4000-8000-000000000055'::uuid, %L::uuid, 'accepted', 'batch_big_1000')$sql$,
      (select j ->> 'submissionId' from counting_state where k = 'res_1001')
    )
  );
end;
$$;

select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700055-0000-4000-8000-000000000055'::uuid, 'f1800055-0000-4000-8000-000000000055'::uuid, 0::smallint, array[1000], 5000)$$
  ) -> 'textRefs',
  '[1000]'::jsonb,
  'reserving the remaining 1,001st text succeeds after the first 1,000 accept'
);

-- 74. Passing > 10,000 refs still fails cleanly with 22023:reservation_invalid.
select is (
  pg_temp.error_as_role (
    'service_role',
    null,
    $$select public.geocoding_submissions__reserve ('f1700055-0000-4000-8000-000000000055'::uuid, 'f1800055-0000-4000-8000-000000000055'::uuid, 0::smallint, (select array_agg(i order by i) from generate_series(0, 10000) as i), 5000)$$
  ),
  '22023:reservation_invalid',
  'requesting 10,001 refs is rejected with 22023:reservation_invalid'
);

-- ============================================================================
-- 7. Fallback chain eligibility at reserve and authorize (75 - 86)
-- ============================================================================

-- Seed four isolated datasets on ws5 (active basic plan = 5,000/mo) so each
-- eligibility scenario runs independently.
insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('f1400061-0000-4000-8000-000000000061'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1300005-0000-4000-8000-000000000005'::uuid, 'DS6A', 'csv_file', false),
  ('f1400062-0000-4000-8000-000000000062'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1300005-0000-4000-8000-000000000005'::uuid, 'DS6B', 'csv_file', false),
  ('f1400063-0000-4000-8000-000000000063'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1300005-0000-4000-8000-000000000005'::uuid, 'DS6C', 'csv_file', false),
  ('f1400064-0000-4000-8000-000000000064'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, 'f1300005-0000-4000-8000-000000000005'::uuid, 'DS6D', 'csv_file', false);

insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('f1561001-0000-4000-8000-000000000001'::uuid, 'f1400061-0000-4000-8000-000000000061'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1561002-0000-4000-8000-000000000002'::uuid, 'f1400061-0000-4000-8000-000000000061'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1561003-0000-4000-8000-000000000003'::uuid, 'f1400061-0000-4000-8000-000000000061'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1561004-0000-4000-8000-000000000004'::uuid, 'f1400061-0000-4000-8000-000000000061'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1562001-0000-4000-8000-000000000001'::uuid, 'f1400062-0000-4000-8000-000000000062'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1562002-0000-4000-8000-000000000002'::uuid, 'f1400062-0000-4000-8000-000000000062'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1562003-0000-4000-8000-000000000003'::uuid, 'f1400062-0000-4000-8000-000000000062'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1562004-0000-4000-8000-000000000004'::uuid, 'f1400062-0000-4000-8000-000000000062'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1563001-0000-4000-8000-000000000001'::uuid, 'f1400063-0000-4000-8000-000000000063'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1563002-0000-4000-8000-000000000002'::uuid, 'f1400063-0000-4000-8000-000000000063'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1563003-0000-4000-8000-000000000003'::uuid, 'f1400063-0000-4000-8000-000000000063'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1563004-0000-4000-8000-000000000004'::uuid, 'f1400063-0000-4000-8000-000000000063'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3),

  ('f1564001-0000-4000-8000-000000000001'::uuid, 'f1400064-0000-4000-8000-000000000064'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('f1564002-0000-4000-8000-000000000002'::uuid, 'f1400064-0000-4000-8000-000000000064'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'latitude', 'latitude', 'DOUBLE', 'DOUBLE', 'double', 1),
  ('f1564003-0000-4000-8000-000000000003'::uuid, 'f1400064-0000-4000-8000-000000000064'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'longitude', 'longitude', 'DOUBLE', 'DOUBLE', 'double', 2),
  ('f1564004-0000-4000-8000-000000000004'::uuid, 'f1400064-0000-4000-8000-000000000064'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'location_match', 'location_match', 'VARCHAR', 'VARCHAR', 'varchar', 3);

insert into public.datasets__geocoding_bindings (id, workspace_id, dataset_id, address_column_ids, country_code, language, latitude_column_id, longitude_column_id, match_column_id, consented_by, consented_at, updated_at)
values
  ('f1600061-0000-4000-8000-000000000061'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1400061-0000-4000-8000-000000000061'::uuid, array['f1561001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1561002-0000-4000-8000-000000000002'::uuid, 'f1561003-0000-4000-8000-000000000003'::uuid, 'f1561004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, '2026-12-20T10:01:01.123456Z'::timestamptz, '2026-12-20T10:01:01.123456Z'::timestamptz),
  ('f1600062-0000-4000-8000-000000000062'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1400062-0000-4000-8000-000000000062'::uuid, array['f1562001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1562002-0000-4000-8000-000000000002'::uuid, 'f1562003-0000-4000-8000-000000000003'::uuid, 'f1562004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, '2026-12-20T10:01:02.123456Z'::timestamptz, '2026-12-20T10:01:02.123456Z'::timestamptz),
  ('f1600063-0000-4000-8000-000000000063'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1400063-0000-4000-8000-000000000063'::uuid, array['f1563001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1563002-0000-4000-8000-000000000002'::uuid, 'f1563003-0000-4000-8000-000000000003'::uuid, 'f1563004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, '2026-12-20T10:01:03.123456Z'::timestamptz, '2026-12-20T10:01:03.123456Z'::timestamptz),
  ('f1600064-0000-4000-8000-000000000064'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 'f1400064-0000-4000-8000-000000000064'::uuid, array['f1564001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es', 'f1564002-0000-4000-8000-000000000002'::uuid, 'f1564003-0000-4000-8000-000000000003'::uuid, 'f1564004-0000-4000-8000-000000000004'::uuid, 'f1000002-0000-4000-8000-000000000002'::uuid, '2026-12-20T10:01:04.123456Z'::timestamptz, '2026-12-20T10:01:04.123456Z'::timestamptz);

-- 75 - 76: Manual correction of chain A before reserve leaves only blocked
-- chain B sharing SharedA -> reserve returns refresh with zero rows created.
select pg_temp.seed_running_job (
  'f1700061-0000-4000-8000-000000000061'::uuid,
  'f1800061-0000-4000-8000-000000000061'::uuid,
  'f1100005-0000-4000-8000-000000000005'::uuid,
  'f1400061-0000-4000-8000-000000000061'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  '[
    {"addressKey":"ea","addressText":"EA","levels":[{"level":0,"text":"A0"},{"level":1,"text":"SharedA"}]},
    {"addressKey":"eb","addressText":"EB","levels":[{"level":0,"text":"B0"},{"level":1,"text":"SharedA"}]}
  ]'::jsonb
);

insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id)
values ('f1700061-0000-4000-8000-000000000061'::uuid, 'f1400061-0000-4000-8000-000000000061'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 0, 0, array[0], 1, 1, 'accepted', clock_timestamp(), clock_timestamp(), clock_timestamp() + interval '30 minutes', (clock_timestamp() at time zone 'UTC')::date, 'batch_elig_61_l0');

update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object('A0', jsonb_build_object('text', 'A0', 'isFound', false))
)
where job_id = 'f1700061-0000-4000-8000-000000000061'::uuid;

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source)
values ('f1100005-0000-4000-8000-000000000005'::uuid, 'f1400061-0000-4000-8000-000000000061'::uuid, 'ea', 'EA', 'found', -12.0, -77.0, 'Manual A', 'manual');

-- 75.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700061-0000-4000-8000-000000000061'::uuid, 'f1800061-0000-4000-8000-000000000061'::uuid, 1::smallint, array[1], 10000)$$
  ),
  '{"kind": "refresh"}'::jsonb,
  'manual correction before reserve rejects fallback when only an untried chain shares the text'
);

-- 76.
select is (
  (
    select count(*)::integer
    from public.geocoding_submissions gs
    where gs.job_id = 'f1700061-0000-4000-8000-000000000061'::uuid and gs.level = 1
  ),
  0,
  'ineligible fallback reserve creates zero level-1 submission rows'
);

-- 77 - 79: Low-confidence (< 0.4) level-0 result enables reserve, then manual
-- correction before authorize releases reservation and returns refresh.
select pg_temp.seed_running_job (
  'f1700062-0000-4000-8000-000000000062'::uuid,
  'f1800062-0000-4000-8000-000000000062'::uuid,
  'f1100005-0000-4000-8000-000000000005'::uuid,
  'f1400062-0000-4000-8000-000000000062'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  '[
    {"addressKey":"ea","addressText":"EA","levels":[{"level":0,"text":"A0"},{"level":1,"text":"SharedB"}]},
    {"addressKey":"eb","addressText":"EB","levels":[{"level":0,"text":"B0"},{"level":1,"text":"SharedB"}]}
  ]'::jsonb
);

insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id)
values ('f1700062-0000-4000-8000-000000000062'::uuid, 'f1400062-0000-4000-8000-000000000062'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 0, 0, array[0], 1, 1, 'accepted', clock_timestamp(), clock_timestamp(), clock_timestamp() + interval '30 minutes', (clock_timestamp() at time zone 'UTC')::date, 'batch_elig_62_l0');

update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object(
    'A0', jsonb_build_object('text', 'A0', 'isFound', true, 'latitude', -12.0, 'longitude', -77.0, 'confidence', 0.35)
  )
)
where job_id = 'f1700062-0000-4000-8000-000000000062'::uuid;

insert into counting_state
values (
  'res_elig_62',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700062-0000-4000-8000-000000000062'::uuid, 'f1800062-0000-4000-8000-000000000062'::uuid, 1::smallint, array[1], 10000)$$
  )
);

-- 77.
select is (
  (select j ->> 'kind' from counting_state where k = 'res_elig_62'),
  'reserved',
  'level-0 low-confidence result (< 0.4) authorizes fallback reservation'
);

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source)
values ('f1100005-0000-4000-8000-000000000005'::uuid, 'f1400062-0000-4000-8000-000000000062'::uuid, 'ea', 'EA', 'found', -12.0, -77.0, 'Manual A', 'manual');

-- 78.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__authorize ('f1700062-0000-4000-8000-000000000062'::uuid, 'f1800062-0000-4000-8000-000000000062'::uuid, %L::uuid, 10000)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_elig_62')
    )
  ),
  '{"kind": "refresh"}'::jsonb,
  'manual correction between reserve and authorize returns refresh when only untried chain remains'
);

-- 79.
select is (
  (
    select gs.status
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_elig_62')
  ),
  'released',
  'authorize marks fallback reservation released when no eligible uncovered chain remains'
);

-- 80 - 82: Malformed state fails closed without 22P02, acceptable 0.4 match
-- blocks fallback, and genuinely eligible second chain C still dispatches once.
select pg_temp.seed_running_job (
  'f1700063-0000-4000-8000-000000000063'::uuid,
  'f1800063-0000-4000-8000-000000000063'::uuid,
  'f1100005-0000-4000-8000-000000000005'::uuid,
  'f1400063-0000-4000-8000-000000000063'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  '[
    {"addressKey":"ea","addressText":"EA","levels":[{"level":0,"text":"A0"},{"level":1,"text":"SharedC"}]},
    {"addressKey":"eb","addressText":"EB","levels":[{"level":0,"text":"B0"},{"level":1,"text":"SharedC"}]},
    {"addressKey":"ec","addressText":"EC","levels":[{"level":0,"text":"C0"},{"level":1,"text":"SharedC"}]}
  ]'::jsonb
);

insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id)
values ('f1700063-0000-4000-8000-000000000063'::uuid, 'f1400063-0000-4000-8000-000000000063'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 0, 0, array[0, 4], 2, 2, 'accepted', clock_timestamp(), clock_timestamp(), clock_timestamp() + interval '30 minutes', (clock_timestamp() at time zone 'UTC')::date, 'batch_elig_63_l0');

update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object(
    'A0', jsonb_build_object('text', 'A0', 'isFound', true, 'confidence', 'not-a-number'),
    'C0', jsonb_build_object('text', 'C0', 'isFound', true, 'confidence', 'not-a-number')
  )
)
where job_id = 'f1700063-0000-4000-8000-000000000063'::uuid;

-- 80.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700063-0000-4000-8000-000000000063'::uuid, 'f1800063-0000-4000-8000-000000000063'::uuid, 1::smallint, array[1], 10000)$$
  ),
  '{"kind": "refresh"}'::jsonb,
  'malformed non-numeric confidence in checkpoint state fails closed as refresh without cast error'
);

update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object(
    'A0', jsonb_build_object('text', 'A0', 'isFound', true, 'latitude', -12.0, 'longitude', -77.0, 'confidence', 0.4),
    'C0', jsonb_build_object('text', 'C0', 'isFound', true, 'latitude', -12.0, 'longitude', -77.0, 'confidence', 0.4)
  )
)
where job_id = 'f1700063-0000-4000-8000-000000000063'::uuid;

-- 81.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700063-0000-4000-8000-000000000063'::uuid, 'f1800063-0000-4000-8000-000000000063'::uuid, 1::smallint, array[1], 10000)$$
  ),
  '{"kind": "refresh"}'::jsonb,
  'acceptable level-0 confidence (>= 0.4) is not eligible for level-1 fallback'
);

update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object(
    'A0', jsonb_build_object('text', 'A0', 'isFound', false),
    'C0', jsonb_build_object('text', 'C0', 'isFound', false)
  )
)
where job_id = 'f1700063-0000-4000-8000-000000000063'::uuid;

insert into counting_state
values (
  'res_elig_63',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700063-0000-4000-8000-000000000063'::uuid, 'f1800063-0000-4000-8000-000000000063'::uuid, 1::smallint, array[1], 10000)$$
  )
);

insert into public.datasets__geocoded_addresses (workspace_id, dataset_id, address_key, address_text, status, latitude, longitude, matched_label, source)
values ('f1100005-0000-4000-8000-000000000005'::uuid, 'f1400063-0000-4000-8000-000000000063'::uuid, 'ea', 'EA', 'found', -12.0, -77.0, 'Manual A', 'manual');

-- 82.
select is (
  pg_temp.call_service_jsonb (
    format(
      $$select public.geocoding_submissions__authorize ('f1700063-0000-4000-8000-000000000063'::uuid, 'f1800063-0000-4000-8000-000000000063'::uuid, %L::uuid, 10000)$$,
      (select j ->> 'submissionId' from counting_state where k = 'res_elig_63')
    )
  ) ->> 'kind',
  'dispatch',
  'genuinely eligible second chain C still dispatches SharedC once after chain A is covered'
);

-- 83 - 84: Mixed-first accounting preserves is_first = true across uncovered
-- chains at level_pos = 0 alongside eligible fallback chains.
select pg_temp.seed_running_job (
  'f1700064-0000-4000-8000-000000000064'::uuid,
  'f1800064-0000-4000-8000-000000000064'::uuid,
  'f1100005-0000-4000-8000-000000000005'::uuid,
  'f1400064-0000-4000-8000-000000000064'::uuid,
  'f1000002-0000-4000-8000-000000000002'::uuid,
  '[
    {"addressKey":"ea","addressText":"EA","levels":[{"level":0,"text":"A0"},{"level":1,"text":"MixedD"}]},
    {"addressKey":"eb","addressText":"EB","levels":[{"level":1,"text":"MixedD"}]},
    {"addressKey":"ec","addressText":"EC","levels":[{"level":0,"text":"C0"},{"level":1,"text":"MixedD"}]}
  ]'::jsonb
);

insert into public.geocoding_submissions (job_id, dataset_id, workspace_id, sequence_no, level, text_refs, lookup_count, first_count, status, authorized_at, accepted_at, deadline_at, usage_date, provider_batch_id)
values ('f1700064-0000-4000-8000-000000000064'::uuid, 'f1400064-0000-4000-8000-000000000064'::uuid, 'f1100005-0000-4000-8000-000000000005'::uuid, 0, 0, array[0], 1, 1, 'accepted', clock_timestamp(), clock_timestamp(), clock_timestamp() + interval '30 minutes', (clock_timestamp() at time zone 'UTC')::date, 'batch_elig_64_l0');

update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object('A0', jsonb_build_object('text', 'A0', 'isFound', false))
)
where job_id = 'f1700064-0000-4000-8000-000000000064'::uuid;

insert into counting_state
values (
  'res_elig_64',
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700064-0000-4000-8000-000000000064'::uuid, 'f1800064-0000-4000-8000-000000000064'::uuid, 1::smallint, array[1], 10000)$$
  )
);

-- 83.
select is (
  (
    select row(gs.lookup_count, gs.first_count)::text
    from public.geocoding_submissions gs
    where gs.submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_elig_64')
  ),
  '(1,1)',
  'mixed-first level-1 ref preserves is_first = true (first_count = 1) alongside eligible fallback'
);

-- Cancel ws5 basic subscription so free allowance (500) <= used (500) =>
-- monthly_room = 0, then verify releasing res_elig_64 and re-reserving blocks
-- with allowance_reached because MixedD keeps is_first = true.
update public.geocoding_submissions
set status = 'released'
where submission_id = (select (j ->> 'submissionId')::uuid from counting_state where k = 'res_elig_64');

update public.subscriptions
set subscription_status = 'canceled'::public.subscriptions__status
where id = 'f1350005-0000-4000-8000-000000000005'::uuid;

-- 84.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700064-0000-4000-8000-000000000064'::uuid, 'f1800064-0000-4000-8000-000000000064'::uuid, 1::smallint, array[1], 10000)$$
  ),
  '{"kind": "allowance_reached"}'::jsonb,
  'mixed-first level-1 ref blocks with allowance_reached at zero monthly room even with eligible fallback'
);

-- 85 - 86: A saved non-matching result without an accepted ledger submission
-- for that prior-level text does not unlock level-1 fallback eligibility.
update public.background_jobs__payloads
set state = jsonb_build_object(
  'level', 1,
  'batches', '[]'::jsonb,
  'resultsByText', jsonb_build_object(
    'A0', jsonb_build_object('text', 'A0', 'isFound', false),
    'B0', jsonb_build_object('text', 'B0', 'isFound', false)
  )
)
where job_id = 'f1700061-0000-4000-8000-000000000061'::uuid;

-- 85.
select is (
  pg_temp.call_service_jsonb (
    $$select public.geocoding_submissions__reserve ('f1700061-0000-4000-8000-000000000061'::uuid, 'f1800061-0000-4000-8000-000000000061'::uuid, 1::smallint, array[1], 10000)$$
  ),
  '{"kind": "refresh"}'::jsonb,
  'saved miss without an accepted ledger submission cannot reserve level-1 fallback'
);

-- 86.
select is (
  (
    select count(*)::integer
    from public.geocoding_submissions gs
    where gs.job_id = 'f1700061-0000-4000-8000-000000000061'::uuid and gs.level = 1
  ),
  0,
  'saved miss without an accepted ledger submission creates zero level-1 rows'
);

select * from finish ();

rollback;
