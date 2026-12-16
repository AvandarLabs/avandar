/** A number of rows in one workspace. */
export type WorkspaceRowCount = Readonly<{
  workspaceId: string;
  count: number;
}>;

/** Resources a user owns through an `owner_id` column. */
export type OwnedResourceKind =
  | "dataset"
  | "dashboard"
  | "map"
  | "concept"
  | "dataDictionary"
  | "crosswalk";

/**
 * Rows in other people's workspaces whose foreign key clears the user's id on
 * delete. The rows stay as that workspace's record.
 */
export type ClearedRowKind =
  | "comment"
  | "commentRevision"
  | "activityEvent"
  | "connection"
  | "pluginInstallation"
  | "pluginContentImport"
  | "pluginDataSlotBinding";

/** A workspace the user owns, and what deleting it removes. */
export type OwnedWorkspaceFootprint = Readonly<{
  id: string;
  name: string;
  otherMemberCount: number;
  resourceCounts: Readonly<Record<OwnedResourceKind, number>>;
  storedFileCount: number;
  subscription: Readonly<{ polarSubscriptionId: string | null }> | null;
}>;

/** The user being deleted, as Supabase Auth describes them. */
export type FootprintUser = Readonly<{
  id: string;
  email: string | null;
  createdAt: string;
  lastSignInAt: string | null;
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
}>;
