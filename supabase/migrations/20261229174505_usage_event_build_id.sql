alter table "public"."usage_analytics_events" add column "build_id" text;

alter table "public"."usage_analytics_events" add constraint "usage_analytics_events__build_id_valid" CHECK (((build_id IS NULL) OR (build_id = 'local-unknown'::text) OR (build_id ~ '^[0-9a-f]{40}(-dirty)?$'::text))) not valid;

alter table "public"."usage_analytics_events" validate constraint "usage_analytics_events__build_id_valid";


-- Privileges that `supabase db diff` cannot see: default, schema, column,
-- and view grants. Appended by `pnpm db:new-migration` from what
-- `supabase/schemas/` declares. Do not hand-edit; re-run the command.
revoke all privileges (build_id) on table public.usage_analytics_events from public, anon, authenticated, service_role;
grant INSERT (build_id) on table public.usage_analytics_events to "authenticated";
