\set ON_ERROR_STOP on

/**
 * Two-session concurrency verification for claim-fenced provider result
 * writes, manual corrections, and binding, schema, and claim races.
 *
 * Uses committed synthetic fixtures through `dblink`, 5-second statement
 * timeouts, deterministic `pg_locks` barriers (never bare sleep), and
 * exception-safe cleanup and disconnect to prove both commit orders across:
 * - real `rpc_datasets__set_manual_location` vs
 *   `datasets__geocoded_addresses__upsert_provider_results`,
 * - country change save, reordered inputs save, and language-only save at
 *   reserve, authorize, in flight, and between chunks (both commit orders),
 * - fresh snapshot run after waiting behind a rolled-back or language save,
 * - input column deletion, input column dataset move, and input column
 *   workspace move,
 * - output column deletion cascade (both commit orders, no deadlock),
 * - remove and recreate binding with a new ID carrying identical values,
 * - expired claim takeover, same-attempt replacement claim, cancelled job
 *   (both commit orders preserving committed rows), deleted job, and
 *   mismatched job, workspace, and dataset checks.
 */
begin;

set search_path to extensions, public;

create extension if not exists dblink with schema extensions;

/** Builds a connection string to the current database for `dblink`. */
create function pg_temp.connection_string () returns text language sql as $$
  select format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(),
    host(inet_server_addr()),
    inet_server_port()
  );
$$;

/** Returns SQL removing all committed synthetic fixtures for this suite. */
create function pg_temp.fixture_cleanup_sql () returns text language sql as $$
  select $cleanup$
    do $gc$
    begin
      if to_regclass('public.geocoding_submissions') is not null then
        execute $q$
          delete from public.geocoding_submissions
          where workspace_id in (
            'a6100001-0000-4000-8000-000000000001'::uuid,
            'a6100002-0000-4000-8000-000000000002'::uuid
          )
        $q$;
      end if;
    end;
    $gc$;
    delete from public.subscriptions
    where workspace_id in (
      'a6100001-0000-4000-8000-000000000001'::uuid,
      'a6100002-0000-4000-8000-000000000002'::uuid
    );
    delete from public.workspaces
    where id in (
      'a6100001-0000-4000-8000-000000000001'::uuid,
      'a6100002-0000-4000-8000-000000000002'::uuid
    );
    delete from public.usage_analytics_events
    where user_id = 'a6000001-0000-4000-8000-000000000001'::uuid;
    delete from auth.users
    where id = 'a6000001-0000-4000-8000-000000000001'::uuid;
  $cleanup$;
$$;

/**
 * Waits until `p_pid` holds an ungranted lock entry in `pg_locks` or the
 * async `p_conn` query finishes early.
 */
create function pg_temp.wait_for_lock (p_conn text, p_pid integer) returns boolean language plpgsql as $$
declare
  v_deadline timestamptz := clock_timestamp() + interval '4 seconds';
begin
  loop
    if exists (
      select 1
      from pg_locks l
      where l.pid = p_pid and not l.granted
    ) then
      return true;
    end if;

    if dblink_is_busy (p_conn) = 0 then
      return false;
    end if;

    if clock_timestamp() > v_deadline then
      raise exception 'Timed out waiting for pid % on % to block on a lock', p_pid, p_conn;
    end if;

    perform pg_sleep(0.01);
  end loop;
end;
$$;

/** Drains an async dblink query returning one jsonb column. */
create function pg_temp.drain_jsonb (p_conn text) returns jsonb language plpgsql as $$
declare
  v_result jsonb;
  v_val jsonb;
begin
  loop
    select r.val
    into v_val
    from dblink_get_result (p_conn) as r (val jsonb);

    exit when not found;
    if v_result is null then
      v_result := v_val;
    end if;
  end loop;
  return v_result;
end;
$$;

/** Returns SQL installing remote helper functions on a worker session. */
create function pg_temp.install_session_helpers_sql () returns text language sql as $$
  select $helpers$
    create function pg_temp.run_set_manual (
      p_user_id uuid,
      p_dataset_id uuid,
      p_key text,
      p_text text,
      p_lat double precision,
      p_lng double precision,
      p_label text
    ) returns jsonb language plpgsql as $fn$
    declare
      v_row public.datasets__geocoded_addresses;
    begin
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
        true
      );
      execute 'set local role authenticated';
      v_row := public.rpc_datasets__set_manual_location (
        p_dataset_id,
        p_key,
        p_text,
        p_lat,
        p_lng,
        p_label
      );
      execute 'reset role';
      return jsonb_build_object(
        'kind', 'manual_ok',
        'source', v_row.source::text,
        'latitude', v_row.latitude,
        'longitude', v_row.longitude,
        'matchedLabel', v_row.matched_label
      );
    end;
    $fn$;

    create function pg_temp.run_save_binding (
      p_user_id uuid,
      p_dataset_id uuid,
      p_col_ids uuid[],
      p_country text,
      p_lang text
    ) returns jsonb language plpgsql as $fn$
    declare
      v_binding public.datasets__geocoding_bindings;
    begin
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
        true
      );
      execute 'set local role authenticated';
      v_binding := public.rpc_datasets__save_geocoding_binding (
        p_dataset_id,
        p_col_ids,
        p_country,
        p_lang
      );
      execute 'reset role';
      return jsonb_build_object(
        'kind', 'saved',
        'bindingId', v_binding.id,
        'countryCode', v_binding.country_code,
        'language', v_binding.language
      );
    end;
    $fn$;

    create function pg_temp.run_start_job (
      p_user_id uuid,
      p_dataset_id uuid,
      p_chains jsonb,
      p_expected_binding jsonb
    ) returns jsonb language plpgsql as $fn$
    declare
      v_job_id uuid;
    begin
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
        true
      );
      execute 'set local role authenticated';
      v_job_id := public.rpc_background_jobs__start_geocode_dataset (
        p_dataset_id,
        p_chains,
        p_expected_binding
      );
      execute 'reset role';
      return jsonb_build_object('kind', 'started', 'jobId', v_job_id);
    end;
    $fn$;

    create function pg_temp.run_cancel (
      p_user_id uuid,
      p_job_id uuid
    ) returns jsonb language plpgsql as $fn$
    begin
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
        true
      );
      execute 'set local role authenticated';
      perform public.rpc_background_jobs__cancel (p_job_id);
      execute 'reset role';
      return '{"kind": "cancelled"}'::jsonb;
    end;
    $fn$;

    create function pg_temp.run_delete_output_column (
      p_dataset_id uuid
    ) returns jsonb language plpgsql as $fn$
    begin
      delete from public.dataset_columns
      where id = (
        select b.latitude_column_id
        from public.datasets__geocoding_bindings b
        where b.dataset_id = p_dataset_id
      );
      return '{"kind": "output_deleted"}'::jsonb;
    end;
    $fn$;

    create function pg_temp.run_delete_input_and_output_columns (
      p_dataset_id uuid,
      p_input_col_id uuid
    ) returns jsonb language plpgsql as $fn$
    declare
      v_lat_col_id uuid;
      v_deleted integer;
    begin
      select b.latitude_column_id
      into strict v_lat_col_id
      from public.datasets__geocoding_bindings b
      where b.dataset_id = p_dataset_id;

      delete from public.dataset_columns
      where id in (p_input_col_id, v_lat_col_id);

      get diagnostics v_deleted = row_count;
      return jsonb_build_object(
        'kind', 'multi_deleted',
        'deleted', v_deleted
      );
    end;
    $fn$;

    create function pg_temp.run_recreate_binding (
      p_user_id uuid,
      p_dataset_id uuid,
      p_col_ids uuid[],
      p_country text,
      p_lang text
    ) returns jsonb language plpgsql as $fn$
    declare
      v_binding public.datasets__geocoding_bindings;
    begin
      delete from public.dataset_columns
      where id = (
        select b.latitude_column_id
        from public.datasets__geocoding_bindings b
        where b.dataset_id = p_dataset_id
      );
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
        true
      );
      execute 'set local role authenticated';
      v_binding := public.rpc_datasets__save_geocoding_binding (
        p_dataset_id,
        p_col_ids,
        p_country,
        p_lang
      );
      execute 'reset role';
      return jsonb_build_object('kind', 'recreated', 'bindingId', v_binding.id);
    end;
    $fn$;
  $helpers$;
