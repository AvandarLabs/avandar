\set ON_ERROR_STOP on

/**
 * The accepted save commits its title and document while a stale first-save
 * request waits for it. The two authenticated connections share one page.
 */
begin;
set search_path to extensions, public;
create extension if not exists dblink with schema extensions;

/** Runs two RPC calls with an observed overlap before either can finish. */
create function pg_temp.overlap_draft_rpcs () returns jsonb language plpgsql as $$
declare
  v_connection text := format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(), host(inet_server_addr()), inet_server_port()
  );
  v_cleanup text := $cleanup$
    set statement_timeout = '5s';
    drop trigger if exists tr__test_pause_draft_save on public.data_pages__drafts;
    drop function if exists public.test_pause_draft_save();
    delete from public.workspaces where id = 'de001001-0000-4000-8000-000000000001';
    delete from public.usage_analytics_events where user_id = 'de000001-0000-4000-8000-000000000001';
    delete from auth.users where id = 'de000001-0000-4000-8000-000000000001';
  $cleanup$;
  v_begin text := $start$
    begin isolation level read committed;
    set local statement_timeout = '5s';
    set local role authenticated;
    set local "request.jwt.claims" = '{"sub":"de000001-0000-4000-8000-000000000001"}';
    create function pg_temp.try_save(p_expected bigint) returns text language plpgsql as $body$
    declare
      v_hint text;
      v_revision bigint;
    begin
      v_revision := public.rpc_data_pages__save_draft(
        'de005001-0000-4000-8000-000000000001', p_expected,
        jsonb_build_object('version', 1, 'header', jsonb_build_object(
          'title', case when p_expected = 1 then 'Accepted title' else 'Stale title' end
        ))
      );
      return 'saved:' || v_revision;
    exception when others then
      get stacked diagnostics v_hint = pg_exception_hint;
      return sqlstate || ':' || coalesce(v_hint, '');
    end;
    $body$;
  $start$;
  v_valid_pid int;
  v_stale_pid int;
  v_deadline timestamptz := clock_timestamp() + interval '10 seconds';
  v_valid text;
  v_stale text;
  v_stored jsonb;
begin
  perform dblink_exec(v_connection, v_cleanup);
  perform dblink_exec(v_connection, $setup$
    insert into auth.users (id, email, aud, role)
    values ('de000001-0000-4000-8000-000000000001', 'draft_rpc_race@test.dev', 'authenticated', 'authenticated');

    insert into public.workspaces (id, owner_id, name, slug)
    values ('de001001-0000-4000-8000-000000000001', 'de000001-0000-4000-8000-000000000001', 'Draft race', 'draft-rpc-race');

    insert into public.workspace_memberships (id, workspace_id, user_id)
    values ('de002001-0000-4000-8000-000000000001', 'de001001-0000-4000-8000-000000000001', 'de000001-0000-4000-8000-000000000001');

    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
    values (
      'de003001-0000-4000-8000-000000000001', 'de000001-0000-4000-8000-000000000001',
      'de001001-0000-4000-8000-000000000001', 'de002001-0000-4000-8000-000000000001', 'Owner', 'Owner'
    );

    insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config)
    values (
      'de005001-0000-4000-8000-000000000001', 'de001001-0000-4000-8000-000000000001',
      'de000001-0000-4000-8000-000000000001', 'de003001-0000-4000-8000-000000000001', 'Page', '{"title":"original"}'
    );

    insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('de005001-0000-4000-8000-000000000001', '{"version":1}', 1);

    -- Pause the valid RPC after its draft write, before its page title write.
    create function public.test_pause_draft_save() returns trigger language plpgsql as $pause$
    begin
      perform pg_advisory_xact_lock(8008002);
      return new;
    end;
    $pause$;
    create trigger tr__test_pause_draft_save after update on public.data_pages__drafts
    for each row when (new.data_page_id = 'de005001-0000-4000-8000-000000000001')
    execute function public.test_pause_draft_save();
  $setup$);

  perform dblink_connect('valid_draft_save', v_connection);
  perform dblink_connect('stale_draft_save', v_connection);
  perform dblink_exec('valid_draft_save', v_begin);
  perform dblink_exec('stale_draft_save', v_begin);
  select pid into v_valid_pid from dblink('valid_draft_save', 'select pg_backend_pid()') as writer(pid int);
  select pid into v_stale_pid from dblink('stale_draft_save', 'select pg_backend_pid()') as writer(pid int);

  perform pg_advisory_lock(8008002);
  perform dblink_send_query('valid_draft_save', 'select pg_temp.try_save(1)');
  while not (pg_backend_pid() = any(pg_blocking_pids(v_valid_pid))) loop
    if clock_timestamp() > v_deadline or dblink_is_busy('valid_draft_save') = 0 then
      raise exception 'The valid save did not reach the overlap gate';
    end if;
    perform pg_sleep(0.01);
  end loop;

  perform dblink_send_query('stale_draft_save', 'select pg_temp.try_save(0)');
  while not (v_valid_pid = any(pg_blocking_pids(v_stale_pid))) loop
    if clock_timestamp() > v_deadline or dblink_is_busy('stale_draft_save') = 0 then
      raise exception 'The stale first-save request did not overlap the valid save';
    end if;
    perform pg_sleep(0.01);
  end loop;
  perform pg_advisory_unlock(8008002);

  select result into v_valid from dblink_get_result('valid_draft_save') as saved(result text);
  perform * from dblink_get_result('valid_draft_save') as saved(result text);
  perform dblink_exec('valid_draft_save', 'commit');
  select result into v_stale from dblink_get_result('stale_draft_save') as saved(result text);
  perform * from dblink_get_result('stale_draft_save') as saved(result text);
  perform dblink_exec('stale_draft_save', 'commit');
  select result into v_stored from dblink(v_connection, $read$
    select jsonb_build_object('document', d.document, 'revision', d.revision, 'name', p.name)
    from public.data_pages p join public.data_pages__drafts d on d.data_page_id = p.id
    where p.id = 'de005001-0000-4000-8000-000000000001'
  $read$) as stored(result jsonb);

  perform dblink_disconnect('valid_draft_save');
  perform dblink_disconnect('stale_draft_save');
  perform dblink_exec(v_connection, v_cleanup);
  return v_stored || jsonb_build_object('valid_result', v_valid, 'stale_result', v_stale);
exception when others then
  perform pg_advisory_unlock(8008002);
  if 'valid_draft_save' = any(dblink_get_connections()) then
    perform dblink_disconnect('valid_draft_save');
  end if;
  if 'stale_draft_save' = any(dblink_get_connections()) then
    perform dblink_disconnect('stale_draft_save');
  end if;
  perform dblink_exec(v_connection, v_cleanup);
  raise;
end;
$$;

select plan(5);
create temporary table race_result as select pg_temp.overlap_draft_rpcs() as value;
select is((select value ->> 'valid_result' from race_result), 'saved:2',
  'the current revision saves while a stale first-save request overlaps');
select is((select value ->> 'stale_result' from race_result), '23514:stale_draft',
  'the stale first-save request reports stale_draft instead of a deadlock');
select is((select value -> 'document' from race_result),
  '{"version":1,"header":{"title":"Accepted title"}}'::jsonb,
  'the valid concurrent document is committed');
select is((select value ->> 'name' from race_result), 'Accepted title',
  'the valid concurrent title is committed');
select is((select value -> 'revision' from race_result), '2'::jsonb,
  'only the valid concurrent save advances the revision');
select * from finish();
rollback;
