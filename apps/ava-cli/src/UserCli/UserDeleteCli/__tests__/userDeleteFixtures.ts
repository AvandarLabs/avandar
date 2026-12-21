import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { SubscriptionModule } from "$/models/Subscription/SubscriptionModule/SubscriptionModule";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Database } from "$/types/database.types";

/** A user a test created and signed in, so its writes carry its own id. */
export type FixtureUser = Readonly<{
  id: string;
  email: string;
  client: AvaSupabaseDBClient;
}>;

/**
 * Every column holding a user id through a foreign key to `auth.users`. The
 * suite's first test fails when a new foreign key is missing here, which is
 * the signal to teach `ava user delete` about it.
 */
export const USER_ID_COLUMNS: ReadonlyArray<
  readonly [table: string, column: string]
> = [
  ["public.activity_events", "actor_user_id"],
  ["public.comment_mentions", "mentioned_user_id"],
  ["public.comment_reactions", "user_id"],
  ["public.comment_revisions", "revised_by_user_id"],
  ["public.comments", "author_user_id"],
  ["public.concepts", "owner_id"],
  ["public.connections", "created_by"],
  ["public.crosswalks", "owner_id"],
  ["public.dashboards", "owner_id"],
  ["public.data_dictionaries", "owner_id"],
  ["public.datasets", "owner_id"],
  ["public.dexie_dbs", "user_id"],
  ["public.individuals", "assigned_to"],
  ["public.maps", "owner_id"],
  ["public.plugin_content_imports", "imported_by"],
  ["public.plugin_data_slot_bindings", "bound_by"],
  ["public.plugin_installations", "installed_by"],
  ["public.subscriptions", "subscription_owner_id"],
  ["public.tokens__google", "user_id"],
  ["public.usage_analytics_events", "user_id"],
  ["public.user_group_memberships", "user_id"],
  ["public.user_nux_progress", "user_id"],
  ["public.user_profiles", "user_id"],
  ["public.workspace_invites", "invited_by"],
  ["public.workspace_invites", "user_id"],
  ["public.workspace_memberships", "user_id"],
  ["public.workspaces", "owner_id"],
];

/** A past day no real event shares, for the analytics view check. */
export const FIXTURE_EVENT_DATE = "2002-02-02";

