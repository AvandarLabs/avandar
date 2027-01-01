\set ON_ERROR_STOP on

/**
 * Unit and contract tests for
 * `datasets__geocoded_addresses__upsert_provider_results`.
 *
 * Verifies:
 * - exact 3-argument signature with zero overloads and service-role-only
 *   execute grants,
 * - manual corrections win conflicts with `written = 0` and zero mutations,
 * - provider-only conflicts, `not_found` rows, mixed chunks, optional
 *   confidence/label rules, boundary coordinates, 2,000-byte multibyte keys,
 *   and 1,000-item chunks,
 * - atomic `22023 / location_invalid` rejection with zero partial writes,
 *   zero SQL detail or input echo, and zero usage changes on invalid inputs,
 * - claim fencing (`lost`) and stale binding (`stale`) short-circuiting.
 */
begin;

set search_path to extensions, public;

/**
 * Invokes `datasets__geocoded_addresses__upsert_provider_results` as
 * `service_role`, returning `{ok: true, result}` or
 * `{ok: false, state, hint, detail, message}`.
 */
create function pg_temp.upsert_as_service (
  p_job_id uuid,
  p_claim_id uuid,
  p_results jsonb
) returns jsonb language plpgsql as $$
declare
  v_result jsonb;
  v_state text;
  v_hint text;
  v_detail text;
  v_message text;
