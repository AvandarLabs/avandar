import {
  defineRoutes,
  GET,
  POST,
} from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { hasSubscriptionPermission } from "@sbfn/subscriptions/services/hasSubscriptionPermission.ts";
import { DeleteWorkspace } from "@sbfn/workspaces/[workspaceId].delete.ts";
import {
  makeRoleGroupIdFromAcceptedInvite,
  WorkspaceInviteRoleOverrideSchema,
} from "@sbfn/workspaces/makeRoleGroupIdFromAcceptedInvite/makeRoleGroupIdFromAcceptedInvite.ts";
import { z } from "zod";
import { EmailClient } from "$/EmailClient/EmailClient.tsx";
import { Permissions } from "$/models/Permissions/Permissions.ts";
import type {
  AppType,
  RoleLevel,
} from "$/models/Permissions/Permissions.types.ts";
import type { UserId } from "$/models/User/User.types.ts";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";
import type { WorkspacesAPI } from "@sbfn/workspaces/WorkspacesRoutes.types.ts";

type RoleOverride = z.infer<typeof WorkspaceInviteRoleOverrideSchema>;

async function _assertValidWorkspaceTags(
  supabaseClient: AvaSupabaseClient,
  workspaceId: string,
  tagIds: readonly string[],
): Promise<void> {
  if (tagIds.length === 0) {
    return;
  }
  const { data: tagRows } = await supabaseClient
    .from("user_groups")
    .select("id")
    .eq("workspace_id", workspaceId)
    .in("id", [...tagIds])
    .throwOnError();
  if (!tagRows || tagRows.length !== tagIds.length) {
    throw new Error("One or more tags are invalid for this workspace.");
  }
}

type ValidateInviteEligibilityOptions = {
  supabaseClient: AvaSupabaseClient;
  supabaseAdminClient: AvaSupabaseClient;
  workspaceId: string;
  emailToInvite: string;
  inviterUserId: string;
  tagIds: readonly string[];
};
async function _validateInviteEligibility(
  options: ValidateInviteEligibilityOptions,
): Promise<string | null> {
  const { supabaseClient, supabaseAdminClient, workspaceId, emailToInvite } =
    options;
  const { data: invitedUserId } = await supabaseAdminClient.rpc(
    "util__get_user_id_by_email",
    { p_email: emailToInvite },
  );
  if (invitedUserId) {
    const { data: workspaceMembers } = await supabaseClient
      .from("user_profiles")
      .select("user_id")
      .eq("user_id", invitedUserId)
      .eq("workspace_id", workspaceId);
    if (workspaceMembers && workspaceMembers.length > 0) {
      throw new Error("This user is already a member of the workspace.");
    }
  }
  const canInviteUsers = await hasSubscriptionPermission({
    workspaceId: workspaceId as WorkspaceId,
    permissionType: "can_invite_users",
    supabaseAdminClient,
    userId: options.inviterUserId as UserId,
  });
  if (!canInviteUsers) {
    throw new Error("Your workspace cannot invite any more members.");
  }
  const { data: existingInvites } = await supabaseClient
    .from("workspace_invites")
    .select("id")
    .eq("email", emailToInvite)
    .eq("workspace_id", workspaceId)
    .throwOnError();
  if (existingInvites && existingInvites.length > 0) {
    throw new Error("This email has already been invited.");
  }
  await _assertValidWorkspaceTags(supabaseClient, workspaceId, options.tagIds);
  return invitedUserId;
}

async function _resolveInviteRoleMirror(options: {
  supabaseClient: AvaSupabaseClient;
  roleGroupId: string;
  roleOverrides: readonly RoleOverride[];
}): Promise<"admin" | "member"> {
  const { data: roleGroupRows } = await options.supabaseClient
    .from("role_group_app_roles")
    .select("app, role")
    .eq("role_group_id", options.roleGroupId)
    .throwOnError();
  const baseMatrix = Permissions.RolesMatrix.rowsToUserAppRolesMatrix(
    (roleGroupRows ?? []).map((row) => {
      return { app: row.app as AppType, role: row.role as RoleLevel };
    }),
  );
  const mergedMatrix =
    options.roleOverrides.length === 0
      ? baseMatrix
      : Permissions.RolesMatrix.applyRoleOverridesToMatrix(
          baseMatrix,
          options.roleOverrides,
        );
  return mergedMatrix.settings === "admin" ? "admin" : "member";
}

