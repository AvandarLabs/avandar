\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

create extension if not exists dblink with schema extensions;

/**
 * Race an upload, draft save, or page creation against deletion. Hold the
 * first writer's transaction open until the second waits or finishes.
 */
create function pg_temp.overlap_data_page_picture_writes (
  p_first text, p_second text
)
returns table (waited boolean, first_outcome text, second_outcome text, stored boolean) language plpgsql as $$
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
    set local storage.allow_delete_query = 'true';
    set local "request.jwt.claims" = '{"sub":"df100001-0000-4000-8000-000000000001"}';
  $start$;
  v_workspace_delete text := $delete_workspace$
    select array_to_string(
      public.rpc_workspaces__delete_returning_data_page_ids ('df101001-0000-4000-8000-000000000001'), ','
    )
  $delete_workspace$;
  v_upload text := $upload$
    insert into storage.objects (bucket_id, name)
    values (
      'data-page-pictures',
      'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg'
    )
  $upload$;
  v_metadata_write text := v_upload || '
    on conflict (bucket_id, name) do update set metadata = excluded.metadata';
  v_claim text := $claim$
    update public.data_pages
    set
      snapshot_transition_kind = 'delete',
      snapshot_transition_revision = gen_random_uuid(),
      snapshot_transition_prior_revision = snapshot_revision,
      snapshot_transition_prior_visibility = visibility
    where id = 'df105001-0000-4000-8000-000000000001'
    returning snapshot_transition_kind::text
  $claim$;
  v_collect text := $collect$
    delete from storage.objects
    where bucket_id = 'data-page-pictures'
      and name = 'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg'
    returning name
  $collect$;
  v_save text := $save$
    select public.rpc_data_pages__save_draft(
      'df105001-0000-4000-8000-000000000001', 1,
      '{"header":{"cover":{"picture":{"fileId":"df10a001-0000-4000-8000-000000000001.jpg"}}}}'
    )::text
  $save$;
  v_save_without_picture text := $save_without_picture$
    select public.rpc_data_pages__save_draft(
      'df105001-0000-4000-8000-000000000001', 1,
      '{"header":{"title":"New title"}}'
    )::text
  $save_without_picture$;
  v_create_page text := $create_page$
    insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config)
    values (
      'df105002-0000-4000-8000-000000000002', 'df101001-0000-4000-8000-000000000001',
      'df100001-0000-4000-8000-000000000001', 'df103001-0000-4000-8000-000000000001', 'New page', '{}'
    )
    returning id::text
  $create_page$;
  v_operations jsonb := jsonb_build_object(
    'upload', v_metadata_write || ' returning name',
    'claim', v_claim, 'collect', v_collect, 'save', v_save,
    'save_without_picture', v_save_without_picture,
    'create_page', v_create_page, 'delete_workspace', v_workspace_delete
  );
  v_first_pid int;
  v_second_pid int;
  v_deadline timestamptz;
  v_writer record;
  v_head_revision bigint;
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

  -- A missing RPC should fail the concurrency assertions on the old schema
  -- without aborting this file or leaving a connection open.
  if 'delete_workspace' in (p_first, p_second) and
    to_regprocedure('public.rpc_workspaces__delete_returning_data_page_ids(uuid)') is null then
    perform dblink_exec(v_connection, v_cleanup);
    return query select false, 'missing RPC'::text, null::text, false;
    return;
  end if;

  if 'collect' in (p_first, p_second) then
    perform dblink_exec(v_connection, v_upload || $initial$
      ;
      update storage.objects set created_at = now() - interval '25 hours'
      where bucket_id = 'data-page-pictures'
        and name = 'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg';
      alter table public.data_pages__drafts disable trigger tr__data_pages__drafts__guard_revision;
      insert into public.data_pages__drafts (data_page_id, document, revision, updated_at)
      values ('df105001-0000-4000-8000-000000000001', '{"header":{}}', 1, now() - interval '25 hours');
      alter table public.data_pages__drafts enable trigger tr__data_pages__drafts__guard_revision;
    $initial$);
  end if;

  for v_writer in
    select * from (values ('first_picture_writer', p_first), ('second_picture_writer', p_second)) as writers(name, operation)
  loop
    perform dblink_connect(v_writer.name, v_connection);
    if v_writer.operation = 'upload' then
      -- Storage rolls back a user permission check before it writes metadata
      -- with a privileged role.
      perform dblink_exec(v_writer.name, v_begin || 'set local role authenticated');
      perform dblink_exec(v_writer.name, 'savepoint upload_permission_check');
      perform dblink_exec(v_writer.name, v_upload);
      perform dblink_exec(v_writer.name, 'rollback to savepoint upload_permission_check');
      perform dblink_exec(v_writer.name, 'commit');
    elsif v_writer.operation = 'collect' then
      -- The cleanup client checked the draft revision before calling Storage.
      perform dblink_exec(v_writer.name, v_begin || 'set local role authenticated');
      select revision into strict v_head_revision
      from dblink(v_writer.name, $head$
        select revision from public.data_pages__drafts
        where data_page_id = 'df105001-0000-4000-8000-000000000001'
      $head$) as head(revision bigint);
      if v_head_revision <> 1 then
        raise exception 'the cleanup client did not see revision 1';
      end if;
      perform dblink_exec(v_writer.name, 'commit');
    end if;

    perform dblink_exec(
      v_writer.name,
      v_begin || case when v_writer.operation in ('upload', 'delete_workspace')
        then 'set local role service_role' else 'set local role authenticated' end
    );
  end loop;

  select pid into v_first_pid
  from dblink('first_picture_writer', 'select pg_backend_pid()') as first_writer(pid int);
  select pid into v_second_pid
  from dblink('second_picture_writer', 'select pg_backend_pid()') as second_writer(pid int);

  select result into first_outcome
  from dblink('first_picture_writer', v_operations ->> p_first) as changed(result text);

  perform dblink_send_query('second_picture_writer', v_operations ->> p_second);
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
    select result into second_outcome from dblink_get_result('second_picture_writer') as changed(result text);
    perform * from dblink_get_result('second_picture_writer') as changed(result text);
    perform dblink_exec('second_picture_writer', 'commit');
  exception when insufficient_privilege or foreign_key_violation then
    second_outcome := sqlstate;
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