begin
  execute 'set local role service_role';
  begin
    v_result := public.datasets__geocoded_addresses__upsert_provider_results (
      p_job_id,
      p_claim_id,
      p_results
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
  return jsonb_build_object('ok', true, 'result', v_result);
end;
$$;

/**
 * Checks that an upsert error response matches `22023` / `location_invalid`,
 * carries no SQL detail, and never echoes `p_sentinel` if provided.
 */
create function pg_temp.is_clean_invalid (
  p_res jsonb,
  p_sentinel text default null
) returns boolean language sql as $$
  select
    (p_res ->> 'ok') = 'false' and
    (p_res ->> 'state') = '22023' and
    (p_res ->> 'hint') = 'location_invalid' and
    (p_res ->> 'detail') = '' and
    (
      p_sentinel is null or (
        position(p_sentinel in coalesce(p_res ->> 'message', '')) = 0 and
        position(p_sentinel in coalesce(p_res ->> 'detail', '')) = 0 and
        position(p_sentinel in coalesce(p_res ->> 'hint', '')) = 0
      )
    );
$$;

/** Runs a statement as `authenticated` or `anon` and returns its SQLSTATE. */
create function pg_temp.sqlstate_as_role (
  p_role text,
  p_user_id uuid,
  p_sql text
) returns text language plpgsql as $$
declare
  v_state text;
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
      get stacked diagnostics v_state = returned_sqlstate;
      execute 'reset role';
      return v_state;
  end;
  execute 'reset role';
  return 'no error';
end;
$$;

/** Builds one minimal chain object for payload seeding. */
create function pg_temp.chain_obj (
  p_key text,
  p_text text
) returns jsonb language sql as $$
  select jsonb_build_object(
    'addressKey', p_key,
    'addressText', p_text,
    'levels', jsonb_build_array(
      jsonb_build_object('level', 0, 'text', p_text || ', Peru')
    )
  );
$$;

/** Seeds a running `geocode_dataset` job with active claim and payload. */
create function pg_temp.seed_running_job (
  p_job_id uuid,
  p_claim_id uuid,
  p_dataset_id uuid,
  p_chains jsonb,
  p_override_updated_at text default null
) returns void language plpgsql as $$
declare
  v_binding public.datasets__geocoding_bindings;
  v_owner uuid;
  v_payload jsonb;
begin
  select *
  into strict v_binding
  from public.datasets__geocoding_bindings b
  where b.dataset_id = p_dataset_id;

  select ds.owner_id
  into strict v_owner
  from public.datasets ds
  where ds.id = p_dataset_id;

  v_payload := jsonb_build_object(
    'id', v_binding.id,
    'updatedAt', coalesce(
      p_override_updated_at,
      to_char(v_binding.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    ),
    'datasetId', v_binding.dataset_id,
    'workspaceId', v_binding.workspace_id,
    'addressColumnIds', to_jsonb(v_binding.address_column_ids),
    'countryCode', v_binding.country_code,
    'language', v_binding.language,
    'chains', p_chains
  );

  insert into public.background_jobs (
    id,
    workspace_id,
    created_by,
    job_type,
    dataset_id,
    status,
    progress_total,
    attempt_count,
    started_at,
    heartbeat_at
  )
  values (
    p_job_id,
    v_binding.workspace_id,
    v_owner,
    'geocode_dataset',
    p_dataset_id,
    'running',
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

-- Seed synthetic owner, workspace, datasets, columns, bindings, and jobs.
insert into auth.users (id, email, aud, role)
values ('b6000001-0000-4000-8000-000000000001'::uuid, 'upsert_owner@test.dev', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, slug)
values ('b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'upsert prov ws', 'upsert-prov-ws')
on conflict (id) do nothing;

insert into public.workspace_memberships (id, workspace_id, user_id)
values ('b6200001-0000-4000-8000-000000000001'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid)
on conflict (id) do nothing;

insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
values ('b6300001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6200001-0000-4000-8000-000000000001'::uuid, 'Upsert Owner', 'Upsert Owner')
on conflict (id) do nothing;

update public.workspace_memberships wm
set role_group_id = rg.id
from public.role_groups rg
where
  wm.workspace_id = 'b6100001-0000-4000-8000-000000000001'::uuid and
  rg.workspace_id = wm.workspace_id and
  rg.is_builtin and
  rg.name = 'Global Admin';

insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
values
  ('b6400001-0000-4000-8000-000000000001'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'b6300001-0000-4000-8000-000000000001'::uuid, 'Upsert Main', 'csv_file', false),
  ('b6400002-0000-4000-8000-000000000002'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'b6300001-0000-4000-8000-000000000001'::uuid, 'Upsert Bulk', 'csv_file', false),
  ('b6400003-0000-4000-8000-000000000003'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'b6300001-0000-4000-8000-000000000001'::uuid, 'Upsert Fence', 'csv_file', false)
on conflict (id) do nothing;

insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
values
  ('b6500001-0000-4000-8000-000000000001'::uuid, 'b6400001-0000-4000-8000-000000000001'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b6500002-0000-4000-8000-000000000002'::uuid, 'b6400002-0000-4000-8000-000000000002'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
  ('b6500003-0000-4000-8000-000000000003'::uuid, 'b6400003-0000-4000-8000-000000000003'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0)
on conflict (id) do nothing;

do $bind$
begin
  perform set_config('request.jwt.claims', '{"sub":"b6000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  perform public.rpc_datasets__save_geocoding_binding ('b6400001-0000-4000-8000-000000000001'::uuid, array['b6500001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es');
  perform public.rpc_datasets__save_geocoding_binding ('b6400002-0000-4000-8000-000000000002'::uuid, array['b6500002-0000-4000-8000-000000000002']::uuid[], 'pe', 'es');
  perform public.rpc_datasets__save_geocoding_binding ('b6400003-0000-4000-8000-000000000003'::uuid, array['b6500003-0000-4000-8000-000000000003']::uuid[], 'pe', 'es');
  execute 'reset role';
end;
$bind$;

-- Seed baseline daily usage to assert zero usage mutations on upsert calls.
insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
values (
  'b6100001-0000-4000-8000-000000000001'::uuid,
  (clock_timestamp() at time zone 'UTC')::date,
  7
);

-- Pre-seed existing manual and provider rows on ds1.
insert into public.datasets__geocoded_addresses (
  workspace_id,
  dataset_id,
  address_key,
  address_text,
  status,
  latitude,
  longitude,
  precision,
  matched_level,
  matched_label,
  confidence,
  source,
  updated_at
)
values
  ('b6100001-0000-4000-8000-000000000001'::uuid, 'b6400001-0000-4000-8000-000000000001'::uuid, 'manual-key', 'Manual Addr', 'found', 10.1, 20.2, null, null, 'User pin', null, 'manual', '2026-01-01T00:00:00Z'::timestamptz),
  ('b6100001-0000-4000-8000-000000000001'::uuid, 'b6400001-0000-4000-8000-000000000001'::uuid, 'prov-found-key', 'Provider Found Addr', 'found', 11.1, 21.2, 'street', 1, 'Old Street', 0.5, 'provider', '2026-01-02T00:00:00Z'::timestamptz),
  ('b6100001-0000-4000-8000-000000000001'::uuid, 'b6400001-0000-4000-8000-000000000001'::uuid, 'prov-not-found-key', 'Provider Not Found Addr', 'not_found', null, null, null, null, null, null, 'provider', '2026-01-02T00:00:00Z'::timestamptz),
  ('b6100001-0000-4000-8000-000000000001'::uuid, 'b6400001-0000-4000-8000-000000000001'::uuid, 'prov-to-not-found-key', 'Provider To Not Found', 'found', 12.1, 22.2, 'district', 2, 'Old Dist', 0.6, 'provider', '2026-01-02T00:00:00Z'::timestamptz),
  ('b6100001-0000-4000-8000-000000000001'::uuid, 'b6400001-0000-4000-8000-000000000001'::uuid, 'mixed-prov-key', 'Mixed Prov Addr', 'found', 1.0, 2.0, 'region', 2, 'Old Mixed', 0.3, 'provider', '2026-01-02T00:00:00Z'::timestamptz);

-- Seed job1 on ds1 with all test chains, including the 2,000-byte UTF-8 key.
select pg_temp.seed_running_job (
  'b6700001-0000-4000-8000-000000000001'::uuid,
  'b6800001-0000-4000-8000-000000000001'::uuid,
  'b6400001-0000-4000-8000-000000000001'::uuid,
  jsonb_build_array(
    pg_temp.chain_obj ('manual-key', 'Manual Addr'),
    pg_temp.chain_obj ('prov-found-key', 'Provider Found Addr'),
    pg_temp.chain_obj ('prov-not-found-key', 'Provider Not Found Addr'),
    pg_temp.chain_obj ('prov-to-not-found-key', 'Provider To Not Found'),
    pg_temp.chain_obj ('new-not-found-omitted', 'New Not Found Omitted'),
    pg_temp.chain_obj ('new-not-found-nulls', 'New Not Found Nulls'),
    pg_temp.chain_obj ('mixed-new-key', 'Mixed New Addr'),
    pg_temp.chain_obj ('mixed-prov-key', 'Mixed Prov Addr'),
    pg_temp.chain_obj ('lvl1-null-conf', 'Level 1 Null Conf'),
    pg_temp.chain_obj ('lvl2-absent-conf', 'Level 2 Absent Conf'),
    pg_temp.chain_obj ('lvl0-bounds-min', 'Level 0 Min Bounds'),
    pg_temp.chain_obj ('lvl0-bounds-max', 'Level 0 Max Bounds'),
    pg_temp.chain_obj ('label-null-key', 'Label Null Addr'),
    pg_temp.chain_obj ('label-absent-key', 'Label Absent Addr'),
    pg_temp.chain_obj ('label-verbatim-key', 'Label Verbatim Addr'),
    pg_temp.chain_obj (repeat('é', 1000), 'Exact 2000 Byte Key'),
    pg_temp.chain_obj ('atomic-valid-first', 'Atomic Valid First'),
    pg_temp.chain_obj ('atomic-valid-second', 'Atomic Valid Second'),
    pg_temp.chain_obj (chr(160), chr(160)),
    pg_temp.chain_obj (chr(8232), 'Unicode Key U2028'),
    pg_temp.chain_obj (chr(8195), 'Unicode Key U2003'),
    pg_temp.chain_obj ('unicode-text-u2028', chr(8232)),
    pg_temp.chain_obj ('unicode-text-u3000', chr(12288))
  )
);

-- Seed job2 on ds2 with 1,001 chains to test the 1,000 vs 1,001 chunk limit.
select pg_temp.seed_running_job (
  'b6700002-0000-4000-8000-000000000002'::uuid,
  'b6800002-0000-4000-8000-000000000002'::uuid,
  'b6400002-0000-4000-8000-000000000002'::uuid,
  (
    select jsonb_agg(pg_temp.chain_obj ('bulk-' || g.i::text, 'Bulk Addr ' || g.i::text) order by g.i)
    from generate_series(1, 1001) as g (i)
  )
);

-- Seed job3_queued (queued, no active claim) and job3_stale (stale updatedAt)
-- on ds3.
insert into public.background_jobs (id, workspace_id, created_by, job_type, dataset_id, status, progress_total)
values ('b6700003-0000-4000-8000-000000000003'::uuid, 'b6100001-0000-4000-8000-000000000001'::uuid, 'b6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', 'b6400003-0000-4000-8000-000000000003'::uuid, 'queued', 1);

insert into public.background_jobs__payloads (job_id, payload, state)
values ('b6700003-0000-4000-8000-000000000003'::uuid, '{}'::jsonb, '{}'::jsonb);

select pg_temp.seed_running_job (
  'b6700004-0000-4000-8000-000000000004'::uuid,
  'b6800004-0000-4000-8000-000000000004'::uuid,
  'b6400003-0000-4000-8000-000000000003'::uuid,
  jsonb_build_array(pg_temp.chain_obj ('stale-key', 'Stale Addr')),
  '2020-01-01T00:00:00.000000Z'
);

select plan (83);

-- ============================================================================
-- 1. Signature, zero overload, and service-role-only grants (1 - 6)
-- ============================================================================

-- 1.
select is (
  (
    select array_agg(pg_get_function_identity_arguments(p.oid) order by p.oid)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'datasets__geocoded_addresses__upsert_provider_results'
  ),
  array['p_job_id uuid, p_claim_id uuid, p_results jsonb'],
  'only the exact 3-argument claim-fenced upsert overload exists'
);

-- 2.
select is (
  (
    select p.pronargdefaults
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'datasets__geocoded_addresses__upsert_provider_results'
  ),
  0::smallint,
  'upsert_provider_results has no parameter defaults'
);

-- 3.
select ok (
  has_function_privilege ('service_role', 'public.datasets__geocoded_addresses__upsert_provider_results(uuid, uuid, jsonb)', 'execute'),
  'service_role can execute upsert_provider_results'
);

-- 4.
select is (
  (
    select count(*)::integer
    from unnest(array['public', 'anon', 'authenticated']) as r (role_name)
    where has_function_privilege (r.role_name, 'public.datasets__geocoded_addresses__upsert_provider_results(uuid, uuid, jsonb)', 'execute')
  ),
  0,
  'public, anon, and authenticated cannot execute upsert_provider_results'
);

-- 5.
select is (
  pg_temp.sqlstate_as_role (
    'authenticated',
    'b6000001-0000-4000-8000-000000000001'::uuid,
    $$select public.datasets__geocoded_addresses__upsert_provider_results ('b6700001-0000-4000-8000-000000000001'::uuid, 'b6800001-0000-4000-8000-000000000001'::uuid, '[]'::jsonb)$$
  ),
  '42501',
  'authenticated invocation is refused with insufficient_privilege'
);

-- 6.
select is (
  pg_temp.sqlstate_as_role (
    'anon',
    null,
    $$select public.datasets__geocoded_addresses__upsert_provider_results ('b6700001-0000-4000-8000-000000000001'::uuid, 'b6800001-0000-4000-8000-000000000001'::uuid, '[]'::jsonb)$$
  ),
  '42501',
  'anon invocation is refused with insufficient_privilege'
);

-- ============================================================================
-- 2. Manual precedence, provider conflicts, and mixed chunks (7 - 23)
-- ============================================================================

-- 7 & 8.
with call_res as (
  select pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'manual-key',
        'addressText', 'Manual Addr',
        'status', 'found',
        'latitude', -12.0464,
        'longitude', -77.0428,
        'precision', 'address',
        'matchedLevel', 0,
        'matchedLabel', 'Provider Attempt',
        'confidence', 0.99
      )
    )
  ) as res
)
select is ((select res -> 'result' ->> 'kind' from call_res), 'ok', 'manual conflict returns ok');

select is (
  (
    select (
      pg_temp.upsert_as_service (
        'b6700001-0000-4000-8000-000000000001'::uuid,
        'b6800001-0000-4000-8000-000000000001'::uuid,
        jsonb_build_array(
          jsonb_build_object(
            'addressKey', 'manual-key',
            'addressText', 'Manual Addr',
            'status', 'found',
            'latitude', -12.0464,
            'longitude', -77.0428,
            'precision', 'address',
            'matchedLevel', 0,
            'matchedLabel', 'Provider Attempt',
            'confidence', 0.99
          )
        )
      ) -> 'result' ->> 'written'
    )::integer
  ),
  0,
  'manual correction wins the conflict'
);

-- 9.
select is (
  (
    select
      a.source::text || '/' ||
      a.status::text || '/' ||
      a.latitude::text || '/' ||
      a.longitude::text || '/' ||
      coalesce(a.precision::text, 'null') || '/' ||
      coalesce(a.matched_level::text, 'null') || '/' ||
      coalesce(a.confidence::text, 'null') || '/' ||
      coalesce(a.matched_label, 'null') || '/' ||
      (a.updated_at = '2026-01-01T00:00:00Z'::timestamptz)::text
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'manual-key'
  ),
  'manual/found/10.1/20.2/null/null/null/User pin/true',
  'manual row keeps unchanged coordinates, label, metadata, source, and updated_at'
);

-- 10.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'prov-found-key',
        'addressText', 'Provider Found Addr',
        'status', 'found',
        'latitude', -12.11,
        'longitude', -77.03,
        'precision', 'address',
        'matchedLevel', 0,
        'matchedLabel', 'New Address',
        'confidence', 0.94
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 1}'::jsonb,
  'provider-only conflict updates cleanly with written = 1'
);

-- 11.
select is (
  (
    select
      a.workspace_id::text || '/' ||
      a.source::text || '/' ||
      a.status::text || '/' ||
      a.latitude::text || '/' ||
      a.longitude::text || '/' ||
      a.precision::text || '/' ||
      a.matched_level::text || '/' ||
      a.matched_label || '/' ||
      a.confidence::text
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'prov-found-key'
  ),
  'b6100001-0000-4000-8000-000000000001/provider/found/-12.11/-77.03/address/0/New Address/0.94',
  'updated provider row persists derived workspace, source, and new match fields'
);

-- 12.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'new-not-found-omitted',
        'addressText', 'New Not Found Omitted',
        'status', 'not_found'
      ),
      jsonb_build_object(
        'addressKey', 'new-not-found-nulls',
        'addressText', 'New Not Found Nulls',
        'status', 'not_found',
        'latitude', null,
        'longitude', null,
        'precision', null,
        'matchedLevel', null,
        'matchedLabel', null,
        'confidence', null
      ),
      jsonb_build_object(
        'addressKey', 'prov-to-not-found-key',
        'addressText', 'Provider To Not Found',
        'status', 'not_found'
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 3}'::jsonb,
  'valid not_found rows insert and overwrite existing provider rows cleanly'
);

