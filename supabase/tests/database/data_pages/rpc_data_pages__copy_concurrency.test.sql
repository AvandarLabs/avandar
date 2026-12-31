\set ON_ERROR_STOP on

/**
 * A copy keeps its source content and settings together while deletion, a
 * first draft, old-format save, or share revocation overlaps another connection.
 */
begin;
set search_path to extensions, public;
create extension if not exists dblink with schema extensions;

/** Runs a shared editor's copy against a concurrent source-owner change. */
create function pg_temp.data_pages__overlap_copy (p_change text) returns jsonb language plpgsql as $$
declare
  v_connection text := format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(), host(inet_server_addr()), inet_server_port()
  );
  v_cleanup text := $cleanup$
    set statement_timeout = '5s';
    drop trigger if exists tr__data_pages__test_pause_copy on public.data_pages;
    drop function if exists public.data_pages__test_pause_copy();
    delete from public.workspaces where id = 'dc001001-0000-4000-8000-000000000001';
    delete from public.usage_analytics_events where user_id in (
      'dc000001-0000-4000-8000-000000000001', 'dc000002-0000-4000-8000-000000000002'
    );
    delete from auth.users where id in (
      'dc000001-0000-4000-8000-000000000001', 'dc000002-0000-4000-8000-000000000002'
    );
  $cleanup$;
  v_copy_query text;
  v_change_query text := format('select pg_temp.data_pages__change_source(%L)', p_change);
  v_copy_pid int;
  v_change_pid int;
  v_change_waited boolean;
  v_deadline timestamptz := clock_timestamp() + interval '10 seconds';
  v_copy_result jsonb;
  v_stored jsonb;
