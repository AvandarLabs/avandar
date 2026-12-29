/**
 * Inspects a live claim-fenced `geocode_dataset` job, returning covered chain
 * indexes, ordered submission ledger metadata for this job only, and the job's
 * accepted lookup total.
 *
 * Returns `{"kind": "lost"}` with zero count fields if ownership was lost.
 * When ownership is live and location settings changed, returns
 * `{"kind": "stale", "foundCount": ..., "notFoundCount": ..., "lookupCount": ...}`
 * computed from retained rows and accepted submissions for this job only, with
 * zero mutations and without exposing address text, keys, coordinates, or
 * submissions.
 *
 * SECURITY DEFINER: only `service_role` may invoke this function.
 *
 * @param p_job_id Running `geocode_dataset` job id.
 * @param p_claim_id Active fencing claim token.
 * @returns Inspection JSON object.
 */
create or replace function public.geocoding_submissions__inspect (p_job_id uuid, p_claim_id uuid) returns jsonb language plpgsql security definer
set
  search_path = '' as $$
declare
  v_lock_status text;
  v_dataset_id uuid;
  v_payload jsonb;
  v_found_count integer;
  v_not_found_count integer;
  v_covered jsonb;
  v_submissions jsonb;
  v_lookup_count integer;
begin
  v_lock_status := public.background_jobs__lock_geocode_run (p_job_id, p_claim_id);

  if v_lock_status = 'lost' then
    return jsonb_build_object('kind', 'lost');
  end if;

  select j.dataset_id, p.payload
  into strict v_dataset_id, v_payload
  from public.background_jobs j
  join public.background_jobs__payloads p on p.job_id = j.id
  where j.id = p_job_id;

  if v_lock_status = 'stale' then
    if jsonb_typeof(v_payload) = 'object' and
      jsonb_typeof(v_payload -> 'chains') = 'array' and
      v_dataset_id is not null then
      select
        coalesce(count(*) filter (where a.status::text = 'found'), 0)::integer,
        coalesce(count(*) filter (where a.status::text = 'not_found'), 0)::integer
      into v_found_count, v_not_found_count
      from jsonb_array_elements(v_payload -> 'chains') as chain (item)
      join public.datasets__geocoded_addresses a
        on a.dataset_id = v_dataset_id
       and a.address_key = (chain.item ->> 'addressKey');
    else
      v_found_count := 0;
      v_not_found_count := 0;
    end if;

    select coalesce(sum(gs.lookup_count) filter (where gs.status = 'accepted'), 0)::integer
    into v_lookup_count
    from public.geocoding_submissions gs
    where gs.job_id = p_job_id;

    return jsonb_build_object(
      'kind', 'stale',
      'foundCount', v_found_count,
      'notFoundCount', v_not_found_count,
      'lookupCount', v_lookup_count
    );
  end if;

  if v_lock_status <> 'ok' then
    return jsonb_build_object('kind', 'lost');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'chainIndex', (chain.ord - 1)::integer,
        'status', a.status::text,
        'source', a.source::text
      )
      order by chain.ord
    ),
    '[]'::jsonb
  )
  into v_covered
  from jsonb_array_elements(v_payload -> 'chains') with ordinality as chain (item, ord)
  join public.datasets__geocoded_addresses a
    on a.dataset_id = v_dataset_id
   and a.address_key = (chain.item ->> 'addressKey');

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'submissionId', gs.submission_id,
          'sequenceNo', gs.sequence_no,
          'level', gs.level,
          'textRefs', to_jsonb(gs.text_refs),
          'lookupCount', gs.lookup_count,
          'firstCount', gs.first_count,
          'status', gs.status,
          'providerBatchId', gs.provider_batch_id,
          'deadlineAt', case
            when gs.deadline_at is null then null
            else to_char(gs.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
          end,
          'retryUsed', gs.retry_used
        )
        order by gs.sequence_no
      ),
      '[]'::jsonb
    ),
    coalesce(sum(gs.lookup_count) filter (where gs.status = 'accepted'), 0)::integer
  into v_submissions, v_lookup_count
  from public.geocoding_submissions gs
  where gs.job_id = p_job_id;

  return jsonb_build_object(
    'kind', 'ok',
    'covered', v_covered,
    'submissions', v_submissions,
    'lookupCount', v_lookup_count
  );
end;
$$;

-- Service role only: called by the job server for claim-scoped runs.
revoke
execute on function public.geocoding_submissions__inspect (uuid, uuid)
from
  public,
  anon,
  authenticated,
  service_role;

grant
execute on function public.geocoding_submissions__inspect (uuid, uuid) to service_role;
