\set ON_ERROR_STOP on

/**
 * Two-session concurrency verification for
 * `rpc_background_jobs__start_geocode_dataset`.
 *
 * Uses committed synthetic fixtures through `dblink`, 5-second statement
 * timeouts, and deterministic `pg_locks` barriers (never bare sleep) to race:
 * - two concurrent starts on one dataset (both commit and rollback orders),
 * - workspace membership revocation while waiting on the dataset lock,
 * - workspace membership revocation while waiting on the permission lock,
 * - resource share revocation while waiting on the permission lock,
 * - input column deletion and input column move to another dataset,
 * - language-only save, reordered inputs save, and country change save,
 * - output column cascade deletion alone and delete-plus-recreate with a new
 *   binding ID carrying identical column, country, and language values.
 *
 * All connections and committed fixtures are cleaned up on both success and
 * exception so nothing leaks into the database.
 */
begin;

set search_path to extensions, public;

create extension if not exists dblink with schema extensions;

/** Builds a connection string to the current database for `dblink`. */
create function pg_temp.connection_string () returns text language sql as $$
  -- Uses inet_server_addr() instead of 127.0.0.1: local loopback uses trust
  -- auth, which Postgres rejects for non-superuser dblink connections.
  select format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(),
    host(inet_server_addr()),
    inet_server_port()
  );
$$;

/** Returns SQL that removes all committed synthetic fixtures. */
create function pg_temp.fixture_cleanup_sql () returns text language sql as $$
  select $cleanup$
    do $gc$
    begin
      if to_regclass('public.geocoding_submissions') is not null then
        execute 'delete from public.geocoding_submissions where workspace_id = ''e1100001-0000-4000-8000-000000000001''::uuid';
      end if;
    end;
    $gc$;
    delete from public.workspaces
    where id = 'e1100001-0000-4000-8000-000000000001'::uuid;
    delete from public.usage_analytics_events
    where user_id in (
      'e1000001-0000-4000-8000-000000000001'::uuid,
      'e1000002-0000-4000-8000-000000000002'::uuid,
      'e1000003-0000-4000-8000-000000000003'::uuid,
      'e1000004-0000-4000-8000-000000000004'::uuid
    );
    delete from auth.users
    where id in (
      'e1000001-0000-4000-8000-000000000001'::uuid,
      'e1000002-0000-4000-8000-000000000002'::uuid,
      'e1000003-0000-4000-8000-000000000003'::uuid,
      'e1000004-0000-4000-8000-000000000004'::uuid
    );
  $cleanup$;
$$;

/**
 * Waits until `p_pid` holds an ungranted lock entry in `pg_locks` or the
 * async `p_conn` query finishes early. Returns true iff lock blocking was
 * observed before the query completed.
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

/** Drains an async dblink query returning one text column. */
create function pg_temp.drain_text (p_conn text) returns text language plpgsql as $$
declare
  v_result text;
  v_val text;
begin
  loop
    select r.val
    into v_val
    from dblink_get_result (p_conn) as r (val text);

    exit when not found;
    if v_result is null then
      v_result := v_val;
    end if;
  end loop;
  return v_result;
end;
$$;

/** Returns the SQL that installs the remote `pg_temp.try_start` helper. */
create function pg_temp.install_remote_helpers_sql () returns text language sql as $$
  select $helper$
    create function pg_temp.try_start (
      p_user_id uuid,
      p_dataset_id uuid,
      p_chains jsonb,
      p_expected_binding jsonb
    ) returns text language plpgsql as $fn$
    declare
      v_job_id uuid;
      v_state text;
      v_hint text;
    begin
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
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
            v_hint = pg_exception_hint;
          execute 'reset role';
          if nullif(v_hint, '') is not null then
            return v_state || ':' || v_hint;
          end if;
          return v_state;
      end;
      execute 'reset role';
      return 'ok:' || v_job_id::text;
    end;
    $fn$;
  $helper$;
$$;

create temporary table race_results (
  scenario text primary key,
  blocked boolean not null,
  outcome text,
  extra_count integer
) on commit drop;

do $race$
declare
  v_conn text := pg_temp.connection_string ();
  v_setup_connected boolean := false;
  v_blocker_connected boolean := false;
  v_racer_connected boolean := false;
  v_racer_pid integer;
  v_blocked boolean;
  v_first_outcome text;
  v_second_outcome text;
  v_snapshot jsonb;
  v_chains jsonb := '[{"addressKey":"race-key","addressText":"Race Addr","levels":[{"level":0,"text":"Race Addr, Peru"}]}]'::jsonb;
  v_live_count integer;