type LoadPendingInviteForAcceptOptions = {
  supabaseAdminClient: AvaSupabaseClient;
  inviteId: string;
  userId: string;
  workspaceSlug: string;
};
async function _loadPendingInviteForAccept(
  options: LoadPendingInviteForAcceptOptions,
) {
  const { supabaseAdminClient, inviteId, userId, workspaceSlug } = options;
  // Neither lookup depends on the other, so they run together.
  const [
    { data: workspace },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabaseAdminClient
      .from("workspaces")
      .select("id")
      .eq("slug", workspaceSlug)
      .single()
      .throwOnError(),
    supabaseAdminClient.auth.admin.getUserById(userId),
  ]);
  if (!user || !user.email) {
    throw new Error("User not found");
  }
  const { data: invite } = await supabaseAdminClient
    .from("workspace_invites")
    .select("*")
    .match({ id: inviteId, email: user.email, workspace_id: workspace.id })
    .maybeSingle()
    .throwOnError();
  if (!invite) {
    throw new Error("Sorry! No invitation was found.");
  }
  if (invite.invite_status === "accepted") {
    throw new Error("This invite has already been accepted.");
  }
  return { workspace, user: { id: user.id, email: user.email }, invite };
}

type CreateMembershipAndProfileForAcceptedInviteOptions = {
  supabaseAdminClient: AvaSupabaseClient;
  workspaceId: string;
  user: { id: string; email: string };
  roleGroupId: string;
  tagIds: readonly string[];
};
async function _createMembershipAndProfileForAcceptedInvite(
  options: CreateMembershipAndProfileForAcceptedInviteOptions,
) {
  const { supabaseAdminClient, workspaceId, user, roleGroupId, tagIds } =
    options;
  const { data: membership } = await supabaseAdminClient
    .from("workspace_memberships")
    .insert({
      workspace_id: workspaceId,
      user_id: user.id,
      role_group_id: roleGroupId,
    })
    .select()
    .single()
    .throwOnError();
  const { data: profile } = await supabaseAdminClient
    .from("user_profiles")
    .insert({
      workspace_id: workspaceId,
      user_id: user.id,
      membership_id: membership.id,
      full_name: user.email,
      display_name: user.email,
    })
    .select()
    .single()
    .throwOnError();
  if (tagIds.length > 0) {
    await supabaseAdminClient
      .from("user_group_memberships")
      .insert(
        tagIds.map((userGroupId) => {
          return { user_group_id: userGroupId, user_id: user.id };
        }),
      )
      .throwOnError();
  }
  return { membership, profile };
}

type CreateAndSendWorkspaceInviteOptions = {
  supabaseClient: AvaSupabaseClient;
  workspace: { id: string; slug: string; name: string };
  emailToInvite: string;
  invitedUserId: string | null;
  inviterUserId: string;
  roleGroupId: string;
  roleOverrides: readonly RoleOverride[];
  tagIds: readonly string[];
};
async function _createAndSendWorkspaceInvite(
  options: CreateAndSendWorkspaceInviteOptions,
) {
  const { supabaseClient, workspace, emailToInvite, roleGroupId } = options;
  const inviteRoleMirror = await _resolveInviteRoleMirror({
    supabaseClient,
    roleGroupId,
    roleOverrides: options.roleOverrides,
  });
  const { data: invite } = await supabaseClient
    .from("workspace_invites")
    .insert({
      email: emailToInvite,
      user_id: options.invitedUserId,
      workspace_id: workspace.id,
      invited_by: options.inviterUserId,
      invite_status: "pending",
      role: inviteRoleMirror,
      role_group_id: roleGroupId,
      role_overrides: [...options.roleOverrides],
      invite_user_group_ids: [...options.tagIds],
    })
    .select()
    .single()
    .throwOnError();
  await EmailClient.sendNotificationEmail({
    type: "workspace_invite",
    recipientEmail: emailToInvite,
    workspaceSlug: workspace.slug,
    workspaceName: workspace.name,
    inviteId: invite.id,
  });
  return invite;
}

