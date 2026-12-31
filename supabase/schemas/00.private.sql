/**
 * The internal schema. Nothing here is API surface: it holds the
 * `security definer` helpers that RLS policies and triggers call, which read
 * past RLS (billing rows, other people's dashboards, whole-workspace
 * inventories) and would be probes if an ordinary user could invoke them.
 *
 * `private` is deliberately absent from `config.toml`'s `[api] schemas` list,
 * so PostgREST does not serve it at all. `90.analytics_schema.sql` relies on
 * the same guarantee.
 *
 * The single `grant usage` below is the whole schema ACL. It only lets
 * `authenticated` RESOLVE a name here: EXECUTE is a separate per-function
 * privilege, and every function defined here revokes it explicitly.
 * `authenticated` needs it because two of these helpers are called from
 * storage RLS policies (`99.storage.sql`) that are evaluated as the calling
 * role rather than as the policy's owner. Sync invoker functions and
 * retained-version policies use explicitly granted helpers for metadata
 * and deletion evidence. Metadata writers and deletion hooks check their
 * direct caller. Public security definer wrappers call private access
 * predicates. Trigger entry points do not require EXECUTE from the role
 * whose statement fires the trigger.
 *
 * `service_role` is intentionally NOT granted usage. It bypasses RLS, so it
 * never needs to resolve these helpers, and leaving it out keeps the schema
 * unreachable from the one key that could otherwise call anything.
 */
create schema if not exists private;

grant usage on schema private to authenticated;
