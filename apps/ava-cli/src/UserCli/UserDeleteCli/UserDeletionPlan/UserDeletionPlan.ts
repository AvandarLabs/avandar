import { OWNED_RESOURCE_KINDS } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint.constants";
import type {
  OwnedResourceKind,
  OwnedWorkspaceFootprint,
  UserFootprint,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint.types";

/** A reason the command refuses to delete the user. */
export type UserDeletionBlocker =
  | Readonly<{
      kind: "sharedOwnedWorkspace";
      workspaceId: string;
      otherMemberCount: number;
    }>
  | Readonly<{
      kind: "resourcesInOtherWorkspace";
      workspaceId: string;
      resourceKind: OwnedResourceKind;
      count: number;
    }>
  | Readonly<{
      kind: "assignedCasesInOtherWorkspace";
      workspaceId: string;
      count: number;
    }>
  | Readonly<{ kind: "billingOwnerOfOtherWorkspace"; workspaceId: string }>
  | Readonly<{
      kind: "googleSheetsInOtherWorkspace";
      workspaceId: string;
      count: number;
    }>
  | Readonly<{ kind: "missingPolarCredentials"; workspaceId: string }>;

/** What a user deletion would remove, and anything that stops it. */
export type UserDeletionPlan = Readonly<{
  footprint: UserFootprint;
  blockers: readonly UserDeletionBlocker[];
}>;

function _getOwnedWorkspaceBlockers(
  options: Readonly<{
    workspace: OwnedWorkspaceFootprint;
    hasPolarCredentials: boolean;
  }>,
): UserDeletionBlocker[] {
  const { workspace, hasPolarCredentials } = options;
  const isPolarBilled =
    workspace.subscription !== null &&
    workspace.subscription.polarSubscriptionId !== null;
  return [
    ...(workspace.otherMemberCount > 0
      ? [
          {
            kind: "sharedOwnedWorkspace" as const,
            workspaceId: workspace.id,
            otherMemberCount: workspace.otherMemberCount,
          },
        ]
      : []),
    ...(isPolarBilled && !hasPolarCredentials
      ? [
          {
            kind: "missingPolarCredentials" as const,
            workspaceId: workspace.id,
          },
        ]
      : []),
  ];
}

function _getOtherWorkspaceBlockers(
  footprint: UserFootprint,
): UserDeletionBlocker[] {
  return [
    ...OWNED_RESOURCE_KINDS.flatMap((resourceKind) => {
      return footprint.resourcesInOtherWorkspaces[resourceKind].map(
        ({ workspaceId, count }) => {
          return {
            kind: "resourcesInOtherWorkspace" as const,
            workspaceId,
            resourceKind,
            count,
          };
        },
      );
    }),
    ...footprint.assignedCasesInOtherWorkspaces.map(
      ({ workspaceId, count }) => {
        return {
          kind: "assignedCasesInOtherWorkspace" as const,
          workspaceId,
          count,
        };
      },
    ),
    ...footprint.billingOwnerOfOtherWorkspaceIds.map((workspaceId) => {
      return { kind: "billingOwnerOfOtherWorkspace" as const, workspaceId };
    }),
    ...footprint.googleSheetsInOtherWorkspaces.map(({ workspaceId, count }) => {
      return {
        kind: "googleSheetsInOtherWorkspace" as const,
        workspaceId,
        count,
      };
    }),
  ];
}

/**
 * Builds the deletion plan for a footprint. A plan with any blocker must not
 * run: every blocker is data someone other than the user still depends on,
 * or a credential the deletion needs.
 */
export function createUserDeletionPlanFromFootprint(
  options: Readonly<{ footprint: UserFootprint; hasPolarCredentials: boolean }>,
): UserDeletionPlan {
  const { footprint, hasPolarCredentials } = options;
  return {
    footprint,
    blockers: [
      ...footprint.ownedWorkspaces.flatMap((workspace) => {
        return _getOwnedWorkspaceBlockers({ workspace, hasPolarCredentials });
      }),
      ..._getOtherWorkspaceBlockers(footprint),
    ],
  };
}
