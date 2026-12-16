import { createServiceClient, withSupabaseClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { camelCaseKeysShallow, makeObject, omit } from "@avandar/utils";
import { z } from "zod";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { createServerApiClient } from "$/ServerApiClient";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import type {
  RoleLevel,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions.types";
import type { UserId } from "$/models/User/User.types";
import type { UserProfile } from "$/models/User/UserProfile";
import type {
  MembershipId,
  UserProfileId,
} from "$/models/User/UserProfile.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";
import type { ServerApiClient } from "$/ServerApiClient";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Database, Tables } from "$/types/database.types";
import type { ServiceClient, WithSupabaseClient } from "@avandar/clients";
import type { ILogger, WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";

/** Public type for resource type. */
export type ResourceType = Database["public"]["Enums"]["resource_type"];

type TUserClient = WithSupabaseClient<
  WithLogger<
    WithQueryHooks<
      ServiceClient<"UserClient"> & {
        getProfile: ({
          workspaceId,
        }: {
          workspaceId: WorkspaceId;
        }) => Promise<UserProfile.T>;
        getUserAppRoles: (params: {
          workspaceId: WorkspaceId;
          userId: UserId | undefined;
        }) => Promise<UserAppRolesMatrix>;
        canAccessResource: (params: {
          resourceType: ResourceType;
          resourceId: string;
          minRole: RoleLevel;
        }) => Promise<boolean>;
        updateProfile: (params: {
          profileId: UserProfileId;
          data: { displayName?: string; fullName?: string };
        }) => Promise<UserProfile.T>;
      },
      "getProfile" | "getUserAppRoles" | "canAccessResource",
      "updateProfile"
    >
  >
>;

/** User profile db read to model read schema available to clients callers. */
export const UserProfileDBReadToModelReadSchema: z.ZodType<
  UserProfile.T,
  Tables<"user_profiles">
> = z
  .object({
    id: z.uuid(),
    membership_id: z.uuid(),
    user_id: z.uuid(),
    workspace_id: z.uuid(),
    email: z.string(),
    full_name: z.string(),
    display_name: z.string(),
    created_at: z.iso.datetime({ offset: true }),
    updated_at: z.iso.datetime({ offset: true }),
    polar_product_id: z.uuid().nullable(),
    subscription_id: z.uuid().nullable(),
  })
  .transform((obj): UserProfile.T => {
    const model = omit(camelCaseKeysShallow(obj), ["id"]);
    return {
      ...model,
      profileId: obj.id as UserProfileId,
      membershipId: model.membershipId as MembershipId,
      userId: model.userId as UserId,
      workspaceId: model.workspaceId as WorkspaceId,
      createdAt: new Date(model.createdAt),
      updatedAt: new Date(model.updatedAt),
    };
  });

type UserClientDeps = {
  baseLogger: ILogger;
  dbClient: AvaSupabaseDBClient;
  getServerApi: () => ServerApiClient;
};

async function _getUserProfile({
  deps,
  workspaceId,
}: {
  deps: UserClientDeps;
  workspaceId: WorkspaceId;
}): Promise<UserProfile.T> {
  const logger = deps.baseLogger.appendName("getProfile");
  logger.log("Calling `getProfile` with params", { workspaceId });

  const session = await AuthClient.getCurrentSession();
  if (!session?.user) {
    throw new Error("User not found.");
  }

  const { data } = await deps.dbClient
    .from("user_profiles")
    .select("*")
    .eq("user_id", session.user.id)
    .eq("workspace_id", workspaceId)
    .single()
    .throwOnError();

  const userProfile = UserProfileDBReadToModelReadSchema.parse({
    ...data,
    // user email has to come from the auth session
    email: session.user.email,
  });

  logger.log("User profile retrieved", { userProfile });
  return userProfile;
}

async function _getUserAppRoles({
  deps,
  workspaceId,
  userId,
}: {
  deps: UserClientDeps;
  workspaceId: WorkspaceId;
  userId: UserId | undefined;
}): Promise<UserAppRolesMatrix> {
  const logger = deps.baseLogger.appendName("getUserAppRoles");
  logger.log("Calling `getUserAppRoles`", { workspaceId, userId });
  if (userId === undefined) {
    throw new Error("getUserAppRoles requires a user id.");
  }

  const { data: membership } = await deps.dbClient
    .from("workspace_memberships")
    .select(
      `
      role_group_id,
      role_groups (
        role_group_app_roles (
          app,
          role
        )
      )
    `,
    )
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle()
    .throwOnError();

  if (!membership) {
    throw new Error("Workspace membership not found.");
  }

  const appRolesList = membership?.role_groups?.role_group_app_roles ?? [];
  const appRoles = makeObject(appRolesList, { key: "app", valueKey: "role" });

  logger.log("User app roles retrieved", { appRoles });
  return appRoles;
}

async function _canAccessResource({
  deps,
  resourceType,
  resourceId,
  minRole,
}: {
  deps: UserClientDeps;
  resourceType: ResourceType;
  resourceId: string;
  minRole: RoleLevel;
}): Promise<boolean> {
  const logger = deps.baseLogger.appendName("canAccessResource");
  logger.log("Calling `canAccessResource`", {
    resourceType,
    resourceId,
    minRole,
  });

  // Through the server API, not `dbClient`: on desktop the webview's
  // Supabase client holds no session, so its RPC would run as `anon`,
  // which may not execute this function.
  const canAccess = await deps
    .getServerApi()
    .rpc<boolean | null>("util__auth_user_can_access_resource", {
      p_resource_type: resourceType,
      p_resource_id: resourceId,
      p_min_role: minRole,
    });

  return canAccess ?? false;
}

async function _updateUserProfile({
  deps,
  profileId,
  data,
}: {
  deps: UserClientDeps;
  profileId: UserProfileId;
  data: { displayName?: string; fullName?: string };
}): Promise<UserProfile.T> {
  const logger = deps.baseLogger.appendName("updateProfile");
  logger.log("Calling `updateProfile`", { profileId, data });

  const session = await AuthClient.getCurrentSession();
  if (!session?.user) {
    throw new Error("User not found.");
  }

  const updatePayload = {
    ...(data.displayName !== undefined
      ? { display_name: data.displayName }
      : {}),
    ...(data.fullName !== undefined ? { full_name: data.fullName } : {}),
  } satisfies Partial<Tables<"user_profiles">>;

  const { data: row } = await deps.dbClient
    .from("user_profiles")
    .update(updatePayload)
    .eq("id", profileId)
    .select("*")
    .single()
    .throwOnError();

  const userProfile = UserProfileDBReadToModelReadSchema.parse({
    ...row,
    email: session.user.email,
  });

  logger.log("User profile updated", { userProfile });
  return userProfile;
}

/**
 * Adds the Supabase client members to the logged, query-hooked user client.
 *
 * Do not use `client.mixin(withSupabaseClient(...))`: `createModule` mixin
 * rebuilds members from the base service client slice only, which drops
 * `withQueryHooks` methods such as `useGetProfile` / `useGetUserAppRoles`.
 */
function _withSupabaseMembers({
  client,
  dbClient,
}: {
  client: object;
  dbClient: AvaSupabaseDBClient;
}): TUserClient {
  return {
    ...client,
    ...withSupabaseClient(dbClient)().members,
  } as unknown as TUserClient;
}

function _createUserClient(options?: {
  dbClient?: AvaSupabaseDBClient;

  /**
   * Builds the platform-aware server API client. Called on every use, never
   * at module load: the desktop shell marks the page as desktop only after
   * it has loaded, so a client built at import time can keep the browser
   * adapter, which runs as `anon`, for the whole session.
   */
  getServerApi?: () => ServerApiClient;
}): TUserClient {
  const { dbClient = AvaSupabase.db(), getServerApi = createServerApiClient } =
    options ?? {};
  const baseClient = createServiceClient("UserClient");

  const client = withLogger(baseClient, (baseLogger: ILogger) => {
    const deps: UserClientDeps = { baseLogger, dbClient, getServerApi };
    return withQueryHooks(
      {
        ...baseClient,
        getProfile: (params: { workspaceId: WorkspaceId }) => {
          return _getUserProfile({ deps, ...params });
        },
        getUserAppRoles: (params: {
          workspaceId: WorkspaceId;
          userId: UserId | undefined;
        }) => {
          return _getUserAppRoles({ deps, ...params });
        },
        canAccessResource: (params: {
          resourceType: ResourceType;
          resourceId: string;
          minRole: RoleLevel;
        }) => {
          return _canAccessResource({ deps, ...params });
        },
        updateProfile: (params: {
          profileId: UserProfileId;
          data: { displayName?: string; fullName?: string };
        }) => {
          return _updateUserProfile({ deps, ...params });
        },
      },
      {
        queryFns: ["getProfile", "getUserAppRoles", "canAccessResource"],
        mutationFns: ["updateProfile"],
      },
    );
  });

  return _withSupabaseMembers({ client, dbClient });
}

/** User client available to clients callers. */
export const UserClient = _createUserClient({
  dbClient: AvaSupabase.db(),
});