begin
  perform dblink_exec(v_connection, v_cleanup);
  perform dblink_exec(v_connection, $setup$
    insert into auth.users (id, email, aud, role) values
      ('dc000001-0000-4000-8000-000000000001', 'copy_owner@test.dev', 'authenticated', 'authenticated'),
      ('dc000002-0000-4000-8000-000000000002', 'copy_editor@test.dev', 'authenticated', 'authenticated');
    insert into public.workspaces (id, owner_id, name, slug)
    values ('dc001001-0000-4000-8000-000000000001', 'dc000001-0000-4000-8000-000000000001', 'Copy race', 'copy-rpc-race');
    insert into public.role_groups (id, workspace_id, name, is_builtin)
    values ('dc00cf01-0000-4000-8000-000000000001', 'dc001001-0000-4000-8000-000000000001', 'Copy editors', false);
    insert into public.role_group_app_roles (role_group_id, app, role)
    values ('dc00cf01-0000-4000-8000-000000000001', 'data_pages', 'editor');
    insert into public.workspace_memberships (id, workspace_id, user_id, role_group_id) values
      ('dc002001-0000-4000-8000-000000000001', 'dc001001-0000-4000-8000-000000000001', 'dc000001-0000-4000-8000-000000000001', null),
      ('dc002002-0000-4000-8000-000000000002', 'dc001001-0000-4000-8000-000000000001', 'dc000002-0000-4000-8000-000000000002', 'dc00cf01-0000-4000-8000-000000000001');
    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name) values
      ('dc003001-0000-4000-8000-000000000001', 'dc000001-0000-4000-8000-000000000001', 'dc001001-0000-4000-8000-000000000001', 'dc002001-0000-4000-8000-000000000001', 'Owner', 'Owner'),
      ('dc003002-0000-4000-8000-000000000002', 'dc000002-0000-4000-8000-000000000002', 'dc001001-0000-4000-8000-000000000001', 'dc002002-0000-4000-8000-000000000002', 'Editor', 'Editor');
    insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config)
    values (
      'dc005001-0000-4000-8000-000000000001', 'dc001001-0000-4000-8000-000000000001',
      'dc000001-0000-4000-8000-000000000001', 'dc003001-0000-4000-8000-000000000001',
      'Source page', '{"content":["original"],"root":{}}'
    );
    insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
    values ('dc001001-0000-4000-8000-000000000001', 'data_page', 'dc005001-0000-4000-8000-000000000001',
      'user', 'dc000002-0000-4000-8000-000000000002', 'editor');
    insert into public.data_pages__publish_settings (data_page_id, settings)
    values ('dc005001-0000-4000-8000-000000000001', '{"version":1,"slices":{},"later":true}');

    -- The copy has read its source when it reaches this new-row insert.
    create function public.data_pages__test_pause_copy() returns trigger language plpgsql as $pause$
    begin
      perform pg_advisory_xact_lock(8008003);
      return new;
    end;
    $pause$;
    create trigger tr__data_pages__test_pause_copy before insert on public.data_pages
    for each row when (new.workspace_id = 'dc001001-0000-4000-8000-000000000001' and new.name = 'Kept copy')
    execute function public.data_pages__test_pause_copy();
  $setup$);

  if p_change = 'revoke_before' then
    perform dblink_exec(v_connection, $draft$
      insert into public.data_pages__drafts (data_page_id, document, revision)
      values ('dc005001-0000-4000-8000-000000000001', '{"version":1}', 1);
    $draft$);
  end if;

  perform dblink_connect('page_copier', v_connection);
  perform dblink_connect('source_changer', v_connection);
  perform dblink_exec('page_copier', $copy_begin$
    begin isolation level read committed;
    set local statement_timeout = '5s';
    set local role authenticated;
    set local "request.jwt.claims" = '{"sub":"dc000002-0000-4000-8000-000000000002"}';
    create function pg_temp.data_pages__try_copy(p_document jsonb) returns jsonb language plpgsql as $body$
    declare
      v_copy_id uuid;
      v_hint text;
    begin
      v_copy_id := public.rpc_data_pages__create_copy('dc005001-0000-4000-8000-000000000001', 'Kept copy', p_document);
      return jsonb_build_object('id', v_copy_id, 'error', null);
    exception when others then
      get stacked diagnostics v_hint = pg_exception_hint;
      return jsonb_build_object('id', null, 'error', sqlstate || ':' || coalesce(v_hint, ''));
    end;
    $body$;
  $copy_begin$);
  perform dblink_exec('source_changer', $change_begin$
    begin isolation level read committed;
    set local statement_timeout = '5s';
    set local role authenticated;
    set local "request.jwt.claims" = '{"sub":"dc000001-0000-4000-8000-000000000001"}';
    create function pg_temp.data_pages__change_source(p_change text) returns text language plpgsql as $body$
    begin
      if p_change in ('delete_after', 'delete_before', 'claim_before') then
        update public.data_pages set snapshot_transition_kind = 'delete',
          snapshot_transition_revision = gen_random_uuid(), snapshot_transition_prior_visibility = visibility
        where id = 'dc005001-0000-4000-8000-000000000001';
        if p_change <> 'claim_before' then
          delete from public.data_pages where id = 'dc005001-0000-4000-8000-000000000001';
        end if;
      elsif p_change in ('revoke_before', 'revoke_after') then
        if p_change = 'revoke_before' then
          perform 1 from public.data_pages
          where id = 'dc005001-0000-4000-8000-000000000001' for no key update;
        end if;
        delete from public.resource_shares
        where resource_type = 'data_page' and resource_id = 'dc005001-0000-4000-8000-000000000001'
          and principal_id = 'dc000002-0000-4000-8000-000000000002';
      elsif p_change = 'draft_before' then
        perform public.rpc_data_pages__save_draft('dc005001-0000-4000-8000-000000000001', 0, '{"version":1}');
      elsif p_change = 'config_before' then
        update public.data_pages set config = '{"content":["latest"],"root":{}}'
        where id = 'dc005001-0000-4000-8000-000000000001';
      else
        raise exception 'Unknown source change';
      end if;
      return 'changed';
    end;
    $body$;
  $change_begin$);
  select pid into v_copy_pid from dblink('page_copier', 'select pg_backend_pid()') as writer(pid int);
  select pid into v_change_pid from dblink('source_changer', 'select pg_backend_pid()') as writer(pid int);
  v_copy_query := case when p_change in ('draft_before', 'config_before', 'revoke_before') then
    'select pg_temp.data_pages__try_copy(null)'
  else
    $query$select pg_temp.data_pages__try_copy('{"version":1,"header":{"title":"Kept copy"}}')$query$
  end;

  if p_change in ('delete_after', 'revoke_after') then
    perform pg_advisory_lock(8008003);
    perform dblink_send_query('page_copier', v_copy_query);
    while not (pg_backend_pid() = any(pg_blocking_pids(v_copy_pid))) loop
      if clock_timestamp() > v_deadline or dblink_is_busy('page_copier') = 0 then
        raise exception 'The copy did not reach the overlap gate';
      end if;
      perform pg_sleep(0.01);
    end loop;
    perform dblink_send_query('source_changer', v_change_query);
    while dblink_is_busy('source_changer') = 1 and not (v_copy_pid = any(pg_blocking_pids(v_change_pid))) loop
      if clock_timestamp() > v_deadline then
        raise exception 'The source change did not overlap the copy';
      end if;
      perform pg_sleep(0.01);
    end loop;
    v_change_waited := dblink_is_busy('source_changer') = 1;
    if not v_change_waited then
      perform * from dblink_get_result('source_changer') as changed(result text);
      perform * from dblink_get_result('source_changer') as changed(result text);
      perform dblink_exec('source_changer', 'commit');
    end if;
    perform pg_advisory_unlock(8008003);
  else
    perform * from dblink('source_changer', v_change_query) as changed(result text);
    perform dblink_send_query('page_copier', v_copy_query);
    while dblink_is_busy('page_copier') = 1 and not (v_change_pid = any(pg_blocking_pids(v_copy_pid))) loop
      if clock_timestamp() > v_deadline then
        raise exception 'The copy did not overlap the source change';
      end if;
      perform pg_sleep(0.01);
    end loop;
    perform dblink_exec('source_changer', 'commit');
  end if;

  select result into v_copy_result from dblink_get_result('page_copier') as copied(result jsonb);
  perform * from dblink_get_result('page_copier') as copied(result jsonb);
  perform dblink_exec('page_copier', 'commit');
  if v_change_waited then
    perform * from dblink_get_result('source_changer') as changed(result text);
    perform * from dblink_get_result('source_changer') as changed(result text);
    perform dblink_exec('source_changer', 'commit');
  end if;
  select result into v_stored from dblink(v_connection, $read$
    select jsonb_build_object(
      'source_count', (select count(*) from public.data_pages where id = 'dc005001-0000-4000-8000-000000000001'),
      'share_count', (select count(*) from public.resource_shares
        where resource_type = 'data_page' and resource_id = 'dc005001-0000-4000-8000-000000000001'
          and principal_id = 'dc000002-0000-4000-8000-000000000002'),
      'copy_count', count(p.id), 'draft_count', count(d.data_page_id),
      'config', jsonb_agg(p.config) -> 0, 'document', jsonb_agg(d.document) -> 0,
      'settings', jsonb_agg(s.settings) -> 0
    )
    from public.data_pages p left join public.data_pages__drafts d on d.data_page_id = p.id
    left join public.data_pages__publish_settings s on s.data_page_id = p.id
    where p.workspace_id = 'dc001001-0000-4000-8000-000000000001' and p.name = 'Kept copy'
  $read$) as stored(result jsonb);
  perform dblink_disconnect('page_copier');
  perform dblink_disconnect('source_changer');
  perform dblink_exec(v_connection, v_cleanup);
  return v_stored || v_copy_result;
