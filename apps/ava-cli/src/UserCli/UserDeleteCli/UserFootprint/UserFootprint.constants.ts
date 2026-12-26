/** Every owned resource kind, in the order the CLI prints them. */
export const OWNED_RESOURCE_KINDS = [
  "dataset",
  "dashboard",
  "map",
  "concept",
  "dataDictionary",
  "crosswalk",
] as const;

/** Every cleared row kind, in the order the CLI prints them. */
export const CLEARED_ROW_KINDS = [
  "comment",
  "commentRevision",
  "activityEvent",
  "connection",
  "pluginInstallation",
  "pluginContentImport",
  "pluginDataSlotBinding",
] as const;

/** Every cascaded row kind, in the order the CLI prints them. */
export const CASCADED_ROW_KINDS = [
  "commentReaction",
  "commentMention",
  "sentInvite",
  "userGroupMembership",
] as const;