$$;

create temporary table bind_conc_results (
  scenario text primary key,
  blocked boolean not null,
  a_json jsonb,
  b_json jsonb,
  row_count integer,
  detail text
) on commit drop;

do $race$
declare
  v_conn text := pg_temp.connection_string ();
  v_setup_connected boolean := false;
  v_a_connected boolean := false;
  v_b_connected boolean := false;
  v_b_pid integer;
  v_blocked boolean;
  v_a jsonb;
  v_b jsonb;
  v_cnt integer;
  v_detail text;
  v_sub_id uuid;
  v_old_binding_id uuid;
  v_claim_new uuid;
  v_fresh_job_id uuid;
  v_fresh_claim_id uuid;
  v_snap jsonb;
  v_chains jsonb := '[{"addressKey":"k1","addressText":"Addr 1","levels":[{"level":0,"text":"Addr 1, Peru"}]},{"addressKey":"k2","addressText":"Addr 2","levels":[{"level":0,"text":"Addr 2, Peru"}]}]'::jsonb;
  v_r1 jsonb := '[{"addressKey":"k1","addressText":"Addr 1","status":"found","latitude":-12.01,"longitude":-77.01,"precision":"address","matchedLevel":0,"matchedLabel":"Prov 1","confidence":0.95}]'::jsonb;
  v_r2 jsonb := '[{"addressKey":"k2","addressText":"Addr 2","status":"found","latitude":-12.02,"longitude":-77.02,"precision":"street","matchedLevel":0,"matchedLabel":"Prov 2","confidence":0.90}]'::jsonb;
  v_r12 jsonb := '[{"addressKey":"k1","addressText":"Addr 1","status":"found","latitude":-12.11,"longitude":-77.11,"precision":"address","matchedLevel":0,"matchedLabel":"Prov 1 Again","confidence":0.96},{"addressKey":"k2","addressText":"Addr 2","status":"found","latitude":-12.02,"longitude":-77.02,"precision":"street","matchedLevel":0,"matchedLabel":"Prov 2","confidence":0.90}]'::jsonb;
