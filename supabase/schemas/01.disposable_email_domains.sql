/**
 * Email domains that belong to disposable-inbox services. A sign-up whose
 * address is on one of these domains is rejected before a user is created.
 *
 * The rows are not edited by hand. They are written by generated migrations
 * that `pnpm db:refresh-disposable-domains` produces from the list files in
 * `scripts/db/disposable-email-domains/`.
 *
 * The table lives in `private`, which the Data API does not serve, and it
 * grants nothing to anybody. Only `private.util__is_disposable_email` reads
 * it.
 */
create table private.disposable_email_domains (
  domain text primary key,
  -- Matching is an exact comparison against a lower-cased address, so a
  -- stored domain in any other case could never match.
  constraint disposable_email_domains__domain_is_lower_case check (domain = lower(domain))
);

alter table private.disposable_email_domains enable row level security;

/**
 * Answers whether an email address is on a disposable domain.
 *
 * A listed domain also blocks its subdomains. The address's own domain is
 * always checked, then each parent domain, stopping before the bare top-level
 * label, so `a.b.example.com` checks `a.b.example.com`, `b.example.com`, and
 * `example.com`, never `com`.
 *
 * Trailing dots on the domain are ignored, so the fully qualified
 * `someone@example.com.` is checked as `example.com`.
 *
 * Never raises. A null or malformed address is simply not disposable, because
 * `auth.users.email` is nullable for phone accounts.
 *
 * @param p_email An email address, or null.
 * @returns True when the address's domain, or a parent of it, is listed.
 */
create or replace function private.util__is_disposable_email (p_email text) returns boolean as $$
  with domain_labels as (
    select string_to_array(rtrim(public.util__email_domain(p_email), '.'), '.') as labels
  ),
  candidate_domains as (
    select array_to_string(labels[label_index:], '.') as domain
    from
      domain_labels,
      generate_subscripts(labels, 1) as label_index
    where
      label_index = 1 or
      label_index < array_length(labels, 1)
  )
  select exists (
    select 1
    from
      candidate_domains
      join private.disposable_email_domains using (domain)
  );
$$ language sql stable
set
  search_path = '';

-- Called only by the sign-up hook, which runs as this function's owner, so no
-- Data API role needs EXECUTE.
revoke all on function private.util__is_disposable_email (text)
from
  public,
  anon,
  authenticated,
  service_role;