-- 13.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses a
    where
      a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and
      a.address_key in ('new-not-found-omitted', 'new-not-found-nulls', 'prov-to-not-found-key') and
      a.status = 'not_found' and
      a.source = 'provider' and
      a.latitude is null and
      a.longitude is null and
      a.precision is null and
      a.matched_level is null and
      a.matched_label is null and
      a.confidence is null
  ),
  3,
  'all not_found rows clear coordinates, precision, level, label, and confidence'
);

-- 14.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'prov-not-found-key',
        'addressText', 'Provider Not Found Addr',
        'status', 'found',
        'latitude', -12.05,
        'longitude', -77.04,
        'precision', 'street',
        'matchedLevel', 0,
        'matchedLabel', 'Found Street',
        'confidence', 0.91
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 1}'::jsonb,
  'provider not_found row transitions to found cleanly'
);

-- 15.
select is (
  (
    select a.status::text || '/' || a.precision::text || '/' || a.matched_level::text || '/' || a.confidence::text
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'prov-not-found-key'
  ),
  'found/street/0/0.91',
  'transitioned provider row stores found match metadata'
);

-- 16.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'manual-key',
        'addressText', 'Manual Addr',
        'status', 'not_found'
      ),
      jsonb_build_object(
        'addressKey', 'mixed-new-key',
        'addressText', 'Mixed New Addr',
        'status', 'found',
        'latitude', -13.5319,
        'longitude', -71.9675,
        'precision', 'address',
        'matchedLevel', 0,
        'matchedLabel', 'Cusco Plaza',
        'confidence', 0.87
      ),
      jsonb_build_object(
        'addressKey', 'mixed-prov-key',
        'addressText', 'Mixed Prov Addr',
        'status', 'found',
        'latitude', -16.409,
        'longitude', -71.5375,
        'precision', 'district',
        'matchedLevel', 1,
        'matchedLabel', 'Arequipa',
        'confidence', 0.75
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 2}'::jsonb,
  'mixed chunk writes only new and provider rows and returns exact written count'
);

