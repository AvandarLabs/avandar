\set ON_ERROR_STOP on

/**
 * Exact Data API grant contract for every public table and analytics view.
 *
 * Positive-only privilege checks cannot detect inherited TRUNCATE, REFERENCES,
 * or TRIGGER privileges. These assertions compare complete ACL sets and the
 * migration owner's relation defaults so a new object cannot silently inherit
 * broader access.
 */
begin;

set search_path to extensions, public;

select plan(11);

with public_tables as (
  select
    c.relname::text as table_name
  from
    pg_class c
    join pg_namespace n on n.oid = c.relnamespace
  where
    n.nspname = 'public' and
    c.relkind in ('r', 'p')
), standard_authenticated_tables as (
  select
    table_name
  from
    public_tables
  where
    table_name not in (
      'sync_replaced_versions',
      'activity_events',
      'background_jobs',
      'comment_gadget_refs',
      'comment_mentions',
      'comment_revisions',
      'comments',
      'connections',
      'connections__postgres',
      'crosswalks__columns',
      'crosswalks__datasets',
      'crosswalks__layouts',
      'crosswalks__mappings',
      'data_catalog_drives',
      'data_catalog_facet_counts',
      'data_catalog_listings__relation_columns',
      'data_catalog_listings',
      'data_dictionaries__code_lists',
      'data_dictionaries__entries',
      'data_dictionaries__entry_codings',
      'data_pages__publish_settings',
      'dataset_columns__dictionary_bindings',
      'datasets__geocoded_addresses',
      'datasets__geocoding_bindings',
      'datasets__postgres_table',
      'map_jitter_salts',
      'plugin_content_imports',
      'plugin_data_slot_bindings',
      -- Service role only: no `authenticated` grant at all.
      'background_jobs__claims',
      'background_jobs__payloads',
      'pipeline_execution_scopes',
      'pipeline_executions',
      'pipeline_scope_checkpoints',
      'subscriptions',
      'usage_analytics_events',
      'user_group_memberships',
      'user_nux_progress',
      'workspaces__geocoding_usage'
    )
), expected_table_privileges as (
  select
    table_name,
    'service_role'::text as grantee,
    privilege_type,
    false as is_grantable
  from
    public_tables
    cross join unnest(array['DELETE', 'INSERT', 'SELECT', 'UPDATE']) as privileges (privilege_type)
  where
    -- Scope rows are insert-only, so the service role has no `UPDATE`.
    table_name <> 'pipeline_execution_scopes'
  union all
  select
    'pipeline_execution_scopes',
    'service_role',
    privilege_type,
    false
  from
    unnest(array['DELETE', 'INSERT', 'SELECT']) as privileges (privilege_type)
  union all
  select
    table_name,
    'authenticated',
    privilege_type,
    false
  from
    standard_authenticated_tables
    cross join unnest(array['DELETE', 'INSERT', 'SELECT', 'UPDATE']) as privileges (privilege_type)
  union all
  select
    table_name,
    'authenticated',
    'SELECT',
    false
  from
    public_tables
  where
    table_name in (
      'sync_replaced_versions',
      'activity_events',
      'background_jobs',
      'comment_gadget_refs',
      'comment_mentions',
      'connections',
      'connections__postgres',
      'crosswalks__columns',
      'crosswalks__datasets',
      'crosswalks__layouts',
      'crosswalks__mappings',
      'data_catalog_drives',
      'data_catalog_facet_counts',
      'map_jitter_salts',
      'data_catalog_listings__relation_columns',
      'data_catalog_listings',
      'data_dictionaries__code_lists',
      'data_dictionaries__entries',
      'data_dictionaries__entry_codings',
      'dataset_columns__dictionary_bindings',
      'datasets__geocoded_addresses',
      'datasets__geocoding_bindings',
      'subscriptions',
      'usage_analytics_events',
      'workspaces__geocoding_usage'
    )
  union all
  select
    'data_pages__publish_settings',
    'authenticated',
    privilege_type,
    false
  from
    unnest(array['INSERT', 'SELECT']) as privileges (privilege_type)
  union all
  select
    'comments',
    'authenticated',
    privilege_type,
    false
  from
    unnest(array['INSERT', 'SELECT']) as privileges (privilege_type)
  union all
  select
    'user_group_memberships',
    'authenticated',
    privilege_type,
    false
  from
    unnest(array['DELETE', 'INSERT', 'SELECT']) as privileges (privilege_type)
  union all
  select
    'user_nux_progress',
    'authenticated',
    privilege_type,
    false
  from
    unnest(array['INSERT', 'SELECT', 'UPDATE']) as privileges (privilege_type)
  union all
  -- No `update`: a Postgres satellite row names the table everyone who can
  -- see its dataset reads, and no signed-in user may change it.
  select
    'datasets__postgres_table',
    'authenticated',
    privilege_type,
    false
  from
    unnest(array['DELETE', 'INSERT', 'SELECT']) as privileges (privilege_type)
  union all
  -- No `update`: a plugin content import is written once and only ever
  -- deleted.
  select
    'plugin_content_imports',
    'authenticated',
    privilege_type,
    false
  from
    unnest(array['DELETE', 'INSERT', 'SELECT']) as privileges (privilege_type)
  union all
  -- `update` is granted per column, below: a binding never moves to another
  -- workspace or install.
  select
    'plugin_data_slot_bindings',
    'authenticated',
    privilege_type,
    false
  from
    unnest(array['DELETE', 'INSERT', 'SELECT']) as privileges (privilege_type)
  union all
  select
    'dashboards',
    'anon',
    'SELECT',
    false
), actual_table_privileges as (
  select
    table_name::text,
    grantee::text,
    privilege_type::text,
    is_grantable = 'YES' as is_grantable
  from
    information_schema.table_privileges
  where
    table_schema = 'public' and
    grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')
)
select is(
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(actual_table_privileges) order by table_name, grantee, privilege_type)
      from
        actual_table_privileges
    ),
    '[]'::jsonb
  ),
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(expected_table_privileges) order by table_name, grantee, privilege_type)
      from
        expected_table_privileges
    ),
    '[]'::jsonb
  ),
  'public table privileges exactly match the Data API matrix'
);

