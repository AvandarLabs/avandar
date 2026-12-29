-- The table is filled by a generated migration, not by this test. If that
-- migration is missing or was never generated, the hook blocks nothing, and
-- every other test here would still pass because each one seeds its own rows.
begin;

select
  plan(2);

select
  ok(
    (
      select
        count(*)
      from
        private.disposable_email_domains
    ) > 1000,
    'the migrations loaded the disposable domain list'
  );

select
  is(
    private.util__is_disposable_email ('someone@mailinator.com'),
    true,
    'a well-known disposable domain from the upstream list is blocked'
  );

select
  *
from
  finish();

rollback;