select plan(10);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('upload', 'claim')$$,
  $$values (true, 'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg'::text, 'delete'::text, true)$$,
  'a delete claim waits for the privileged picture write to commit'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('claim', 'upload')$$,
  $$values (true, 'delete'::text, '42501'::text, false)$$,
  'the privileged picture write waits for a delete claim and leaves no object'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('save', 'collect')$$,
  $$values (true, '2'::text, null::text, true)$$,
  'Storage cleanup waits for a concurrent save restoring the picture and keeps it'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('save_without_picture', 'collect')$$,
  $$values (true, '2'::text, null::text, true)$$,
  'Storage cleanup keeps an unused old picture when a text-only save commits ahead of it'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('collect', 'save')$$,
  $$values (true, 'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg'::text, '2'::text, false)$$,
  'a previously unreferenced picture can be collected before an overlapping save restores its historical name'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('create_page', 'delete_workspace')$$,
  $$values (true, 'df105002-0000-4000-8000-000000000002'::text, 'df105001-0000-4000-8000-000000000001,df105002-0000-4000-8000-000000000002'::text, false)$$,
  'workspace deletion waits for a new page and captures both page IDs'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('delete_workspace', 'create_page')$$,
  $$values (true, 'df105001-0000-4000-8000-000000000001'::text, '23503'::text, false)$$,
  'workspace deletion prevents a new page from appearing after the capture'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('upload', 'delete_workspace')$$,
  $$values (true, 'df105001-0000-4000-8000-000000000001/df10a001-0000-4000-8000-000000000001.jpg'::text, 'df105001-0000-4000-8000-000000000001'::text, true)$$,
  'workspace deletion waits for the last picture upload so the sweep can find it'
);

select results_eq(
  $$select * from pg_temp.overlap_data_page_picture_writes('delete_workspace', 'upload')$$,
  $$values (true, 'df105001-0000-4000-8000-000000000001'::text, '42501'::text, false)$$,
  'an overlapping upload cannot store a picture after the workspace cascade'
);

select results_eq(
  $$select has_function_privilege(role_name, to_regprocedure('public.rpc_workspaces__delete_returning_data_page_ids(uuid)'), 'execute')
    from (values ('anon'), ('authenticated'), ('service_role')) as roles(role_name)$$,
  $$values (false), (false), (true)$$,
  'only the service role may delete a workspace with the cleanup RPC'
);

select * from finish();

rollback;