-- 17.
select is (
  (
    select a.source::text || '/' || a.status::text || '/' || a.matched_label
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'manual-key'
  ),
  'manual/found/User pin',
  'manual row inside mixed chunk is untouched even by a not_found overwrite attempt'
);

-- 18.
select is (
  (
    select a.source::text || '/' || a.matched_label
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'mixed-new-key'
  ),
  'provider/Cusco Plaza',
  'new row inside mixed chunk is inserted as provider'
);

-- 19.
select is (
  (
    select a.source::text || '/' || a.precision::text || '/' || a.matched_label
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'mixed-prov-key'
  ),
  'provider/district/Arequipa',
  'existing provider row inside mixed chunk is updated'
);

-- 20.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'lvl1-null-conf',
        'addressText', 'Level 1 Null Conf',
        'status', 'found',
        'latitude', -12.0,
        'longitude', -77.0,
        'precision', 'district',
        'matchedLevel', 1,
        'matchedLabel', 'District',
        'confidence', null
      ),
      jsonb_build_object(
        'addressKey', 'lvl2-absent-conf',
        'addressText', 'Level 2 Absent Conf',
        'status', 'found',
        'latitude', -12.0,
        'longitude', -77.0,
        'precision', 'region',
        'matchedLevel', 2,
        'matchedLabel', 'Region'
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 2}'::jsonb,
  'found with null or absent confidence at levels 1 and 2 succeeds'
);