begin
  perform dblink_connect ('setup', v_conn);
  v_setup_connected := true;

  perform dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());

  -- Seed synthetic workspace, users, datasets, columns, shares, and bindings.
  -- ds1: dual start race (commit order + rollback order)
  -- ds2: membership removal while waiting on dataset lock (user2)
  -- ds3: membership removal while waiting on permission lock (user3)
  -- ds4: share removal while waiting on permission lock (user4, restricted)
  -- ds5: input column deletion race
  -- ds6: input column move race (destination is ds9)
  -- ds7: language-only, reordered inputs, and country change races
  -- ds8: output column delete alone and delete + recreate with new ID
  -- ds9: spare destination dataset for column move
  -- ds10: input column delete followed by latitude column cascade delete
  perform dblink_exec ('setup', $setup$
    insert into auth.users (id, email, aud, role)
    values
      ('e1000001-0000-4000-8000-000000000001'::uuid, 'race_owner@test.dev', 'authenticated', 'authenticated'),
      ('e1000002-0000-4000-8000-000000000002'::uuid, 'race_ed_ds_wait@test.dev', 'authenticated', 'authenticated'),
      ('e1000003-0000-4000-8000-000000000003'::uuid, 'race_ed_mem_wait@test.dev', 'authenticated', 'authenticated'),
      ('e1000004-0000-4000-8000-000000000004'::uuid, 'race_ed_share_wait@test.dev', 'authenticated', 'authenticated');

    insert into public.workspaces (id, owner_id, name, slug)
    values ('e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'geocode race ws', 'geocode-race-ws');

    insert into public.workspace_memberships (id, workspace_id, user_id)
    values
      ('e1200001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid),
      ('e1200002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000002-0000-4000-8000-000000000002'::uuid),
      ('e1200003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000003-0000-4000-8000-000000000003'::uuid),
      ('e1200004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000004-0000-4000-8000-000000000004'::uuid);

    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
    values
      ('e1300001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200001-0000-4000-8000-000000000001'::uuid, 'Owner', 'Owner'),
      ('e1300002-0000-4000-8000-000000000002'::uuid, 'e1000002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200002-0000-4000-8000-000000000002'::uuid, 'Ed DS Wait', 'Ed DS Wait'),
      ('e1300003-0000-4000-8000-000000000003'::uuid, 'e1000003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200003-0000-4000-8000-000000000003'::uuid, 'Ed Mem Wait', 'Ed Mem Wait'),
      ('e1300004-0000-4000-8000-000000000004'::uuid, 'e1000004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1200004-0000-4000-8000-000000000004'::uuid, 'Ed Share Wait', 'Ed Share Wait');

    update public.workspace_memberships wm
    set role_group_id = rg.id
    from public.role_groups rg
    where
      wm.workspace_id = 'e1100001-0000-4000-8000-000000000001'::uuid and
      rg.workspace_id = wm.workspace_id and
      rg.is_builtin and
      rg.name = case wm.user_id
        when 'e1000001-0000-4000-8000-000000000001'::uuid then 'Global Admin'
        else 'Global Editor'
      end;

    insert into public.datasets (id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted)
    values
      ('e1400001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS1', 'csv_file', false),
      ('e1400002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS2', 'csv_file', false),
      ('e1400003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS3', 'csv_file', false),
      ('e1400004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS4', 'csv_file', true),
      ('e1400005-0000-4000-8000-000000000005'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS5', 'csv_file', false),
      ('e1400006-0000-4000-8000-000000000006'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS6', 'csv_file', false),
      ('e1400007-0000-4000-8000-000000000007'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS7', 'csv_file', false),
      ('e1400008-0000-4000-8000-000000000008'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS8', 'csv_file', false),
      ('e1400009-0000-4000-8000-000000000009'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS9', 'csv_file', false),
      ('e1400010-0000-4000-8000-000000000010'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'e1000001-0000-4000-8000-000000000001'::uuid, 'e1300001-0000-4000-8000-000000000001'::uuid, 'DS10', 'csv_file', false);

    insert into public.resource_shares (id, workspace_id, resource_type, resource_id, principal_type, principal_id, role)
    values
      ('e1450002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'dataset', 'e1400002-0000-4000-8000-000000000002'::uuid, 'user', 'e1000002-0000-4000-8000-000000000002'::uuid, 'editor'),
      ('e1450003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'dataset', 'e1400003-0000-4000-8000-000000000003'::uuid, 'user', 'e1000003-0000-4000-8000-000000000003'::uuid, 'editor'),
      ('e1450004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'dataset', 'e1400004-0000-4000-8000-000000000004'::uuid, 'user', 'e1000004-0000-4000-8000-000000000004'::uuid, 'editor');

    insert into public.dataset_columns (id, dataset_id, workspace_id, original_name, name, original_data_type, detected_data_type, data_type, column_idx)
    values
      ('e1500001-0000-4000-8000-000000000001'::uuid, 'e1400001-0000-4000-8000-000000000001'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500002-0000-4000-8000-000000000002'::uuid, 'e1400002-0000-4000-8000-000000000002'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500003-0000-4000-8000-000000000003'::uuid, 'e1400003-0000-4000-8000-000000000003'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500004-0000-4000-8000-000000000004'::uuid, 'e1400004-0000-4000-8000-000000000004'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500005-0000-4000-8000-000000000005'::uuid, 'e1400005-0000-4000-8000-000000000005'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500006-0000-4000-8000-000000000006'::uuid, 'e1400006-0000-4000-8000-000000000006'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500007-0000-4000-8000-000000000007'::uuid, 'e1400007-0000-4000-8000-000000000007'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500017-0000-4000-8000-000000000017'::uuid, 'e1400007-0000-4000-8000-000000000007'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'city', 'city', 'VARCHAR', 'VARCHAR', 'varchar', 1),
      ('e1500008-0000-4000-8000-000000000008'::uuid, 'e1400008-0000-4000-8000-000000000008'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0),
      ('e1500010-0000-4000-8000-000000000010'::uuid, 'e1400010-0000-4000-8000-000000000010'::uuid, 'e1100001-0000-4000-8000-000000000001'::uuid, 'street', 'street', 'VARCHAR', 'VARCHAR', 'varchar', 0);

    -- Save bindings through the real RPC as the owner.
    do $bind$
    begin
      perform set_config('request.jwt.claims', '{"sub":"e1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding ('e1400001-0000-4000-8000-000000000001'::uuid, array['e1500001-0000-4000-8000-000000000001']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400002-0000-4000-8000-000000000002'::uuid, array['e1500002-0000-4000-8000-000000000002']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400003-0000-4000-8000-000000000003'::uuid, array['e1500003-0000-4000-8000-000000000003']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400004-0000-4000-8000-000000000004'::uuid, array['e1500004-0000-4000-8000-000000000004']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400005-0000-4000-8000-000000000005'::uuid, array['e1500005-0000-4000-8000-000000000005']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400006-0000-4000-8000-000000000006'::uuid, array['e1500006-0000-4000-8000-000000000006']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400007-0000-4000-8000-000000000007'::uuid, array['e1500007-0000-4000-8000-000000000007', 'e1500017-0000-4000-8000-000000000017']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400008-0000-4000-8000-000000000008'::uuid, array['e1500008-0000-4000-8000-000000000008']::uuid[], 'pe', 'es');
      perform public.rpc_datasets__save_geocoding_binding ('e1400010-0000-4000-8000-000000000010'::uuid, array['e1500010-0000-4000-8000-000000000010']::uuid[], 'pe', 'es');
      execute 'reset role';
    end;
    $bind$;
  $setup$);

  perform dblink_connect ('blocker', v_conn);
  v_blocker_connected := true;
  perform dblink_exec ('blocker', pg_temp.install_remote_helpers_sql ());
  perform dblink_exec ('blocker', 'set statement_timeout = ''5s''');

  perform dblink_connect ('racer', v_conn);
  v_racer_connected := true;
  perform dblink_exec ('racer', pg_temp.install_remote_helpers_sql ());
  perform dblink_exec ('racer', 'set statement_timeout = ''5s''');

  select pid
  into v_racer_pid
  from dblink ('racer', 'select pg_backend_pid()') as t (pid integer);

  -- Helper closure via setup query: read current expected binding JSON.
  -- --------------------------------------------------------------------------
  -- Scenario 1a: Race two starts on DS1; first rolls back -> second succeeds.
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', 'begin');
  select res into v_first_outcome
  from dblink ('blocker', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400001-0000-4000-8000-000000000001',
    v_chains::text,
    v_snapshot::text
  )) as t (res text);

  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400001-0000-4000-8000-000000000001',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'rollback');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and status in ('queued', 'running')$$) as t (cnt int);

  insert into race_results values (
    'dual_start_rollback_order',
    v_blocked,
    case when v_first_outcome like 'ok:%' and v_second_outcome like 'ok:%' then 'both_ok_one_live' else v_first_outcome || '|' || v_second_outcome end,
    v_live_count
  );

  -- Clean DS1 jobs before testing commit order.
  perform dblink_exec ('setup', $$delete from public.background_jobs where dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid$$);

  -- --------------------------------------------------------------------------
  -- Scenario 1b: Race two starts on DS1; first commits, second gets
  -- already_running.
  -- --------------------------------------------------------------------------
  perform dblink_exec ('blocker', 'begin');
  select res into v_first_outcome
  from dblink ('blocker', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400001-0000-4000-8000-000000000001',
    v_chains::text,
    v_snapshot::text
  )) as t (res text);

  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400001-0000-4000-8000-000000000001',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400001-0000-4000-8000-000000000001'::uuid and status in ('queued', 'running')$$) as t (cnt int);

  insert into race_results values (
    'dual_start_commit_order',
    v_blocked,
    case when v_first_outcome like 'ok:%' then v_second_outcome else 'first_failed:' || v_first_outcome end,
    v_live_count
  );

  -- --------------------------------------------------------------------------
  -- Scenario 2: Membership removal while waiting on the dataset lock (DS2).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400002-0000-4000-8000-000000000002'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $b$
    begin;
    do $d$
    begin
      perform 1
      from public.datasets
      where id = 'e1400002-0000-4000-8000-000000000002'::uuid
      for no key update;
    end;
    $d$;
  $b$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000002-0000-4000-8000-000000000002',
    'e1400002-0000-4000-8000-000000000002',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', $$delete from public.workspace_memberships where user_id = 'e1000002-0000-4000-8000-000000000002'::uuid; commit;$$);
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400002-0000-4000-8000-000000000002'::uuid$$) as t (cnt int);

  insert into race_results values ('revoke_membership_on_dataset_wait', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 3: Membership removal while waiting on the permission lock (DS3).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400003-0000-4000-8000-000000000003'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $$begin; delete from public.workspace_memberships where user_id = 'e1000003-0000-4000-8000-000000000003'::uuid;$$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000003-0000-4000-8000-000000000003',
    'e1400003-0000-4000-8000-000000000003',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400003-0000-4000-8000-000000000003'::uuid$$) as t (cnt int);

  insert into race_results values ('revoke_membership_on_perm_wait', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 4: Share removal while waiting on the permission lock (DS4).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400004-0000-4000-8000-000000000004'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $$begin; delete from public.resource_shares where id = 'e1450004-0000-4000-8000-000000000004'::uuid;$$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000004-0000-4000-8000-000000000004',
    'e1400004-0000-4000-8000-000000000004',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400004-0000-4000-8000-000000000004'::uuid$$) as t (cnt int);

  insert into race_results values ('revoke_share_on_perm_wait', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 5: Input column removal race (DS5).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400005-0000-4000-8000-000000000005'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $$begin; delete from public.dataset_columns where id = 'e1500005-0000-4000-8000-000000000005'::uuid;$$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400005-0000-4000-8000-000000000005',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400005-0000-4000-8000-000000000005'::uuid$$) as t (cnt int);

  insert into race_results values ('input_column_removed', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 6: Input column moved to another dataset race (DS6 -> DS9).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400006-0000-4000-8000-000000000006'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $$begin; update public.dataset_columns set dataset_id = 'e1400009-0000-4000-8000-000000000009'::uuid where id = 'e1500006-0000-4000-8000-000000000006'::uuid;$$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400006-0000-4000-8000-000000000006',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400006-0000-4000-8000-000000000006'::uuid$$) as t (cnt int);

  insert into race_results values ('input_column_moved', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 7a: Language-only save between preview and start (DS7).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400007-0000-4000-8000-000000000007'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $b$
    begin;
    do $d$
    begin
      perform set_config('request.jwt.claims', '{"sub":"e1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding (
        'e1400007-0000-4000-8000-000000000007'::uuid,
        array['e1500007-0000-4000-8000-000000000007', 'e1500017-0000-4000-8000-000000000017']::uuid[],
        'pe',
        'en'
      );
      execute 'reset role';
    end;
    $d$;
  $b$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400007-0000-4000-8000-000000000007',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400007-0000-4000-8000-000000000007'::uuid$$) as t (cnt int);

  insert into race_results values ('language_only_update', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 7b: Reordered inputs save between preview and start (DS7).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400007-0000-4000-8000-000000000007'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $b$
    begin;
    do $d$
    begin
      perform set_config('request.jwt.claims', '{"sub":"e1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding (
        'e1400007-0000-4000-8000-000000000007'::uuid,
        array['e1500017-0000-4000-8000-000000000017', 'e1500007-0000-4000-8000-000000000007']::uuid[],
        'pe',
        'en'
      );
      execute 'reset role';
    end;
    $d$;
  $b$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400007-0000-4000-8000-000000000007',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400007-0000-4000-8000-000000000007'::uuid$$) as t (cnt int);

  insert into race_results values ('reordered_inputs_update', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 7c: Country change save between preview and start (DS7).
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400007-0000-4000-8000-000000000007'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $b$
    begin;
    do $d$
    begin
      perform set_config('request.jwt.claims', '{"sub":"e1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding (
        'e1400007-0000-4000-8000-000000000007'::uuid,
        array['e1500017-0000-4000-8000-000000000017', 'e1500007-0000-4000-8000-000000000007']::uuid[],
        'cl',
        'en'
      );
      execute 'reset role';
    end;
    $d$;
  $b$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400007-0000-4000-8000-000000000007',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400007-0000-4000-8000-000000000007'::uuid$$) as t (cnt int);

  insert into race_results values ('country_change_update', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 8a: Output column cascade deletion while waiting on binding lock.
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400008-0000-4000-8000-000000000008'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $b$
    begin;
    delete from public.dataset_columns
    where id = (
      select latitude_column_id
      from public.datasets__geocoding_bindings
      where dataset_id = 'e1400008-0000-4000-8000-000000000008'::uuid
    );
  $b$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400008-0000-4000-8000-000000000008',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400008-0000-4000-8000-000000000008'::uuid$$) as t (cnt int);

  insert into race_results values ('output_column_deleted', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 8b: Output column delete + recreate with new binding ID carrying
  -- the exact same address columns, country, and language (DS8).
  -- --------------------------------------------------------------------------
  perform dblink_exec ('setup', $s$
    do $d$
    begin
      perform set_config('request.jwt.claims', '{"sub":"e1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding (
        'e1400008-0000-4000-8000-000000000008'::uuid,
        array['e1500008-0000-4000-8000-000000000008']::uuid[],
        'pe',
        'es'
      );
      execute 'reset role';
    end;
    $d$;
  $s$);

  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400008-0000-4000-8000-000000000008'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $b$
    begin;
    delete from public.dataset_columns
    where id = (
      select latitude_column_id
      from public.datasets__geocoding_bindings
      where dataset_id = 'e1400008-0000-4000-8000-000000000008'::uuid
    );
    do $d$
    begin
      perform set_config('request.jwt.claims', '{"sub":"e1000001-0000-4000-8000-000000000001","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.rpc_datasets__save_geocoding_binding (
        'e1400008-0000-4000-8000-000000000008'::uuid,
        array['e1500008-0000-4000-8000-000000000008']::uuid[],
        'pe',
        'es'
      );
      execute 'reset role';
    end;
    $d$;
  $b$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400008-0000-4000-8000-000000000008',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', 'commit');
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400008-0000-4000-8000-000000000008'::uuid$$) as t (cnt int);

  insert into race_results values ('output_column_recreated', v_blocked, v_second_outcome, v_live_count);

  -- --------------------------------------------------------------------------
  -- Scenario 8c: Input column deletion followed by latitude column cascade
  -- deletion while start is blocked (DS10) -> zero deadlock.
  -- --------------------------------------------------------------------------
  select snap into v_snapshot
  from dblink ('setup', $$select jsonb_build_object('id', b.id, 'updatedAt', to_char(b.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'datasetId', b.dataset_id, 'workspaceId', b.workspace_id, 'addressColumnIds', to_jsonb(b.address_column_ids), 'countryCode', b.country_code, 'language', b.language) from public.datasets__geocoding_bindings b where b.dataset_id = 'e1400010-0000-4000-8000-000000000010'::uuid$$) as t (snap jsonb);

  perform dblink_exec ('blocker', $b$
    begin;
    delete from public.dataset_columns
    where id = 'e1500010-0000-4000-8000-000000000010'::uuid;
  $b$);
  perform dblink_send_query ('racer', format(
    'select pg_temp.try_start(%L::uuid, %L::uuid, %L::jsonb, %L::jsonb)',
    'e1000001-0000-4000-8000-000000000001',
    'e1400010-0000-4000-8000-000000000010',
    v_chains::text,
    v_snapshot::text
  ));
  v_blocked := pg_temp.wait_for_lock ('racer', v_racer_pid);
  perform dblink_exec ('blocker', $b$
    delete from public.dataset_columns
    where id = (
      select latitude_column_id
      from public.datasets__geocoding_bindings
      where dataset_id = 'e1400010-0000-4000-8000-000000000010'::uuid
    );
    commit;
  $b$);
  v_second_outcome := pg_temp.drain_text ('racer');

  select cnt into v_live_count
  from dblink ('setup', $$select count(*)::int from public.background_jobs where dataset_id = 'e1400010-0000-4000-8000-000000000010'::uuid$$) as t (cnt int);

  insert into race_results values ('input_then_output_column_deleted', v_blocked, v_second_outcome, v_live_count);

  perform dblink_disconnect ('racer');
  v_racer_connected := false;
  perform dblink_disconnect ('blocker');
  v_blocker_connected := false;
  perform dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());
  perform dblink_disconnect ('setup');
  v_setup_connected := false;
exception
  when others then
    if v_racer_connected then
      begin
        perform dblink_cancel_query ('racer');
      exception
        when others then null;
      end;
      begin
        perform dblink_disconnect ('racer');
      exception
        when others then null;
      end;
    end if;

    if v_blocker_connected then
      begin
        perform dblink_exec ('blocker', 'rollback');
      exception
        when others then null;
      end;
      begin
        perform dblink_disconnect ('blocker');
      exception
        when others then null;
      end;
    end if;

    if v_setup_connected then
      begin
        perform dblink_exec ('setup', pg_temp.fixture_cleanup_sql ());
      exception
        when others then null;
      end;
      begin
        perform dblink_disconnect ('setup');
      exception
        when others then null;
      end;
    end if;

    raise;
end;
$race$;

select plan (36);

-- 1 - 3: Dual start (rollback order)
select ok ((select blocked from race_results where scenario = 'dual_start_rollback_order'), 'second start blocked on first start transaction');
select is ((select outcome from race_results where scenario = 'dual_start_rollback_order'), 'both_ok_one_live', 'second start succeeded after first start rolled back');
select is ((select extra_count from race_results where scenario = 'dual_start_rollback_order'), 1, 'exactly one live job exists after rollback-order race');

-- 4 - 6: Dual start (commit order)
select ok ((select blocked from race_results where scenario = 'dual_start_commit_order'), 'second start blocked on first start before commit');
select is ((select outcome from race_results where scenario = 'dual_start_commit_order'), '23514:already_running', 'second start received already_running after first start committed');
select is ((select extra_count from race_results where scenario = 'dual_start_commit_order'), 1, 'at most one live job exists after concurrent starts');

-- 7 - 9: Membership removal while waiting on dataset lock
select ok ((select blocked from race_results where scenario = 'revoke_membership_on_dataset_wait'), 'start blocked waiting on dataset lock');
select is ((select outcome from race_results where scenario = 'revoke_membership_on_dataset_wait'), '42501:dataset_editor_required', 'membership removal during dataset lock wait refuses start');
select is ((select extra_count from race_results where scenario = 'revoke_membership_on_dataset_wait'), 0, 'membership removal during dataset lock wait inserts zero jobs');

-- 10 - 12: Membership removal while waiting on permission lock
select ok ((select blocked from race_results where scenario = 'revoke_membership_on_perm_wait'), 'start blocked waiting on workspace_memberships lock');
select is ((select outcome from race_results where scenario = 'revoke_membership_on_perm_wait'), '42501:dataset_editor_required', 'membership removal during permission lock wait refuses start');
select is ((select extra_count from race_results where scenario = 'revoke_membership_on_perm_wait'), 0, 'membership removal during permission lock wait inserts zero jobs');

-- 13 - 15: Share removal while waiting on permission lock
select ok ((select blocked from race_results where scenario = 'revoke_share_on_perm_wait'), 'start blocked waiting on resource_shares lock');
select is ((select outcome from race_results where scenario = 'revoke_share_on_perm_wait'), '42501:dataset_editor_required', 'share removal during permission lock wait refuses start');
select is ((select extra_count from race_results where scenario = 'revoke_share_on_perm_wait'), 0, 'share removal during permission lock wait inserts zero jobs');

-- 16 - 18: Input column removal
select ok ((select blocked from race_results where scenario = 'input_column_removed'), 'start blocked waiting on input column deletion');
select is ((select outcome from race_results where scenario = 'input_column_removed'), '23514:geocoding_settings_changed', 'concurrent input column deletion refuses start with geocoding_settings_changed');
select is ((select extra_count from race_results where scenario = 'input_column_removed'), 0, 'input column deletion race inserts zero jobs');

-- 19 - 21: Input column move
select ok ((select blocked from race_results where scenario = 'input_column_moved'), 'start blocked waiting on input column move');
select is ((select outcome from race_results where scenario = 'input_column_moved'), '23514:geocoding_settings_changed', 'concurrent input column move refuses start with geocoding_settings_changed');
select is ((select extra_count from race_results where scenario = 'input_column_moved'), 0, 'input column move race inserts zero jobs');

-- 22 - 24: Language-only update
select ok ((select blocked from race_results where scenario = 'language_only_update'), 'start blocked behind concurrent language-only save');
select is ((select outcome from race_results where scenario = 'language_only_update'), '23514:geocoding_settings_changed', 'language-only save invalidates preview snapshot');
select is ((select extra_count from race_results where scenario = 'language_only_update'), 0, 'language-only save race inserts zero jobs');

-- 25 - 27: Reordered inputs update
select ok ((select blocked from race_results where scenario = 'reordered_inputs_update'), 'start blocked behind concurrent reordered-inputs save');
select is ((select outcome from race_results where scenario = 'reordered_inputs_update'), '23514:geocoding_settings_changed', 'reordered inputs save invalidates preview snapshot');
select is ((select extra_count from race_results where scenario = 'reordered_inputs_update'), 0, 'reordered inputs save race inserts zero jobs');

-- 28 - 30: Country change update
select ok ((select blocked from race_results where scenario = 'country_change_update'), 'start blocked behind concurrent country-change save');
select is ((select outcome from race_results where scenario = 'country_change_update'), '23514:geocoding_settings_changed', 'country change save invalidates preview snapshot');
select is ((select extra_count from race_results where scenario = 'country_change_update'), 0, 'country change save race inserts zero jobs');

-- 31 - 33: Output column deletion alone and recreate with new binding ID
select is (
  (
    select blocked::text || '/' || outcome || '/' || extra_count::text
    from race_results
    where scenario = 'output_column_deleted'
  ),
  'true/23514:no_binding/0',
  'concurrent output column cascade deletion blocks cleanly and refuses with no_binding'
);

select is (
  (
    select blocked::text || '/' || outcome || '/' || extra_count::text
    from race_results
    where scenario = 'output_column_recreated'
  ),
  'true/23514:geocoding_settings_changed/0',
  'concurrent output deletion and binding recreation with a new id refuses stale preview'
);

-- 34 - 36: Input column delete followed by latitude column cascade delete
select ok ((select blocked from race_results where scenario = 'input_then_output_column_deleted'), 'start blocked on input column before concurrent latitude column cascade');
select is ((select outcome from race_results where scenario = 'input_then_output_column_deleted'), '23514:no_binding', 'multi-column delete resolves cleanly without deadlock');
select is ((select extra_count from race_results where scenario = 'input_then_output_column_deleted'), 0, 'multi-column delete race inserts zero jobs');

-- Verify zero synthetic fixtures remain committed.
select is (
  (select count(*)::int from public.workspaces where id = 'e1100001-0000-4000-8000-000000000001'::uuid),
  0,
  'synthetic concurrency fixtures were cleaned up completely'
);

select * from finish ();

rollback;
