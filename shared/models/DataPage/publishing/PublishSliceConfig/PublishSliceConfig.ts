/* oxlint-disable typescript/no-namespace */
import type {
  DashboardPublishConfig,
  PublishSliceConfigRead,
  PublishSliceRowFilter,
} from "./PublishSliceConfig.types.ts";

/** Publish-time dataset selection chosen for one dataset on a page. */
export namespace PublishSliceConfig {
  /** Selection rules for one published dataset. */
  export type T = PublishSliceConfigRead;

  /** A row predicate applied when publishing a custom dataset slice. */
  export type RowFilter = PublishSliceRowFilter;

  /** Selection rules for every dataset referenced by a dashboard. */
  export type Dashboard = DashboardPublishConfig;

  /** Default dataset publication behavior for newly configured slices. */
  export const DEFAULT: T = {
    /** Mode exposed by `DEFAULT`. */
    mode: "queried",
  };
}
