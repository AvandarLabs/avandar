/**
 * What the author chose to publish from each dataset on a page: which columns
 * and which rows. One row per page. No row means nothing was chosen, which
 * publishes the columns the page's charts read.
 *
 * It is a table of its own because everyone who can open a published page can
 * read the page's row in `dashboards`, while only people who can open and edit
 * the page may read or change these choices. The policies ask for both, because
 * an editor role in the workspace is edit rights on a page, but not the right
 * to open one that nobody shared.
 *
 * `settings` is stored exactly as the app writes it. Its shape is
 * `PublishSettings.T` in `shared/models/DataPage/publishing/PublishSettings`.
 */
create table public.data_pages__publish_settings (
  -- The page these settings belong to
  data_page_id uuid primary key references public.dashboards (id) on update cascade on delete cascade,
  -- The settings, with the version of their shape
  settings jsonb not null,
  -- Timestamp of when settings were first saved for the page
  created_at timestamptz not null default now(),
  -- Timestamp of the last change. A save names the value it started from
  updated_at timestamptz not null default now(),
  constraint data_pages__publish_settings__has_version check (
    jsonb_typeof(settings) = 'object' and
    settings ? 'version' and
    jsonb_typeof(settings -> 'version') = 'number' and
    settings ? 'slices' and
    jsonb_typeof(settings -> 'slices') = 'object'
  )
);

alter table public.data_pages__publish_settings enable row level security;

-- Data API privileges. Only `settings` can be updated, so a row can never be
-- moved to another page. Rows go away with their page, so nobody deletes them.
grant
select
,
  insert,
update (settings) on table public.data_pages__publish_settings to authenticated;

grant
select
,
  insert,
update,
delete on table public.data_pages__publish_settings to service_role;

create policy "Page editors can read publish settings" on public.data_pages__publish_settings for
select
  to authenticated using (
    public.util__auth_user_may_select_dashboard (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'dashboard'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  );

create policy "Page editors can add publish settings" on public.data_pages__publish_settings for insert to authenticated
with
  check (
    public.util__auth_user_may_select_dashboard (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'dashboard'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  );

create policy "Page editors can change publish settings" on public.data_pages__publish_settings
for update
  to authenticated using (
    public.util__auth_user_may_select_dashboard (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'dashboard'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  )
with
  check (
    public.util__auth_user_may_select_dashboard (
      public.data_pages__publish_settings.data_page_id
    ) and
    public.util__auth_user_can_update_resource (
      'dashboard'::public.resource_type,
      public.data_pages__publish_settings.data_page_id
    )
  );

create trigger tr__data_pages__publish_settings__set_updated_at before
update on public.data_pages__publish_settings for each row
execute function public.util__set_updated_at ();