exception when others then
  perform pg_advisory_unlock(8008003);
  if 'page_copier' = any(dblink_get_connections()) then
    perform dblink_disconnect('page_copier');
  end if;
  if 'source_changer' = any(dblink_get_connections()) then
    perform dblink_disconnect('source_changer');
  end if;
  perform dblink_exec(v_connection, v_cleanup);
  raise;
end;
$$;

select plan(20);
create temporary table copy_races (change text, result jsonb);
insert into copy_races values ('delete_after', pg_temp.data_pages__overlap_copy('delete_after'));
select is((select result ->> 'error' from copy_races where change = 'delete_after'), null::text,
  'a copy already reading the source completes before its deletion');
select is((select result -> 'copy_count' from copy_races where change = 'delete_after'), '1'::jsonb,
  'the accepted copy survives concurrent source deletion');
select is((select result -> 'document' from copy_races where change = 'delete_after'),
  '{"version":1,"header":{"title":"Kept copy"}}'::jsonb, 'the accepted copy keeps its document');
select is((select result -> 'settings' from copy_races where change = 'delete_after'),
  '{"version":1,"slices":{},"later":true}'::jsonb, 'the accepted copy keeps settings that source deletion cascades away');
select is((select result -> 'source_count' from copy_races where change = 'delete_after'), '0'::jsonb,
  'the overlapping authenticated source deletion commits');

