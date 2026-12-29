/**
 * One distinct address of a dataset and where it is. `address_key` is the
 * normalized text of the row's address columns, built by
 * `buildAddressKeySql` in the browser query engine, and is never recomputed
 * here. Readers of the dataset select these rows. The server writes lookup
 * results with the service role and never overwrites a `manual` row.
 * Editors place and clear `manual` rows through
 * `rpc_datasets__set_manual_location` and
 * `rpc_datasets__clear_manual_location`.
 */
create table public.datasets__geocoded_addresses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  dataset_id uuid not null,
  address_key text not null,
  address_text text not null,
  status public.datasets__geocoded_addresses__status not null,
  latitude double precision,
  longitude double precision,
  precision public.datasets__geocoded_addresses__precision,
  matched_level smallint,
  matched_label text,
  confidence double precision,
  source public.datasets__geocoded_addresses__source not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (dataset_id, workspace_id) references public.datasets (id, workspace_id) on update cascade on delete cascade,
  constraint datasets__geocoded_addresses__dataset_id_address_key_key unique (dataset_id, address_key),
  constraint datasets__geocoded_addresses__address_key_not_blank check (address_key ~ '[^[:space:]]'),
  -- Mirrors MAX_ADDRESS_KEY_BYTES in
  -- shared/utils/geocoding/geocoding.constants.ts.
  constraint datasets__geocoded_addresses__address_key_max_bytes check (octet_length(address_key) <= 2000),
  constraint datasets__geocoded_addresses__address_text_not_blank check (address_text ~ '[^[:space:]]'),
  constraint datasets__geocoded_addresses__found_has_coordinates check (
    status <> 'found' or
    (
      latitude is not null and
      longitude is not null and
      latitude between -90 and 90  and
      longitude between -180 and 180
    )
  ),
  constraint datasets__geocoded_addresses__not_found_is_empty check (
    status <> 'not_found' or
    (
      latitude is null and
      longitude is null and
      precision is null and
      matched_level is null and
      confidence is null
    )
  ),
  constraint datasets__geocoded_addresses__manual_is_found check (
    source <> 'manual' or
    (
      status = 'found' and
      precision is null and
      matched_level is null and
      confidence is null
    )
  ),
  constraint datasets__geocoded_addresses__matched_level_range check (
    matched_level is null or
    matched_level between 0 and 2
  ),
  constraint datasets__geocoded_addresses__confidence_range check (
    confidence is null or
    confidence between 0 and 1
  )
);

-- Dataset-scoped readers seek by ID without scanning other datasets.
create index datasets__geocoded_addresses__dataset_id_id_idx on public.datasets__geocoded_addresses (dataset_id, id);

alter table public.datasets__geocoded_addresses enable row level security;

-- Signed-in users read only. Writes go through the RPCs and the server.
grant
select
  on table public.datasets__geocoded_addresses to authenticated;

grant
select
,
  insert,
update,
delete on table public.datasets__geocoded_addresses to service_role;

-- Found locations follow their dataset: a reader who cannot see a dataset
-- never sees where its addresses are.
create policy "Dataset viewers can select their found locations" on public.datasets__geocoded_addresses for
select
  to authenticated using (
    public.util__auth_user_may_select_dataset (
      public.datasets__geocoded_addresses.dataset_id
    )
  );

create trigger tr__datasets__geocoded_addresses__set_updated_at before
update on public.datasets__geocoded_addresses for each row
execute function public.util__set_updated_at ();
