\set ON_ERROR_STOP on
/**
 * A signed-in person who belongs to no workspace gets rows or none, never a
 * database error. `array(select f())` fails when `f` returns an empty array.
 */
begin;

set search_path to extensions, public;

select plan(1);

select is_empty(
  $q$
  select p.schemaname || '.' || p.tablename || ': ' || p.policyname
  from pg_policies p
  where concat(p.qual, p.with_check) ~*
    'array\(\s*select (public\.)?util__get_auth_user_(owned_)?workspaces\('
  union all
  select f.oid::regprocedure::text
  from pg_proc f
  where f.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and
    f.prosrc ~*
      'array\s*\(\s*select\s+(public\.)?util__get_auth_user_(owned_)?workspaces\s*\('
  $q$,
  'every policy and function unnests the workspace list before array(...)'
);

select * from finish();

rollback;
