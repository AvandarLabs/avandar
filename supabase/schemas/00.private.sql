/**
 * The internal schema. Nothing here is API surface: it holds the
 * `security definer` helpers that RLS policies and triggers call, which read
 * past RLS (billing rows, other people's data pages, whole-workspace
 * inventories) and would be probes if an ordinary user could invoke them.
 *
 * `private` is deliberately absent from `config.toml`'s `[api] schemas` list,
 * so PostgREST does not serve it at all. `90.analytics_schema.sql` relies on
 * the same guarantee.
 *
 * The single `grant usage` below is the whole schema ACL. It only lets
 * `authenticated` RESOLVE a name here: EXECUTE is a separate per-function
 * privilege, and every function defined here revokes it explicitly.
 * The storage RLS policies in `99.storage.sql` run as the calling role, so
 * private helpers used by those policies grant EXECUTE individually to
 * `authenticated`.
 *
 * `service_role` is intentionally NOT granted usage. It bypasses RLS, so it
 * never needs to resolve these helpers, and leaving it out keeps the schema
 * unreachable from the one key that could otherwise call anything.
 */
create schema if not exists private;

grant usage on schema private to authenticated;
