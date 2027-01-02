/**
 * Service-role ledger of batch geocoding submissions, holds, and provider
 * receipts. Rows store immutable opaque identifiers with no foreign keys to
 * ephemeral queue, dataset, or workspace rows so billing and reconciliation
 * evidence survives cancellation, job cleanup, and dataset or workspace
 * deletion. Address text, keys, labels, and coordinates are never stored here.
 *
 * Service role only: RLS is enabled with no policies, and `authenticated` and
 * `anon` hold no grants.
 */
create table public.geocoding_submissions (
  -- Stable submission identifier generated once on reservation
  submission_id uuid primary key default gen_random_uuid(),
  -- Immutable originating background job id (no FK so evidence survives)
  job_id uuid not null,
  -- Immutable dataset id (no FK so evidence survives dataset deletion)
  dataset_id uuid not null,
  -- Immutable workspace id (no FK so evidence survives workspace deletion)
  workspace_id uuid not null,
  -- Zero-based monotonic submission sequence within the job
  sequence_no integer not null,
  -- Fallback level represented by this batch (0 to 2)
  level smallint not null,
  -- Ordered distinct zero-based text dictionary ordinals in this batch
  text_refs integer[] not null,
  -- Total distinct lookup texts in this batch (1 to 1,000)
  lookup_count integer not null,
  -- Count of texts in this batch that serve as a missing chain's first lookup
  first_count integer not null,
  -- Lifecycle state: reserved, dispatching, ambiguous, accepted, refused, or
  -- released
  status text not null,
  -- Wall-clock time when the reservation hold was recorded
  reserved_at timestamptz not null default clock_timestamp(),
  -- Wall-clock time when dispatch was authorized
  authorized_at timestamptz,
  -- Wall-clock time when provider acceptance was durably recorded
  accepted_at timestamptz,
  -- Original batch polling deadline set at authorization
  deadline_at timestamptz,
  -- Immutable UTC date under which accepted lookups are charged
  usage_date date,
  -- Bounded opaque provider batch identifier recorded on acceptance
  provider_batch_id text,
  -- Whether the single allowed known-ID read retry has been consumed
  retry_used boolean not null default false,
  -- Timestamp when the ledger row was created
  created_at timestamptz not null default now(),
  -- Timestamp when the ledger row was last updated
  updated_at timestamptz not null default now(),
  constraint geocoding_submissions__job_id_sequence_no_key unique (job_id, sequence_no),
  constraint geocoding_submissions__sequence_no_non_negative check (sequence_no >= 0),
  constraint geocoding_submissions__level_range check (level between 0 and 2),
  -- Validates 1-D, 1-based, non-null, non-negative text references sized
  -- 1 to 1,000; distinctness is enforced by the row validation trigger.
  constraint geocoding_submissions__text_refs_valid check (
    case
      when array_ndims(text_refs) = 1 and
      array_lower(text_refs, 1) = 1 and
      cardinality(text_refs) between 1 and 1000  then array_position(text_refs, null) is null and
      0 <= all (text_refs)
      else false
    end
  ),
  constraint geocoding_submissions__lookup_count_matches check (
    lookup_count >= 1 and
    lookup_count <= 1000 and
    lookup_count = cardinality(text_refs)
  ),
  constraint geocoding_submissions__first_count_range check (first_count between 0 and lookup_count),
  constraint geocoding_submissions__status_valid check (
    status in (
      'reserved',
      'dispatching',
      'ambiguous',
      'accepted',
      'refused',
      'released'
    )
  ),
  -- Provider batch IDs must be bounded opaque nonblank ASCII tokens, never
  -- URI schemes, paths, queries, fragments, or backslash-bearing strings.
  constraint geocoding_submissions__provider_batch_id_valid check (
    provider_batch_id is null or
    (
      length(provider_batch_id) >= 1 and
      length(provider_batch_id) <= 256 and
      provider_batch_id ~ '^[\x21-\x7e]+$' and
      provider_batch_id !~ '[/?#\\]' and
      provider_batch_id !~ '^[A-Za-z][A-Za-z0-9+.-]*:' and
      position('://' in provider_batch_id) = 0
    )
  ),
  -- Keeps lifecycle state, timestamps, billing date, receipt ID, and retry
  -- flag mutually consistent.
  constraint geocoding_submissions__state_consistent check (
    case status
      when 'reserved' then authorized_at is null and
      accepted_at is null and
      deadline_at is null and
      usage_date is null and
      provider_batch_id is null and
      retry_used = false
      when 'released' then authorized_at is null and
      accepted_at is null and
      deadline_at is null and
      usage_date is null and
      provider_batch_id is null and
      retry_used = false
      when 'dispatching' then authorized_at is not null and
      deadline_at is not null and
      accepted_at is null and
      usage_date is null and
      provider_batch_id is null and
      retry_used = false
      when 'ambiguous' then authorized_at is not null and
      deadline_at is not null and
      accepted_at is null and
      usage_date is null and
      provider_batch_id is null and
      retry_used = false
      when 'accepted' then authorized_at is not null and
      deadline_at is not null and
      accepted_at is not null and
      usage_date is not null and
      provider_batch_id is not null
      when 'refused' then authorized_at is not null and
      deadline_at is not null and
      accepted_at is null and
      usage_date is null and
      provider_batch_id is null and
      retry_used = false
      else false
    end
  )
);

