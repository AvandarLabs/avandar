/* oxlint-disable typescript/no-namespace */
import type {
  PublishSliceConfigRead,
  PublishSliceRowFilter,
} from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.types.ts";

/** Publish-time dataset selection chosen for one dataset on a page. */
export namespace PublishSliceConfig {
  /** Selection rules for one published dataset. */
  export type T = PublishSliceConfigRead;

  /** A row predicate applied when publishing a custom dataset slice. */
  export type RowFilter = PublishSliceRowFilter;

  /** Default dataset publication behavior for newly configured slices. */
  export const DEFAULT: T = {
    /** Exposes only columns queried by charts on the page. */
    mode: "queried",
  };
}
