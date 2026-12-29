\set ON_ERROR_STOP on

begin;

set search_path to extensions, public;

insert into auth.users (id, email, aud, role)
values (
  'b7000001-0000-4000-8000-000000000001'::uuid,
  'analytics_build_id_writer@test.dev',
  'authenticated',
  'authenticated'
);

insert into public.workspaces (id, owner_id, name, slug)
values (
  'b7001001-0000-4000-8000-000000000001'::uuid,
  'b7000001-0000-4000-8000-000000000001'::uuid,
  'analytics build id workspace',
  'analytics-build-id-workspace'
);

insert into public.workspace_memberships (id, workspace_id, user_id)
values (
  'b7002001-0000-4000-8000-000000000001'::uuid,
  'b7001001-0000-4000-8000-000000000001'::uuid,
  'b7000001-0000-4000-8000-000000000001'::uuid
);

select plan(32);

select has_column(
  'public', 'usage_analytics_events', 'event_category',
  'usage_analytics_events has an event_category column'
);
select has_column(
  'public', 'usage_analytics_events', 'client',
  'usage_analytics_events has a client column'
);
select has_column(
  'public', 'usage_analytics_events', 'app_version',
  'usage_analytics_events has an app_version column'
);
select has_column(
  'public', 'usage_analytics_events', 'build_id',
  'usage_analytics_events has a build_id column'
);

select col_not_null(
  'public', 'usage_analytics_events', 'event_category',
  'event_category is NOT NULL'
);
select col_not_null(
  'public', 'usage_analytics_events', 'client',
  'client is NOT NULL'
);
select col_is_null(
  'public', 'usage_analytics_events', 'app_version',
  'app_version is nullable because db and server rows have no build version'
);
select col_is_null(
  'public', 'usage_analytics_events', 'build_id',
  'build_id is nullable because older clients and db rows omit build identity'
);

select has_index(
  'public',
  'usage_analytics_events',
  'usage_analytics_events__event_category__created_at_idx',
  'the category reporting index exists'
);

select ok(
  has_column_privilege(
    'authenticated',
    'public.usage_analytics_events',
    'build_id',
    'INSERT'
  ),
  'authenticated can insert usage_analytics_events.build_id'
);
select ok(
  not has_column_privilege(
    'authenticated',
    'public.usage_analytics_events',
    'created_at',
    'INSERT'
  ),
  'authenticated cannot insert usage_analytics_events.created_at'
);
select ok(
  not has_column_privilege(
    'authenticated',
    'public.usage_analytics_events',
    'id',
    'INSERT'
  ),
  'authenticated cannot insert usage_analytics_events.id'
);
select ok(
  not has_column_privilege(
    'authenticated',
    'public.usage_analytics_events',
    'event_category',
    'INSERT'
  ),
  'authenticated cannot insert usage_analytics_events.event_category'
);

set local role authenticated;

select set_config(
  'request.jwt.claims',
  '{"sub":"b7000001-0000-4000-8000-000000000001"}',
  true
);

select lives_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      payload
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      '{"case":"omitted"}'::jsonb
    )
  $$,
  'an authenticated client can omit build_id'
);

select lives_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id,
      payload
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      'local-unknown',
      '{"case":"local-unknown"}'::jsonb
    )
  $$,
  'an authenticated client can store local-unknown as build_id'
);

select lives_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id,
      payload
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'desktop',
      '0123456789abcdef0123456789abcdef01234567',
      '{"case":"clean-sha"}'::jsonb
    )
  $$,
  'an authenticated client can store a lowercase 40-hex SHA as build_id'
);

select lives_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id,
      payload
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'desktop',
      '0123456789abcdef0123456789abcdef01234567-dirty',
      '{"case":"dirty-sha"}'::jsonb
    )
  $$,
  'an authenticated client can store a dirty 40-hex SHA as build_id'
);

select throws_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      '0123456789ABCDEF0123456789ABCDEF01234567'
    )
  $$,
  '23514',
  null,
  'an uppercase SHA build_id is rejected by the check constraint'
);

