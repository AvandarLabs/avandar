\set ON_ERROR_STOP on

/**
 * A first draft and an old-format save must agree on the last accepted config.
 * Commit fixtures outside the pgTAP transaction so both writers can see them.
 */
begin;

set search_path to extensions, public;

create extension if not exists dblink with schema extensions;

/**
 * Runs overlapping saves as the same page owner. The second writer reports
 * the content it stored, or the reason the database refused it.
 */
create function pg_temp.data_pages__drafts__overlap_saves (p_draft_first boolean) returns text language plpgsql as $$
declare
  v_connection text := format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(), host(inet_server_addr()), inet_server_port()
  );
  v_cleanup text := $cleanup$
    set statement_timeout = '5s';
    delete from public.workspaces where id = 'df001001-0000-4000-8000-000000000001';
    delete from public.usage_analytics_events where user_id = 'df000001-0000-4000-8000-000000000001';
    delete from auth.users where id = 'df000001-0000-4000-8000-000000000001';
  $cleanup$;
  v_begin text := $start$
    begin isolation level read committed;
    set local statement_timeout = '5s';
    set local role authenticated;
    set local "request.jwt.claims" = '{"sub":"df000001-0000-4000-8000-000000000001"}';
  $start$;
  v_draft text := $draft$
    insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('df005001-0000-4000-8000-000000000001', '{"version":1}', 1)
    on conflict (data_page_id) do nothing
  $draft$;
  v_legacy text := $legacy$
    update public.data_pages set config = '{"title":"last save"}'
    where id = 'df005001-0000-4000-8000-000000000001'
  $legacy$;
  v_second_pid int;
  v_result text;
  v_hint text;
begin
  perform dblink_exec(v_connection, v_cleanup);
  perform dblink_exec(v_connection, $setup$
    insert into auth.users (id, email, aud, role)
    values ('df000001-0000-4000-8000-000000000001', 'draft_race@test.dev', 'authenticated', 'authenticated');

    insert into public.workspaces (id, owner_id, name, slug)
    values ('df001001-0000-4000-8000-000000000001', 'df000001-0000-4000-8000-000000000001', 'Draft race', 'draft-race');

    insert into public.workspace_memberships (id, workspace_id, user_id)
    values ('df002001-0000-4000-8000-000000000001', 'df001001-0000-4000-8000-000000000001', 'df000001-0000-4000-8000-000000000001');

    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
    values (
      'df003001-0000-4000-8000-000000000001', 'df000001-0000-4000-8000-000000000001',
      'df001001-0000-4000-8000-000000000001', 'df002001-0000-4000-8000-000000000001', 'Owner', 'Owner'
    );

    insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config)
    values (
      'df005001-0000-4000-8000-000000000001', 'df001001-0000-4000-8000-000000000001',
      'df000001-0000-4000-8000-000000000001', 'df003001-0000-4000-8000-000000000001', 'Page', '{"title":"original"}'
    );
  $setup$);

  perform dblink_connect('first_save', v_connection);
  perform dblink_connect('second_save', v_connection);
  perform dblink_exec('first_save', v_begin);
  perform dblink_exec('second_save', v_begin);
  select pid into v_second_pid
  from dblink('second_save', 'select pg_backend_pid()') as writer(pid int);

  perform dblink_exec('first_save', case when p_draft_first then v_draft else v_legacy end);
  perform dblink_send_query('second_save', case when p_draft_first then
    v_legacy || ' returning config ->> ''title'''
  else
    v_draft || ' returning original_config ->> ''title'''
  end);

  -- Only commit once the second statement is waiting or already finished.
  -- A delay alone would let a slow second connection miss the overlap.
  while dblink_is_busy('second_save') = 1 and cardinality(pg_blocking_pids(v_second_pid)) = 0 loop
    perform pg_sleep(0.01);
  end loop;
  perform dblink_exec('first_save', 'commit');

  begin
    select result into v_result from dblink_get_result('second_save') as saved(result text);
  exception when check_violation then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_result := sqlstate || ':' || v_hint;
  end;

  -- Closing the second connection rolls back its transaction.
  perform dblink_disconnect('second_save');
  perform dblink_disconnect('first_save');
  perform dblink_exec(v_connection, v_cleanup);
  return v_result;
exception when others then
  if 'first_save' = any(dblink_get_connections()) then
    perform dblink_disconnect('first_save');
  end if;
  if 'second_save' = any(dblink_get_connections()) then
    perform dblink_disconnect('second_save');
  end if;
  perform dblink_exec(v_connection, v_cleanup);
  raise;
end;
$$;

select plan(2);

select is(
  pg_temp.data_pages__drafts__overlap_saves(false), 'last save',
  'a first draft keeps the config committed by a concurrent legacy save'
);
select is(
  pg_temp.data_pages__drafts__overlap_saves(true), '23514:data_page_has_draft',
  'a legacy write that overlaps an earlier first draft is refused'
);

select * from finish();
rollback;