with expected_column_privileges as (
  select 'sync_replaced_versions'::text as table_name,'reviewed_at'::text as column_name,
    'authenticated'::text as grantee,'UPDATE'::text as privilege_type,false as is_grantable
  union all
  select
    'usage_analytics_events'::text as table_name,
    column_name,
    'authenticated'::text as grantee,
    'INSERT'::text as privilege_type,
    false as is_grantable
  from
    unnest(
      array[
        'app',
        'app_version',
        'build_id',
        'client',
        'event_name',
        'payload',
        'user_id',
        'workspace_id'
      ]
    ) as columns (column_name)
  union all
  select
    'comments'::text as table_name,
    column_name,
    'authenticated'::text as grantee,
    'UPDATE'::text as privilege_type,
    false as is_grantable
  from
    unnest(
      array[
        'body',
        'body_schema_version',
        'body_text',
        'deleted_at'
      ]
    ) as columns (column_name)
  union all
  select
    'plugin_data_slot_bindings'::text as table_name,
    column_name,
    'authenticated'::text as grantee,
    'UPDATE'::text as privilege_type,
    false as is_grantable
  from
    unnest(
      array[
        'attribute_map',
        'bound_by',
        'concept_id',
        'dataset_id',
        'source_type'
      ]
    ) as columns (column_name)
  union all
  select
    'data_pages__publish_settings'::text as table_name,
    'settings'::text as column_name,
    'authenticated'::text as grantee,
    'UPDATE'::text as privilege_type,
    false as is_grantable
), actual_column_privileges as (
  select
    c.relname::text as table_name,
    a.attname::text as column_name,
    case
      when acl.grantee = 0 then 'PUBLIC'
      else acl.grantee::regrole::text
    end as grantee,
    acl.privilege_type::text,
    acl.is_grantable
  from
    pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(a.attacl) acl
  where
    n.nspname = 'public' and
    a.attnum > 0 and
    not a.attisdropped and
    (
      acl.grantee = 0 or
      acl.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
    )
)
select is(
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(actual_column_privileges) order by table_name, column_name, grantee, privilege_type)
      from
        actual_column_privileges
    ),
    '[]'::jsonb
  ),
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(expected_column_privileges) order by table_name, column_name, grantee, privilege_type)
      from
        expected_column_privileges
    ),
    '[]'::jsonb
  ),
  'explicit column privileges exactly match the column grant contract'
);

