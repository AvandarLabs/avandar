/* oxlint-disable typescript/no-namespace */
import {
  DATA_PAGE_SNAPSHOT_TRANSITION_KINDS,
  DATA_PAGE_VISIBILITIES,
} from "$/models/DataPage/DataPage.constants.ts";
import type {
  DataPageId,
  DataPageModel,
  DataPageSnapshotTransitionKind,
  DataPageVisibility,
} from "$/models/DataPage/DataPage.types.ts";

export { DataPageParsers } from "$/models/DataPage/DataPageParsers.ts";

export { collectDatasetIds } from "$/models/DataPage/collectDatasetIds/collectDatasetIds.ts";

export { countShareableDataPages } from "$/models/DataPage/countShareableDataPages/countShareableDataPages.ts";

/** Data page available to data page callers. */
export namespace DataPage {
  /** All persisted publication states. */
  export const visibilities = DATA_PAGE_VISIBILITIES;
  /** All durable snapshot transition states. */
  export const snapshotTransitionKinds = DATA_PAGE_SNAPSHOT_TRANSITION_KINDS;
  /** Public type for t. */
  export type T<K extends keyof DataPageModel = "Read"> = DataPageModel[K];
  /** Public type for ID. */
  export type Id = DataPageId;
  /** Public type for visibility. */
  export type Visibility = DataPageVisibility;
  /** Public type for snapshot transition kind. */
  export type SnapshotTransitionKind = DataPageSnapshotTransitionKind;
}