-- At most one active pre-acceptance submission intent per job.
create unique index geocoding_submissions__active_intent_job_id_idx on public.geocoding_submissions (job_id)
where
  status in ('reserved', 'dispatching', 'ambiguous');

-- Each accepted provider batch ID belongs to at most one ledger row.
create unique index geocoding_submissions__provider_batch_id_idx on public.geocoding_submissions (provider_batch_id)
where
  provider_batch_id is not null;

-- Supports outstanding hold sums per workspace.
create index geocoding_submissions__unsettled_workspace_id_idx on public.geocoding_submissions (workspace_id)
where
  status in ('reserved', 'dispatching', 'ambiguous');

-- Supports unresolved dispatch checks per dataset.
create index geocoding_submissions__unsettled_dataset_id_idx on public.geocoding_submissions (dataset_id)
where
  status in ('reserved', 'dispatching', 'ambiguous');

-- Supports global daily accepted usage lookups across vanished workspaces.
create index geocoding_submissions__accepted_usage_date_idx on public.geocoding_submissions (usage_date)
where
  status = 'accepted';

alter table public.geocoding_submissions enable row level security;

-- Service role only. No policies and no `authenticated` or `anon` grant.
grant
select
,
  insert,
update,
delete on table public.geocoding_submissions to service_role;

/**
 * Enforces distinct non-negative `text_refs` entries on insert and update,
 * and keeps immutable submission identity and sizing columns unchanged after
 * creation.
 */
create or replace function public.geocoding_submissions__validate_row () returns trigger language plpgsql
set
  search_path = '' as $$
declare
  v_distinct_count integer;
begin
  if new.text_refs is null or
    array_ndims(new.text_refs) is distinct from 1 or
    array_lower(new.text_refs, 1) is distinct from 1 or
    cardinality(new.text_refs) not between 1 and 1000 then
    raise exception 'Submission text references must be 1 to 1,000 distinct non-negative integers'
      using errcode = '23514';
  end if;

  if array_position(new.text_refs, null) is not null or
    not (0 <= all (new.text_refs)) then
    raise exception 'Submission text references must be 1 to 1,000 distinct non-negative integers'
      using errcode = '23514';
  end if;

  select count(distinct ref_idx)::integer
  into v_distinct_count
  from unnest(new.text_refs) as refs (ref_idx);

  if v_distinct_count <> cardinality(new.text_refs) then
    raise exception 'Submission text references must be distinct'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.submission_id is distinct from old.submission_id or
      new.job_id is distinct from old.job_id or
      new.dataset_id is distinct from old.dataset_id or
      new.workspace_id is distinct from old.workspace_id or
      new.sequence_no is distinct from old.sequence_no or
      new.level is distinct from old.level or
      new.text_refs is distinct from old.text_refs or
      new.lookup_count is distinct from old.lookup_count or
      new.first_count is distinct from old.first_count or
      new.reserved_at is distinct from old.reserved_at then
      raise exception 'Immutable submission ledger fields cannot be changed'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

