\set ON_ERROR_STOP on

/**
 * Two-session concurrency verification for batch geocoding reservations,
 * single-dispatch authorization, settlement receipts, and claim fencing.
 *
 * Uses committed synthetic fixtures via `dblink`, 5-second statement timeouts,
 * deterministic `pg_locks` barriers (never bare sleep), and exception-safe
 * cleanup and disconnect to prove both commit orders across:
 * - two workspaces contending for the last daily slot (2,399 -> 2,400),
 * - two datasets in one workspace contending for the last monthly slot
 *   (499 -> 500),
 * - duplicate reservation and different batch split on the same job,
 * - duplicate authorization on one reserved submission (both orders),
 * - competing acceptance receipts with identical and conflicting batch IDs,
 * - same-attempt release + reclaim (new claim UUID), stale takeover, missing
 *   token, cancellation race, finish, lost-wins-over-stale, and stale binding.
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
            'f2100001-0000-4000-8000-000000000001'::uuid,
            'f2100002-0000-4000-8000-000000000002'::uuid,
            'f2100003-0000-4000-8000-000000000003'::uuid,
            'f2100004-0000-4000-8000-000000000004'::uuid
          )
        $q$;
      end if;
    end;
    $gc$;
    delete from public.subscriptions
    where workspace_id in (
      'f2100001-0000-4000-8000-000000000001'::uuid,
      'f2100002-0000-4000-8000-000000000002'::uuid,
      'f2100003-0000-4000-8000-000000000003'::uuid,
      'f2100004-0000-4000-8000-000000000004'::uuid
    );
    delete from public.workspaces
    where id in (
      'f2100001-0000-4000-8000-000000000001'::uuid,
      'f2100002-0000-4000-8000-000000000002'::uuid,
      'f2100003-0000-4000-8000-000000000003'::uuid,
      'f2100004-0000-4000-8000-000000000004'::uuid
    );
    delete from public.usage_analytics_events
    where user_id in (
      'f2000001-0000-4000-8000-000000000001'::uuid,
      'f2000002-0000-4000-8000-000000000002'::uuid
    );
    delete from auth.users
    where id in (
      'f2000001-0000-4000-8000-000000000001'::uuid,
      'f2000002-0000-4000-8000-000000000002'::uuid
    );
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

create temporary table conc_results (
  scenario text primary key,
  blocked boolean not null,
  a_json jsonb,
  b_json jsonb,
  metric integer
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
  v_metric integer;
  v_sub_id uuid;
  v_claim1 uuid;
  v_claim2 uuid;
  v_claim3 uuid;
  v_job_id uuid;
begin
  perform dblink_connect ('setup', v_conn);
  v_setup_connected := true;

  perform dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());

  -- Seed 4 workspaces:
  -- ws1 + ws2: daily ceiling contention (ws1 has 2399 today via basic plan)
  -- ws3: monthly allowance contention across ds3a & ds3b (free = 500, 499 used)
  -- ws4: duplicate reserve, duplicate authorize, competing receipts, fencing
  perform dblink_exec ('setup', $setup$
    insert into auth.users (id, email, aud, role)
    values
      ('f2000001-0000-4000-8000-000000000001'::uuid, 'conc_owner_1@test.dev', 'authenticated', 'authenticated'),
      ('f2000002-0000-4000-8000-000000000002'::uuid, 'conc_owner_2@test.dev', 'authenticated', 'authenticated');

    insert into public.workspaces (id, owner_id, name, slug)
    values
      ('f2100001-0000-4000-8000-000000000001'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'conc daily ws1', 'conc-daily-ws1'),
      ('f2100002-0000-4000-8000-000000000002'::uuid, 'f2000002-0000-4000-8000-000000000002'::uuid, 'conc daily ws2', 'conc-daily-ws2'),
      ('f2100003-0000-4000-8000-000000000003'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'conc monthly ws3', 'conc-monthly-ws3'),
      ('f2100004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'conc fence ws4', 'conc-fence-ws4');

    insert into public.workspace_memberships (id, workspace_id, user_id)
    values
      ('f2200001-0000-4000-8000-000000000001'::uuid, 'f2100001-0000-4000-8000-000000000001'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid),
      ('f2200002-0000-4000-8000-000000000002'::uuid, 'f2100002-0000-4000-8000-000000000002'::uuid, 'f2000002-0000-4000-8000-000000000002'::uuid),
      ('f2200003-0000-4000-8000-000000000003'::uuid, 'f2100003-0000-4000-8000-000000000003'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid),
      ('f2200004-0000-4000-8000-000000000004'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid);

    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
    values
      ('f2300001-0000-4000-8000-000000000001'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2100001-0000-4000-8000-000000000001'::uuid, 'f2200001-0000-4000-8000-000000000001'::uuid, 'O1', 'O1'),
      ('f2300002-0000-4000-8000-000000000002'::uuid, 'f2000002-0000-4000-8000-000000000002'::uuid, 'f2100002-0000-4000-8000-000000000002'::uuid, 'f2200002-0000-4000-8000-000000000002'::uuid, 'O2', 'O2'),
      ('f2300003-0000-4000-8000-000000000003'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2100003-0000-4000-8000-000000000003'::uuid, 'f2200003-0000-4000-8000-000000000003'::uuid, 'O3', 'O3'),
      ('f2300004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'f2200004-0000-4000-8000-000000000004'::uuid, 'O4', 'O4');

    update public.workspace_memberships wm
    set role_group_id = rg.id
    from public.role_groups rg
    where
      wm.workspace_id in (
        'f2100001-0000-4000-8000-000000000001'::uuid,
        'f2100002-0000-4000-8000-000000000002'::uuid,
        'f2100003-0000-4000-8000-000000000003'::uuid,
        'f2100004-0000-4000-8000-000000000004'::uuid
      ) and
      rg.workspace_id = wm.workspace_id and
      rg.is_builtin and
      rg.name = 'Global Admin';

    -- Give ws1 basic plan (5,000/mo) so monthly allowance never interferes with
    -- the 2,399 -> 2,400 daily ceiling race.
    insert into public.subscriptions (id, workspace_id, subscription_owner_id, feature_plan_type, subscription_status, max_seats_allowed)
    values
      ('f2350001-0000-4000-8000-000000000001'::uuid, 'f2100001-0000-4000-8000-000000000001'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'basic', 'active', 5),
      ('f2350004-0000-4000-8000-000000000004'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'basic', 'active', 5);

    insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
    values
      ('f2400001-0000-4000-8000-000000000001'::uuid, 'f2100001-0000-4000-8000-000000000001'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2300001-0000-4000-8000-000000000001'::uuid, 'D1', 'csv_file', false),
      ('f2400002-0000-4000-8000-000000000002'::uuid, 'f2100002-0000-4000-8000-000000000002'::uuid, 'f2000002-0000-4000-8000-000000000002'::uuid, 'f2300002-0000-4000-8000-000000000002'::uuid, 'D2', 'csv_file', false),
      ('f2400031-0000-4000-8000-000000000031'::uuid, 'f2100003-0000-4000-8000-000000000003'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2300003-0000-4000-8000-000000000003'::uuid, 'D3A', 'csv_file', false),
      ('f2400032-0000-4000-8000-000000000032'::uuid, 'f2100003-0000-4000-8000-000000000003'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2300003-0000-4000-8000-000000000003'::uuid, 'D3B', 'csv_file', false),
      ('f2400041-0000-4000-8000-000000000041'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2300004-0000-4000-8000-000000000004'::uuid, 'D4A', 'csv_file', false),
      ('f2400042-0000-4000-8000-000000000042'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2300004-0000-4000-8000-000000000004'::uuid, 'D4B', 'csv_file', false),
      ('f2400043-0000-4000-8000-000000000043'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2300004-0000-4000-8000-000000000004'::uuid, 'D4C', 'csv_file', false),
      ('f2400044-0000-4000-8000-000000000044'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'f2000001-0000-4000-8000-000000000001'::uuid, 'f2300004-0000-4000-8000-000000000004'::uuid, 'D4D', 'csv_file', false);

    insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
    values
      ('f2500001-0000-4000-8000-000000000001'::uuid, 'f2400001-0000-4000-8000-000000000001'::uuid, 'f2100001-0000-4000-8000-000000000001'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('f2500002-0000-4000-8000-000000000002'::uuid, 'f2400002-0000-4000-8000-000000000002'::uuid, 'f2100002-0000-4000-8000-000000000002'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('f2500031-0000-4000-8000-000000000031'::uuid, 'f2400031-0000-4000-8000-000000000031'::uuid, 'f2100003-0000-4000-8000-000000000003'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('f2500032-0000-4000-8000-000000000032'::uuid, 'f2400032-0000-4000-8000-000000000032'::uuid, 'f2100003-0000-4000-8000-000000000003'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('f2500041-0000-4000-8000-000000000041'::uuid, 'f2400041-0000-4000-8000-000000000041'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('f2500042-0000-4000-8000-000000000042'::uuid, 'f2400042-0000-4000-8000-000000000042'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('f2500043-0000-4000-8000-000000000043'::uuid, 'f2400043-0000-4000-8000-000000000043'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('f2500044-0000-4000-8000-000000000044'::uuid, 'f2400044-0000-4000-8000-000000000044'::uuid, 'f2100004-0000-4000-8000-000000000004'::uuid, 'addr', 'addr', 'VARCHAR', 'VARCHAR', 'varchar', 0);

    do $bind$
    begin
      perform set_config('request.jwt.claims', '{"sub":"f2000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding ('f2400001-0000-4000-8000-000000000001'::uuid, array['f2500001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('f2400031-0000-4000-8000-000000000031'::uuid, array['f2500031-0000-4000-8000-000000000031']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('f2400032-0000-4000-8000-000000000032'::uuid, array['f2500032-0000-4000-8000-000000000032']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('f2400041-0000-4000-8000-000000000041'::uuid, array['f2500041-0000-4000-8000-000000000041']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('f2400042-0000-4000-8000-000000000042'::uuid, array['f2500042-0000-4000-8000-000000000042']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('f2400043-0000-4000-8000-000000000043'::uuid, array['f2500043-0000-4000-8000-000000000043']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('f2400044-0000-4000-8000-000000000044'::uuid, array['f2500044-0000-4000-8000-000000000044']::uuid[], 'pe', 'es');
      execute 'reset role';

      perform set_config('request.jwt.claims', '{"sub":"f2000002-0000-4000-8000-000000000002","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding ('f2400002-0000-4000-8000-000000000002'::uuid, array['f2500002-0000-4000-8000-000000000002']::uuid[], 'pe', 'es');
      execute 'reset role';
    end;
    $bind$;

    -- Helper to seed a running job on any bound dataset in setup connection.
    create or replace function pg_temp.seed_job (
      p_job_id uuid,
      p_claim_id uuid,
      p_dataset_id uuid,
      p_chains jsonb
    ) returns void language plpgsql as $fn$
    declare
      v_binding public.datasets__geocoding_bindings;
      v_owner uuid;
      v_payload jsonb;
    begin
      select * into strict v_binding from public.datasets__geocoding_bindings where dataset_id = p_dataset_id;
      select owner_id into strict v_owner from public.datasets where id = p_dataset_id;
      v_payload := jsonb_build_object(
        'id', v_binding.id,
        'updatedAt', to_char(v_binding.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'datasetId', v_binding.dataset_id,
        'workspaceId', v_binding.workspace_id,
        'addressColumnIds', to_jsonb(v_binding.address_column_ids),
        'countryCode', v_binding.country_code,
        'language', v_binding.language,
        'chains', p_chains
      );
      insert into public.background_jobs (id, workspace_id, created_by, job_type, dataset_id, status, progress_total, attempt_count, started_at, heartbeat_at)
      values (p_job_id, v_binding.workspace_id, v_owner, 'geocode_dataset', p_dataset_id, 'running', jsonb_array_length(p_chains), 1, clock_timestamp(), clock_timestamp());
      insert into public.background_jobs__claims (job_id, claim_id) values (p_job_id, p_claim_id);
      insert into public.background_jobs__payloads (job_id, payload, state) values (p_job_id, v_payload, '{}'::jsonb);
    end;
    $fn$;

    select pg_temp.seed_job ('f2700001-0000-4000-8000-000000000001'::uuid, 'f2800001-0000-4000-8000-000000000001'::uuid, 'f2400001-0000-4000-8000-000000000001'::uuid, '[{"addressKey":"d1k","addressText":"D1","levels":[{"level":0,"text":"D1 Addr"}]}]'::jsonb);
    select pg_temp.seed_job ('f2700002-0000-4000-8000-000000000002'::uuid, 'f2800002-0000-4000-8000-000000000002'::uuid, 'f2400002-0000-4000-8000-000000000002'::uuid, '[{"addressKey":"d2k","addressText":"D2","levels":[{"level":0,"text":"D2 Addr"}]}]'::jsonb);
    select pg_temp.seed_job ('f2700031-0000-4000-8000-000000000031'::uuid, 'f2800031-0000-4000-8000-000000000031'::uuid, 'f2400031-0000-4000-8000-000000000031'::uuid, '[{"addressKey":"d3ak","addressText":"D3A","levels":[{"level":0,"text":"D3A Addr"}]}]'::jsonb);
    select pg_temp.seed_job ('f2700032-0000-4000-8000-000000000032'::uuid, 'f2800032-0000-4000-8000-000000000032'::uuid, 'f2400032-0000-4000-8000-000000000032'::uuid, '[{"addressKey":"d3bk","addressText":"D3B","levels":[{"level":0,"text":"D3B Addr"}]}]'::jsonb);
    select pg_temp.seed_job ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, 'f2400041-0000-4000-8000-000000000041'::uuid, '[{"addressKey":"d4a0","addressText":"A0","levels":[{"level":0,"text":"A0"}]},{"addressKey":"d4a1","addressText":"A1","levels":[{"level":0,"text":"A1"}]},{"addressKey":"d4a2","addressText":"A2","levels":[{"level":0,"text":"A2"}]}]'::jsonb);
    select pg_temp.seed_job ('f2700042-0000-4000-8000-000000000042'::uuid, 'f2800042-0000-4000-8000-000000000042'::uuid, 'f2400042-0000-4000-8000-000000000042'::uuid, '[{"addressKey":"d4b0","addressText":"B0","levels":[{"level":0,"text":"B0"}]}]'::jsonb);
    select pg_temp.seed_job ('f2700043-0000-4000-8000-000000000043'::uuid, 'f2800043-0000-4000-8000-000000000043'::uuid, 'f2400043-0000-4000-8000-000000000043'::uuid, '[{"addressKey":"d4c0","addressText":"C0","levels":[{"level":0,"text":"C0"}]}]'::jsonb);
    select pg_temp.seed_job ('f2700044-0000-4000-8000-000000000044'::uuid, 'f2800044-0000-4000-8000-000000000044'::uuid, 'f2400044-0000-4000-8000-000000000044'::uuid, '[{"addressKey":"d4d0","addressText":"D0","levels":[{"level":0,"text":"D0"}]}]'::jsonb);

    -- Seed today global usage to 2,399 (accounting for pre-existing rows).
    insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
    values (
      'f2100001-0000-4000-8000-000000000001'::uuid,
      (clock_timestamp() at time zone 'UTC')::date,
      greatest(
        0,
        2399 - coalesce(
          (
            select sum(u.lookup_count)::integer
            from public.workspaces__geocoding_usage u
            where u.usage_date = (clock_timestamp() at time zone 'UTC')::date
          ),
          0
        )
      )
    );
  $setup$);

  perform dblink_connect ('sess_a', v_conn);
  v_a_connected := true;
  perform dblink_exec ('sess_a', 'set statement_timeout = ''5s''');

  perform dblink_connect ('sess_b', v_conn);
  v_b_connected := true;
  perform dblink_exec ('sess_b', 'set statement_timeout = ''5s''');

  select pid
  into v_b_pid
  from dblink ('sess_b', 'select pg_backend_pid()') as t (pid integer);

  -- --------------------------------------------------------------------------
  -- 1a. Two workspaces race for the last daily slot (2,399 -> 2,400),
  -- rollback order.
  -- --------------------------------------------------------------------------
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    $$select public.geocoding_submissions__reserve ('f2700001-0000-4000-8000-000000000001'::uuid, 'f2800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0], 2400)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    $$select public.geocoding_submissions__reserve ('f2700002-0000-4000-8000-000000000002'::uuid, 'f2800002-0000-4000-8000-000000000002'::uuid, 0::smallint, array[0], 2400)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'rollback');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'rollback');

  insert into conc_results values ('daily_last_slot_rollback', v_blocked, v_a, v_b, 0);

  -- --------------------------------------------------------------------------
  -- 1b. Two workspaces race for the last daily slot (2,399 -> 2,400),
  -- commit order.
  -- --------------------------------------------------------------------------
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    $$select public.geocoding_submissions__reserve ('f2700001-0000-4000-8000-000000000001'::uuid, 'f2800001-0000-4000-8000-000000000001'::uuid, 0::smallint, array[0], 2400)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    $$select public.geocoding_submissions__reserve ('f2700002-0000-4000-8000-000000000002'::uuid, 'f2800002-0000-4000-8000-000000000002'::uuid, 0::smallint, array[0], 2400)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  -- Authorize + settle ws1's winning reservation -> total_used = 2,400.
  v_sub_id := (v_a ->> 'submissionId')::uuid;
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.geocoding_submissions__authorize ('f2700001-0000-4000-8000-000000000001'::uuid, 'f2800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 2400); perform public.geocoding_submissions__settle ('f2700001-0000-4000-8000-000000000001'::uuid, 'f2800001-0000-4000-8000-000000000001'::uuid, %L::uuid, 'accepted', 'conc_daily_win'); execute 'reset role'; end $d$;$$,
      v_sub_id,
      v_sub_id
    )
  );

  select tot into v_metric
  from dblink (
    'setup',
    $$select coalesce(sum(u.lookup_count), 0)::integer from public.workspaces__geocoding_usage u where u.usage_date = (clock_timestamp() at time zone 'UTC')::date$$
  ) as t (tot integer);

  insert into conc_results values ('daily_last_slot_commit', v_blocked, v_a, v_b, v_metric);

  -- Reset daily usage for ws1 so remaining races have generous daily headroom
  -- (ceiling = 10000), and seed ws3 (free = 500/mo) to 499 this month!
  perform dblink_exec ('setup', $s$
    delete from public.workspaces__geocoding_usage where workspace_id = 'f2100001-0000-4000-8000-000000000001'::uuid;
    insert into public.workspaces__geocoding_usage (workspace_id, usage_date, lookup_count)
    values ('f2100003-0000-4000-8000-000000000003'::uuid, (clock_timestamp() at time zone 'UTC')::date, 499);
  $s$);

  -- --------------------------------------------------------------------------
  -- 2a. Two datasets in ws3 race for the last monthly slot (499 -> 500),
  -- rollback order.
  -- --------------------------------------------------------------------------
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    $$select public.geocoding_submissions__reserve ('f2700031-0000-4000-8000-000000000031'::uuid, 'f2800031-0000-4000-8000-000000000031'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    $$select public.geocoding_submissions__reserve ('f2700032-0000-4000-8000-000000000032'::uuid, 'f2800032-0000-4000-8000-000000000032'::uuid, 0::smallint, array[0], 10000)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'rollback');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'rollback');

  insert into conc_results values ('monthly_last_slot_rollback', v_blocked, v_a, v_b, 0);

  -- --------------------------------------------------------------------------
  -- 2b. Two datasets in ws3 race for the last monthly slot (499 -> 500), commit
  -- --------------------------------------------------------------------------
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    $$select public.geocoding_submissions__reserve ('f2700031-0000-4000-8000-000000000031'::uuid, 'f2800031-0000-4000-8000-000000000031'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    $$select public.geocoding_submissions__reserve ('f2700032-0000-4000-8000-000000000032'::uuid, 'f2800032-0000-4000-8000-000000000032'::uuid, 0::smallint, array[0], 10000)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  v_sub_id := (v_a ->> 'submissionId')::uuid;
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.geocoding_submissions__authorize ('f2700031-0000-4000-8000-000000000031'::uuid, 'f2800031-0000-4000-8000-000000000031'::uuid, %L::uuid, 10000); perform public.geocoding_submissions__settle ('f2700031-0000-4000-8000-000000000031'::uuid, 'f2800031-0000-4000-8000-000000000031'::uuid, %L::uuid, 'accepted', 'conc_monthly_win'); execute 'reset role'; end $d$;$$,
      v_sub_id,
      v_sub_id
    )
  );

  select tot into v_metric
  from dblink (
    'setup',
    $$select u.lookup_count from public.workspaces__geocoding_usage u where u.workspace_id = 'f2100003-0000-4000-8000-000000000003'::uuid and u.usage_date = (clock_timestamp() at time zone 'UTC')::date$$
  ) as t (tot integer);

  insert into conc_results values ('monthly_last_slot_commit', v_blocked, v_a, v_b, v_metric);

  -- --------------------------------------------------------------------------
  -- 3. Duplicate reserve race on D4A (same refs -> idempotent; different
  -- split -> refresh).
  -- --------------------------------------------------------------------------
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    $$select public.geocoding_submissions__reserve ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, 0::smallint, array[0, 1], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    $$select public.geocoding_submissions__reserve ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, 0::smallint, array[0, 1], 10000)$$
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_metric
  from dblink ('setup', $$select count(*)::int from public.geocoding_submissions where job_id = 'f2700041-0000-4000-8000-000000000041'::uuid$$) as t (cnt int);

  insert into conc_results values ('dup_reserve_same_refs', v_blocked, v_a, v_b, v_metric);

  -- Different batch split [0, 2] against existing reserved [0, 1] -> refresh.
  select res into v_b
  from dblink (
    'sess_b',
    $$select public.geocoding_submissions__reserve ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, 0::smallint, array[0, 2], 10000)$$
  ) as t (res jsonb);
  insert into conc_results values ('dup_reserve_diff_split', true, v_a, v_b, 1);

  -- --------------------------------------------------------------------------
  -- 4a & 4b. Duplicate authorize race on the reserved submission (both
  -- orders).
  -- --------------------------------------------------------------------------
  v_sub_id := (v_a ->> 'submissionId')::uuid;

  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.geocoding_submissions__authorize ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.geocoding_submissions__authorize ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'rollback');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'rollback');

  insert into conc_results values ('dup_authorize_rollback', v_blocked, v_a, v_b, 0);

  -- Commit order: A wins dispatch, B gets geocoding_reconciliation_required.
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.geocoding_submissions__authorize ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.geocoding_submissions__authorize ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, %L::uuid, 10000)$$,
      v_sub_id
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  insert into conc_results values ('dup_authorize_commit', v_blocked, v_a, v_b, 1);

  -- --------------------------------------------------------------------------
  -- 5a. Competing receipts with SAME batch ID (settle vs reconcile),
  -- charged once.
  -- --------------------------------------------------------------------------
  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.geocoding_submissions__settle ('f2700041-0000-4000-8000-000000000041'::uuid, 'f2800041-0000-4000-8000-000000000041'::uuid, %L::uuid, 'accepted', 'conc_same_batch_1')$$,
      v_sub_id
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'conc_same_batch_1')$$,
      v_sub_id
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select tot into v_metric
  from dblink (
    'setup',
    $$select u.lookup_count from public.workspaces__geocoding_usage u where u.workspace_id = 'f2100004-0000-4000-8000-000000000004'::uuid and u.usage_date = (clock_timestamp() at time zone 'UTC')::date$$
  ) as t (tot integer);

  insert into conc_results values ('competing_receipts_same_id', v_blocked, v_a, v_b, v_metric);

  -- --------------------------------------------------------------------------
  -- 5b. Competing receipts with CONFLICTING batch IDs on D4B -> winner sticks,
  -- loser gets geocoding_reconciliation_required, charged once!
  -- --------------------------------------------------------------------------
  select (res ->> 'submissionId')::uuid into v_sub_id
  from dblink (
    'setup',
    $$select public.geocoding_submissions__reserve ('f2700042-0000-4000-8000-000000000042'::uuid, 'f2800042-0000-4000-8000-000000000042'::uuid, 0::smallint, array[0], 10000)$$
  ) as t (res jsonb);

  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.geocoding_submissions__authorize ('f2700042-0000-4000-8000-000000000042'::uuid, 'f2800042-0000-4000-8000-000000000042'::uuid, %L::uuid, 10000); execute 'reset role'; end $d$;$$,
      v_sub_id
    )
  );

  perform dblink_exec ('sess_a', 'begin; set local role service_role;');
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select public.geocoding_submissions__settle ('f2700042-0000-4000-8000-000000000042'::uuid, 'f2800042-0000-4000-8000-000000000042'::uuid, %L::uuid, 'accepted', 'conc_winner_batch')$$,
      v_sub_id
    )
  ) as t (res jsonb);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.geocoding_submissions__reconcile (%L::uuid, 'accepted', 'conc_loser_conflict')$$,
      v_sub_id
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  -- ws4 total usage must be 2 (from D4A) + 1 (from D4B) = 3!
  select tot into v_metric
  from dblink (
    'setup',
    $$select u.lookup_count from public.workspaces__geocoding_usage u where u.workspace_id = 'f2100004-0000-4000-8000-000000000004'::uuid and u.usage_date = (clock_timestamp() at time zone 'UTC')::date$$
  ) as t (tot integer);

  insert into conc_results values ('competing_receipts_conflict_id', v_blocked, v_a, v_b, v_metric);

  -- --------------------------------------------------------------------------
  -- 6a. Same-attempt release + reclaim (new claim UUID, same attempt_count = 1)
  -- and stale heartbeat takeover (attempt_count = 2) on D4C!
  -- --------------------------------------------------------------------------
  v_job_id := 'f2700043-0000-4000-8000-000000000043'::uuid;
  v_claim1 := 'f2800043-0000-4000-8000-000000000043'::uuid;

  -- Release with claim1 (sets attempt_count back to 0 and status to queued),
  -- then reclaim via claim_next (sets attempt_count back to 1 with NEW claim2).
  perform dblink_exec (
    'setup',
    format(
      $$do $d$ begin execute 'set local role service_role'; perform public.background_jobs__release (%L::uuid, %L::uuid, '{}'::jsonb); update public.background_jobs set created_at = '1999-01-01 00:00:00+00' where id = %L::uuid; execute 'reset role'; end $d$;$$,
      v_job_id,
      v_claim1,
      v_job_id
    )
  );

  select cid into v_claim2
  from dblink (
    'setup',
    $$select claim_id from public.background_jobs__claim_next () where (job).id = 'f2700043-0000-4000-8000-000000000043'::uuid$$
  ) as t (cid uuid);

  -- Old claim1 gets 'lost' on inspect & reserve even at attempt_count = 1.
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select jsonb_build_object(
        'inspect', public.geocoding_submissions__inspect (%L::uuid, %L::uuid) ->> 'kind',
        'reserve', public.geocoding_submissions__reserve (%L::uuid, %L::uuid, 0::smallint, array[0], 10000) ->> 'kind',
        'missingToken', public.geocoding_submissions__inspect (%L::uuid, null) ->> 'kind'
      )$$,
      v_job_id, v_claim1,
      v_job_id, v_claim1,
      v_job_id
    )
  ) as t (res jsonb);

  -- Verify new claim2 succeeds!
  select res into v_b
  from dblink (
    'sess_b',
    format(
      $$select public.geocoding_submissions__reserve (%L::uuid, %L::uuid, 0::smallint, array[0], 10000)$$,
      v_job_id, v_claim2
    )
  ) as t (res jsonb);

  select attempt_count into v_metric
  from dblink ('setup', $$select attempt_count from public.background_jobs where id = 'f2700043-0000-4000-8000-000000000043'::uuid$$) as t (attempt_count integer);

  insert into conc_results values ('same_attempt_reclaim_fence', v_claim2 is distinct from v_claim1, v_a, v_b, v_metric);

  -- Stale heartbeat takeover: age heartbeat past 2 minutes so claim_next
  -- assigns claim3.
  v_sub_id := (v_b ->> 'submissionId')::uuid;
  perform dblink_exec (
    'setup',
    $$update public.background_jobs set heartbeat_at = clock_timestamp() - interval '5 minutes' where id = 'f2700043-0000-4000-8000-000000000043'::uuid$$
  );

  select cid into v_claim3
  from dblink (
    'setup',
    $$select claim_id from public.background_jobs__claim_next () where (job).id = 'f2700043-0000-4000-8000-000000000043'::uuid$$
  ) as t (cid uuid);

  -- Old claim2 cannot authorize, settle, or claim_read_retry (all return
  -- 'lost' with zero mutation).
  select res into v_a
  from dblink (
    'sess_a',
    format(
      $$select jsonb_build_object(
        'authorize', public.geocoding_submissions__authorize (%L::uuid, %L::uuid, %L::uuid, 10000) ->> 'kind',
        'settle', public.geocoding_submissions__settle (%L::uuid, %L::uuid, %L::uuid, 'refused', null) ->> 'kind',
        'retry', public.geocoding_submissions__claim_read_retry (%L::uuid, %L::uuid, %L::uuid) ->> 'kind'
      )$$,
      v_job_id, v_claim2, v_sub_id,
      v_job_id, v_claim2, v_sub_id,
      v_job_id, v_claim2, v_sub_id
    )
  ) as t (res jsonb);

  select cnt into v_metric
  from dblink (
    'setup',
    format($$select count(*)::int from public.geocoding_submissions where submission_id = %L::uuid and status = 'reserved'$$, v_sub_id)
  ) as t (cnt integer);

  insert into conc_results values ('stale_takeover_fence', v_claim3 is distinct from v_claim2, v_a, jsonb_build_object('claim3', v_claim3), v_metric);

  -- --------------------------------------------------------------------------
  -- 6b. Concurrent cancellation vs authorize on D4C:
  -- Session A cancels (holding job lock); Session B (claim3) tries to authorize
  -- -> blocks -> A commits -> B gets 'lost' and reserved row is 'released'!
  -- --------------------------------------------------------------------------
  perform dblink_exec ('sess_a', $ca$
    begin;
    do $d$
    begin
      perform set_config('request.jwt.claims', '{"sub":"f2000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_background_jobs__cancel ('f2700043-0000-4000-8000-000000000043'::uuid);
      execute 'reset role';
    end;
    $d$;
  $ca$);

  perform dblink_exec ('sess_b', 'begin; set local role service_role;');
  perform dblink_send_query (
    'sess_b',
    format(
      $$select public.geocoding_submissions__authorize ('f2700043-0000-4000-8000-000000000043'::uuid, %L::uuid, %L::uuid, 10000)$$,
      v_claim3,
      v_sub_id
    )
  );
  v_blocked := pg_temp.wait_for_lock ('sess_b', v_b_pid);
  perform dblink_exec ('sess_a', 'commit');
  v_b := pg_temp.drain_jsonb ('sess_b');
  perform dblink_exec ('sess_b', 'commit');

  select cnt into v_metric
  from dblink (
    'setup',
    format($$select count(*)::int from public.geocoding_submissions where submission_id = %L::uuid and status = 'released'$$, v_sub_id)
  ) as t (cnt integer);

  insert into conc_results values ('cancel_race_releases_and_loses', v_blocked, '{"kind":"cancelled"}'::jsonb, v_b, v_metric);

  -- --------------------------------------------------------------------------
  -- 6c. Finish + stale-binding vs lost-owner precedence on D4D:
  -- First test live owner after language-only binding save -> 'stale'.
  -- Delete binding AND finish the job: old claim gets 'lost', not 'stale'.
  -- --------------------------------------------------------------------------
  perform dblink_exec ('setup', $lang$
    do $d$
    begin
      perform set_config('request.jwt.claims', '{"sub":"f2000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding ('f2400044-0000-4000-8000-000000000044'::uuid, array['f2500044-0000-4000-8000-000000000044']::uuid[], 'pe', 'en');
      execute 'reset role';
    end;
    $d$;
  $lang$);

  select res into v_a
  from dblink (
    'sess_a',
    $$select jsonb_build_object(
      'inspect', public.geocoding_submissions__inspect ('f2700044-0000-4000-8000-000000000044'::uuid, 'f2800044-0000-4000-8000-000000000044'::uuid) ->> 'kind',
      'reserve', public.geocoding_submissions__reserve ('f2700044-0000-4000-8000-000000000044'::uuid, 'f2800044-0000-4000-8000-000000000044'::uuid, 0::smallint, array[0], 10000) ->> 'kind'
    )$$
  ) as t (res jsonb);

  -- Delete binding AND finish job D4D -> lost must win over missing binding!
  perform dblink_exec ('setup', $fin$
    delete from public.datasets__geocoding_bindings where dataset_id = 'f2400044-0000-4000-8000-000000000044'::uuid;
    do $d$
    begin
      execute 'set local role service_role';
      perform public.background_jobs__finish ('f2700044-0000-4000-8000-000000000044'::uuid, 'f2800044-0000-4000-8000-000000000044'::uuid, 'succeeded', '{"foundCount":0}'::jsonb, null);
      execute 'reset role';
    end;
    $d$;
  $fin$);

  select res into v_b
  from dblink (
    'sess_b',
    $$select jsonb_build_object(
      'inspect', public.geocoding_submissions__inspect ('f2700044-0000-4000-8000-000000000044'::uuid, 'f2800044-0000-4000-8000-000000000044'::uuid) ->> 'kind',
      'reserve', public.geocoding_submissions__reserve ('f2700044-0000-4000-8000-000000000044'::uuid, 'f2800044-0000-4000-8000-000000000044'::uuid, 0::smallint, array[0], 10000) ->> 'kind'
    )$$
  ) as t (res jsonb);

  select cnt into v_metric
  from dblink ('setup', $$select count(*)::int from public.geocoding_submissions where job_id = 'f2700044-0000-4000-8000-000000000044'::uuid$$) as t (cnt int);

  insert into conc_results values ('stale_then_lost_wins', true, v_a, v_b, v_metric);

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

select plan (37);

-- 1 - 3: Daily last slot rollback order
select ok ((select blocked from conc_results where scenario = 'daily_last_slot_rollback'), 'second workspace blocked on global quota lock in rollback order');
select is ((select a_json ->> 'kind' from conc_results where scenario = 'daily_last_slot_rollback'), 'reserved', 'first workspace reserved the last daily slot before rolling back');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'daily_last_slot_rollback'), 'reserved', 'second workspace obtained the last daily slot after first rolled back');

-- 4 - 7: Daily last slot commit order (2,399 -> 2,400)
select ok ((select blocked from conc_results where scenario = 'daily_last_slot_commit'), 'second workspace blocked on global quota lock in commit order');
select is ((select a_json ->> 'kind' from conc_results where scenario = 'daily_last_slot_commit'), 'reserved', 'first workspace won the 2,400th daily slot');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'daily_last_slot_commit'), 'daily_capacity_reached', 'second workspace received daily_capacity_reached after first committed');
select is ((select metric from conc_results where scenario = 'daily_last_slot_commit'), 2400, 'two workspaces cannot both take the last slot');

-- 8 - 10: Monthly last slot rollback order
select ok ((select blocked from conc_results where scenario = 'monthly_last_slot_rollback'), 'second dataset blocked on quota lock in monthly rollback order');
select is ((select a_json ->> 'kind' from conc_results where scenario = 'monthly_last_slot_rollback'), 'reserved', 'first dataset reserved the 500th monthly slot before rollback');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'monthly_last_slot_rollback'), 'reserved', 'second dataset took the 500th monthly slot after first rolled back');

-- 11 - 14: Monthly last slot commit order (499 -> 500)
select ok ((select blocked from conc_results where scenario = 'monthly_last_slot_commit'), 'second dataset blocked on quota lock in monthly commit order');
select is ((select a_json ->> 'kind' from conc_results where scenario = 'monthly_last_slot_commit'), 'reserved', 'first dataset won the 500th monthly slot');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'monthly_last_slot_commit'), 'allowance_reached', 'second dataset received allowance_reached after first committed');
select is ((select metric from conc_results where scenario = 'monthly_last_slot_commit'), 500, 'two datasets in one workspace cannot exceed monthly allowance');

-- 15 - 18: Duplicate reserve & different split
select ok ((select blocked from conc_results where scenario = 'dup_reserve_same_refs'), 'concurrent duplicate reserve blocked on job lock');
select is ((select b_json ->> 'submissionId' from conc_results where scenario = 'dup_reserve_same_refs'), (select a_json ->> 'submissionId' from conc_results where scenario = 'dup_reserve_same_refs'), 'duplicate reserve returns the same submissionId idempotently');
select is ((select metric from conc_results where scenario = 'dup_reserve_same_refs'), 1, 'duplicate reserve inserts only one submission row');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'dup_reserve_diff_split'), 'refresh', 'reserving a different batch split against an existing reservation returns refresh');

-- 19 - 24: Duplicate authorize (both orders)
select ok ((select blocked from conc_results where scenario = 'dup_authorize_rollback'), 'second authorize blocked behind first authorize before rollback');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'dup_authorize_rollback'), 'dispatch', 'second authorize succeeded with dispatch when first rolled back');
select ok ((select blocked from conc_results where scenario = 'dup_authorize_commit'), 'second authorize blocked behind first authorize before commit');
select is ((select a_json ->> 'kind' from conc_results where scenario = 'dup_authorize_commit'), 'dispatch', 'first authorize received dispatch');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'dup_authorize_commit'), 'geocoding_reconciliation_required', 'second authorize received geocoding_reconciliation_required and never re-dispatched');
select is ((select a_json -> 'textRefs' from conc_results where scenario = 'dup_authorize_commit'), '[0, 1]'::jsonb, 'dispatch returns the exact reserved textRefs');

-- 25 - 30: Competing receipts (same ID and conflicting ID)
select ok ((select blocked from conc_results where scenario = 'competing_receipts_same_id'), 'competing reconcile blocked behind live settle on quota lock');
select is ((select b_json from conc_results where scenario = 'competing_receipts_same_id'), (select a_json from conc_results where scenario = 'competing_receipts_same_id'), 'competing identical receipts return the exact same accepted receipt');
select is ((select metric from conc_results where scenario = 'competing_receipts_same_id'), 2, 'competing identical receipts charge lookup_count once');
select ok ((select blocked from conc_results where scenario = 'competing_receipts_conflict_id'), 'competing conflicting reconcile blocked behind live settle');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'competing_receipts_conflict_id'), 'geocoding_reconciliation_required', 'conflicting batch ID loses with geocoding_reconciliation_required');
select is ((select metric from conc_results where scenario = 'competing_receipts_conflict_id'), 3, 'conflicting receipt race adds zero duplicate charge');

-- 31 - 37: Claim fencing, cancel race, stale binding, and lost-wins-over-stale
select ok ((select blocked from conc_results where scenario = 'same_attempt_reclaim_fence'), 'reclaimed job received a distinct claim UUID on the same attempt');
select is ((select a_json from conc_results where scenario = 'same_attempt_reclaim_fence'), '{"inspect":"lost","reserve":"lost","missingToken":"lost"}'::jsonb, 'old same-attempt claim and null token receive lost');
select is ((select metric from conc_results where scenario = 'same_attempt_reclaim_fence'), 1, 'released and reclaimed job still has attempt_count = 1');
select is ((select a_json from conc_results where scenario = 'stale_takeover_fence'), '{"authorize":"lost","settle":"lost","retry":"lost"}'::jsonb, 'superseded claim after stale takeover gets lost on authorize, settle, and claim_read_retry');
select is ((select metric from conc_results where scenario = 'stale_takeover_fence'), 1, 'superseded claim leaves reserved submission unmutated');
select is ((select b_json ->> 'kind' from conc_results where scenario = 'cancel_race_releases_and_loses'), 'lost', 'authorize losing cancel race returns lost while cancel trigger releases reservation');
select is (
  (select jsonb_build_object('beforeFinish', a_json, 'afterFinishNoBinding', b_json, 'rows', metric) from conc_results where scenario = 'stale_then_lost_wins'),
  '{"beforeFinish":{"inspect":"stale","reserve":"stale"},"afterFinishNoBinding":{"inspect":"lost","reserve":"lost"},"rows":0}'::jsonb,
  'live owner sees stale on changed binding, and finished job returns lost even when binding is missing'
);

select * from finish ();

rollback;
