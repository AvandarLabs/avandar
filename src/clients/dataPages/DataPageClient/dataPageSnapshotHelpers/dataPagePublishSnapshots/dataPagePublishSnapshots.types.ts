import type { DataPage } from "$/models/DataPage/DataPage";
import type {
  PublishDatasetPlan,
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PreparedPublishSnapshot } from "@/clients/dataPages/DataPageClient/DataPageClient.types";
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { SnapshotBucketName } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { ILogger } from "@avandar/logger";

/** Options for materializing one dataset snapshot. */
export type SnapshotDatasetOptions = {
  dataset: Dataset.T;
  /** Whether the catalog renames, casts, or converts a stored column. */
  hasColumnReplacements: boolean;
  slice: PublishSliceConfig.T;
  plan: PublishDatasetPlan;
  workspaceId: DataPage.T["workspaceId"];
  derivedSnapshotAssertionContext?: PreparedPublishSnapshot["derivedSnapshotAssertionContext"];
};

/** Options for preparing data page publish snapshots. */
export type PreparePublishSnapshotOptions = {
  dataPage: DataPage.T;
  settings: PublishSettings.T;
  maps: readonly PublishMap[];
  derivedDatasets?: readonly PublishDerivedDataset[];
  workspaceDatasets?: readonly Dataset.T[];
  workspaceDatasetColumns?: readonly DatasetColumn.T[];
};

/** Options for uploading one dataset snapshot to storage. */
export type UploadDatasetSnapshotOptions = SnapshotDatasetOptions & {
  bucket: SnapshotBucketName;
  dataPageId: DataPage.Id;
  snapshotRevision: string;
};

/** Options for running a workspace snapshot query. */
export type WorkspaceSnapshotQueryOptions = Omit<
  SnapshotDatasetOptions,
  "dataset"
> & {
  baseSelectExpr: string;
  assertQueryRelations?: QueryRelationAssertion;
  derivedDatasetId?: Dataset.Id;
};

/** Options for uploading all prepared data page dataset snapshots. */
export type UploadDataPageSnapshotsOptions = {
  bucket: SnapshotBucketName;
  datasetIdsWithColumnReplacements: ReadonlySet<Dataset.Id>;
  dataPage: DataPage.T;
  datasets: readonly Dataset.T[];
  logger: ILogger;
  slices: PublishSettings.T["slices"];
  plansByDataset: ReadonlyMap<Dataset.Id, PublishDatasetPlan>;
  snapshotRevision: string;
  derivedSnapshotAssertionContext?: PreparedPublishSnapshot["derivedSnapshotAssertionContext"];
};