-- 21.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', 'lvl0-bounds-min',
        'addressText', 'Level 0 Min Bounds',
        'status', 'found',
        'latitude', -90,
        'longitude', -180,
        'precision', 'district',
        'matchedLevel', 0,
        'confidence', 0
      ),
      jsonb_build_object(
        'addressKey', 'lvl0-bounds-max',
        'addressText', 'Level 0 Max Bounds',
        'status', 'found',
        'latitude', 90,
        'longitude', 180,
        'precision', 'region',
        'matchedLevel', 0,
        'confidence', 1
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 2}'::jsonb,
  'boundary coordinates (-90/-180, 90/180) and boundary confidences (0, 1) succeed'
);

-- 22.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object('addressKey', 'label-null-key', 'addressText', 'Label Null Addr', 'status', 'found', 'latitude', 0, 'longitude', 0, 'precision', 'street', 'matchedLevel', 0, 'matchedLabel', null),
      jsonb_build_object('addressKey', 'label-absent-key', 'addressText', 'Label Absent Addr', 'status', 'found', 'latitude', 0, 'longitude', 0, 'precision', 'street', 'matchedLevel', 0),
      jsonb_build_object('addressKey', 'label-verbatim-key', 'addressText', 'Label Verbatim Addr', 'status', 'found', 'latitude', 0, 'longitude', 0, 'precision', 'street', 'matchedLevel', 0, 'matchedLabel', '  Keep Spaces  ')
    )
  ) -> 'result',
  '{"kind": "ok", "written": 3}'::jsonb,
  'matchedLabel null, absent, and padded string variants all succeed'
);

-- 23.
select is (
  coalesce((select a.matched_label from public.datasets__geocoded_addresses a where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'label-null-key'), 'NULL') || ':' ||
  coalesce((select a.matched_label from public.datasets__geocoded_addresses a where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'label-absent-key'), 'NULL') || ':' ||
  coalesce((select a.matched_label from public.datasets__geocoded_addresses a where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = 'label-verbatim-key'), 'NULL'),
  'NULL:NULL:  Keep Spaces  ',
  'null and absent matchedLabel store null while string matchedLabel is preserved verbatim'
);

-- ============================================================================
-- 3. 2,000-byte multibyte key and 1,000 vs 1,001 chunk boundary (24 - 28)
-- ============================================================================

-- 24.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', repeat('é', 1000),
        'addressText', 'Exact 2000 Byte Key',
        'status', 'found',
        'latitude', -12.04,
        'longitude', -77.03,
        'precision', 'address',
        'matchedLevel', 0,
        'confidence', 0.8
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 1}'::jsonb,
  'valid 2,000-byte multibyte key succeeds'
);

-- 25.
select is (
  (
    select octet_length(a.address_key)
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and a.address_key = repeat('é', 1000)
  ),
  2000,
  '2,000-byte multibyte key is persisted verbatim'
);

-- 26.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700002-0000-4000-8000-000000000002'::uuid,
      'b6800002-0000-4000-8000-000000000002'::uuid,
      (
        select jsonb_agg(
          jsonb_build_object('addressKey', 'bulk-' || g.i::text, 'addressText', 'Bulk Addr ' || g.i::text, 'status', 'not_found')
          order by g.i
        )
        from generate_series(1, 1001) as g (i)
      )
    )
  ) and not exists (
    select 1
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400002-0000-4000-8000-000000000002'::uuid
  ),
  'chunk of 1,001 items raises 22023/location_invalid with zero writes'
);

-- 27.
select is (
  pg_temp.upsert_as_service (
    'b6700002-0000-4000-8000-000000000002'::uuid,
    'b6800002-0000-4000-8000-000000000002'::uuid,
    (
      select jsonb_agg(
        jsonb_build_object('addressKey', 'bulk-' || g.i::text, 'addressText', 'Bulk Addr ' || g.i::text, 'status', 'not_found')
        order by g.i
      )
      from generate_series(1, 1000) as g (i)
    )
  ) -> 'result',
  '{"kind": "ok", "written": 1000}'::jsonb,
  'chunk of 1,000 items succeeds with written = 1000'
);

