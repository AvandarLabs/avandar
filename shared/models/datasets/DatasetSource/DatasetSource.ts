/* oxlint-disable typescript/no-namespace, import/export */
import type {
  DatasetSourceModel,
  DatasetSourceRegistry,
  DatasetSourceType,
  ImportableDatasetSourceType,
  ManuallyUploadableDatasetSourceType,
  NonReconstructableDatasetSourceType,
} from "$/models/datasets/DatasetSource/DatasetSource.types.ts";

export { DatasetSourceModule as DatasetSource } from "$/models/datasets/DatasetSource/DatasetSourceModule.ts";
export { requiresOriginalFileRetention } from "$/models/datasets/DatasetSource/requiresOriginalFileRetention/requiresOriginalFileRetention.ts";
export { getOriginalFileExtensionFromSourceType } from "$/models/datasets/DatasetSource/getOriginalFileExtensionFromSourceType/getOriginalFileExtensionFromSourceType.ts";

/** Dataset source available to dataset source callers. */
export namespace DatasetSource {
  /** Public type for t. */
  export type T<
    TSourceType extends DatasetSourceType = DatasetSourceType,
    K extends "Read" | "Insert" | "Update" = "Read",
  > = DatasetSourceModel<TSourceType, K>;
  /** Public type for registry. */
  export type Registry = DatasetSourceRegistry;
  /** Public type for source type. */
  export type SourceType = DatasetSourceType;
  /** Public type for importable source type. */
  export type ImportableSourceType = ImportableDatasetSourceType;
  /** Public type for manually uploadable source type. */
  export type ManuallyUploadableSourceType =
    ManuallyUploadableDatasetSourceType;
  /** Public type for non reconstructable source type. */
  export type NonReconstructableSourceType =
    NonReconstructableDatasetSourceType;
}
