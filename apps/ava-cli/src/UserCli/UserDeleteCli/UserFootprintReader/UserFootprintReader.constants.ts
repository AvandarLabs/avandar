import type { Database } from "$/types/database.types";
import type { OwnedResourceKind } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint.types";

/**
 * The table holding each owned resource kind. Every one has `workspace_id`
 * and `owner_id`, so the footprint reader counts a workspace's resources and
 * finds the user's resources with one query shape for all of them.
 */
export const OWNED_RESOURCE_TABLES = {
  dataset: "datasets",
  dashboard: "dashboards",
  map: "maps",
  concept: "concepts",
  dataDictionary: "data_dictionaries",
  crosswalk: "crosswalks",
} as const satisfies Record<
  OwnedResourceKind,
  keyof Database["public"]["Tables"]
>;