-- 28.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses a
    where a.dataset_id = 'b6400002-0000-4000-8000-000000000002'::uuid
  ),
  1000,
  'chunk of 1,000 items persists all 1,000 rows'
);

-- ============================================================================
-- 4. Strict validation refusals, atomic rollback, zero echo/usage (29 - 69)
-- ============================================================================

-- 29.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service ('b6700001-0000-4000-8000-000000000001'::uuid, 'b6800001-0000-4000-8000-000000000001'::uuid, null)
  ),
  'null p_results is rejected cleanly'
);

-- 30.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service ('b6700001-0000-4000-8000-000000000001'::uuid, 'b6800001-0000-4000-8000-000000000001'::uuid, '{}'::jsonb)
  ),
  'non-array JSON object p_results is rejected cleanly'
);

-- 31.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service ('b6700001-0000-4000-8000-000000000001'::uuid, 'b6800001-0000-4000-8000-000000000001'::uuid, '[]'::jsonb)
  ),
  'empty array p_results is rejected cleanly'
);

-- 32.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service ('b6700001-0000-4000-8000-000000000001'::uuid, 'b6800001-0000-4000-8000-000000000001'::uuid, '[null]'::jsonb)
  ),
  'non-object element inside array is rejected cleanly'
);

-- 33.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found","source":"manual"}]'::jsonb
    )
  ),
  'unknown key source is rejected cleanly'
);

-- 34.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"address_key":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found"}]'::jsonb
    )
  ),
  'snake_case key is rejected cleanly'
);

-- 35.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(jsonb_build_object('addressKey', repeat('a', 2001), 'addressText', 'Too Long ASCII', 'status', 'not_found'))
    ),
    repeat('a', 32)
  ),
  '2,001-byte ASCII key is rejected cleanly without echoing input'
);

-- 36.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(jsonb_build_object('addressKey', repeat('é', 1000) || 'a', 'addressText', 'Too Long UTF8', 'status', 'not_found'))
    )
  ),
  '2,001-byte multibyte key is rejected cleanly'
);

-- 37.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"","addressText":"Atomic Valid First","status":"not_found"}]'::jsonb
    )
  ),
  'empty addressKey is rejected cleanly'
);

-- 38.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(jsonb_build_object('addressKey', E'\t\n', 'addressText', 'Atomic Valid First', 'status', 'not_found'))
    )
  ),
  'tabs and newlines only addressKey is rejected cleanly'
);

-- 39.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"","status":"not_found"}]'::jsonb
    )
  ),
  'empty addressText is rejected cleanly'
);

-- 40.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(jsonb_build_object('addressKey', 'atomic-valid-first', 'addressText', E'\t\n', 'status', 'not_found'))
    )
  ),
  'tabs and newlines only addressText is rejected cleanly'
);

-- 41.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"SENTINEL_UNLISTED_KEY_PROBE","addressText":"Unlisted Addr","status":"not_found"}]'::jsonb
    ),
    'SENTINEL_UNLISTED_KEY_PROBE'
  ),
  'addressKey absent from locked payload is rejected without echoing sentinel'
);

-- 42.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"SENTINEL_MISMATCH_TEXT_PROBE","status":"not_found"}]'::jsonb
    ),
    'SENTINEL_MISMATCH_TEXT_PROBE'
  ),
  'mismatched addressText for a valid payload key is rejected without echoing sentinel'
);

-- 43.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found"},{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found"}]'::jsonb
    )
  ),
  'duplicate addressKey in one chunk is rejected cleanly'
);

-- 44.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":90.0001,"longitude":0,"precision":"address","matchedLevel":0}]'::jsonb
    )
  ),
  'latitude above 90 is rejected cleanly'
);

-- 45.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":-90.0001,"longitude":0,"precision":"address","matchedLevel":0}]'::jsonb
    )
  ),
  'latitude below -90 is rejected cleanly'
);

-- 46.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":180.0001,"precision":"address","matchedLevel":0}]'::jsonb
    )
  ),
  'longitude above 180 is rejected cleanly'
);

-- 47.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":-180.0001,"precision":"address","matchedLevel":0}]'::jsonb
    )
  ),
  'longitude below -180 is rejected cleanly'
);

-- 48.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":1e500,"longitude":0,"precision":"address","matchedLevel":0}]'::jsonb
    )
  ) and pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":1e-500,"longitude":0,"precision":"address","matchedLevel":0}]'::jsonb
    )
  ),
  'overflow and underflow JSON numbers are rejected cleanly without native cast errors'
);

-- 49.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":"SENTINEL_BAD_LAT_PROBE","longitude":0,"precision":"address","matchedLevel":0}]'::jsonb
    ),
    'SENTINEL_BAD_LAT_PROBE'
  ),
  'string coordinate is rejected cleanly without echoing sentinel'
);

-- 50.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"SENTINEL_BAD_STATUS_PROBE"}]'::jsonb
    ),
    'SENTINEL_BAD_STATUS_PROBE'
  ),
  'invalid status is rejected cleanly without echoing sentinel'
);

-- 51.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"SENTINEL_BAD_PREC_PROBE","matchedLevel":0}]'::jsonb
    ),
    'SENTINEL_BAD_PREC_PROBE'
  ),
  'invalid precision is rejected cleanly without echoing sentinel'
);

-- 52.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":"0"}]'::jsonb
    )
  ),
  'string matchedLevel is rejected cleanly'
);

-- 53.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":1.5}]'::jsonb
    )
  ) and pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":0.0}]'::jsonb
    )
  ),
  'fractional and decimal matchedLevel values are rejected cleanly'
);