-- Trigger-only. The trigger machinery does not consult EXECUTE, so no Data
-- API role needs a grant for the trigger to fire.
revoke
execute on function public.geocoding_submissions__validate_row ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__geocoding_submissions__validate_row before insert or
update on public.geocoding_submissions for each row
execute function public.geocoding_submissions__validate_row ();

create trigger tr__geocoding_submissions__set_updated_at before
update on public.geocoding_submissions for each row
execute function public.util__set_updated_at ();

/**
 * Releases provably undispatched `reserved` submission holds when a job's
 * private payload is deleted (for example on cancellation, finish, or cascade
 * deletion). Acquires the global geocoding quota advisory lock only when a
 * `reserved` row exists for the deleted payload's job. Never deletes or
 * releases `dispatching`, `ambiguous`, or `accepted` rows so in-flight
 * dispatches remain protected until reconciled.
 *
 * SECURITY DEFINER so payload deletion releases undispatched reservations
 * regardless of which role cancelled or deleted the job.
 */
create or replace function public.background_jobs__payloads__release_reserved_submissions () returns trigger language plpgsql security definer
set
  search_path = '' as $$
begin
  if not exists (
    select 1
    from public.geocoding_submissions gs
    where
      gs.job_id = old.job_id and
      gs.status = 'reserved'
  ) then
    return old;
  end if;

  perform pg_advisory_xact_lock(840, 5);

  update public.geocoding_submissions gs
  set status = 'released'
  where
    gs.job_id = old.job_id and
    gs.status = 'reserved';

  return old;
end;
$$;

-- Trigger-only. The trigger machinery does not consult EXECUTE, so no Data
-- API role needs a grant for the trigger to fire.
revoke
execute on function public.background_jobs__payloads__release_reserved_submissions ()
from
  public,
  anon,
  authenticated,
  service_role;

create trigger tr__background_jobs__payloads__release_reserved_submissions
after delete on public.background_jobs__payloads for each row
execute function public.background_jobs__payloads__release_reserved_submissions ();

/**
 * Derives the immutable text dictionary and current per-level eligibility from
 * a locked `geocode_dataset` payload and checkpoint state without trimming,
 * recasing, or normalizing any address text.
 *
 * Flattens `p_payload -> 'chains'` in `(chain_idx asc, level_pos asc)` order,
 * assigns each flattened entry a zero-based `flat_ordinal`, and assigns each
 * distinct exact text `text_ref = min(flat_ordinal)`. An entry on an uncovered
 * chain is eligible when `level_pos = 0` or every earlier entry of that chain
 * appears in an `accepted` submission for `p_job_id` with a non-matching
 * lookup result in `p_state -> 'resultsByText'`. A text is marked
 * `is_first = true` when any still-uncovered chain has that text at
 * `level_pos = 0`, even if another chain also uses it as a fallback.
 *
 * SECURITY DEFINER and owner-only: called exclusively by geocoding submission
 * service RPCs after the job and payload locks are held.
 *
 * @param p_job_id Locked background job id.
 * @param p_dataset_id Locked dataset id.
 * @param p_payload Locked canonical `geocode_dataset` payload.
 * @param p_state Locked `geocode_dataset` checkpoint state.
 */
