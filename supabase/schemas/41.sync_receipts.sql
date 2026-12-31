/**
 * Caller-scoped idempotency receipts for `public.sync_apply`.
 *
 * Each row binds one `(user_id, operation_id)` pair to the SHA-256 digest of
 * the canonical request JSONB and a content-free settlement status. Receipts
 * never store row bodies or user text: on replay, `public.sync_apply`
 * recomputes readable rows under the caller's own row policies.
 *
 * The table lives in `private`, which PostgREST does not serve, and grants no
 * privileges to any Data API role. Only the private helpers below touch it,
 * and only when invoked directly by `public.sync_apply`.
 */
create table private.sync_receipts (
  -- Authenticated caller who owns this operation receipt
  user_id uuid not null references auth.users (id) on update cascade on delete cascade,
  -- Client-generated operation identifier, unique per caller
  operation_id uuid not null,
  -- Lowercase hex SHA-256 digest of the canonical request JSONB
  request_digest text not null,
  -- Settlement state: 'pending' only while uncommitted in the active
  -- transaction, then 'accepted' or 'refused' before `sync_apply` returns.
  status text not null,
  -- Content-free refusal code when `status = 'refused'`; null otherwise
  reason text,
  -- Position in `changes`, from 0, of a change refused as 'deleted' or
  -- 'unavailable'. The digest proves which record that is, so no id is kept
  refused_change integer,
  -- When the receipt was first claimed
  created_at timestamptz not null default now(),
  -- When the receipt was last settled
  updated_at timestamptz not null default now(),
  primary key (user_id, operation_id),
  constraint sync_receipts__digest_is_sha256_hex check (request_digest ~ '^[0-9a-f]{64}$'),
  constraint sync_receipts__status_valid check (
    status in ('pending', 'accepted', 'refused')
  ),
  constraint sync_receipts__reason_matches_status check (
    (
      status = 'refused' and
      reason is not null and
      char_length(reason) between 1 and 64
    ) or
    (
      status <> 'refused' and
      reason is null
    )
  ),
  constraint sync_receipts__refused_change_has_reason check (
    refused_change is null or
    (
      refused_change >= 0 and
      coalesce(
        reason in ('deleted', 'unavailable'),
        false
      )
    )
  )
);

alter table private.sync_receipts enable row level security;

/**
 * Claims `(auth.uid(), p_operation_id)` once or returns the existing receipt
 * metadata for that caller.
 *
 * Scoped strictly to `auth.uid()` and refuses any call that did not originate
 * directly from `public.sync_apply(jsonb)`, preventing direct receipt reads
 * or fabrication.
 *
 * @param p_operation_id Client-generated operation UUID.
 * @param p_request_digest Lowercase hex SHA-256 digest of the request JSONB.
 * @returns JSONB object `{claimed, status, reason, change, digestMatches}`.
 */
create or replace function private.sync_receipts__claim (
  p_operation_id uuid,
  p_request_digest text
) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
declare
  v_uid uuid := auth.uid ();
  v_stack text;
  v_existing record;
begin
  get diagnostics v_stack = pg_context;

  -- `search_path = ''` guarantees Postgres always schema-qualifies the caller.
  -- Because `sync_apply` invokes this helper via PL/pgSQL assignment, line 2
  -- is directly the caller frame with no intervening SQL text frame.
  -- The database must use lc_messages = 'C' (the managed default), because
  -- PostgreSQL formats PG_CONTEXT in the server message locale.
  if split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct receipt helper access is not permitted'
      using errcode = '42501';
  end if;

  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_operation_id is null
    or p_request_digest is null
    or p_request_digest !~ '^[0-9a-f]{64}$'
  then
    raise exception 'Invalid receipt claim parameters'
      using errcode = '22023';
  end if;

  -- `sync_apply` runs in REPEATABLE READ or stronger. A copy of this request
  -- that commits after the snapshot began makes this insert raise 40001. The
  -- caller rolls back, sends the same bytes again and finds the receipt.
  insert into private.sync_receipts (
    user_id,
    operation_id,
    request_digest,
    status
  )
  values (
    v_uid,
    p_operation_id,
    p_request_digest,
    'pending'
  )
  on conflict (user_id, operation_id) do nothing;

  if found then
    perform private.sync_replaced_versions__cleanup();
    return jsonb_build_object(
      'claimed', true,
      'status', 'pending',
      'reason', null,
      'digestMatches', true
    );
  end if;

  select
    r.request_digest,
    r.status,
    r.reason,
    r.refused_change
  into strict v_existing
  from private.sync_receipts r
  where
    r.user_id = v_uid and
    r.operation_id = p_operation_id
  for share;

  return jsonb_build_object(
    'claimed', false,
    'status', v_existing.status,
    'reason', v_existing.reason,
    'change', v_existing.refused_change,
    'digestMatches', v_existing.request_digest = p_request_digest
  );
end;
$$;

revoke all on function private.sync_receipts__claim (uuid, text)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_receipts__claim (uuid, text) to authenticated;

/**
 * Settles a pending `(auth.uid(), p_operation_id)` receipt to `'accepted'` or
 * `'refused'`.
 *
 * Refuses any call that did not originate directly from
 * `public.sync_apply(jsonb)`, and only transitions a `'pending'` receipt
 * matching the same digest, so settled receipts remain immutable.
 *
 * @param p_operation_id Client-generated operation UUID.
 * @param p_request_digest Lowercase hex SHA-256 digest of the request JSONB.
 * @param p_status Final status: `'accepted'` or `'refused'`.
 * @param p_reason Content-free refusal code when `p_status = 'refused'`.
 * @param p_refused_change Position of a deleted or unavailable change.
 * @returns True once settled.
 */
create or replace function private.sync_receipts__settle (
  p_operation_id uuid,
  p_request_digest text,
  p_status text,
  p_reason text default null,
  p_refused_change integer default null
) returns boolean language plpgsql security definer
set
  search_path = '' as $$
declare
  v_uid uuid := auth.uid ();
  v_stack text;
begin
  get diagnostics v_stack = pg_context;

  if split_part(v_stack, E'\n', 2) !~
    '^PL/pgSQL function public\.sync_apply\(jsonb\) line [0-9]+ at assignment$'
  then
    raise exception 'Direct receipt helper access is not permitted'
      using errcode = '42501';
  end if;

  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_operation_id is null
    or p_request_digest is null
    or p_request_digest !~ '^[0-9a-f]{64}$'
    or p_status is null
    or p_status not in ('accepted', 'refused')
  then
    raise exception 'Invalid receipt settlement parameters'
      using errcode = '22023';
  end if;

  update private.sync_receipts
  set
    status = p_status,
    reason = p_reason,
    refused_change = p_refused_change,
    updated_at = now()
  where
    user_id = v_uid and
    operation_id = p_operation_id and
    request_digest = p_request_digest and
    status = 'pending';

  if not found then
    raise exception 'No pending receipt to settle'
      using errcode = '22023';
  end if;

  return true;
end;
$$;

revoke all on function private.sync_receipts__settle (uuid, text, text, text, integer)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function private.sync_receipts__settle (uuid, text, text, text, integer) to authenticated;
