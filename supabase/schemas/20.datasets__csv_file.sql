create table public.datasets__csv_file (
  -- Primary key
  id uuid primary key default gen_random_uuid(),
  -- Dataset this metadata belongs to
  dataset_id uuid not null unique references public.datasets (id) on update cascade on delete cascade,
  -- Workspace this dataset belongs to
  workspace_id uuid not null references public.workspaces (id) on update cascade on delete cascade,
  -- Timestamp of when the dataset was created.
  created_at timestamptz not null default now(),
  -- Timestamp of when this row was last updated.
  updated_at timestamptz not null default now(),
  -- Whether the dataset is available in cloud storage.
  -- When a dataset is uploaded to the Supabase storage, we set this to true.
  -- When a dataset is deleted from the Supabase storage (or has not yet
  -- finished uploading), we set this to false.
  is_in_cloud_storage boolean not null default false,
  -- Size of the CSV in bytes (we use bigint because files can exceed 2 GiB)
  size_in_bytes bigint not null,
  -- Number of rows to skip at the start of the file
  rows_to_skip integer not null default 0,
  -- Quote character used in the CSV file
  quote_char text,
  -- Escape character used in the CSV file
  escape_char text,
  -- Delimiter used in the CSV file
  delimiter text not null,
  -- Newline delimiter used in the CSV file
  newline_delimiter text not null default E'\n',
  -- Comment character used in the CSV file. Nullable.
  comment_char text,
  -- Whether the CSV has a header
  has_header boolean not null default true,
  -- Date format of the CSV file. Nullable.
  date_format text,
  -- Timestamp format of the CSV file. Nullable.
  timestamp_format text
);

-- Enable row level security
alter table public.datasets__csv_file enable row level security;

-- Data API privileges.
grant
select
,
  insert,
update,
delete on table public.datasets__csv_file to authenticated,
service_role;

-- Policies
create policy "User can select datasets__csv_file in their workspace" on public.datasets__csv_file for
select
  to authenticated using (
    case
      when (
        select
          current_setting('sync.reads_in_bulk', true) = 'on'
      ) then public.datasets__csv_file.dataset_id in (
        select
          private.datasets__auth_user_viewable_ids ()
      )
      else public.util__auth_user_can_access_resource (
        'dataset',
        public.datasets__csv_file.dataset_id,
        'viewer'
      )
    end
  );

create policy "User can insert datasets__csv_file in their workspace" on public.datasets__csv_file for insert to authenticated
with
  check (
    public.util__auth_user_can_access_resource (
      'dataset',
      public.datasets__csv_file.dataset_id,
      'editor'
    )
  );

create policy "User can update datasets__csv_file in their workspace" on public.datasets__csv_file
for update
  to authenticated using (
    public.util__auth_user_can_access_resource (
      'dataset',
      public.datasets__csv_file.dataset_id,
      'editor'
    )
  )
with
  check (
    public.util__auth_user_can_access_resource (
      'dataset',
      public.datasets__csv_file.dataset_id,
      'editor'
    )
  );

create policy "User can delete datasets__csv_file in their workspace" on public.datasets__csv_file for delete to authenticated using (
  public.util__auth_user_can_access_resource (
    'dataset',
    public.datasets__csv_file.dataset_id,
    'admin'
  )
);

create trigger tr_datasets__csv_file__set_updated_at before
update on public.datasets__csv_file for each row
execute function public.util__set_updated_at ();