-- 54.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":3}]'::jsonb
    )
  ) and pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":-1}]'::jsonb
    )
  ),
  'out-of-range matchedLevel values are rejected cleanly'
);

-- 55.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":0,"matchedLabel":123}]'::jsonb
    )
  ),
  'non-string matchedLabel is rejected cleanly'
);

-- 56.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":0,"confidence":-0.01}]'::jsonb
    )
  ) and pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":0,"confidence":1.01}]'::jsonb
    )
  ) and pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"found","latitude":0,"longitude":0,"precision":"address","matchedLevel":0,"confidence":"0.5"}]'::jsonb
    )
  ),
  'out-of-range and non-numeric confidence values are rejected cleanly'
);

-- 57.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found","latitude":0,"longitude":0}]'::jsonb
    )
  ),
  'not_found carrying coordinates is rejected cleanly'
);

-- 58.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found","precision":"address"}]'::jsonb
    )
  ),
  'not_found carrying precision is rejected cleanly'
);

-- 59.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found","matchedLevel":0}]'::jsonb
    )
  ) and pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found","matchedLabel":"Oops"}]'::jsonb
    )
  ) and pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found","confidence":0.5}]'::jsonb
    )
  ),
  'not_found carrying matchedLevel, matchedLabel, or confidence is rejected cleanly'
);

-- 60.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'precision', 'address',
          'matchedLevel', 0,
          'confidence', 0.9
        ),
        jsonb_build_object(
          'addressKey', 'atomic-valid-second',
          'addressText', 'Atomic Valid Second',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'precision', 'invalid_prec',
          'matchedLevel', 0
        )
      )
    )
  ),
  'mixed valid and invalid chunk raises 22023/location_invalid'
);

-- 61.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'precision', 'address',
          'matchedLevel', 0
        ),
        jsonb_build_object(
          'addressKey', 'atomic-valid-second',
          'addressText', 'Atomic Valid Second',
          'status', 'found',
          'longitude', -77.0,
          'precision', 'address',
          'matchedLevel', 0
        )
      )
    ),
    'atomic-valid-second'
  ),
  'mixed chunk where found item omits latitude raises clean 22023/location_invalid without detail leak'
);

-- 62.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'precision', 'address',
          'matchedLevel', 0
        ),
        jsonb_build_object(
          'addressKey', 'atomic-valid-second',
          'addressText', 'Atomic Valid Second',
          'status', 'found',
          'latitude', -12.0,
          'precision', 'address',
          'matchedLevel', 0
        )
      )
    ),
    'atomic-valid-second'
  ),
  'mixed chunk where found item omits longitude raises clean 22023/location_invalid without detail leak'
);

-- 63.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'precision', 'address',
          'matchedLevel', 0
        ),
        jsonb_build_object(
          'addressKey', 'atomic-valid-second',
          'addressText', 'Atomic Valid Second',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'matchedLevel', 0
        )
      )
    ),
    'atomic-valid-second'
  ),
  'mixed chunk where found item omits precision raises clean 22023/location_invalid'
);

-- 64.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'precision', 'address',
          'matchedLevel', 0
        ),
        jsonb_build_object(
          'addressKey', 'atomic-valid-second',
          'addressText', 'Atomic Valid Second',
          'status', 'found',
          'latitude', -12.0,
          'longitude', -77.0,
          'precision', 'address'
        )
      )
    ),
    'atomic-valid-second'
  ),
  'mixed chunk where found item omits matchedLevel raises clean 22023/location_invalid'
);

-- 65.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        ),
        jsonb_build_object(
          'addressText', 'Atomic Valid Second',
          'status', 'not_found'
        )
      )
    )
  ),
  'mixed chunk where item omits addressKey raises clean 22023/location_invalid'
);

-- 66.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        ),
        jsonb_build_object(
          'addressKey', 'atomic-valid-second',
          'status', 'not_found'
        )
      )
    )
  ),
  'mixed chunk where item omits addressText raises clean 22023/location_invalid'
);

-- 67.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        ),
        jsonb_build_object(
          'addressKey', 'atomic-valid-second',
          'addressText', 'Atomic Valid Second'
        )
      )
    )
  ),
  'mixed chunk where item omits status raises clean 22023/location_invalid'
);

-- 68.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses a
    where
      a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and
      a.address_key in ('atomic-valid-first', 'atomic-valid-second')
  ),
  0,
  'invalid chunks are rejected atomically with zero partial rows written'
);

-- 69.
select is (
  (
    select u.lookup_count
    from public.workspaces__geocoding_usage u
    where
      u.workspace_id = 'b6100001-0000-4000-8000-000000000001'::uuid and
      u.usage_date = (clock_timestamp() at time zone 'UTC')::date
  ),
  7,
  'valid and invalid provider result upserts never mutate usage counters'
);

-- ============================================================================
-- 5. Fencing short-circuit checks (70 - 75)
-- ============================================================================

-- 70.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6899999-0000-4000-8000-000000000099'::uuid,
    '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found"}]'::jsonb
  ) -> 'result',
  '{"kind": "lost"}'::jsonb,
  'wrong claim_id returns lost with zero mutations'
);