with analytics_views as (
  select
    c.relname::text as table_name
  from
    pg_class c
    join pg_namespace n on n.oid = c.relnamespace
  where
    n.nspname = 'analytics' and
    c.relkind = 'v'
), expected_view_privileges as (
  select
    table_name,
    'service_role'::text as grantee,
    'SELECT'::text as privilege_type,
    false as is_grantable
  from
    analytics_views
), actual_view_privileges as (
  select
    table_name::text,
    grantee::text,
    privilege_type::text,
    is_grantable = 'YES' as is_grantable
  from
    information_schema.table_privileges
  where
    table_schema = 'analytics' and
    grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')
)
select is(
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(actual_view_privileges) order by table_name, grantee, privilege_type)
      from
        actual_view_privileges
    ),
    '[]'::jsonb
  ),
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(expected_view_privileges) order by table_name, grantee, privilege_type)
      from
        expected_view_privileges
    ),
    '[]'::jsonb
  ),
  'analytics view privileges grant only SELECT to service_role'
);

with expected_schema_privileges as (
  select
    'analytics'::text as schema_name,
    'service_role'::text as grantee,
    'USAGE'::text as privilege_type,
    false as is_grantable
), actual_schema_privileges as (
  select
    n.nspname::text as schema_name,
    case
      when acl.grantee = 0 then 'PUBLIC'
      else acl.grantee::regrole::text
    end as grantee,
    acl.privilege_type::text,
    acl.is_grantable
  from
    pg_namespace n
    cross join lateral aclexplode(n.nspacl) acl
  where
    n.nspname = 'analytics' and
    (
      acl.grantee = 0 or
      acl.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
    )
)
select is(
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(actual_schema_privileges) order by schema_name, grantee, privilege_type)
      from
        actual_schema_privileges
    ),
    '[]'::jsonb
  ),
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(expected_schema_privileges) order by schema_name, grantee, privilege_type)
      from
        expected_schema_privileges
    ),
    '[]'::jsonb
  ),
  'analytics schema privileges grant only USAGE to service_role'
);

with migration_owner_default_privileges as (
  select
    n.nspname::text as schema_name,
    case
      when acl.grantee = 0 then 'PUBLIC'
      else acl.grantee::regrole::text
    end as grantee,
    acl.privilege_type::text,
    acl.is_grantable
  from
    pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace
    cross join lateral aclexplode(d.defaclacl) acl
  where
    d.defaclrole = 'postgres'::regrole and
    -- Relations and sequences. Functions are deliberately excluded: Postgres
    -- grants EXECUTE to PUBLIC on every new function and `alter default
    -- privileges` cannot suppress that, so a function's own schema file has to
    -- revoke it. See `00.default_privileges.sql`.
    d.defaclobjtype in ('r', 'S') and
    n.nspname in ('public', 'analytics') and
    (
      acl.grantee = 0 or
      acl.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
    )
)
select is(
  coalesce(
    (
      select
        jsonb_agg(to_jsonb(migration_owner_default_privileges) order by schema_name, grantee, privilege_type)
      from
        migration_owner_default_privileges
    ),
    '[]'::jsonb
  ),
  '[]'::jsonb,
  'migration-owned relations and sequences inherit no Data API grants'
);