create or replace function public.geocoding_submissions__payload_dictionary (
  p_job_id uuid,
  p_dataset_id uuid,
  p_payload jsonb,
  p_state jsonb
) returns table (
  text_ref integer,
  level smallint,
  has_eligible_uncovered boolean,
  is_first boolean
) language plpgsql security definer stable
set
  search_path = '' as $$
declare
  v_results_by_text jsonb;
begin
  if p_job_id is null or
    p_dataset_id is null or
    p_payload is null or
    jsonb_typeof(p_payload) <> 'object' or
    jsonb_typeof(p_payload -> 'chains') <> 'array' then
    return;
  end if;

  v_results_by_text := case
    when p_state is not null and
      jsonb_typeof(p_state) = 'object' and
      jsonb_typeof(p_state -> 'resultsByText') = 'object' then
      p_state -> 'resultsByText'
    else '{}'::jsonb
  end;

  return query
  with chains as (
    select
      (chain.ord - 1)::integer as chain_idx,
      chain.item -> 'levels' as levels,
      not exists (
        select 1
        from public.datasets__geocoded_addresses a
        where
          a.dataset_id = p_dataset_id and
          a.address_key = (chain.item ->> 'addressKey')
      ) as is_uncovered
    from jsonb_array_elements(p_payload -> 'chains') with ordinality as chain (item, ord)
  ),
  flattened as (
    select
      c.chain_idx,
      c.is_uncovered,
      (lvl.ord - 1)::integer as level_pos,
      (row_number() over (order by c.chain_idx, lvl.ord) - 1)::integer as flat_ordinal,
      case (lvl.item ->> 'level')
        when '0' then 0::smallint
        when '1' then 1::smallint
        when '2' then 2::smallint
        else null::smallint
      end as entry_level,
      lvl.item ->> 'text' as text_val
    from chains c
    cross join lateral jsonb_array_elements(c.levels) with ordinality as lvl (item, ord)
  ),
  dict as (
    select
      f.text_val,
      min(f.flat_ordinal)::integer as canonical_ref
    from flattened f
    group by f.text_val
  ),
  accepted_refs as (
    select distinct ref.text_ref
    from public.geocoding_submissions gs
    cross join lateral unnest(gs.text_refs) as ref (text_ref)
    where
      gs.job_id = p_job_id and
      gs.status = 'accepted'
  ),
  evaluated as (
    select
      f.chain_idx,
      f.is_uncovered,
      f.level_pos,
      f.entry_level,
      d.canonical_ref,
      (
        ar.text_ref is not null and
        case
          when jsonb_typeof(v_results_by_text -> f.text_val) <> 'object' then false
          when jsonb_typeof((v_results_by_text -> f.text_val) -> 'isFound') <> 'boolean' then false
          when ((v_results_by_text -> f.text_val) ->> 'isFound') = 'false' then true
          when f.entry_level = 0 and ((v_results_by_text -> f.text_val) ->> 'isFound') = 'true' then
            case
              when not ((v_results_by_text -> f.text_val) ? 'confidence') or
                jsonb_typeof((v_results_by_text -> f.text_val) -> 'confidence') = 'null' then true
              when jsonb_typeof((v_results_by_text -> f.text_val) -> 'confidence') = 'number' then
                (((v_results_by_text -> f.text_val) ->> 'confidence')::numeric < 0.4 or
                 ((v_results_by_text -> f.text_val) ->> 'confidence')::numeric > 1)
              else false
            end
          else false
        end
      ) as entry_failed
    from flattened f
    join dict d on d.text_val = f.text_val
    left join accepted_refs ar on ar.text_ref = d.canonical_ref
  ),
  eligible_rows as (
    select
      e.chain_idx,
      e.level_pos,
      e.entry_level,
      e.canonical_ref,
      (
        e.is_uncovered and
        (
          e.level_pos = 0 or
          coalesce(
            bool_and(e.entry_failed) over (
              partition by e.chain_idx
              order by e.level_pos
              rows between unbounded preceding and 1 preceding
            ),
            false
          )
        )
      ) as is_eligible
    from evaluated e
  ),
  first_refs as (
    select distinct e.canonical_ref
    from evaluated e
    where e.is_uncovered and e.level_pos = 0
  )
  select
    er.canonical_ref as text_ref,
    er.entry_level as level,
    bool_or(er.is_eligible) as has_eligible_uncovered,
    (fr.canonical_ref is not null) as is_first
  from eligible_rows er
  left join first_refs fr on fr.canonical_ref = er.canonical_ref
  where er.entry_level is not null
  group by er.canonical_ref, er.entry_level, fr.canonical_ref;
