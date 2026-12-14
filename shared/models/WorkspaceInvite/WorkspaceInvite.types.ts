import type { SupabaseCrudModelSpec } from "$/models/SupabaseCrudModelSpec.ts";
import type { UserId } from "$/models/User/User.types.ts";
import type {
  WorkspaceId,
  WorkspaceRole,
} from "$/models/Workspace/Workspace.types.ts";
import type { Json } from "$/types/database.types.ts";
import type { Model } from "@avandar/models";
import type { SwapDeep, UUID } from "@avandar/utils";
import type { SetOptional } from "type-fest";

type ModelType = "WorkspaceInvite";

/** Public type for workspace invite ID. */
export type WorkspaceInviteId = UUID<ModelType>;

/** Public type for workspace invite status. */
export type WorkspaceInviteStatus = "pending" | "accepted";

/** Pending invite row with joined role group display name (list queries). */
export type WorkspaceInviteReadWithRoleGroupName = WorkspaceInviteRead & {
  roleGroupName: string | null;
};

/** Public type for workspace invite read. */
export type WorkspaceInviteRead = Model.Base<
  ModelType,
  {
    id: WorkspaceInviteId;
    workspaceId: WorkspaceId;
    email: string;
    invitedBy: UserId;
    userId: UserId | undefined;
    role: WorkspaceRole;
    roleGroupId: string | undefined;
    roleOverrides: SwapDeep<Json, null, undefined>;
    inviteUserGroupIds: string[];
    inviteStatus: WorkspaceInviteStatus;
    createdAt: string;
    updatedAt: string;
  }
>;

/** Public type for workspace invite model. */
export type WorkspaceInviteModel = SupabaseCrudModelSpec<
  {
    tableName: "workspace_invites";
    modelName: "WorkspaceInvite";
    modelPrimaryKeyType: WorkspaceInviteId;
    modelTypes: {
      Read: WorkspaceInviteRead;
      Insert: SetOptional<
        WorkspaceInviteRead,
        "id" | "createdAt" | "updatedAt"
      >;
      Update: Partial<WorkspaceInviteRead>;
    };
  },
  {
    dbTablePrimaryKey: "id";
  }
>;