select throws_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      '0123456789abcdef'
    )
  $$,
  '23514',
  null,
  'a short SHA build_id is rejected by the check constraint'
);

select throws_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      'not-a-build-id'
    )
  $$,
  '23514',
  null,
  'an arbitrary string build_id is rejected by the check constraint'
);

select throws_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      ''
    )
  $$,
  '23514',
  null,
  'an empty string build_id is rejected by the check constraint'
);

select throws_ok(
  $$
    insert into public.usage_analytics_events (
      id,
      event_name,
      workspace_id,
      user_id,
      client,
      build_id
    ) values (
      gen_random_uuid(),
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      'local-unknown'
    )
  $$,
  '42501',
  null,
  'authenticated cannot supply id alongside build_id'
);

select throws_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id,
      created_at
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      'local-unknown',
      now() - interval '1 year'
    )
  $$,
  '42501',
  null,
  'authenticated cannot supply created_at alongside build_id'
);

select throws_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id,
      event_category
    ) values (
      'query.ran',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'web',
      'local-unknown',
      'activation'
    )
  $$,
  '42501',
  null,
  'authenticated cannot supply event_category alongside build_id'
);

reset role;

select is(
  (
    select build_id
    from public.usage_analytics_events
    where user_id = 'b7000001-0000-4000-8000-000000000001'::uuid and
      payload ->> 'case' = 'omitted'
  ),
  null,
  'an authenticated insert without build_id stores null'
);

select is(
  (
    select build_id
    from public.usage_analytics_events
    where user_id = 'b7000001-0000-4000-8000-000000000001'::uuid and
      payload ->> 'case' = 'local-unknown'
  ),
  'local-unknown',
  'an authenticated insert stores local-unknown in build_id'
);

select is(
  (
    select build_id
    from public.usage_analytics_events
    where user_id = 'b7000001-0000-4000-8000-000000000001'::uuid and
      payload ->> 'case' = 'clean-sha'
  ),
  '0123456789abcdef0123456789abcdef01234567',
  'an authenticated insert stores a lowercase 40-hex SHA in build_id'
);

select is(
  (
    select build_id
    from public.usage_analytics_events
    where user_id = 'b7000001-0000-4000-8000-000000000001'::uuid and
      payload ->> 'case' = 'dirty-sha'
  ),
  '0123456789abcdef0123456789abcdef01234567-dirty',
  'an authenticated insert stores a dirty 40-hex SHA in build_id'
);

set local role service_role;

select lives_ok(
  $$
    insert into public.usage_analytics_events (
      event_name,
      workspace_id,
      user_id,
      client,
      build_id,
      payload
    ) values (
      'chat.turn_completed',
      'b7001001-0000-4000-8000-000000000001'::uuid,
      'b7000001-0000-4000-8000-000000000001'::uuid,
      'server',
      'abcdef0123456789abcdef0123456789abcdef01',
      '{"case":"service-role"}'::jsonb
    )
  $$,
  'service_role can insert a server event with build_id'
);

reset role;

select is(
  (
    select build_id
    from public.usage_analytics_events
    where user_id = 'b7000001-0000-4000-8000-000000000001'::uuid and
      payload ->> 'case' = 'service-role'
  ),
  'abcdef0123456789abcdef0123456789abcdef01',
  'service_role persists the supplied build_id'
);

select public.util__log_analytics_event(
  'workspace.created',
  'b7001001-0000-4000-8000-000000000001'::uuid,
  'b7000001-0000-4000-8000-000000000001'::uuid,
  null,
  '{"case":"db-trigger"}'::jsonb
);

select is(
  (
    select client::text
    from public.usage_analytics_events
    where user_id = 'b7000001-0000-4000-8000-000000000001'::uuid and
      payload ->> 'case' = 'db-trigger'
  ),
  'db',
  'util__log_analytics_event records the database-emitted row'
);

select is(
  (
    select build_id
    from public.usage_analytics_events
    where user_id = 'b7000001-0000-4000-8000-000000000001'::uuid and
      payload ->> 'case' = 'db-trigger'
  ),
  null,
  'util__log_analytics_event leaves build_id null on database-emitted rows'
);

select * from finish();

rollback;