-- 71.
select is (
  jsonb_build_object(
    'nullClaim', pg_temp.upsert_as_service ('b6700001-0000-4000-8000-000000000001'::uuid, null, '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found"}]'::jsonb) -> 'result' ->> 'kind',
    'nullJob', pg_temp.upsert_as_service (null, 'b6800001-0000-4000-8000-000000000001'::uuid, '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found"}]'::jsonb) -> 'result' ->> 'kind',
    'missingJob', pg_temp.upsert_as_service ('b6799999-0000-4000-8000-000000000099'::uuid, 'b6800001-0000-4000-8000-000000000001'::uuid, '[{"addressKey":"atomic-valid-first","addressText":"Atomic Valid First","status":"not_found"}]'::jsonb) -> 'result' ->> 'kind'
  ),
  '{"nullClaim": "lost", "nullJob": "lost", "missingJob": "lost"}'::jsonb,
  'null claim, null job, and missing job return lost'
);

-- 72.
select is (
  pg_temp.upsert_as_service (
    'b6700003-0000-4000-8000-000000000003'::uuid,
    'b6800003-0000-4000-8000-000000000003'::uuid,
    '[{"addressKey":"stale-key","addressText":"Stale Addr","status":"not_found"}]'::jsonb
  ) -> 'result',
  '{"kind": "lost"}'::jsonb,
  'queued job returns lost'
);

-- 73.
select is (
  pg_temp.upsert_as_service (
    'b6700004-0000-4000-8000-000000000004'::uuid,
    'b6800004-0000-4000-8000-000000000004'::uuid,
    '[{"addressKey":"stale-key","addressText":"Stale Addr","status":"not_found"}]'::jsonb
  ) -> 'result',
  '{"kind": "stale"}'::jsonb,
  'stale binding snapshot on running job returns stale with zero mutations'
);

-- 74.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6899999-0000-4000-8000-000000000099'::uuid,
    '[]'::jsonb
  ) -> 'result',
  '{"kind": "lost"}'::jsonb,
  'lost ownership short-circuits before result payload validation'
);

-- 75.
select is (
  pg_temp.upsert_as_service (
    'b6700004-0000-4000-8000-000000000004'::uuid,
    'b6800004-0000-4000-8000-000000000004'::uuid,
    '[]'::jsonb
  ) -> 'result',
  '{"kind": "stale"}'::jsonb,
  'stale binding short-circuits before result payload validation'
);

-- ============================================================================
-- 6. ASCII whitespace and non-breaking spaces in result text (76 - 78)
-- ============================================================================

-- 76.
select is (
  pg_temp.upsert_as_service (
    'b6700001-0000-4000-8000-000000000001'::uuid,
    'b6800001-0000-4000-8000-000000000001'::uuid,
    jsonb_build_array(
      jsonb_build_object(
        'addressKey', chr(160),
        'addressText', chr(160),
        'status', 'not_found'
      )
    )
  ) -> 'result',
  '{"kind": "ok", "written": 1}'::jsonb,
  'non-breaking space chr(160) addressKey and addressText succeed'
);

-- 77.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', E' \t\r\n' || chr(11) || E'\f',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        )
      )
    )
  ),
  'ASCII whitespace-only addressKey with vertical tab and form feed fails with location_invalid'
);

-- 78.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', E' \t\r\n' || chr(11) || E'\f',
          'status', 'not_found'
        )
      )
    )
  ),
  'ASCII whitespace-only addressText with vertical tab and form feed fails with location_invalid'
);

-- ============================================================================
-- 7. Storage-aligned Unicode blank checks in mixed chunks (79 - 83)
-- ============================================================================

-- 79.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        ),
        jsonb_build_object(
          'addressKey', chr(8232),
          'addressText', 'Unicode Key U2028',
          'status', 'not_found'
        )
      )
    )
  ),
  'mixed chunk with U+2028 addressKey fails atomically in Pass 1 with location_invalid'
);

-- 80.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        ),
        jsonb_build_object(
          'addressKey', chr(8195),
          'addressText', 'Unicode Key U2003',
          'status', 'not_found'
        )
      )
    )
  ),
  'mixed chunk with U+2003 addressKey fails atomically in Pass 1 with location_invalid'
);

-- 81.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        ),
        jsonb_build_object(
          'addressKey', 'unicode-text-u2028',
          'addressText', chr(8232),
          'status', 'not_found'
        )
      )
    )
  ),
  'mixed chunk with U+2028 addressText fails atomically in Pass 1 with location_invalid'
);

-- 82.
select ok (
  pg_temp.is_clean_invalid (
    pg_temp.upsert_as_service (
      'b6700001-0000-4000-8000-000000000001'::uuid,
      'b6800001-0000-4000-8000-000000000001'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'addressKey', 'atomic-valid-first',
          'addressText', 'Atomic Valid First',
          'status', 'not_found'
        ),
        jsonb_build_object(
          'addressKey', 'unicode-text-u3000',
          'addressText', chr(12288),
          'status', 'not_found'
        )
      )
    )
  ),
  'mixed chunk with U+3000 addressText fails atomically in Pass 1 with location_invalid'
);

-- 83.
select is (
  (
    select count(*)::integer
    from public.datasets__geocoded_addresses a
    where
      a.dataset_id = 'b6400001-0000-4000-8000-000000000001'::uuid and
      a.address_key in (
        'atomic-valid-first',
        chr(8232),
        chr(8195),
        'unicode-text-u2028',
        'unicode-text-u3000'
      )
  ),
  0,
  'Unicode blank mixed chunk rejections commit zero rows'
);

select * from finish ();

rollback;
