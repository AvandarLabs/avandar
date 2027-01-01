import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetPlan,
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  PreparedPublishSnapshot,
  PublishAccess,
} from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { LocationSourcesReadListener } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { SnapshotBucketName } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { ILogger } from "@avandar/logger";

/** Options for materializing one dataset snapshot. */
export type SnapshotDatasetOptions = {
  dataset: Dataset.T;
  /** Whether the catalog renames, casts, converts, or fills columns. */
  hasColumnReplacements: boolean;
  /** Location outputs the dataset's rows must carry when all are published. */
  requiredOutputColumns?: readonly string[];
  slice: PublishSliceConfig.T;
  plan: PublishDatasetPlan;
  workspaceId: Dashboard.T["workspaceId"];
  derivedSnapshotAssertionContext?: PreparedPublishSnapshot["derivedSnapshotAssertionContext"];
  /** Collects the checks to repeat before anything is uploaded. */
  onLocationSourcesRead: LocationSourcesReadListener;
  onRelationFetched: PublishAccess["recordDatasetUsed"];
};

/** Options for preparing dashboard publish snapshots. */
export type PreparePublishSnapshotOptions = {
  access: PublishAccess;
  dashboard: Dashboard.T;
  settings: PublishSettings.T;
  maps: readonly PublishMap[];
  derivedDatasets?: readonly PublishDerivedDataset[];
  workspaceDatasets?: readonly Dataset.T[];
  workspaceDatasetColumns?: readonly DatasetColumn.T[];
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

/** Options for uploading all prepared dashboard dataset snapshots. */
export type UploadDashboardSnapshotsOptions = PublishAccess & {
  bucket: SnapshotBucketName;
  datasetIdsWithColumnReplacements: ReadonlySet<Dataset.Id>;
  dashboard: Dashboard.T;
  datasets: readonly Dataset.T[];
  logger: ILogger;
  slices: PublishSettings.T["slices"];
  plansByDataset: ReadonlyMap<Dataset.Id, PublishDatasetPlan>;
  requiredLocationOutputsByDatasetId: Readonly<
    Record<string, readonly string[]>
  >;
  snapshotRevision: string;
  derivedSnapshotAssertionContext?: PreparedPublishSnapshot["derivedSnapshotAssertionContext"];
};