insert into copy_races values ('delete_before', pg_temp.data_pages__overlap_copy('delete_before'));
select is((select result ->> 'error' from copy_races where change = 'delete_before'), '42501:data_page_not_editable',
  'a copy waiting on deletion reports that its source is no longer editable');
select is((select result -> 'copy_count' from copy_races where change = 'delete_before'), '0'::jsonb,
  'a source deleted before the copy leaves no copied page');
select is((select result -> 'draft_count' from copy_races where change = 'delete_before'), '0'::jsonb,
  'a source deleted before the copy leaves no copied draft');

insert into copy_races values ('claim_before', pg_temp.data_pages__overlap_copy('claim_before'));
select is((select result ->> 'error' from copy_races where change = 'claim_before'), '42501:data_page_not_editable',
  'a shared editor cannot copy after a waiting delete claim takes effect');
select is((select result -> 'copy_count' from copy_races where change = 'claim_before'), '0'::jsonb,
  'a delete claim that excludes the shared editor leaves no copied page');

insert into copy_races values ('draft_before', pg_temp.data_pages__overlap_copy('draft_before'));
select is((select result ->> 'error' from copy_races where change = 'draft_before'), '23514:data_page_has_draft',
  'a legacy copy waiting on the first draft recognizes the new format');
select is((select result -> 'copy_count' from copy_races where change = 'draft_before'), '0'::jsonb,
  'the first draft prevents a concurrent legacy copy');

insert into copy_races values ('config_before', pg_temp.data_pages__overlap_copy('config_before'));
select is((select result -> 'config' from copy_races where change = 'config_before'),
  '{"content":["latest"],"root":{}}'::jsonb, 'a legacy copy waiting on a source save keeps its committed config');
select is((select result -> 'settings' from copy_races where change = 'config_before'),
  '{"version":1,"slices":{},"later":true}'::jsonb, 'the accepted legacy copy also keeps the source settings');
insert into copy_races values ('revoke_after', pg_temp.data_pages__overlap_copy('revoke_after'));
select ok(
  (select
    (result ->> 'error' is null and result -> 'copy_count' = '1'::jsonb and result -> 'draft_count' = '1'::jsonb and
      result -> 'document' = '{"version":1,"header":{"title":"Kept copy"}}'::jsonb and
      result -> 'settings' = '{"version":1,"slices":{},"later":true}'::jsonb) or
    (result ->> 'error' = '42501:data_page_not_editable' and
      result -> 'copy_count' = '0'::jsonb and result -> 'draft_count' = '0'::jsonb)
  from copy_races where change = 'revoke_after'),
  'revocation after the source read permits only a complete copy or an atomic refusal'
);
select is((select result -> 'share_count' from copy_races where change = 'revoke_after'), '0'::jsonb,
  'the source owner actually revokes the share while the copy is paused');

insert into copy_races values ('revoke_before', pg_temp.data_pages__overlap_copy('revoke_before'));
select is((select result ->> 'error' from copy_races where change = 'revoke_before'), '42501:data_page_not_editable',
  'a copy rechecks source access after waiting for the parent lock');
select is((select result -> 'copy_count' from copy_races where change = 'revoke_before'), '0'::jsonb,
  'revocation during the parent wait cannot hide a draft and admit a legacy copy');
select is((select result -> 'draft_count' from copy_races where change = 'revoke_before'), '0'::jsonb,
  'a copy denied after waiting leaves no copied draft');
select is((select result -> 'share_count' from copy_races where change = 'revoke_before'), '0'::jsonb,
  'the source share is revoked before the parent wait ends');
select * from finish();
rollback;
