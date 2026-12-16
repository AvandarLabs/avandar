import type {
  ClearedRowKind,
  OwnedResourceKind,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint.types";

/** Every owned resource kind, in the order the CLI prints them. */
export const OWNED_RESOURCE_KINDS: readonly OwnedResourceKind[] = [
  "dataset",
  "dashboard",
  "map",
  "concept",
  "dataDictionary",
  "crosswalk",
];

/** Every cleared row kind, in the order the CLI prints them. */
export const CLEARED_ROW_KINDS: readonly ClearedRowKind[] = [
  "comment",
  "commentRevision",
  "activityEvent",
  "connection",
  "pluginInstallation",
  "pluginContentImport",
  "pluginDataSlotBinding",
];
