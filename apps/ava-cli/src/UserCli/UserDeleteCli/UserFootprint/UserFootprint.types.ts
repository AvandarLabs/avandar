import type {
  CASCADED_ROW_KINDS,
  CLEARED_ROW_KINDS,
  OWNED_RESOURCE_KINDS,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.constants";

/** A number of rows in one workspace. */
export type WorkspaceRowCount = Readonly<{
  workspaceId: string;
  numRows: number;
}>;

/** Resources a user owns through an `owner_id` column. */
export type OwnedResourceKind = (typeof OWNED_RESOURCE_KINDS)[number];

/**
 * Rows in other people's workspaces whose foreign key clears the user's id on
 * delete. The rows stay as that workspace's record.
 */
export type ClearedRowKind = (typeof CLEARED_ROW_KINDS)[number];

/**
 * Rows in other people's workspaces whose foreign key deletes them with the
 * user. The auth delete's cascade removes them, so the plan lists them.
 */
export type CascadedRowKind = (typeof CASCADED_ROW_KINDS)[number];

/** A workspace the user owns, and what deleting it removes. */
export type OwnedWorkspaceFootprint = Readonly<{
  id: string;
  name: string;
  otherMemberCount: number;
  resourceCounts: Readonly<Record<OwnedResourceKind, number>>;
  storedFileCount: number;
  subscription?: Readonly<{ polarSubscriptionId?: string }>;
}>;

/** The user being deleted, as Supabase Auth describes them. */
export type FootprintUser = Readonly<{
  id: string;
  email: string | undefined;
  createdAt: string;
  lastSignInAt: string | undefined;
}>;

/** Everything a user deletion would remove, clear, or be blocked by. */
export type UserFootprint = Readonly<{
  user: FootprintUser;
  ownedWorkspaces: readonly OwnedWorkspaceFootprint[];
  /** Names of the other people's workspaces any blocker names. */
  workspaceNamesById: Readonly<Record<string, string>>;
  resourcesInOtherWorkspaces: Readonly<
    Record<OwnedResourceKind, readonly WorkspaceRowCount[]>
  >;
  assignedCasesInOtherWorkspaces: readonly WorkspaceRowCount[];
  billingOwnerOfOtherWorkspaceIds: readonly string[];
  googleSheetsInOtherWorkspaces: readonly WorkspaceRowCount[];
  otherMembershipCount: number;
  shareGrantCount: number;
  emailInviteIds: readonly string[];
  analyticsEventCount: number;
  clearedRowCounts: Readonly<Record<ClearedRowKind, number>>;
  cascadedRowCounts: Readonly<Record<CascadedRowKind, number>>;
}>;