end;
$$;

-- Owner-only internal helper: no Data API role may invoke it directly.
revoke
execute on function public.geocoding_submissions__payload_dictionary (uuid, uuid, jsonb, jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Computes the remaining global UTC-day capacity and workspace UTC-month
 * allowance under the already-held subscription lock and global geocoding
 * accounting advisory lock (`pg_advisory_xact_lock(840, 5)`).
 *
 * Samples `clock_timestamp() AT TIME ZONE 'UTC'` after waiting, uses explicit
 * half-open UTC month bounds, counts accepted usage for vanished workspaces
 * once from `geocoding_submissions`, and carries all unresolved holds
 * (`reserved`, `dispatching`, `ambiguous`) regardless of creation date.
 * Pass `p_exclude_submission_id` during authorization to exclude a
 * reservation's own hold when revalidating its rooms.
 *
 * SECURITY DEFINER and owner-only: called exclusively by geocoding submission
 * service RPCs after the quota locks are held.
 *
 * @param p_workspace_id Workspace whose monthly room is computed.
 * @param p_daily_ceiling Configured global UTC-day lookup ceiling.
 * @param p_exclude_submission_id Optional submission hold to exclude.
 */
create or replace function public.geocoding_submissions__quota_room (
  p_workspace_id uuid,
  p_daily_ceiling integer,
  p_exclude_submission_id uuid
) returns table (
  daily_room integer,
  monthly_room integer,
  utc_today date
) language plpgsql security definer
set
  search_path = '' as $$
declare
  v_utc_now timestamp without time zone;
  v_today date;
  v_month_start date;
  v_next_month_start date;
  v_global_usage_today bigint;
  v_vanished_accepted_today bigint;
  v_global_held bigint;
  v_ws_accepted_month bigint;
  v_ws_held bigint;
  v_allowance integer;
begin
  v_utc_now := clock_timestamp() at time zone 'UTC';
  v_today := v_utc_now::date;
  v_month_start := date_trunc('month', v_utc_now)::date;
  v_next_month_start := (v_month_start + interval '1 month')::date;

  -- Read active workspace daily usage and vanished-workspace accepted
  -- submissions in one statement so both share a single MVCC snapshot if an
  -- unrelated workspace is deleted concurrently.
  select
    coalesce(
      (
        select sum(u.lookup_count)
        from public.workspaces__geocoding_usage u
        where u.usage_date = v_today
      ),
      0
    )::bigint,
    coalesce(
      (
        select sum(gs.lookup_count)
        from public.geocoding_submissions gs
        where
          gs.status = 'accepted' and
          gs.usage_date = v_today and
          not exists (
            select 1
            from public.workspaces w
            where w.id = gs.workspace_id
          )
      ),
      0
    )::bigint
  into v_global_usage_today, v_vanished_accepted_today;

  select coalesce(sum(gs.lookup_count), 0)::bigint
  into v_global_held
  from public.geocoding_submissions gs
  where
    gs.status in ('reserved', 'dispatching', 'ambiguous') and
    (
      p_exclude_submission_id is null or
      gs.submission_id <> p_exclude_submission_id
    );

  select coalesce(sum(u.lookup_count), 0)::bigint
  into v_ws_accepted_month
  from public.workspaces__geocoding_usage u
  where
    u.workspace_id = p_workspace_id and
    u.usage_date >= v_month_start and
    u.usage_date < v_next_month_start;

  -- All unresolved workspace holds (including fallback batches) reduce
  -- available monthly room for new first-lookup reservations.
  select coalesce(sum(gs.lookup_count), 0)::bigint
  into v_ws_held
  from public.geocoding_submissions gs
  where
    gs.workspace_id = p_workspace_id and
    gs.status in ('reserved', 'dispatching', 'ambiguous') and
    (
      p_exclude_submission_id is null or
      gs.submission_id <> p_exclude_submission_id
    );

  v_allowance := public.util__geocoding_monthly_allowance (p_workspace_id);

  daily_room := greatest(
    0::bigint,
    coalesce(p_daily_ceiling, 0)::bigint -
      (v_global_usage_today + v_vanished_accepted_today) -
      v_global_held
  )::integer;

  monthly_room := greatest(
    0::bigint,
    v_allowance::bigint - v_ws_accepted_month - v_ws_held
  )::integer;

  utc_today := v_today;
  return next;
end;
$$;

-- Owner-only internal helper: no Data API role may invoke it directly.
revoke
execute on function public.geocoding_submissions__quota_room (uuid, integer, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

/**
 * Shared owner-only settlement transition used by both live
 * `geocoding_submissions__settle` and independent
 * `geocoding_submissions__reconcile` after the workspace, subscription, and
 * global geocoding accounting locks are already held.
 *
 * Enforces idempotent acceptance with exactly-once usage billing (skipping
 * `workspaces__geocoding_usage` without failing when the workspace has since
 * been deleted), immutable `deadline_at` and `usage_date` buckets, zero-charge
 * authoritative refusal, and fail-closed `geocoding_reconciliation_required`
 * on missing rows, job mismatch, invalid or conflicting provider batch IDs,
 * undispatched states, or unknown verdicts.
 *
 * @param p_submission_id Submission ledger identifier to settle.
 * @param p_expected_job_id Required job id for live settle, or null for
 *   independent reconciliation.
 * @param p_verdict `'accepted'`, `'refused'`, or `'ambiguous'`.
 * @param p_batch_id Opaque provider batch identifier for `'accepted'`, or null.
 * @returns Settlement outcome JSON object.
 */
create or replace function public.geocoding_submissions__settle_locked (
  p_submission_id uuid,
  p_expected_job_id uuid,
  p_verdict text,
  p_batch_id text
) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
declare
  v_sub public.geocoding_submissions;
  v_batch_id_valid boolean;
  v_now timestamptz;
  v_usage_date date;
  v_job_lookup_count integer;
begin
  if p_submission_id is null then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  select *
  into v_sub
  from public.geocoding_submissions gs
  where gs.submission_id = p_submission_id
  for update;

  if not found then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  if p_expected_job_id is not null and v_sub.job_id <> p_expected_job_id then
    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  v_batch_id_valid := (
    p_batch_id is not null and
    length(p_batch_id) >= 1 and
    length(p_batch_id) <= 256 and
    p_batch_id ~ '^[\x21-\x7e]+$' and
    p_batch_id !~ '[/?#\\]' and
    p_batch_id !~ '^[A-Za-z][A-Za-z0-9+.-]*:' and
    position('://' in p_batch_id) = 0
  );

  if p_verdict = 'accepted' then
    if not v_batch_id_valid then
      return jsonb_build_object('kind', 'geocoding_reconciliation_required');
    end if;

    if v_sub.status in ('dispatching', 'ambiguous') then
      -- Never let a duplicate provider batch ID from another submission raise
      -- a raw unique constraint error or double-charge.
      if exists (
        select 1
        from public.geocoding_submissions other
        where
          other.provider_batch_id = p_batch_id and
          other.submission_id <> v_sub.submission_id
      ) then
        return jsonb_build_object('kind', 'geocoding_reconciliation_required');
      end if;

      v_now := clock_timestamp();
      v_usage_date := (v_now at time zone 'UTC')::date;

      update public.geocoding_submissions gs
      set
        status = 'accepted',
        accepted_at = v_now,
        usage_date = v_usage_date,
        provider_batch_id = p_batch_id
      where gs.submission_id = v_sub.submission_id
      returning * into strict v_sub;

      if exists (
        select 1
        from public.workspaces w
        where w.id = v_sub.workspace_id
      ) then
        insert into public.workspaces__geocoding_usage (
          workspace_id,
          usage_date,
          lookup_count
        )
        values (
          v_sub.workspace_id,
          v_usage_date,
          v_sub.lookup_count
        )
        on conflict (workspace_id, usage_date) do update
        set lookup_count = public.workspaces__geocoding_usage.lookup_count + excluded.lookup_count;
      end if;

      select coalesce(sum(gs.lookup_count), 0)::integer
      into v_job_lookup_count
      from public.geocoding_submissions gs
      where
        gs.job_id = v_sub.job_id and
        gs.status = 'accepted';

      return jsonb_build_object(
        'kind', 'accepted',
        'batchId', v_sub.provider_batch_id,
        'deadlineAt', to_char(v_sub.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lookupCount', v_job_lookup_count
      );
    end if;

    if v_sub.status = 'accepted' and v_sub.provider_batch_id = p_batch_id then
      select coalesce(sum(gs.lookup_count), 0)::integer
      into v_job_lookup_count
      from public.geocoding_submissions gs
      where
        gs.job_id = v_sub.job_id and
        gs.status = 'accepted';

      return jsonb_build_object(
        'kind', 'accepted',
        'batchId', v_sub.provider_batch_id,
        'deadlineAt', to_char(v_sub.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lookupCount', v_job_lookup_count
      );
    end if;

    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  if p_verdict = 'refused' then
    if p_batch_id is not null then
      return jsonb_build_object('kind', 'geocoding_reconciliation_required');
    end if;

    if v_sub.status in ('dispatching', 'ambiguous') then
      update public.geocoding_submissions gs
      set status = 'refused'
      where gs.submission_id = v_sub.submission_id;

      return jsonb_build_object('kind', 'refused');
    end if;

    if v_sub.status = 'refused' then
      return jsonb_build_object('kind', 'refused');
    end if;

    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  if p_verdict = 'ambiguous' then
    if v_sub.status in ('dispatching', 'ambiguous') then
      if v_sub.status = 'dispatching' then
        update public.geocoding_submissions gs
        set status = 'ambiguous'
        where gs.submission_id = v_sub.submission_id;
      end if;

      return jsonb_build_object('kind', 'geocoding_reconciliation_required');
    end if;

    if v_sub.status = 'accepted' then
      if p_batch_id is not null and p_batch_id <> v_sub.provider_batch_id then
        return jsonb_build_object('kind', 'geocoding_reconciliation_required');
      end if;

      select coalesce(sum(gs.lookup_count), 0)::integer
      into v_job_lookup_count
      from public.geocoding_submissions gs
      where
        gs.job_id = v_sub.job_id and
        gs.status = 'accepted';

      return jsonb_build_object(
        'kind', 'accepted',
        'batchId', v_sub.provider_batch_id,
        'deadlineAt', to_char(v_sub.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lookupCount', v_job_lookup_count
      );
    end if;

    return jsonb_build_object('kind', 'geocoding_reconciliation_required');
  end if;

  return jsonb_build_object('kind', 'geocoding_reconciliation_required');
end;
$$;

-- Owner-only internal helper: no Data API role may invoke it directly.
revoke
execute on function public.geocoding_submissions__settle_locked (uuid, uuid, text, text)
from
  public,
  anon,
  authenticated,
  service_role;
