import { promiseMap } from "@avandar/utils";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { GenericSeedJob } from "scripts/SeedRunner";
import type { TSeedData } from "seed/SeedData";

/** Public type for seed job. */
export type SeedJob = GenericSeedJob<TSeedData>;

type SeedJobContext = Parameters<SeedJob["jobFn"]>[0];
type SeedWorkspace = TSeedData["workspaces"][number];
type SeedWorkspaceUser = {
  id: UserId;
  email: string;
  fullName: string;
  displayName: string;
  role: Workspace.Role;
};

async function _addSeedWorkspaceUser(
  options: Readonly<{
    dbClient: SeedJobContext["dbClient"];
    workspaceId: string;
    user: Readonly<SeedWorkspaceUser>;
  }>,
): Promise<void> {
  const { dbClient, workspaceId, user } = options;
  const builtinRoleGroupName =
    user.role === "admin" ? "Global Admin" : "Global Viewer";

  const { data: roleGroup } = await dbClient
    .from("role_groups")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("name", builtinRoleGroupName)
    .single()
    .throwOnError();

  // create the workspace membership row
  const { data: membership } = await dbClient
    .from("workspace_memberships")
    .insert({
      user_id: user.id,
      workspace_id: workspaceId,
      role_group_id: roleGroup.id,
    })
    .select()
    .single()
    .throwOnError();

  // create the user profile row
  await dbClient.from("user_profiles").insert({
    user_id: user.id,
    workspace_id: workspaceId,
    full_name: user.fullName,
    display_name: user.displayName,
    membership_id: membership.id,
  });
}

type _AddSeedWorkspaceMembersOptions = {
  workspace: Readonly<SeedWorkspace>;
  workspaceId: string;
  dbClient: SeedJobContext["dbClient"];
  helpers: SeedJobContext["helpers"];
};

async function _addSeedWorkspaceMembers(
  options: Readonly<_AddSeedWorkspaceMembersOptions>,
): Promise<void> {
  const { workspace, workspaceId, dbClient, helpers } = options;
  await promiseMap(workspace.otherMembers, async (member) => {
    const user = helpers.getUserByEmail(member.email);
    if (user.email) {
      await _addSeedWorkspaceUser({
        dbClient,
        workspaceId,
        user: {
          email: user.email,
          id: user.id,
          fullName: member.fullName,
          displayName: member.displayName,
          role: member.role,
        },
      });
    }
  });
}

async function _createSeedWorkspace(
  options: Readonly<{
    workspace: Readonly<SeedWorkspace>;
    dbClient: SeedJobContext["dbClient"];
    helpers: SeedJobContext["helpers"];
  }>,
): Promise<void> {
  const { workspace, dbClient, helpers } = options;
  const workspaceOwnerId = helpers.getUserByEmail(workspace.owner.email).id;

  const { data: insertedWorkspace } = await dbClient
    .from("workspaces")
    .insert({
      name: workspace.name,
      slug: workspace.slug,
      owner_id: workspaceOwnerId,
    })
    .select()
    .single()
    .throwOnError();

  // link the owner to the workspace
  await _addSeedWorkspaceUser({
    dbClient,
    workspaceId: insertedWorkspace.id,
    user: {
      id: workspaceOwnerId,
      email: workspace.owner.email,
      fullName: workspace.owner.fullName,
      displayName: workspace.owner.displayName,
      role: "admin",
    },
  });

  // link other workspace members to this workspace
  await _addSeedWorkspaceMembers({
    workspace,
    workspaceId: insertedWorkspace.id,
    dbClient,
    helpers,
  });
}

/**
 * Ordered workspace seed jobs consumed by the local seed runner after auth
 * users are created, provisioning each seeded workspace, its owner profile,
 * and its additional member rows.
 */
export const SeedJobs = [
  {
    name: "createWorkspaces",
    jobFn: async ({ data, dbClient, helpers }): Promise<void> => {
      // create the workspaces
      await promiseMap(data.workspaces, async (workspace) => {
        await _createSeedWorkspace({ workspace, dbClient, helpers });
      });
    },
  },
] as const satisfies readonly SeedJob[];
