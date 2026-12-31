\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

create extension if not exists dblink with schema extensions;

/**
 * Storage rolls back an authenticated upload check before committing object
 * metadata with a privileged role. Run that metadata write and a delete claim
 * on separate connections. Hold the first until the second waits or finishes.
 */
create function pg_temp.overlap_picture_upload_and_delete_claim (p_upload_first boolean)
returns table (waited boolean, outcome text, stored boolean) language plpgsql as $$
declare
  v_connection text := format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(), host(inet_server_addr()), inet_server_port()
  );
  v_cleanup text := $cleanup$
    set statement_timeout = '5s';
    set storage.allow_delete_query = 'true';
    delete from storage.objects
    where bucket_id = 'data-page-pictures'
      and name = 'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg';
    delete from public.workspaces where id = 'df101001-0000-4000-8000-000000000001';
    delete from public.usage_analytics_events where user_id = 'df100001-0000-4000-8000-000000000001';
    delete from auth.users where id = 'df100001-0000-4000-8000-000000000001';
  $cleanup$;
  v_begin text := $start$
    begin isolation level read committed;
    set local statement_timeout = '5s';
    set local role authenticated;
    set local "request.jwt.claims" = '{"sub":"df100001-0000-4000-8000-000000000001"}';
  $start$;
  v_upload text := $upload$
    insert into storage.objects (bucket_id, name)
    values (
      'data-page-pictures',
      'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg'
    )
  $upload$;
  v_metadata_write text := v_upload || '
    on conflict (bucket_id, name) do update set metadata = excluded.metadata';
  v_upload_writer text := case when p_upload_first then 'first_picture_writer' else 'second_picture_writer' end;
  v_claim_writer text := case when p_upload_first then 'second_picture_writer' else 'first_picture_writer' end;
  v_claim text := $claim$
    update public.data_pages
    set
      snapshot_transition_kind = 'delete',
      snapshot_transition_revision = gen_random_uuid(),
      snapshot_transition_prior_revision = snapshot_revision,
      snapshot_transition_prior_visibility = visibility
    where id = 'df105001-0000-4000-8000-000000000001'
  $claim$;
  v_first_pid int;
  v_second_pid int;
  v_first_result text;
  v_deadline timestamptz;
begin
  -- Commit fixtures outside the test transaction so both connections see them.
  perform dblink_exec(v_connection, v_cleanup);
  perform dblink_exec(v_connection, $setup$
    insert into auth.users (id, email, aud, role)
    values ('df100001-0000-4000-8000-000000000001', 'picture_race@test.dev', 'authenticated', 'authenticated');

    insert into public.workspaces (id, owner_id, name, slug)
    values ('df101001-0000-4000-8000-000000000001', 'df100001-0000-4000-8000-000000000001', 'Picture race', 'picture-race');

    insert into public.workspace_memberships (id, workspace_id, user_id)
    values ('df102001-0000-4000-8000-000000000001', 'df101001-0000-4000-8000-000000000001', 'df100001-0000-4000-8000-000000000001');

    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
    values (
      'df103001-0000-4000-8000-000000000001', 'df100001-0000-4000-8000-000000000001',
      'df101001-0000-4000-8000-000000000001', 'df102001-0000-4000-8000-000000000001', 'Owner', 'Owner'
    );

    insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config)
    values (
      'df105001-0000-4000-8000-000000000001', 'df101001-0000-4000-8000-000000000001',
      'df100001-0000-4000-8000-000000000001', 'df103001-0000-4000-8000-000000000001', 'Page', '{}'
    );
  $setup$);

  perform dblink_connect('first_picture_writer', v_connection);
  perform dblink_connect('second_picture_writer', v_connection);
  perform dblink_exec(v_upload_writer, v_begin);
  perform dblink_exec(v_upload_writer, 'savepoint upload_permission_check');
  perform dblink_exec(v_upload_writer, v_upload);
  perform dblink_exec(v_upload_writer, 'rollback to savepoint upload_permission_check');
  perform dblink_exec(v_upload_writer, 'commit');

  perform dblink_exec(v_upload_writer, $storage$
    begin isolation level read committed;
    set local statement_timeout = '5s';
    set local role service_role;
  $storage$);
  perform dblink_exec(v_claim_writer, v_begin);
  select pid into v_first_pid
  from dblink('first_picture_writer', 'select pg_backend_pid()') as first_writer(pid int);
  select pid into v_second_pid
  from dblink('second_picture_writer', 'select pg_backend_pid()') as second_writer(pid int);

  v_first_result := dblink_exec('first_picture_writer', case when p_upload_first then v_metadata_write else v_claim end);
  if v_first_result <> (case when p_upload_first then 'INSERT 0 1' else 'UPDATE 1' end) then
    raise exception 'the first writer did not change one row (%)', v_first_result;
  end if;

  perform dblink_send_query('second_picture_writer', case when p_upload_first then
    v_claim || ' returning snapshot_transition_kind::text'
  else
    v_metadata_write || ' returning name'
  end);
  v_deadline := clock_timestamp() + interval '4 seconds';
  while dblink_is_busy('second_picture_writer') = 1 and not (v_first_pid = any(pg_blocking_pids(v_second_pid))) loop
    if clock_timestamp() > v_deadline then
      raise exception 'the second writer neither completed nor waited for the first';
    end if;
    perform pg_sleep(0.01);
  end loop;
  waited := v_first_pid = any(pg_blocking_pids(v_second_pid));
  perform dblink_exec('first_picture_writer', 'commit');

  begin
    select result into outcome from dblink_get_result('second_picture_writer') as changed(result text);
    perform * from dblink_get_result('second_picture_writer') as changed(result text);
    perform dblink_exec('second_picture_writer', 'commit');
  exception when insufficient_privilege then
    outcome := sqlstate;
  end;

  select present into stored
  from dblink(v_connection, $committed$
    select exists (
      select 1 from storage.objects
      where bucket_id = 'data-page-pictures'
        and name = 'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg'
    )
  $committed$) as object_state(present boolean);

  perform dblink_disconnect('second_picture_writer');
  perform dblink_disconnect('first_picture_writer');
  perform dblink_exec(v_connection, v_cleanup);
  return next;
exception when others then
  if 'first_picture_writer' = any(dblink_get_connections()) then
    perform dblink_disconnect('first_picture_writer');
  end if;
  if 'second_picture_writer' = any(dblink_get_connections()) then
    perform dblink_disconnect('second_picture_writer');
  end if;
  perform dblink_exec(v_connection, v_cleanup);
  raise;
end;
$$;

select plan(2);

select results_eq(
  $$select * from pg_temp.overlap_picture_upload_and_delete_claim(true)$$,
  $$values (true, 'delete'::text, true)$$,
  'a delete claim waits for the privileged picture write to commit'
);

select results_eq(
  $$select * from pg_temp.overlap_picture_upload_and_delete_claim(false)$$,
  $$values (true, '42501'::text, false)$$,
  'the privileged picture write waits for a delete claim and leaves no object'
);

select * from finish();

rollback;
