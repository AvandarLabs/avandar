import type {
  CascadedRowKind,
  ClearedRowKind,
  OwnedResourceKind,
  OwnedWorkspaceFootprint,
  UserFootprint,
  WorkspaceRowCount,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

/** Zero of every owned resource. */
export const ZERO_RESOURCE_COUNTS: Readonly<Record<OwnedResourceKind, number>> =
  {
    dataset: 0,
    dashboard: 0,
    map: 0,
    concept: 0,
    dataDictionary: 0,
    crosswalk: 0,
  };

/** No owned resource in any other workspace. */
export const NO_RESOURCES_IN_OTHER_WORKSPACES: Readonly<
  Record<OwnedResourceKind, readonly WorkspaceRowCount[]>
> = {
  dataset: [],
  dashboard: [],
  map: [],
  concept: [],
  dataDictionary: [],
  crosswalk: [],
};

/** Zero of every cleared row kind. */
export const ZERO_CLEARED_ROW_COUNTS: Readonly<Record<ClearedRowKind, number>> =
  {
    comment: 0,
    commentRevision: 0,
    activityEvent: 0,
    connection: 0,
    pluginInstallation: 0,
    pluginContentImport: 0,
    pluginDataSlotBinding: 0,
  };

/** Zero of every cascaded row kind. */
export const ZERO_CASCADED_ROW_COUNTS: Readonly<
  Record<CascadedRowKind, number>
> = {
  commentReaction: 0,
  commentMention: 0,
  sentInvite: 0,
  userGroupMembership: 0,
};

/** An empty workspace the user owns alone, for unit tests. */
export function createOwnedWorkspaceFixture(
  overrides: Partial<OwnedWorkspaceFootprint> = {},
): OwnedWorkspaceFootprint {
  return {
    id: "workspace-own",
    name: "Own workspace",
    otherMemberCount: 0,
    resourceCounts: ZERO_RESOURCE_COUNTS,
    storedFileCount: 0,
    subscription: undefined,
    ...overrides,
  };
}

/** A user with no workspace and nothing anywhere else, for unit tests. */
export function createUserFootprintFixture(
  overrides: Partial<UserFootprint> = {},
): UserFootprint {
  return {
    user: {
      id: "user-1",
      email: "someone@example.com",
      createdAt: "2026-01-02T00:00:00Z",
      lastSignInAt: undefined,
    },
    ownedWorkspaces: [],
    workspaceNamesById: {},
    resourcesInOtherWorkspaces: NO_RESOURCES_IN_OTHER_WORKSPACES,
    assignedCasesInOtherWorkspaces: [],
    billingOwnerOfOtherWorkspaceIds: [],
    googleSheetsInOtherWorkspaces: [],
    otherMembershipCount: 0,
    shareGrantCount: 0,
    emailInviteIds: [],
    analyticsEventCount: 0,
    clearedRowCounts: ZERO_CLEARED_ROW_COUNTS,
    cascadedRowCounts: ZERO_CASCADED_ROW_COUNTS,
    ...overrides,
  };
}