function _requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is not set in .env.development.`);
  }
  return value;
}

function _createLocalClient(key: string): AvaSupabaseDBClient {
  return createClient<Database>(_requireEnv("SUPABASE_URL"), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The local stack's service-role client. */
export function createLocalAdminClient(): AvaSupabaseDBClient {
  return _createLocalClient(_requireEnv("SUPABASE_SERVICE_ROLE_KEY"));
}

/** A direct Postgres connection to the local stack, for assertions. */
export async function connectLocalDatabase(): Promise<Client> {
  const db = new Client({
    connectionString: _requireEnv("SUPABASE_POSTGRES_URL"),
  });
  await db.connect();
  return db;
}

/** Creates a confirmed user and signs it in with its own session. */
export async function createFixtureUser(
  options: Readonly<{ admin: AvaSupabaseDBClient; label: string }>,
): Promise<FixtureUser> {
  const email = `user-delete-${options.label}-${randomUUID()}@example.com`;
  const password = `Fixture-${randomUUID()}`;
  const { data, error } = await options.admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) {
    throw new Error(`Creating ${email} failed: ${error.message}`);
  }
  const client = _createLocalClient(_requireEnv("VITE_SUPABASE_ANON_KEY"));
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    throw new Error(`Signing in ${email} failed: ${signInError.message}`);
  }
  return { id: data.user.id, email, client };
}

/** Creates a workspace the user owns, through the product's own RPC. */
export async function createOwnedWorkspace(user: FixtureUser): Promise<string> {
  const { data: workspace } = await user.client
    .rpc("rpc_workspaces__create_with_owner", {
      p_workspace_name: "User delete fixture",
      p_workspace_slug: `user-delete-${randomUUID()}`,
      p_full_name: "Fixture User",
      p_display_name: "Fixture",
    })
    .throwOnError();
  return workspace.id;
}

/** The user's profile id in a workspace. */
export async function getProfileId(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    userId: string;
  }>,
): Promise<string> {
  const { data: profile } = await options.admin
    .from("user_profiles")
    .select("id")
    .eq("workspace_id", options.workspaceId)
    .eq("user_id", options.userId)
    .single()
    .throwOnError();
  return profile.id;
}

/** Makes the user a member of the workspace and returns their profile id. */
export async function addMember(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    user: FixtureUser;
  }>,
): Promise<string> {
  const { admin, workspaceId, user } = options;
  const { data: roleGroup } = await admin
    .from("role_groups")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("name", "Global Admin")
    .single()
    .throwOnError();
  const { data: membership } = await admin
    .from("workspace_memberships")
    .insert({
      user_id: user.id,
      workspace_id: workspaceId,
      role_group_id: roleGroup.id,
    })
    .select("id")
    .single()
    .throwOnError();
  const { data: profile } = await admin
    .from("user_profiles")
    .insert({
      user_id: user.id,
      workspace_id: workspaceId,
      membership_id: membership.id,
      full_name: "Fixture Member",
      display_name: "Member",
    })
    .select("id")
    .single()
    .throwOnError();
  return profile.id;
}

/** Puts the user in a new user group of the workspace. */
export async function addUserGroupMembership(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    userId: string;
  }>,
): Promise<void> {
  const { admin } = options;
  const { data: userGroup } = await admin
    .from("user_groups")
    .insert({
      workspace_id: options.workspaceId,
      name: "Fixture group",
      color: "blue",
    })
    .select("id")
    .single()
    .throwOnError();
  await admin
    .from("user_group_memberships")
    .insert({ user_group_id: userGroup.id, user_id: options.userId })
    .throwOnError();
}

/** Adds a pending invite to the workspace that the user sent. */
export async function addSentInvite(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    invitedBy: string;
  }>,
): Promise<void> {
  await options.admin
    .from("workspace_invites")
    .insert({
      workspace_id: options.workspaceId,
      invited_by: options.invitedBy,
      email: `user-delete-invitee-${randomUUID()}@example.com`,
      role: "member",
      invite_status: "pending",
    })
    .throwOnError();
}

/** Gives the workspace a free subscription, optionally billed through Polar. */
export async function addSubscription(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    ownerId: string;
    polarSubscriptionId: string | null;
  }>,
): Promise<void> {
  await options.admin
    .from("subscriptions")
    .insert({
      ...SubscriptionModule.buildNativeFreeFieldsForDB({
        workspaceId: options.workspaceId as Workspace.Id,
        subscriptionOwnerId: options.ownerId as User.Id,
      }),
      polar_subscription_id: options.polarSubscriptionId,
    })
    .throwOnError();
}

/**
 * Adds a dataset through the product's RPC and uploads its file with the
 * user's own session, so Storage records the user as the file's owner.
 */
export async function addDatasetWithUploadedFile(
  options: Readonly<{ user: FixtureUser; workspaceId: string }>,
): Promise<void> {
  const { user, workspaceId } = options;
  const datasetId = randomUUID();
  await user.client
    .rpc("rpc_datasets__add_dataset", {
      p_dataset_id: datasetId,
      p_workspace_id: workspaceId,
      p_dataset_name: "Fixture dataset",
      p_dataset_description: "",
      p_dataset_source_type: "csv_file",
      p_columns: [],
    })
    .throwOnError();
  const { error } = await user.client.storage
    .from("workspaces")
    .upload(
      `${workspaceId}/datasets/${datasetId}.original.csv`,
      new Blob(["a,b\n1,2\n"], { type: "text/csv" }),
    );
  if (error) {
    throw new Error(`Uploading the fixture file failed: ${error.message}`);
  }
}

/** Adds a dashboard with a published snapshot and returns its id. */
export async function addDashboardWithSnapshot(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    ownerId: string;
    ownerProfileId: string;
  }>,
): Promise<string> {
  const { admin } = options;
  const { data: dashboard } = await admin
    .from("dashboards")
    .insert({
      workspace_id: options.workspaceId,
      owner_id: options.ownerId,
      owner_profile_id: options.ownerProfileId,
      name: "Fixture dashboard",
      config: {},
    })
    .select("id")
    .single()
    .throwOnError();
  const { error } = await admin.storage
    .from("published")
    .upload(
      `dashboards/${dashboard.id}/snapshot.json`,
      new Blob(["{}"], { type: "application/json" }),
    );
  if (error) {
    throw new Error(`Uploading the fixture snapshot failed: ${error.message}`);
  }
  return dashboard.id;
}

/**
 * Records an account-level sign-in on the fixture date. The category is set
 * explicitly, as the product's emitters do: the column defaults to `other`,
 * which no active-user view counts.
 */
export async function addAccountLevelSignIn(
  options: Readonly<{ db: Client; userId: string }>,
): Promise<void> {
  await options.db.query(
    "insert into public.usage_analytics_events " +
      "(user_id, event_name, event_category, client, created_at) " +
      "values ($1, 'user.signed_in', " +
      "public.util__analytics_event_category('user.signed_in'), 'desktop', $2)",
    [options.userId, `${FIXTURE_EVENT_DATE}T12:00:00Z`],
  );
}

/** Desktop daily active users on the fixture date, per the analytics view. */
export async function countDailyActiveUsersOnFixtureDate(
  db: Client,
): Promise<number> {
  const { rows } = await db.query<{ daily_active_users: string }>(
    "select daily_active_users::text from analytics.active_users " +
      "where activity_date = $1 and client = 'desktop'",
    [FIXTURE_EVENT_DATE],
  );
  return Number(rows[0]?.daily_active_users ?? 0);
}

/** Removes everything the tests created, whatever state a test left. */
export async function cleanupFixtureUsers(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    users: readonly FixtureUser[];
  }>,
): Promise<void> {
  const { admin, users } = options;
  // Sequential and workspaces first, so no auth delete below is blocked.
  for (const user of users) {
    const { data: workspaces } = await admin
      .from("workspaces")
      .select("id")
      .eq("owner_id", user.id)
      .throwOnError();
    for (const workspace of workspaces ?? []) {
      await WorkspaceDeletion.deleteWorkspace({
        supabaseAdminClient: admin,
        workspaceId: workspace.id,
        revokePolarSubscription: () => {
          return Promise.resolve();
        },
      });
    }
  }
  for (const user of users) {
    await admin
      .from("usage_analytics_events")
      .delete()
      .eq("user_id", user.id)
      .throwOnError();
    // Already gone when the test deleted it, which is fine here.
    await admin.auth.admin.deleteUser(user.id);
  }
}