/** This is the route handler for all workspaces endpoints. */
export const WorkspacesRoutes = defineRoutes<WorkspacesAPI>("workspaces", {
  "/:workspaceId/invite": {
    POST: POST({
      path: "/:workspaceId/invite",
      schema: { workspaceId: z.uuid() },
    })
      .bodySchema(
        z.object({
          emailToInvite: z.string(),
          roleGroupId: z.uuid(),
          roleOverrides: z.array(WorkspaceInviteRoleOverrideSchema).optional(),
          userGroupIds: z.array(z.uuid()).optional(),
        }),
      )
      .action(
        async ({
          pathParams: { workspaceId },
          body,
          supabaseClient,
          supabaseAdminClient,
          user,
        }) => {
          const { emailToInvite, roleGroupId } = body;
          const roleOverrides = body.roleOverrides ?? [];
          const tagIds = body.userGroupIds ?? [];
          const { data: workspace } = await supabaseClient
            .from("workspaces")
            .select("name, id, slug")
            .eq("id", workspaceId)
            .single()
            .throwOnError();
          const { data: isSettingsAdmin } = await supabaseClient.rpc(
            "util__is_settings_admin",
            { p_workspace_id: workspace.id },
          );
          if (!isSettingsAdmin) {
            throw new Error("Only settings administrators can invite members.");
          }
          const invitedUserId = await _validateInviteEligibility({
            supabaseClient,
            supabaseAdminClient,
            workspaceId: workspace.id,
            emailToInvite,
            inviterUserId: user.id,
            tagIds,
          });
          return _createAndSendWorkspaceInvite({
            supabaseClient,
            workspace,
            emailToInvite,
            invitedUserId,
            inviterUserId: user.id,
            roleGroupId,
            roleOverrides,
            tagIds,
          });
        },
      ),
  },

  "/invites/:inviteId": {
    GET: GET({
      path: "/invites/:inviteId",
      schema: { inviteId: z.uuid() },
    })
      .querySchema({
        workspaceSlug: z.string(),
        email: z.string(),
      })
      .action(
        async ({
          pathParams: { inviteId },
          queryParams: { email, workspaceSlug },
          supabaseAdminClient,
        }) => {
          const { data: workspace } = await supabaseAdminClient
            .from("workspaces")
            .select("id")
            .eq("slug", workspaceSlug)
            .single()
            .throwOnError();

          const { data: invite } = await supabaseAdminClient
            .from("workspace_invites")
            .select("*")
            .match({ id: inviteId, workspace_id: workspace.id, email })
            .maybeSingle()
            .throwOnError();
          return { invite };
        },
      ),
  },

  "/invites/:inviteId/accept": {
    POST: POST({
      path: "/invites/:inviteId/accept",
      schema: { inviteId: z.uuid() },
    })
      .bodySchema({
        userId: z.uuid(),
        workspaceSlug: z.string(),
      })
      .action(
        async ({
          pathParams: { inviteId },
          body: { userId, workspaceSlug },
          supabaseAdminClient,
        }) => {
          const { workspace, user, invite } = await _loadPendingInviteForAccept(
            { supabaseAdminClient, inviteId, userId, workspaceSlug },
          );
          // Mark the invite accepted and link it to the user's account, while
          // deriving the membership's role group. The role group is built from
          // `invite`, not from the update's result, so both run together.
          const [{ data: updatedInvite }, membershipRoleGroupId] =
            await Promise.all([
              supabaseAdminClient
                .from("workspace_invites")
                .update({ invite_status: "accepted", user_id: user.id })
                .eq("id", invite.id)
                .select()
                .single()
                .throwOnError(),
              makeRoleGroupIdFromAcceptedInvite({
                supabaseAdminClient,
                workspaceId: workspace.id,
                invite,
              }),
            ]);
          const { membership, profile } =
            await _createMembershipAndProfileForAcceptedInvite({
              supabaseAdminClient,
              workspaceId: workspace.id,
              user,
              roleGroupId: membershipRoleGroupId,
              tagIds: invite.invite_user_group_ids ?? [],
            });
          return { invite: updatedInvite, membership, profile };
        },
      ),
  },

  "/:workspaceId/delete": {
    POST: DeleteWorkspace,
  },
});
