-- PL/pgSQL looks at a table or column only when a line runs, so a function
-- that still names something renamed or dropped fails for the first person who
-- reaches that line. This test looks at every line of every function.
begin;

create extension if not exists plpgsql_check
with
  schema extensions;

select
  plan (2);

select
  is_empty(
    $$
      select
        format('%s.%s: %s', namespace.nspname, proc.proname, problem.message)
      from
        pg_proc proc
        join pg_namespace namespace on namespace.oid = proc.pronamespace
        join pg_language lang on lang.oid = proc.prolang
        cross join lateral extensions.plpgsql_check_function_tb(
          proc.oid,
          -- A trigger function is checked against a table that uses it
          coalesce(
            (select tgrelid from pg_trigger where tgfoid = proc.oid limit 1),
            0
          )
        ) problem
      where
        lang.lanname = 'plpgsql'
        and namespace.nspname in ('public', 'private', 'analytics')
        and problem.level = 'error'
    $$,
    'every function names only tables and columns that exist'
  );

select
  is_empty(
    $$
      with
        -- Existing display text and one unused column keep the old word.
        -- The page type and its default use it as a current label.
        allowed (object_name, words) as (
          values
            (null, 'max_dashboards_allowed'),
            (null, 'shared or public dashboard(s)'),
            (null, 'Publishing a dashboard publicly requires the Dashboards admin role'),
            (null, 'illegal dashboard snapshot transition'),
            (null, 'dashboard workspace_id cannot be changed'),
            ('type data_page_type', 'dashboard'),
            ('default of public.data_pages.page_type', 'dashboard')
        ),
        named (name, content) as (
          select
            'function ' || proname,
            pg_get_functiondef(proc.oid)
          from
            pg_proc proc
          where
            pronamespace in (
              'public'::regnamespace,
              'private'::regnamespace,
              'analytics'::regnamespace
            )
            and prokind in ('f', 'p')
          union all
          select
            'relation ' || relname,
            relname || coalesce(
              case
                when relkind = 'v' then pg_get_viewdef(oid)
              end,
              ''
            )
          from
            pg_class
          where
            relnamespace in (
              'public'::regnamespace,
              'private'::regnamespace,
              'analytics'::regnamespace
            )
          union all
          select
            'column ' || attrelid::regclass || '.' || attname,
            attname
          from
            pg_attribute
            join pg_class on pg_class.oid = attrelid
          where
            relnamespace in (
              'public'::regnamespace,
              'private'::regnamespace,
              'analytics'::regnamespace
            )
            and relkind in ('r', 'v')
          union all
          select
            format('default of %s.%s.%s', nspname, relname, attname),
            pg_get_expr(adbin, adrelid)
          from
            pg_attrdef
            join pg_class on pg_class.oid = adrelid
            join pg_namespace on pg_namespace.oid = relnamespace
            join pg_attribute on attrelid = adrelid and attnum = adnum
          union all
          select
            'policy ' || policyname,
            concat_ws(' ', policyname, qual, with_check)
          from
            pg_policies
          union all
          select
            'constraint ' || conname,
            conname || pg_get_constraintdef(oid)
          from
            pg_constraint
          where
            connamespace = 'public'::regnamespace
          union all
          select
            'trigger ' || tgname,
            pg_get_triggerdef(oid)
          from
            pg_trigger
          where
            not tgisinternal
          union all
          select
            'type ' || typname,
            typname || coalesce(
              (
                select
                  string_agg(enumlabel, ' ')
                from
                  pg_enum
                where
                  enumtypid = pg_type.oid
              ),
              ''
            )
          from
            pg_type
          where
            typnamespace = 'public'::regnamespace
        )
      select
        name
      from
        named
      where
        (
          select
            -- Removes each allowed text before looking for the word
            regexp_replace(
              content,
              string_agg(regexp_replace(words, '([().])', '\\\1', 'g'), '|'),
              '',
              'g'
            )
          from
            allowed
          where
            object_name is null or object_name = named.name
        ) ~* 'dashboard'
    $$,
    'nothing in the database is still called a dashboard'
  );

select
  *
from
  finish ();

rollback;