-- Reading the server identity is the only Data API grant on the private
-- materialized view. Its owner alone controls refresh after a restore.
select is(
  (
    select jsonb_agg(
      jsonb_build_array(acl.grantee::regrole::text, acl.privilege_type, acl.is_grantable)
      order by acl.grantee, acl.privilege_type
    )
    from pg_class c
    cross join lateral aclexplode(c.relacl) acl
    where c.oid = 'private.sync_state'::regclass
      and (acl.grantee = 0 or acl.grantee::regrole::text in ('anon','authenticated','service_role'))
  ),
  '[["authenticated","SELECT",false]]'::jsonb,
  'the server identity grants only non-grantable authenticated SELECT'
);

select set_eq(
  $q$select acl.grantee::regrole::text,acl.privilege_type,acl.is_grantable
    from pg_namespace n cross join lateral aclexplode(n.nspacl) acl
    where n.nspname='private'
      and (acl.grantee=0 or acl.grantee::regrole::text in ('anon','authenticated','service_role'))$q$,
  $q$values ('authenticated'::text,'USAGE'::text,false)$q$,
  'private schema grants only authenticated USAGE, without a grant option');

select set_eq(
  $q$select format('%I.%I(%s)',n.nspname,p.proname,oidvectortypes(p.proargtypes)),
      acl.grantee::regrole::text,acl.privilege_type,acl.is_grantable
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
    where (n.nspname='private' or (n.nspname='public' and p.proname like 'sync\_%'))
      and (acl.grantee=0 or acl.grantee::regrole::text in ('anon','authenticated','service_role'))$q$,
  $q$select signature,'authenticated'::text as grantee,'EXECUTE'::text as privilege_type,false as is_grantable from (values
    ('public.sync_pull(jsonb)'), ('public.sync_apply(jsonb)'),
    ('private.datasets__auth_user_selectable_ids()'), ('private.datasets__auth_user_viewable_ids()'),
    ('private.util__auth_user_can_write_dashboard_snapshot_object(text, text)'),
    ('private.util__auth_user_can_delete_dashboard_snapshot_object(text, text)'),
    ('private.sync_receipts__claim(uuid, text)'), ('private.sync_receipts__settle(uuid, text, text, text, integer)'),
    ('private.sync_last_writers__record(text, uuid, text, uuid, jsonb, jsonb)'), ('private.sync_last_writers__get(text, uuid, text, jsonb)'),
    ('private.sync_replaced_versions__record(uuid, text, uuid, text, jsonb, uuid, uuid)'),
    ('private.sync_replaced_versions__record_children(uuid, text, uuid, text, jsonb, uuid)'),
    ('private.sync_replaced_versions__readable(uuid, text, uuid, text, jsonb, uuid)'),
    ('private.sync_replaced_versions__discard(text, uuid, uuid)'), ('private.sync_replaced_versions__close(text, uuid)'),
    ('private.sync_record__key(text)'), ('private.sync_record__visible(text, uuid, uuid)'),
    ('private.sync_version_access(uuid, text, uuid, uuid)'),
    ('private.sync_before_delete(text, uuid)'), ('private.sync_missing_reason(uuid, text, uuid)')) as expected(signature)$q$,
  'public sync RPCs and private helpers have exact non-grantable execution privileges');
select is((select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
  cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
  where n.nspname='private' and c.relname in ('sync_receipts','sync_last_writers','sync_deletion_evidence','sync_deletion_roles')
  and (a.grantee=0 or a.grantee::regrole::text in ('anon','authenticated','service_role'))),0::bigint,
  'protected sync metadata has no direct Data API grants');
set local role authenticated;
select throws_ok($q$select private.sync_receipts__claim(gen_random_uuid(),repeat('0',64))$q$,
  '42501','Direct receipt helper access is not permitted','direct claim returns exact privilege error');
select throws_ok($q$select private.sync_receipts__settle(gen_random_uuid(),repeat('0',64),'refused','deleted',0)$q$,
  '42501','Direct receipt helper access is not permitted','direct settle returns exact privilege error');
reset role;
select * from finish();

rollback;
