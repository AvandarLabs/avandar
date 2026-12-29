-- The sign-up hook is the only server-side control that rejects a disposable
-- address, and it is reachable by anyone who can call the Auth API. These
-- tests pin the matching rules, the exact rejection the client recognises,
-- the privileges that keep the function out of the Data API, and that a
-- broken or slow lookup never blocks a sign-up.
begin;

select
  plan(25);

insert into
  private.disposable_email_domains (domain)
values
  ('throwaway.test'),
  ('guardtld');

select
  is(
    private.util__is_disposable_email ('someone@throwaway.test'),
    true,
    'an address on a listed domain is disposable'
  );

select
  is(
    private.util__is_disposable_email ('someone@mx.inbox.throwaway.test'),
    true,
    'a subdomain of a listed domain is disposable'
  );

select
  is(
    private.util__is_disposable_email ('Someone@ThrowAway.TEST'),
    true,
    'matching ignores the case of the address'
  );

select
  is(
    private.util__is_disposable_email ('someone@ordinary.test'),
    false,
    'an address on an unlisted domain is not disposable'
  );

select
  is(
    private.util__is_disposable_email ('someone@host.guardtld'),
    false,
    'a listed bare top-level label does not block every domain under it'
  );

select
  is(
    private.util__is_disposable_email (null),
    false,
    'a null address is not disposable, because phone accounts have no email'
  );

select
  is(
    private.util__is_disposable_email ('not-an-email'),
    false,
    'a malformed address is not disposable rather than an error'
  );

select
  is(
    private.util__is_disposable_email ('someone@throwaway.test.'),
    true,
    'a trailing dot on the domain does not bypass the list'
  );

select
  is(
    public.auth_hook__before_user_created (
      '{"user": {"email": "someone@ordinary.test"}}'::jsonb
    ),
    '{}'::jsonb,
    'an ordinary address is allowed with an empty object'
  );

select
  is(
    public.auth_hook__before_user_created (
      '{"user": {"email": "someone@throwaway.test"}}'::jsonb
    ),
    '{"error": {"http_code": 400, "message": "disposable_email_not_allowed"}}'::jsonb,
    'a disposable address is rejected with status 400 and the marker the app recognises'
  );

select
  is(
    public.auth_hook__before_user_created ('{"metadata": {}}'::jsonb),
    '{}'::jsonb,
    'an event that carries no email is allowed'
  );

select
  ok(
    not has_function_privilege(
      'anon',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'anon cannot call the hook through the Data API'
  );

select
  ok(
    not has_function_privilege(
      'authenticated',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'authenticated cannot call the hook through the Data API'
  );

select
  ok(
    not has_function_privilege(
      'service_role',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'service_role cannot call the hook through the Data API'
  );

select
  ok(
    has_function_privilege(
      'supabase_auth_admin',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'the Auth server role can call the hook'
  );

-- The hook is `security definer`, so EXECUTE on it and USAGE on its schema
-- are the only privileges the Auth server role needs to call it.
select
  ok(
    has_schema_privilege('supabase_auth_admin', 'public', 'usage'),
    'the Auth server role can resolve the schema the hook lives in'
  );

select
  ok(
    not has_function_privilege(
      'anon',
      'private.util__is_disposable_email(text)',
      'execute'
    ),
    'anon cannot call the lookup, so the list cannot be probed'
  );

select
  ok(
    not has_function_privilege(
      'authenticated',
      'private.util__is_disposable_email(text)',
      'execute'
    ),
    'authenticated cannot call the lookup, so the list cannot be probed'
  );

select
  ok(
    not has_function_privilege(
      'service_role',
      'private.util__is_disposable_email(text)',
      'execute'
    ),
    'service_role cannot call the lookup, so the list cannot be probed'
  );

select
  ok(
    not has_table_privilege('anon', 'private.disposable_email_domains', 'select'),
    'anon cannot read the domain list'
  );

select
  ok(
    not has_table_privilege(
      'authenticated',
      'private.disposable_email_domains',
      'select'
    ),
    'authenticated cannot read the domain list'
  );

select
  ok(
    not has_table_privilege(
      'service_role',
      'private.disposable_email_domains',
      'select'
    ),
    'service_role cannot read the domain list'
  );

select
  throws_ok(
    $$ insert into private.disposable_email_domains (domain) values ('UPPER.test') $$,
    '23514',
    null,
    'a domain that is not lower-case is rejected, so matching can stay exact'
  );

-- Hiding the list makes the lookup raise. The address is on a listed domain,
-- so only the hook's exception handler can turn it into an allowed sign-up.
alter table private.disposable_email_domains
rename to disposable_email_domains_hidden;

select
  is(
    public.auth_hook__before_user_created (
      '{"user": {"email": "someone@throwaway.test"}}'::jsonb
    ),
    '{}'::jsonb,
    'a sign-up is allowed when the lookup raises, because the hook fails open'
  );

/**
 * This stand-in list sleeps past the statement timeout, and it would match the
 * address if it ever returned, so only the timeout branch of the hook's
 * exception handler can turn it into an allowed sign-up.
 */
create view private.disposable_email_domains as
select
  'throwaway.test'::text as domain
from
  pg_sleep(5);

set
  local statement_timeout = '200ms';

select
  is(
    public.auth_hook__before_user_created (
      '{"user": {"email": "someone@throwaway.test"}}'::jsonb
    ),
    '{}'::jsonb,
    'a sign-up is allowed when the lookup times out, because the hook fails open'
  );

reset statement_timeout;

select
  *
from
  finish();

rollback;