begin
  perform dblink_connect ('setup', v_conn);
  v_setup_connected := true;

  perform dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());

  -- Seed synthetic owner, two workspaces, 20 datasets, columns, bindings,
  -- and running jobs so each concurrency scenario runs in isolation.
  perform dblink_exec ('setup', $setup$
    insert into auth.users (id, email, aud, role)
    values ('a6000001-0000-4000-8000-000000000001'::uuid, 'bind_conc_owner@test.dev', 'authenticated', 'authenticated');

    insert into public.workspaces (id, owner_id, name, slug)
    values
      ('a6100001-0000-4000-8000-000000000001'::uuid, 'a6000001-0000-4000-8000-000000000001'::uuid, 'bind conc ws1', 'bind-conc-ws1'),
      ('a6100002-0000-4000-8000-000000000002'::uuid, 'a6000001-0000-4000-8000-000000000001'::uuid, 'bind conc ws2', 'bind-conc-ws2');

    insert into public.workspace_memberships (id, workspace_id, user_id)
    values
      ('a6200001-0000-4000-8000-000000000001'::uuid, 'a6100001-0000-4000-8000-000000000001'::uuid, 'a6000001-0000-4000-8000-000000000001'::uuid),
      ('a6200002-0000-4000-8000-000000000002'::uuid, 'a6100002-0000-4000-8000-000000000002'::uuid, 'a6000001-0000-4000-8000-000000000001'::uuid);

    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
    values
      ('a6300001-0000-4000-8000-000000000001'::uuid, 'a6000001-0000-4000-8000-000000000001'::uuid, 'a6100001-0000-4000-8000-000000000001'::uuid, 'a6200001-0000-4000-8000-000000000001'::uuid, 'O1', 'O1'),
      ('a6300002-0000-4000-8000-000000000002'::uuid, 'a6000001-0000-4000-8000-000000000001'::uuid, 'a6100002-0000-4000-8000-000000000002'::uuid, 'a6200002-0000-4000-8000-000000000002'::uuid, 'O2', 'O2');

    update public.workspace_memberships wm
    set role_group_id = rg.id
    from public.role_groups rg
    where
      wm.workspace_id in (
        'a6100001-0000-4000-8000-000000000001'::uuid,
        'a6100002-0000-4000-8000-000000000002'::uuid
      ) and
      rg.workspace_id = wm.workspace_id and
      rg.is_builtin and
      rg.name = 'Global Admin';

    -- Basic plan (5,000/mo) so monthly allowance never interferes.
    insert into public.subscriptions (id, workspace_id, subscription_owner_id, feature_plan_type, subscription_status, max_seats_allowed)
    values ('a6350001-0000-4000-8000-000000000001'::uuid, 'a6100001-0000-4000-8000-000000000001'::uuid, 'a6000001-0000-4000-8000-000000000001'::uuid, 'basic', 'active', 5);

    -- Datasets:
    -- 01: manual vs provider (both commit orders)
    -- 02: country save at reserve
    -- 03: country save at authorize
    -- 04: country save in flight / between chunks (save wins)
    -- 05: country save (writer wins before save)
    -- 06: reordered inputs save (save wins across reserve/authorize/chunk2)
    -- 07: reordered inputs save (writer wins before save)
    -- 08: language-only save (preserves prior rows + fresh snapshot after wait)
    -- 09: input column deletion
    -- 10: input column move to spare dataset (19)
    -- 11: input column move to ws2
    -- 12: output column cascade (delete wins)
    -- 13: output column cascade (writer wins before delete)
    -- 14: remove and recreate binding with new ID
    -- 15: expired claim takeover (attempt_count = 2)
    -- 16: cancel race between chunks (cancel wins)
    -- 17: cancel race (writer wins before cancel)
    -- 18: deleted job + mismatch + finished-with-deleted-binding
    -- 19: spare destination dataset for column move
    -- 20: same-attempt replacement claim (attempt_count = 1)
    -- 21: multi-column delete (input col then latitude col cascade)
    -- 22: writer wins before multi-column delete (input + latitude cols)
    -- 23: stale inspect partial counts (language-only vs country change vs lost)
    insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
    select
      ('a6400000-0000-4000-8000-' || lpad(g.i::text, 12, '0'))::uuid,
      'a6100001-0000-4000-8000-000000000001'::uuid,
      'a6000001-0000-4000-8000-000000000001'::uuid,
      'a6300001-0000-4000-8000-000000000001'::uuid,
      'BC DS ' || g.i::text,
      'csv_file',
      false
    from generate_series(1, 23) as g (i);

    -- One primary input column per bound dataset (1..18, 20..23), plus second
    -- column for reorder datasets 6 and 7.
    insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
    select
      ('a6500000-0000-4000-8000-' || lpad(g.i::text, 12, '0'))::uuid,
      ('a6400000-0000-4000-8000-' || lpad(g.i::text, 12, '0'))::uuid,
      'a6100001-0000-4000-8000-000000000001'::uuid,
      'street',
      'street',
      'VARCHAR',
      'VARCHAR',
      'varchar',
      0
    from generate_series(1, 23) as g (i)
    where g.i <> 19;

    insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
    values
      ('a6510000-0000-4000-8000-000000000006'::uuid, 'a6400000-0000-4000-8000-000000000006'::uuid, 'a6100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
      ('a6510000-0000-4000-8000-000000000007'::uuid, 'a6400000-0000-4000-8000-000000000007'::uuid, 'a6100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1);

    do $bind$
    declare
      v_i integer;
      v_ds uuid;
      v_c1 uuid;
      v_c2 uuid;
    begin
      perform set_config('request.jwt.claims', '{"sub":"a6000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      for v_i in 1..23 loop
        continue when v_i = 19;
        v_ds := ('a6400000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid;
        v_c1 := ('a6500000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid;
        if v_i in (6, 7) then
          v_c2 := ('a6510000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid;
          perform public.rpc_datasets__save_geocoding_binding (v_ds, array[v_c1, v_c2], 'pe', 'es');
        else
          perform public.rpc_datasets__save_geocoding_binding (v_ds, array[v_c1], 'pe', 'es');
        end if;
      end loop;
      execute 'reset role';
    end;
    $bind$;

    create or replace function pg_temp.seed_job (
      p_job_id uuid,
      p_claim_id uuid,
      p_dataset_id uuid,
      p_override_dataset_id uuid default null,
      p_override_workspace_id uuid default null
    ) returns void language plpgsql as $fn$
    declare
      v_binding public.datasets__geocoding_bindings;
      v_chains jsonb := '[
        {"addressKey":"k1","addressText":"Addr 1","levels":[{"level":0,"text":"Addr 1, Peru"}]},
        {"addressKey":"k2","addressText":"Addr 2","levels":[{"level":0,"text":"Addr 2, Peru"}]}
      ]'::jsonb;
      v_payload jsonb;
    begin
      select * into strict v_binding from public.datasets__geocoding_bindings where dataset_id = p_dataset_id;
      v_payload := jsonb_build_object(
        'id', v_binding.id,
        'updatedAt', to_char(v_binding.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'datasetId', coalesce(p_override_dataset_id, v_binding.dataset_id),
        'workspaceId', coalesce(p_override_workspace_id, v_binding.workspace_id),
        'addressColumnIds', to_jsonb(v_binding.address_column_ids),
        'countryCode', v_binding.country_code,
        'language', v_binding.language,
        'chains', v_chains
      );
      insert into public.background_jobs (id, workspace_id, created_by, job_type, dataset_id, status, progress_total, attempt_count, started_at, heartbeat_at)
      values (p_job_id, v_binding.workspace_id, 'a6000001-0000-4000-8000-000000000001'::uuid, 'geocode_dataset', p_dataset_id, 'running', 2, 1, clock_timestamp(), clock_timestamp());
      insert into public.background_jobs__claims (job_id, claim_id) values (p_job_id, p_claim_id);
      insert into public.background_jobs__payloads (job_id, payload, state) values (p_job_id, v_payload, '{}'::jsonb);
    end;
    $fn$;

    do $jobs$
    declare
      v_i integer;
    begin
      for v_i in 1..23 loop
        continue when v_i = 19;
        perform pg_temp.seed_job (
          ('a6700000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid,
          ('a6800000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid,
          ('a6400000-0000-4000-8000-' || lpad(v_i::text, 12, '0'))::uuid
        );
      end loop;
      -- Extra jobs on DS18 for datasetId mismatch, workspaceId mismatch,
      -- and finished-plus-deleted-binding (lost beats stale).
      perform pg_temp.seed_job (
        'a6710000-0000-4000-8000-000000000018'::uuid,
        'a6810000-0000-4000-8000-000000000018'::uuid,
        'a6400000-0000-4000-8000-000000000018'::uuid,
        'a6400000-0000-4000-8000-000000000019'::uuid,
        null
      );
      perform pg_temp.seed_job (
        'a6720000-0000-4000-8000-000000000018'::uuid,
        'a6820000-0000-4000-8000-000000000018'::uuid,
        'a6400000-0000-4000-8000-000000000018'::uuid,
        null,
        'a6100002-0000-4000-8000-000000000002'::uuid
      );
      perform pg_temp.seed_job (
        'a6730000-0000-4000-8000-000000000018'::uuid,
        'a6830000-0000-4000-8000-000000000018'::uuid,
        'a6400000-0000-4000-8000-000000000018'::uuid
      );
    end;
    $jobs$;
  $setup$);

  perform dblink_connect ('sess_a', v_conn);
  v_a_connected := true;
  perform dblink_exec ('sess_a', 'set statement_timeout = ''5s''');
  perform dblink_exec ('sess_a', pg_temp.install_session_helpers_sql ());

  perform dblink_connect ('sess_b', v_conn);
  v_b_connected := true;
  perform dblink_exec ('sess_b', 'set statement_timeout = ''5s''');
  perform dblink_exec ('sess_b', pg_temp.install_session_helpers_sql ());

  select pid
  into v_b_pid
  from dblink ('sess_b', 'select pg_backend_pid()') as t (pid integer);

  -- ==========================================================================
  -- 1a. Manual vs provider (provider commits first, manual replaces it) - DS01
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000001'::uuid, 'a6800000-0000-4000-8000-000000000001'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin');
  perform dblink_send_query (
    'sess_b',
    $$select pg_temp.run_set_manual ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000001'::uuid, 'k1', 'Addr 1', -12.5, -77.5, 'Manual Over Provider')$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select
    a.source || '/' || a.latitude::text || '/' || a.longitude::text || '/' ||
    coalesce(a.precision, 'null') || '/' || coalesce(a.matched_level::text, 'null') || '/' ||
    coalesce(a.confidence::text, 'null') || '/' || coalesce(a.matched_label, 'null')
  into v_detail
  from dblink ('setup', $$select source::text, latitude, longitude, precision::text, matched_level, confidence, matched_label from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000001'::uuid and address_key = 'k1'$$)
    as a (source text, latitude double precision, longitude double precision, precision text, matched_level smallint, confidence double precision, matched_label text);

  insert into bind_conc_results values ('manual_after_provider', v_blocked, v_a, v_b, 1, v_detail);

  -- ==========================================================================
  -- 1b. Manual vs provider (manual commits first, provider gets written = 0)
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_set_manual ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000001'::uuid, 'k2', 'Addr 2', -12.8, -77.8, 'Manual First Pin')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000001'::uuid, 'a6800000-0000-4000-8000-000000000001'::uuid, %L::jsonb)$$,
      v_r2::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select
    a.source || '/' || a.latitude::text || '/' || a.longitude::text || '/' ||
    coalesce(a.precision, 'null') || '/' || coalesce(a.matched_label, 'null')
  into v_detail
  from dblink ('setup', $$select source::text, latitude, longitude, precision::text, matched_label from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000001'::uuid and address_key = 'k2'$$)
    as a (source text, latitude double precision, longitude double precision, precision text, matched_label text);

  insert into bind_conc_results values ('provider_after_manual', v_blocked, v_a, v_b, 1, v_detail);

  -- ==========================================================================
  -- 2a. Country change save races at reserve (DS02)
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000002'::uuid, array['a6500000-0000-4000-8000-000000000002']::uuid[], 'cl', 'es')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000002'::uuid, 'a6800000-0000-4000-8000-000000000002'::uuid, 0::smallint, array[0], 10000)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.geocoding_submissions where job_id = 'a6700000-0000-4000-8000-000000000002'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('country_change_at_reserve', v_blocked, v_a, v_b, v_cnt, null);

  -- ==========================================================================
  -- 2b. Country change save races at authorize (DS03)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000003'::uuid, 'a6800000-0000-4000-8000-000000000003'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000003'::uuid, array['a6500000-0000-4000-8000-000000000003']::uuid[], 'cl', 'es')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000003'::uuid, 'a6800000-0000-4000-8000-000000000003'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select status into v_detail
  from dblink ('setup', format($$select status from public.geocoding_submissions where submission_id = %L::uuid$$, v_sub_id)) as t (status text);

  insert into bind_conc_results values ('country_change_at_authorize', v_blocked, v_a, v_b, 0, v_detail);

  -- ==========================================================================
  -- 2c. Country change save in flight / between two upsert chunks (DS04)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000004'::uuid, 'a6800000-0000-4000-8000-000000000004'::uuid, 0::smallint, array[0, 1], 10000)$$
  ) as t (res jsonb);
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000004'::uuid, 'a6800000-0000-4000-8000-000000000004'::uuid, %L::uuid, 10000); perform public.geocoding_submissions__settle ('a6700000-0000-4000-8000-000000000004'::uuid, 'a6800000-0000-4000-8000-000000000004'::uuid, %L::uuid, 'accepted', 'bc_ds04_batch'); perform public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000004'::uuid, 'a6800000-0000-4000-8000-000000000004'::uuid, %L::jsonb); execute 'reset role'; end $d$;$$,
      v_sub_id, v_sub_id, v_r1::text
    )
  );

  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000004'::uuid, array['a6500000-0000-4000-8000-000000000004']::uuid[], 'cl', 'es')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000004'::uuid, 'a6800000-0000-4000-8000-000000000004'::uuid, %L::jsonb)$$,
      v_r12::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000004'::uuid$$) as t (cnt int);

  select res ->> 'kind' into v_detail
  from dblink ('setup', $$select public.geocoding_submissions__inspect ('a6700000-0000-4000-8000-000000000004'::uuid, 'a6800000-0000-4000-8000-000000000004'::uuid)$$) as t (res jsonb);

  insert into bind_conc_results values ('country_change_between_chunks', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 2d. Provider writer wins before country change save -> save clears (DS05)
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000005'::uuid, 'a6800000-0000-4000-8000-000000000005'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin');
  perform dblink_send_query (
    'sess_b',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000005'::uuid, array['a6500000-0000-4000-8000-000000000005']::uuid[], 'cl', 'es')$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000005'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('writer_wins_before_country_save', v_blocked, v_a, v_b, v_cnt, null);

  -- ==========================================================================
  -- 3a. Reordered inputs save wins between chunks, reserve & authorize (DS06)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000006'::uuid, 'a6800000-0000-4000-8000-000000000006'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000006'::uuid, 'a6800000-0000-4000-8000-000000000006'::uuid, %L::jsonb); execute 'reset role'; end $d$;$$,
      v_r1::text
    )
  );

  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000006'::uuid, array['a6510000-0000-4000-8000-000000000006', 'a6500000-0000-4000-8000-000000000006']::uuid[], 'pe', 'es')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000006'::uuid, 'a6800000-0000-4000-8000-000000000006'::uuid, %L::jsonb)$$,
      v_r12::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000006'::uuid$$) as t (cnt int);

  select (t.r ->> 'kind') || '/' || (t.a ->> 'kind')
  into v_detail
  from dblink (
    'setup',
    format(
      $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000006'::uuid, 'a6800000-0000-4000-8000-000000000006'::uuid, 0::smallint, array[1], 10000), public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000006'::uuid, 'a6800000-0000-4000-8000-000000000006'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (r jsonb, a jsonb);

  insert into bind_conc_results values ('reordered_inputs_between_chunks', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 3b. Provider writer wins before reordered inputs save -> save clears (DS07)
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000007'::uuid, 'a6800000-0000-4000-8000-000000000007'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin');
  perform dblink_send_query (
    'sess_b',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000007'::uuid, array['a6510000-0000-4000-8000-000000000007', 'a6500000-0000-4000-8000-000000000007']::uuid[], 'pe', 'es')$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000007'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('writer_wins_before_reorder_save', v_blocked, v_a, v_b, v_cnt, null);

  -- ==========================================================================
  -- 4a. Language-only save: live run stale, prior rows PRESERVED (DS08)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000008'::uuid, 'a6800000-0000-4000-8000-000000000008'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000008'::uuid, 'a6800000-0000-4000-8000-000000000008'::uuid, %L::jsonb); execute 'reset role'; end $d$;$$,
      v_r1::text
    )
  );

  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000008'::uuid, array['a6500000-0000-4000-8000-000000000008']::uuid[], 'pe', 'en')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000008'::uuid, 'a6800000-0000-4000-8000-000000000008'::uuid, %L::jsonb)$$,
      v_r2::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000008'::uuid and address_key = 'k1'$$) as t (cnt int);

  select (t.r ->> 'kind') || '/' || (t.a ->> 'kind') || '/' || t.total_rows::text
  into v_detail
  from dblink (
    'setup',
    format(
      $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000008'::uuid, 'a6800000-0000-4000-8000-000000000008'::uuid, 0::smallint, array[1], 10000), public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000008'::uuid, 'a6800000-0000-4000-8000-000000000008'::uuid, %L::uuid, 10000), (select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000008'::uuid)$$,
      v_sub_id
    )
  ) as t (r jsonb, a jsonb, total_rows int);

  insert into bind_conc_results values ('language_only_preserves_rows', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 4b. Fresh snapshot after waiting behind a rolled-back save succeeds (DS08)
  -- ==========================================================================
  perform dblink_exec ('setup', $fin8$
    do $d$
    begin
      execute 'set local role service_role';
      perform public.background_jobs__finish ('a6700000-0000-4000-8000-000000000008'::uuid, 'a6800000-0000-4000-8000-000000000008'::uuid, 'failed', null, 'geocoding_settings_changed');
      execute 'reset role';
    end;
    $d$;
  $fin8$);

  select snap into v_snap
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'a6400000-0000-4000-8000-000000000008'::uuid$$) as t (snap jsonb);

  select (res ->> 'jobId')::uuid into v_fresh_job_id
  from dblink (
    'sess_a',
    format(
      $$select pg_temp.run_start_job ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000008'::uuid, %L::jsonb, %L::jsonb)$$,
      v_chains::text,
      v_snap::text
    )
  ) as t (res jsonb);

  perform dblink_exec (
    'setup',
    format($$update public.background_jobs set created_at = '1999-01-01 00:00:00+00' where id = %L::uuid$$, v_fresh_job_id)
  );

  select cid into v_fresh_claim_id
  from dblink (
    'setup',
    format($$select claim_id from public.background_jobs__claim_next () where (job).id = %L::uuid$$, v_fresh_job_id)
  ) as t (cid uuid);

  -- Session A starts a country-change save then rolls back; Session B waits
  -- behind the lock and writes k2 cleanly because the fresh snapshot holds.
  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000008'::uuid, array['a6500000-0000-4000-8000-000000000008']::uuid[], 'cl', 'en')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results (%L::uuid, %L::uuid, %L::jsonb)$$,
      v_fresh_job_id,
      v_fresh_claim_id,
      v_r2::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'rollback');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000008'::uuid and address_key in ('k1', 'k2')$$) as t (cnt int);

  insert into bind_conc_results values ('fresh_snapshot_after_wait', v_blocked, v_a, v_b, v_cnt, null);

  -- ==========================================================================
  -- 4c. Stale inspect counts after language-only vs country change vs lost
  --     claim (DS23)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000023'::uuid, 'a6800000-0000-4000-8000-000000000023'::uuid, 0::smallint, array[0, 1], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec (
    'setup',
    format(
      $$do $d$
        begin
          execute 'set local role service_role';
          perform public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000023'::uuid, 'a6800000-0000-4000-8000-000000000023'::uuid, %L::uuid, 10000);
          perform public.geocoding_submissions__settle ('a6700000-0000-4000-8000-000000000023'::uuid, 'a6800000-0000-4000-8000-000000000023'::uuid, %L::uuid, 'accepted', 'batch_ds23_stale_counts');
          perform public.datasets__geocoded_addresses__upsert_provider_results (
            'a6700000-0000-4000-8000-000000000023'::uuid,
            'a6800000-0000-4000-8000-000000000023'::uuid,
            '[{"addressKey":"k1","addressText":"Addr 1","status":"found","latitude":-12.01,"longitude":-77.01,"precision":"address","matchedLevel":0,"matchedLabel":"Prov 1","confidence":0.95},{"addressKey":"k2","addressText":"Addr 2","status":"not_found","latitude":null,"longitude":null,"precision":null,"matchedLevel":null,"matchedLabel":null,"confidence":null}]'::jsonb
          );
          execute 'reset role';
        end;
        $d$;$$,
      v_sub_id,
      v_sub_id
    )
  );

  -- Language-only change retains k1 (found) and k2 (not_found).
  perform dblink_exec (
    'sess_a',
    $$do $d$ begin perform pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000023'::uuid, array['a6500000-0000-4000-8000-000000000023']::uuid[], 'pe', 'en'); end $d$;$$
  );

  select res into v_a
  from dblink (
    'sess_b',
    $$select public.geocoding_submissions__inspect ('a6700000-0000-4000-8000-000000000023'::uuid, 'a6800000-0000-4000-8000-000000000023'::uuid)$$
  ) as t (res jsonb);

  -- Country change clears both rows while preserving accepted lookupCount = 2.
  perform dblink_exec (
    'sess_a',
    $$do $d$ begin perform pg_temp.run_save_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000023'::uuid, array['a6500000-0000-4000-8000-000000000023']::uuid[], 'cl', 'en'); end $d$;$$
  );

  select res into v_b
  from dblink (
    'sess_b',
    $$select public.geocoding_submissions__inspect ('a6700000-0000-4000-8000-000000000023'::uuid, 'a6800000-0000-4000-8000-000000000023'::uuid)$$
  ) as t (res jsonb);

  -- Wrong claim returns exact {"kind": "lost"} with zero count fields.
  select res::text into v_detail
  from dblink (
    'sess_b',
    $$select public.geocoding_submissions__inspect ('a6700000-0000-4000-8000-000000000023'::uuid, 'a6899999-0000-4000-8000-000000000023'::uuid)$$
  ) as t (res jsonb);

  insert into bind_conc_results values ('stale_inspect_counts_for_owner', true, v_a, v_b, 0, v_detail);

  -- ==========================================================================
  -- 5a. Input column deletion race (DS09)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000009'::uuid, 'a6800000-0000-4000-8000-000000000009'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_a', $$begin; delete from public.dataset_columns where id = 'a6500000-0000-4000-8000-000000000009'::uuid;$$);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000009'::uuid, 'a6800000-0000-4000-8000-000000000009'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000009'::uuid$$) as t (cnt int);

  select (t.r ->> 'kind') || '/' || (t.a ->> 'kind')
  into v_detail
  from dblink (
    'setup',
    format(
      $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000009'::uuid, 'a6800000-0000-4000-8000-000000000009'::uuid, 0::smallint, array[1], 10000), public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000009'::uuid, 'a6800000-0000-4000-8000-000000000009'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (r jsonb, a jsonb);

  insert into bind_conc_results values ('input_column_deleted', v_blocked, '{"kind":"col_deleted"}'::jsonb, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 5b. Input column dataset move race (DS10 -> DS19)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000010'::uuid, 'a6800000-0000-4000-8000-000000000010'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_a', $$begin; update public.dataset_columns set dataset_id = 'a6400000-0000-4000-8000-000000000019'::uuid where id = 'a6500000-0000-4000-8000-000000000010'::uuid;$$);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000010'::uuid, 'a6800000-0000-4000-8000-000000000010'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000010'::uuid$$) as t (cnt int);

  select (t.r ->> 'kind') || '/' || (t.a ->> 'kind')
  into v_detail
  from dblink (
    'setup',
    format(
      $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000010'::uuid, 'a6800000-0000-4000-8000-000000000010'::uuid, 0::smallint, array[1], 10000), public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000010'::uuid, 'a6800000-0000-4000-8000-000000000010'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (r jsonb, a jsonb);

  insert into bind_conc_results values ('input_column_moved_dataset', v_blocked, '{"kind":"col_moved_ds"}'::jsonb, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 5c. Input column workspace move race (DS11 -> WS2)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000011'::uuid, 'a6800000-0000-4000-8000-000000000011'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_a', $$begin; update public.dataset_columns set workspace_id = 'a6100002-0000-4000-8000-000000000002'::uuid where id = 'a6500000-0000-4000-8000-000000000011'::uuid;$$);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000011'::uuid, 'a6800000-0000-4000-8000-000000000011'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000011'::uuid$$) as t (cnt int);

  select (t.r ->> 'kind') || '/' || (t.a ->> 'kind')
  into v_detail
  from dblink (
    'setup',
    format(
      $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000011'::uuid, 'a6800000-0000-4000-8000-000000000011'::uuid, 0::smallint, array[1], 10000), public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000011'::uuid, 'a6800000-0000-4000-8000-000000000011'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (r jsonb, a jsonb);

  insert into bind_conc_results values ('input_column_moved_workspace', v_blocked, '{"kind":"col_moved_ws"}'::jsonb, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 6a. Output column deletion cascade wins between chunks (DS12)
  -- ==========================================================================
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000012'::uuid, 'a6800000-0000-4000-8000-000000000012'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000012'::uuid, 'a6800000-0000-4000-8000-000000000012'::uuid, %L::jsonb); execute 'reset role'; end $d$;$$,
      v_r1::text
    )
  );

  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink ('sess_a', $$select pg_temp.run_delete_output_column ('a6400000-0000-4000-8000-000000000012'::uuid)$$) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000012'::uuid, 'a6800000-0000-4000-8000-000000000012'::uuid, %L::jsonb)$$,
      v_r12::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000012'::uuid$$) as t (cnt int);

  select (t.r ->> 'kind') || '/' || (t.a ->> 'kind')
  into v_detail
  from dblink (
    'setup',
    format(
      $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000012'::uuid, 'a6800000-0000-4000-8000-000000000012'::uuid, 0::smallint, array[1], 10000), public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000012'::uuid, 'a6800000-0000-4000-8000-000000000012'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (r jsonb, a jsonb);

  insert into bind_conc_results values ('output_column_delete_wins', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 6b. Provider writer wins before output column delete -> cascade clears
  --     with zero deadlock (DS13)
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000013'::uuid, 'a6800000-0000-4000-8000-000000000013'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin');
  perform dblink_send_query (
    'sess_b',
    $$select pg_temp.run_delete_output_column ('a6400000-0000-4000-8000-000000000013'::uuid)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000013'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('writer_wins_before_output_delete', v_blocked, v_a, v_b, v_cnt, null);

  -- ==========================================================================
  -- 6c. Multi-column delete (input col first, then latitude col cascade)
  --     races with upsert_provider_results -> zero deadlock, stale (DS21)
  -- ==========================================================================
  perform dblink_exec ('sess_a', $$begin; delete from public.dataset_columns where id = 'a6500000-0000-4000-8000-000000000021'::uuid;$$);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000021'::uuid, 'a6800000-0000-4000-8000-000000000021'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);

  select res into v_a
  from dblink ('sess_a', $$select pg_temp.run_delete_output_column ('a6400000-0000-4000-8000-000000000021'::uuid)$$) as t (res jsonb);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000021'::uuid$$) as t (cnt int);

  select cnt::text into v_detail
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoding_bindings where dataset_id = 'a6400000-0000-4000-8000-000000000021'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('input_then_output_column_deleted', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 6d. Reverse winner order: provider writer holds locks while multi-column
  --     DELETE removes input and latitude columns -> zero deadlock (DS22)
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000022'::uuid, 'a6800000-0000-4000-8000-000000000022'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin');
  perform dblink_send_query (
    'sess_b',
    $$select pg_temp.run_delete_input_and_output_columns ('a6400000-0000-4000-8000-000000000022'::uuid, 'a6500000-0000-4000-8000-000000000022'::uuid)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000022'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('writer_wins_before_multi_column_delete', v_blocked, v_a, v_b, v_cnt, null);

  -- ==========================================================================
  -- 7. Remove and recreate binding with a new ID (identical columns/country/
  --    language) -> stale (DS14)
  -- ==========================================================================
  select id into v_old_binding_id
  from dblink ('setup', $$select id from public.datasets__geocoding_bindings where dataset_id = 'a6400000-0000-4000-8000-000000000014'::uuid$$) as t (id uuid);

  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000014'::uuid, 'a6800000-0000-4000-8000-000000000014'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000014'::uuid, 'a6800000-0000-4000-8000-000000000014'::uuid, %L::jsonb); execute 'reset role'; end $d$;$$,
      v_r1::text
    )
  );

  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink (
    'sess_a',
    $$select pg_temp.run_recreate_binding ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6400000-0000-4000-8000-000000000014'::uuid, array['a6500000-0000-4000-8000-000000000014']::uuid[], 'pe', 'es')$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000014'::uuid, 'a6800000-0000-4000-8000-000000000014'::uuid, %L::jsonb)$$,
      v_r12::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000014'::uuid$$) as t (cnt int);

  select
    (t.r ->> 'kind') || '/' || (t.a ->> 'kind') || '/' || (((v_a ->> 'bindingId')::uuid is distinct from v_old_binding_id)::text)
  into v_detail
  from dblink (
    'setup',
    format(
      $$select public.geocoding_submissions__reserve ('a6700000-0000-4000-8000-000000000014'::uuid, 'a6800000-0000-4000-8000-000000000014'::uuid, 0::smallint, array[1], 10000), public.geocoding_submissions__authorize ('a6700000-0000-4000-8000-000000000014'::uuid, 'a6800000-0000-4000-8000-000000000014'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (r jsonb, a jsonb);

  insert into bind_conc_results values ('remove_and_recreate_new_id', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 8a. Expired claim takeover (DS15, attempt_count = 2)
  -- ==========================================================================
  perform dblink_exec (
    'setup',
    $$update public.background_jobs set heartbeat_at = clock_timestamp() - interval '5 minutes', created_at = '1999-01-01 00:00:00+00' where id = 'a6700000-0000-4000-8000-000000000015'::uuid$$
  );

  select cid into v_claim_new
  from dblink (
    'setup',
    $$select claim_id from public.background_jobs__claim_next () where (job).id = 'a6700000-0000-4000-8000-000000000015'::uuid$$
  ) as t (cid uuid);

  -- Old expired claim attempts upsert -> lost with zero writes.
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000015'::uuid, 'a6800000-0000-4000-8000-000000000015'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  -- New takeover claim writes k2 cleanly.
  select res into v_b
  from dblink (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000015'::uuid, %L::uuid, %L::jsonb)$$,
      v_claim_new,
      v_r2::text
    )
  ) as t (res jsonb);

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000015'::uuid$$) as t (cnt int);

  select t.attempt_count::text || ':' || coalesce(t.keys, '') into v_detail
  from dblink (
    'setup',
    $$select
      (select attempt_count from public.background_jobs where id = 'a6700000-0000-4000-8000-000000000015'::uuid),
      (select string_agg(address_key, ',' order by address_key) from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000015'::uuid)$$
  ) as t (attempt_count int, keys text);

  insert into bind_conc_results values ('expired_claim_takeover', v_claim_new is distinct from 'a6800000-0000-4000-8000-000000000015'::uuid, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 8b. Same-attempt replacement claim (DS20, attempt_count = 1)
  -- ==========================================================================
  perform dblink_exec (
    'setup',
    $rel$
      do $d$
      begin
        execute 'set local role service_role';
        perform public.background_jobs__release ('a6700000-0000-4000-8000-000000000020'::uuid, 'a6800000-0000-4000-8000-000000000020'::uuid, '{}'::jsonb);
        update public.background_jobs set created_at = '1999-01-01 00:00:00+00' where id = 'a6700000-0000-4000-8000-000000000020'::uuid;
        execute 'reset role';
      end;
      $d$;
    $rel$
  );

  select cid into v_claim_new
  from dblink (
    'setup',
    $$select claim_id from public.background_jobs__claim_next () where (job).id = 'a6700000-0000-4000-8000-000000000020'::uuid$$
  ) as t (cid uuid);

  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000020'::uuid, 'a6800000-0000-4000-8000-000000000020'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  select res into v_b
  from dblink (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000020'::uuid, %L::uuid, %L::jsonb)$$,
      v_claim_new,
      v_r2::text
    )
  ) as t (res jsonb);

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000020'::uuid$$) as t (cnt int);

  select t.attempt_count::text || ':' || coalesce(t.keys, '') into v_detail
  from dblink (
    'setup',
    $$select
      (select attempt_count from public.background_jobs where id = 'a6700000-0000-4000-8000-000000000020'::uuid),
      (select string_agg(address_key, ',' order by address_key) from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000020'::uuid)$$
  ) as t (attempt_count int, keys text);

  insert into bind_conc_results values ('same_attempt_replacement_claim', v_claim_new is distinct from 'a6800000-0000-4000-8000-000000000020'::uuid, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 8c. Cancelled job racing between chunk 1 and chunk 2 (DS16)
  -- ==========================================================================
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000016'::uuid, 'a6800000-0000-4000-8000-000000000016'::uuid, %L::jsonb); execute 'reset role'; end $d$;$$,
      v_r1::text
    )
  );

  perform dblink_exec ('sess_a', 'begin');
  select res into v_a
  from dblink ('sess_a', $$select pg_temp.run_cancel ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6700000-0000-4000-8000-000000000016'::uuid)$$) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000016'::uuid, 'a6800000-0000-4000-8000-000000000016'::uuid, %L::jsonb)$$,
      v_r2::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000016'::uuid$$) as t (cnt int);

  select string_agg(address_key, ',' order by address_key) into v_detail
  from dblink ('setup', $$select address_key from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000016'::uuid$$) as t (address_key text);

  insert into bind_conc_results values ('cancel_wins_between_chunks', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 8d. Writer wins before cancel -> committed rows are PRESERVED (DS17)
  -- ==========================================================================
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000017'::uuid, 'a6800000-0000-4000-8000-000000000017'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin');
  perform dblink_send_query (
    'sess_b',
    $$select pg_temp.run_cancel ('a6000001-0000-4000-8000-000000000001'::uuid, 'a6700000-0000-4000-8000-000000000017'::uuid)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000017'::uuid$$) as t (cnt int);

  select t.status || ':' || coalesce(t.keys, '') into v_detail
  from dblink (
    'setup',
    $$select
      (select status::text from public.background_jobs where id = 'a6700000-0000-4000-8000-000000000017'::uuid),
      (select string_agg(address_key, ',' order by address_key) from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000017'::uuid)$$
  ) as t (status text, keys text);

  insert into bind_conc_results values ('writer_wins_before_cancel', v_blocked, v_a, v_b, v_cnt, v_detail);

  -- ==========================================================================
  -- 8e. Deleted job race (DS18)
  -- ==========================================================================
  perform dblink_exec ('sess_a', $$begin; delete from public.background_jobs where id = 'a6700000-0000-4000-8000-000000000018'::uuid;$$);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6700000-0000-4000-8000-000000000018'::uuid, 'a6800000-0000-4000-8000-000000000018'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000018'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('deleted_job_race', v_blocked, '{"kind":"job_deleted"}'::jsonb, v_b, v_cnt, null);

  -- ==========================================================================
  -- 8f. Mismatched job/claim, dataset/workspace payload, and finished job
  --     with deleted binding (lost wins over stale) - DS18
  -- ==========================================================================
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select jsonb_build_object(
        'crossClaim', public.datasets__geocoded_addresses__upsert_provider_results ('a6730000-0000-4000-8000-000000000018'::uuid, 'a6810000-0000-4000-8000-000000000018'::uuid, %L::jsonb) ->> 'kind',
        'badDataset', public.datasets__geocoded_addresses__upsert_provider_results ('a6710000-0000-4000-8000-000000000018'::uuid, 'a6810000-0000-4000-8000-000000000018'::uuid, %L::jsonb) ->> 'kind',
        'badWorkspace', public.datasets__geocoded_addresses__upsert_provider_results ('a6720000-0000-4000-8000-000000000018'::uuid, 'a6820000-0000-4000-8000-000000000018'::uuid, %L::jsonb) ->> 'kind'
      )$$,
      v_r1::text,
      v_r1::text,
      v_r1::text
    )
  ) as t (res jsonb);

  perform dblink_exec ('setup', $fin18$
    delete from public.datasets__geocoding_bindings where dataset_id = 'a6400000-0000-4000-8000-000000000018'::uuid;
    do $d$
    begin
      execute 'set local role service_role';
      perform public.background_jobs__finish ('a6730000-0000-4000-8000-000000000018'::uuid, 'a6830000-0000-4000-8000-000000000018'::uuid, 'succeeded', '{"foundCount":0}'::jsonb, null);
      execute 'reset role';
    end;
    $d$;
  $fin18$);

  select res into v_b
  from dblink (
    'sess_b',
    format(
      $$select public.datasets__geocoded_addresses__upsert_provider_results ('a6730000-0000-4000-8000-000000000018'::uuid, 'a6830000-0000-4000-8000-000000000018'::uuid, %L::jsonb)$$,
      v_r1::text
    )
  ) as t (res jsonb);

  select cnt into v_cnt
  from dblink ('setup', $$select count(*)::int from public.datasets__geocoded_addresses where dataset_id = 'a6400000-0000-4000-8000-000000000018'::uuid$$) as t (cnt int);

  insert into bind_conc_results values ('mismatched_and_lost_over_stale', true, v_a, v_b, v_cnt, null);

  perform dblink_disconnect ('sess_b');
  v_b_connected := false;
  perform dblink_disconnect ('sess_a');
  v_a_connected := false;
  perform dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());
  perform dblink_disconnect ('setup');
  v_setup_connected := false;
exception
  when others then
    if v_b_connected then
      begin perform dblink_cancel_query ('sess_b'); exception when others then null; end;
      begin perform dblink_exec ('sess_b', 'rollback'); exception when others then null; end;
      begin perform dblink_disconnect ('sess_b'); exception when others then null; end;
    end if;
    if v_a_connected then
      begin perform dblink_exec ('sess_a', 'rollback'); exception when others then null; end;
      begin perform dblink_disconnect ('sess_a'); exception when others then null; end;
    end if;
    if v_setup_connected then
      begin perform dblink_exec ('setup', pg_temp.fixture_cleanup_sql ()); exception when others then null; end;
      begin perform dblink_disconnect ('setup'); exception when others then null; end;
    end if;
    raise;
end;
$race$;

select plan (72);

-- 1 - 6: Manual vs provider in both commit orders
select ok ((select blocked from bind_conc_results where scenario = 'manual_after_provider'), 'manual location call blocked behind in-flight provider write');
select is ((select a_json from bind_conc_results where scenario = 'manual_after_provider'), '{"kind": "ok", "written": 1}'::jsonb, 'provider write committed first with written = 1');
select is ((select detail from bind_conc_results where scenario = 'manual_after_provider'), 'manual/-12.5/-77.5/null/null/null/Manual Over Provider', 'subsequent manual correction replaced provider row and cleared lookup metadata');
select ok ((select blocked from bind_conc_results where scenario = 'provider_after_manual'), 'provider write blocked behind in-flight manual location call');
select is ((select b_json from bind_conc_results where scenario = 'provider_after_manual'), '{"kind": "ok", "written": 0}'::jsonb, 'provider write after manual commit returned written = 0');
select is ((select detail from bind_conc_results where scenario = 'provider_after_manual'), 'manual/-12.8/-77.8/null/Manual First Pin', 'manual location stayed intact when provider write arrived second');

-- 7 - 18: Country change save across reserve, authorize, chunks, writer-first
select ok ((select blocked from bind_conc_results where scenario = 'country_change_at_reserve'), 'reserve blocked behind concurrent country-change save');
select is ((select b_json from bind_conc_results where scenario = 'country_change_at_reserve'), '{"kind": "stale"}'::jsonb, 'reserve after country-change save returned stale');
select is ((select row_count from bind_conc_results where scenario = 'country_change_at_reserve'), 0, 'stale reserve inserted zero submissions');
select ok ((select blocked from bind_conc_results where scenario = 'country_change_at_authorize'), 'authorize blocked behind concurrent country-change save');
select is ((select b_json from bind_conc_results where scenario = 'country_change_at_authorize'), '{"kind": "stale"}'::jsonb, 'authorize after country-change save returned stale');
select is ((select detail from bind_conc_results where scenario = 'country_change_at_authorize'), 'reserved', 'stale authorize left reservation undispatched');
select ok ((select blocked from bind_conc_results where scenario = 'country_change_between_chunks'), 'chunk 2 upsert blocked behind concurrent country-change save');
select is ((select b_json from bind_conc_results where scenario = 'country_change_between_chunks'), '{"kind": "stale"}'::jsonb, 'chunk 2 upsert after country-change save returned stale');
select is ((select row_count from bind_conc_results where scenario = 'country_change_between_chunks'), 0, 'stale chunk 2 did not restore cleared chunk 1 row or write chunk 2');
select is ((select detail from bind_conc_results where scenario = 'country_change_between_chunks'), 'stale', 'in-flight inspect after country-change save returned stale');
select ok ((select blocked from bind_conc_results where scenario = 'writer_wins_before_country_save'), 'country-change save blocked behind winning provider write');
select is ((select (a_json ->> 'written') || ':' || row_count::text from bind_conc_results where scenario = 'writer_wins_before_country_save'), '1:0', 'subsequent country-change save cleared rows written by winning provider write');

-- 19 - 24: Reordered inputs save (both commit orders)
select ok ((select blocked from bind_conc_results where scenario = 'reordered_inputs_between_chunks'), 'chunk 2 upsert blocked behind reordered-inputs save');
select is ((select b_json from bind_conc_results where scenario = 'reordered_inputs_between_chunks'), '{"kind": "stale"}'::jsonb, 'chunk 2 upsert after reordered-inputs save returned stale');
select is ((select row_count from bind_conc_results where scenario = 'reordered_inputs_between_chunks'), 0, 'reordered-inputs save cleared chunk 1 and stale chunk 2 restored nothing');
select is ((select detail from bind_conc_results where scenario = 'reordered_inputs_between_chunks'), 'stale/stale', 'reserve and authorize after reordered-inputs save returned stale');
select ok ((select blocked from bind_conc_results where scenario = 'writer_wins_before_reorder_save'), 'reordered-inputs save blocked behind winning provider write');
select is ((select (a_json ->> 'written') || ':' || row_count::text from bind_conc_results where scenario = 'writer_wins_before_reorder_save'), '1:0', 'subsequent reordered-inputs save cleared rows written by winning provider write');

-- 25 - 31: Language-only save (preserves rows) + fresh snapshot after wait
select ok ((select blocked from bind_conc_results where scenario = 'language_only_preserves_rows'), 'chunk 2 upsert blocked behind language-only save');
select is ((select b_json from bind_conc_results where scenario = 'language_only_preserves_rows'), '{"kind": "stale"}'::jsonb, 'chunk 2 upsert after language-only save returned stale');
select is ((select row_count from bind_conc_results where scenario = 'language_only_preserves_rows'), 1, 'language-only save preserved prior found location k1');
select is ((select detail from bind_conc_results where scenario = 'language_only_preserves_rows'), 'stale/stale/1', 'reserve and authorize returned stale while only prior k1 remained');
select ok ((select blocked from bind_conc_results where scenario = 'fresh_snapshot_after_wait'), 'fresh-snapshot upsert blocked behind rolled-back binding save');
select is ((select b_json from bind_conc_results where scenario = 'fresh_snapshot_after_wait'), '{"kind": "ok", "written": 1}'::jsonb, 'fresh snapshot succeeded after waiting behind rolled-back save');
select is ((select row_count from bind_conc_results where scenario = 'fresh_snapshot_after_wait'), 2, 'fresh post-language run preserved k1 and wrote k2');
select is ((select a_json from bind_conc_results where scenario = 'stale_inspect_counts_for_owner'), '{"kind": "stale", "foundCount": 1, "notFoundCount": 1, "lookupCount": 2}'::jsonb, 'stale inspect after language-only change returns retained found, notFound, and accepted lookup counts');
select is ((select b_json from bind_conc_results where scenario = 'stale_inspect_counts_for_owner'), '{"kind": "stale", "foundCount": 0, "notFoundCount": 0, "lookupCount": 2}'::jsonb, 'stale inspect after country change returns zeroed row counts and identical accepted lookupCount');
select is ((select detail::jsonb from bind_conc_results where scenario = 'stale_inspect_counts_for_owner'), '{"kind": "lost"}'::jsonb, 'inspect with wrong claim returns exact lost object without count fields');

-- 32 - 43: Input column delete, dataset move, and workspace move
select ok ((select blocked from bind_conc_results where scenario = 'input_column_deleted'), 'upsert blocked behind concurrent input column deletion');
select is ((select b_json from bind_conc_results where scenario = 'input_column_deleted'), '{"kind": "stale"}'::jsonb, 'upsert after input column deletion returned stale');
select is ((select row_count from bind_conc_results where scenario = 'input_column_deleted'), 0, 'input column deletion prevented any provider write');
select is ((select detail from bind_conc_results where scenario = 'input_column_deleted'), 'stale/stale', 'reserve and authorize after input column deletion returned stale');
select ok ((select blocked from bind_conc_results where scenario = 'input_column_moved_dataset'), 'upsert blocked behind concurrent input column dataset move');
select is ((select b_json from bind_conc_results where scenario = 'input_column_moved_dataset'), '{"kind": "stale"}'::jsonb, 'upsert after input column dataset move returned stale');
select is ((select row_count from bind_conc_results where scenario = 'input_column_moved_dataset'), 0, 'input column dataset move prevented any provider write');
select is ((select detail from bind_conc_results where scenario = 'input_column_moved_dataset'), 'stale/stale', 'reserve and authorize after input column dataset move returned stale');
select ok ((select blocked from bind_conc_results where scenario = 'input_column_moved_workspace'), 'upsert blocked behind concurrent input column workspace move');
select is ((select b_json from bind_conc_results where scenario = 'input_column_moved_workspace'), '{"kind": "stale"}'::jsonb, 'upsert after input column workspace move returned stale');
select is ((select row_count from bind_conc_results where scenario = 'input_column_moved_workspace'), 0, 'input column workspace move prevented any provider write');
select is ((select detail from bind_conc_results where scenario = 'input_column_moved_workspace'), 'stale/stale', 'reserve and authorize after input column workspace move returned stale');

-- 44 - 53: Output column cascade (both orders) + remove/recreate with new ID
select ok ((select blocked from bind_conc_results where scenario = 'output_column_delete_wins'), 'chunk 2 upsert blocked behind output column cascade delete');
select is ((select b_json from bind_conc_results where scenario = 'output_column_delete_wins'), '{"kind": "stale"}'::jsonb, 'chunk 2 upsert after output column delete returned stale');
select is ((select row_count from bind_conc_results where scenario = 'output_column_delete_wins'), 0, 'output column delete cleared chunk 1 and stale write restored nothing');
select is ((select detail from bind_conc_results where scenario = 'output_column_delete_wins'), 'stale/stale', 'reserve and authorize after output column delete returned stale');
select ok ((select blocked from bind_conc_results where scenario = 'writer_wins_before_output_delete'), 'output column delete blocked behind winning provider write without deadlock');
select is ((select (a_json ->> 'written') || ':' || row_count::text from bind_conc_results where scenario = 'writer_wins_before_output_delete'), '1:0', 'output column cascade cleared rows written by winning provider write');
select ok ((select blocked from bind_conc_results where scenario = 'input_then_output_column_deleted'), 'upsert blocked on input column before concurrent latitude column cascade');
select is ((select a_json from bind_conc_results where scenario = 'input_then_output_column_deleted'), '{"kind": "output_deleted"}'::jsonb, 'multi-column delete committed output cascade without deadlock');
select is ((select b_json from bind_conc_results where scenario = 'input_then_output_column_deleted'), '{"kind": "stale"}'::jsonb, 'upsert unblocked after multi-column delete and returned stale');
select is ((select row_count::text || '/' || detail from bind_conc_results where scenario = 'input_then_output_column_deleted'), '0/0', 'multi-column delete left zero geocoded rows and zero bindings');
select ok ((select blocked from bind_conc_results where scenario = 'writer_wins_before_multi_column_delete'), 'multi-column delete blocked behind winning provider write without deadlock');
select is ((select b_json from bind_conc_results where scenario = 'writer_wins_before_multi_column_delete'), '{"kind": "multi_deleted", "deleted": 2}'::jsonb, 'multi-column delete removed both input and latitude columns cleanly');
select is ((select (a_json ->> 'written') || ':' || row_count::text from bind_conc_results where scenario = 'writer_wins_before_multi_column_delete'), '1:0', 'subsequent multi-column delete cascade cleared rows written by provider');
select ok ((select blocked from bind_conc_results where scenario = 'remove_and_recreate_new_id'), 'chunk 2 upsert blocked behind remove-and-recreate binding save');
select is ((select b_json from bind_conc_results where scenario = 'remove_and_recreate_new_id'), '{"kind": "stale"}'::jsonb, 'recreated binding with same settings and new ID made live run stale');
select is ((select row_count from bind_conc_results where scenario = 'remove_and_recreate_new_id'), 0, 'remove-and-recreate cleared prior rows and stale write restored nothing');
select is ((select detail from bind_conc_results where scenario = 'remove_and_recreate_new_id'), 'stale/stale/true', 'reserve and authorize saw stale against the newly assigned binding ID');

-- 54 - 62: Expired/same-attempt claims, cancel (both orders), delete, mismatch
select is (
  (select (blocked::text) || '/' || (a_json ->> 'kind') || '/' || (b_json ->> 'written') || '/' || row_count::text || '/' || detail from bind_conc_results where scenario = 'expired_claim_takeover'),
  'true/lost/1/1/2:k2',
  'expired claim gets lost with zero writes (k1 absent) while takeover claim writes k2 on attempt 2'
);
select is (
  (select (blocked::text) || '/' || (a_json ->> 'kind') || '/' || (b_json ->> 'written') || '/' || row_count::text || '/' || detail from bind_conc_results where scenario = 'same_attempt_replacement_claim'),
  'true/lost/1/1/1:k2',
  'same-attempt replacement claim fences old token as lost (k1 absent) while new claim writes k2 on attempt 1'
);
select ok ((select blocked from bind_conc_results where scenario = 'cancel_wins_between_chunks'), 'chunk 2 upsert blocked behind concurrent job cancellation');
select is ((select (b_json ->> 'kind') || '/' || row_count::text || '/' || detail from bind_conc_results where scenario = 'cancel_wins_between_chunks'), 'lost/1/k1', 'cancelled job returned lost for chunk 2 while preserving committed chunk 1 row k1');
select ok ((select blocked from bind_conc_results where scenario = 'writer_wins_before_cancel'), 'job cancellation blocked behind winning provider write');
select is ((select (a_json ->> 'written') || '/' || row_count::text || '/' || detail from bind_conc_results where scenario = 'writer_wins_before_cancel'), '1/1/cancelled:k1', 'cancellation after winning provider write preserved exact row set k1');
select is ((select blocked::text || '/' || (b_json ->> 'kind') || '/' || row_count::text from bind_conc_results where scenario = 'deleted_job_race'), 'true/lost/0', 'deleted job race blocked and returned lost with zero writes');
select is ((select a_json from bind_conc_results where scenario = 'mismatched_and_lost_over_stale'), '{"crossClaim": "lost", "badDataset": "stale", "badWorkspace": "stale"}'::jsonb, 'mismatched claim returns lost and mismatched payload dataset or workspace returns stale');
select is ((select (b_json ->> 'kind') || '/' || row_count::text from bind_conc_results where scenario = 'mismatched_and_lost_over_stale'), 'lost/0', 'finished job with deleted binding returns lost rather than stale and writes nothing');

select * from finish ();

rollback;
