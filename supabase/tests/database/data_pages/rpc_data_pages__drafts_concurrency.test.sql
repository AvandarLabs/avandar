\set ON_ERROR_STOP on

/**
 * The accepted save commits its title and document while a stale first-save
 * request waits for it. A denied required page update rolls the draft back.
 */
begin;
set search_path to extensions, public;
create extension if not exists dblink with schema extensions;

/** Runs two RPC calls with an observed overlap before either can finish. */
create function pg_temp.data_pages__drafts__overlap_rpcs (
  p_scenario text default 'stale',
  p_page_type public.data_page_type default null
) returns jsonb language plpgsql as $$
declare
  v_connection text := format(
    'dbname=%s user=postgres password=postgres host=%s port=%s',
    current_database(), host(inet_server_addr()), inet_server_port()
  );
  v_cleanup text := $cleanup$
    set statement_timeout = '5s';
    drop trigger if exists tr__data_pages__drafts__test_pause_save on public.data_pages__drafts;
    drop function if exists public.data_pages__drafts__test_pause_save();
    delete from public.workspaces where id = 'de001001-0000-4000-8000-000000000001';
    delete from public.usage_analytics_events where user_id in (
      'de000001-0000-4000-8000-000000000001', 'de000002-0000-4000-8000-000000000002'
    );
    delete from auth.users where id in (
      'de000001-0000-4000-8000-000000000001', 'de000002-0000-4000-8000-000000000002'
    );
  $cleanup$;
  v_begin text := $start$
    begin isolation level read committed;
    set local statement_timeout = '5s';
    set local role authenticated;
    set local "request.jwt.claims" = '{"sub":"de000001-0000-4000-8000-000000000001"}';
    create function pg_temp.data_pages__drafts__try_save(
      p_expected bigint, p_title text default 'Accepted title', p_page_type public.data_page_type default null
    ) returns text language plpgsql as $body$
    declare
      v_hint text;
      v_revision bigint;
    begin
      v_revision := public.rpc_data_pages__save_draft(
        'de005001-0000-4000-8000-000000000001', p_expected,
        jsonb_build_object('version', 1, 'header', jsonb_build_object(
          'title', case when p_expected = 1 then p_title else 'Stale title' end
        )),
        p_page_type
      );
      return 'saved:' || v_revision;
    exception when others then
      get stacked diagnostics v_hint = pg_exception_hint;
      return sqlstate || ':' || coalesce(v_hint, '');
    end;
    $body$;
  $start$;
  v_title text := case p_scenario when 'blank' then '   ' when 'unchanged' then 'Page' else 'Accepted title' end;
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

    insert into auth.users (id, email, aud, role)
    values ('de000002-0000-4000-8000-000000000002', 'draft_shared_editor@test.dev', 'authenticated', 'authenticated');
    insert into public.workspace_memberships (id, workspace_id, user_id)
    values ('de002002-0000-4000-8000-000000000002', 'de001001-0000-4000-8000-000000000001', 'de000002-0000-4000-8000-000000000002');
    insert into public.user_profiles (id, user_id, workspace_id, membership_id, full_name, display_name)
    values ('de003002-0000-4000-8000-000000000002', 'de000002-0000-4000-8000-000000000002',
      'de001001-0000-4000-8000-000000000001', 'de002002-0000-4000-8000-000000000002', 'Editor', 'Editor');

    insert into public.data_pages (id, workspace_id, owner_id, owner_profile_id, name, config)
    values (
      'de005001-0000-4000-8000-000000000001', 'de001001-0000-4000-8000-000000000001',
      'de000001-0000-4000-8000-000000000001', 'de003001-0000-4000-8000-000000000001', 'Page', '{"title":"original"}'
    );

    insert into public.data_pages__drafts (data_page_id, document, revision)
    values ('de005001-0000-4000-8000-000000000001', '{"version":1}', 1);

    insert into public.resource_shares (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
    values ('de001001-0000-4000-8000-000000000001', 'data_page', 'de005001-0000-4000-8000-000000000001',
      'user', 'de000002-0000-4000-8000-000000000002', 'editor');

    -- Pause the valid RPC after its draft write, before any page row update.
    create function public.data_pages__drafts__test_pause_save() returns trigger language plpgsql as $pause$
    begin
      perform pg_advisory_xact_lock(8008002);
      return new;
    end;
    $pause$;
    create trigger tr__data_pages__drafts__test_pause_save after update on public.data_pages__drafts
    for each row when (new.data_page_id = 'de005001-0000-4000-8000-000000000001')
    execute function public.data_pages__drafts__test_pause_save();
  $setup$);

  if p_scenario in ('published', 'claimed') then
    perform dblink_exec(v_connection, $claim$
      update public.data_pages set snapshot_transition_kind = 'publish',
        snapshot_transition_revision = gen_random_uuid(), snapshot_transition_prior_visibility = visibility,
        snapshot_transition_target_visibility = 'public'
      where id = 'de005001-0000-4000-8000-000000000001';
    $claim$);
    if p_scenario = 'published' then
      perform dblink_exec(v_connection, $publish$
        update public.data_pages set visibility = 'public', snapshot_revision = snapshot_transition_revision,
          snapshot_transition_kind = null, snapshot_transition_revision = null,
          snapshot_transition_prior_visibility = null, snapshot_transition_target_visibility = null
        where id = 'de005001-0000-4000-8000-000000000001';
      $publish$);
    end if;
  end if;

  perform dblink_connect('valid_draft_save', v_connection);
  perform dblink_connect('stale_draft_save', v_connection);
  perform dblink_exec('valid_draft_save', v_begin);
  perform dblink_exec('stale_draft_save', v_begin);
  if p_scenario <> 'stale' then
    perform dblink_exec('valid_draft_save', $editor$
      set local "request.jwt.claims" = '{"sub":"de000002-0000-4000-8000-000000000002"}';
    $editor$);
  end if;
  select pid into v_valid_pid from dblink('valid_draft_save', 'select pg_backend_pid()') as writer(pid int);
  select pid into v_stale_pid from dblink('stale_draft_save', 'select pg_backend_pid()') as writer(pid int);

  perform pg_advisory_lock(8008002);
  perform dblink_send_query('valid_draft_save', format(
    'select pg_temp.data_pages__drafts__try_save(1, %L, %L)', v_title, p_page_type
  ));
  while not (pg_backend_pid() = any(pg_blocking_pids(v_valid_pid))) loop
    if clock_timestamp() > v_deadline or dblink_is_busy('valid_draft_save') = 0 then
      raise exception 'The valid save did not reach the overlap gate';
    end if;
    perform pg_sleep(0.01);
  end loop;

  if p_scenario = 'stale' then
    perform dblink_send_query('stale_draft_save', 'select pg_temp.data_pages__drafts__try_save(0)');
    while not (v_valid_pid = any(pg_blocking_pids(v_stale_pid))) loop
      if clock_timestamp() > v_deadline or dblink_is_busy('stale_draft_save') = 0 then
        raise exception 'The stale first-save request did not overlap the valid save';
      end if;
      perform pg_sleep(0.01);
    end loop;
  else
    perform dblink_exec('stale_draft_save', $revoke$
      delete from public.resource_shares
      where resource_type = 'data_page' and resource_id = 'de005001-0000-4000-8000-000000000001'
        and principal_id = 'de000002-0000-4000-8000-000000000002';
      commit;
    $revoke$);
  end if;
  perform pg_advisory_unlock(8008002);

  select result into v_valid from dblink_get_result('valid_draft_save') as saved(result text);
  perform * from dblink_get_result('valid_draft_save') as saved(result text);
  perform dblink_exec('valid_draft_save', 'commit');
  if p_scenario = 'stale' then
    select result into v_stale from dblink_get_result('stale_draft_save') as saved(result text);
    perform * from dblink_get_result('stale_draft_save') as saved(result text);
    perform dblink_exec('stale_draft_save', 'commit');
  end if;
  select result into v_stored from dblink(v_connection, $read$
    select jsonb_build_object('document', d.document, 'revision', d.revision, 'name', p.name, 'page_type', p.page_type,
      'share_count', (select count(*) from public.resource_shares
        where resource_type = 'data_page' and resource_id = p.id
          and principal_id = 'de000002-0000-4000-8000-000000000002'))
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

select plan(17);
create temporary table race_result as select pg_temp.data_pages__drafts__overlap_rpcs() as value;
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
create temporary table revoked_saves (scenario text, value jsonb);
insert into revoked_saves values ('rename', pg_temp.data_pages__drafts__overlap_rpcs('rename'));
select is((select value ->> 'valid_result' from revoked_saves where scenario = 'rename'), '42501:data_page_not_editable',
  'a save fails when revocation prevents its required page rename');
select is((select value -> 'document' from revoked_saves where scenario = 'rename'), '{"version":1}'::jsonb,
  'a denied required rename rolls the draft document back');
select is((select value -> 'revision' from revoked_saves where scenario = 'rename'), '1'::jsonb,
  'a denied required rename does not advance the draft revision');
select is((select value ->> 'name' from revoked_saves where scenario = 'rename'), 'Page',
  'a denied required rename leaves the accepted page name unchanged');
select is((select value -> 'share_count' from revoked_saves where scenario = 'rename'), '0'::jsonb,
  'the owner revokes the share after the draft write passes RLS');

insert into revoked_saves values ('type_change', pg_temp.data_pages__drafts__overlap_rpcs('unchanged', 'article'));
select is((select value ->> 'valid_result' from revoked_saves where scenario = 'type_change'), '42501:data_page_not_editable',
  'a save fails when revocation prevents its required page type change');
select results_eq(
  $$select value -> 'revision', value -> 'document', value ->> 'page_type' from revoked_saves where scenario = 'type_change'$$,
  $$values ('1'::jsonb, '{"version":1}'::jsonb, 'dashboard'::text)$$,
  'a denied page type change preserves the previous draft and type'
);
select is((select value -> 'share_count' from revoked_saves where scenario = 'type_change'), '0'::jsonb,
  'the owner revokes the share after the typed draft write passes RLS');

insert into revoked_saves values ('published', pg_temp.data_pages__drafts__overlap_rpcs('published'));
select results_eq(
  $$select value ->> 'valid_result', value -> 'revision', value -> 'document', value ->> 'name', value -> 'share_count'
    from revoked_saves where scenario = 'published'$$,
  $$values ('saved:2'::text, '2'::jsonb, '{"version":1,"header":{"title":"Accepted title"}}'::jsonb, 'Page'::text, '0'::jsonb)$$,
  'a published-page save needs no rename after concurrent revocation'
);
insert into revoked_saves values ('claimed', pg_temp.data_pages__drafts__overlap_rpcs('claimed', 'article'));
select results_eq(
  $$select value ->> 'valid_result', value -> 'revision', value -> 'document', value ->> 'name',
      value ->> 'page_type', value -> 'share_count'
    from revoked_saves where scenario = 'claimed'$$,
  $$values ('saved:2'::text, '2'::jsonb, '{"version":1,"header":{"title":"Accepted title"}}'::jsonb,
    'Page'::text, 'dashboard'::text, '0'::jsonb)$$,
  'saving under a publish claim leaves the page name and type intact after revocation'
);
insert into revoked_saves values ('blank', pg_temp.data_pages__drafts__overlap_rpcs('blank'));
select results_eq(
  $$select value ->> 'valid_result', value -> 'revision', value -> 'document', value ->> 'name', value -> 'share_count'
    from revoked_saves where scenario = 'blank'$$,
  $$values ('saved:2'::text, '2'::jsonb, '{"version":1,"header":{"title":"   "}}'::jsonb, 'Page'::text, '0'::jsonb)$$,
  'a blank-title save needs no rename after concurrent revocation'
);
insert into revoked_saves values ('unchanged', pg_temp.data_pages__drafts__overlap_rpcs('unchanged', 'dashboard'));
select results_eq(
  $$select value ->> 'valid_result', value -> 'revision', value -> 'document', value ->> 'name',
      value ->> 'page_type', value -> 'share_count'
    from revoked_saves where scenario = 'unchanged'$$,
  $$values ('saved:2'::text, '2'::jsonb, '{"version":1,"header":{"title":"Page"}}'::jsonb,
    'Page'::text, 'dashboard'::text, '0'::jsonb)$$,
  'a draft save with the current name and type succeeds after concurrent revocation'
);
select * from finish();
rollback;
