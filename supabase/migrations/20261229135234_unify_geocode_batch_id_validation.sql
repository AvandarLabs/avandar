alter table "public"."geocoding_submissions" drop constraint "geocoding_submissions__provider_batch_id_valid";

alter table "public"."geocoding_submissions" add constraint "geocoding_submissions__provider_batch_id_valid" CHECK (((provider_batch_id IS NULL) OR ((length(provider_batch_id) >= 1) AND (length(provider_batch_id) <= 256) AND (provider_batch_id ~ '^[\x21-\x7e]+$'::text) AND (provider_batch_id !~ '[/?#\\]'::text) AND (provider_batch_id !~ '^[A-Za-z][A-Za-z0-9+.-]*:'::text) AND (POSITION(('://'::text) IN (provider_batch_id)) = 0)))) not valid;

alter table "public"."geocoding_submissions" validate constraint "geocoding_submissions__provider_batch_id_valid";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.geocoding_submissions__settle_locked(p_submission_id uuid, p_expected_job_id uuid, p_verdict text, p_batch_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;


