import type { Database } from "$/types/database.types";
import type { OwnedResourceKind } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

/**
 * `select` options that ask PostgREST for a row count and no rows. The
 * footprint readers count with it, since a count is exact past the 1,000 rows
 * one response can hold.
 */
export const COUNT_ONLY = {
  /** Counts every row the query matches. */
  count: "exact",

  /** Sends back the count alone, with no rows. */
  head: true,
} as const;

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
