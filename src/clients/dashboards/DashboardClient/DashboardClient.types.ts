import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import type {
  PublishDatasetPlan,
  PublishDatasetsPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SavedPublishSettings } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import type { LocationSourcesReadListener } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  PublishedVisibility,
  SnapshotBucketName,
} from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { ILogger } from "@avandar/logger";
import type { DashboardSlugValidationFailure } from "@sbfn/dashboards/DashboardsRoutes/DashboardsRoutes.types";

/** The client wiring that `createRdbCrudClient` hands to the mutations. */
export type DashboardMutationConfig = {
  clientLogger: ILogger;
  dbClient: AvaSupabaseDBClient;
  parsers: typeof DashboardParsers;
};

/**
 * The mutation config plus the client reads a mutation may perform.
 *
 * Those reads are injected rather than imported so the publish, transition,
 * and cleanup units do not have to import the client they are wired into.
 */
export type DashboardMutationContext = DashboardMutationConfig & {
  getDashboardById: (
    dashboardId: Dashboard.Id,
  ) => Promise<Dashboard.T | undefined>;
  getPublishSettings: (
    dashboardId: Dashboard.Id,
  ) => Promise<SavedPublishSettings>;
  savePublishSettings: (options: {
    dashboardId: Dashboard.Id;
    settings: PublishSettings.T;
    expectedUpdatedAt: string | undefined;
  }) => Promise<SavedPublishSettings>;
  validateDashboardSlug: (
    options: Readonly<{
      slug: string;
      visibility: PublishedVisibility;
      dashboardId?: Dashboard.Id;
    }>,
  ) => Promise<{ isValid: true } | DashboardSlugValidationFailure>;
};

/** Parameters for publishing a dashboard at a given visibility. */
export type PublishDashboardParams = {
  dashboardId: Dashboard.Id;
  visibility: PublishedVisibility;
  slug?: { action: "set"; value: string } | { action: "clear" };
  /** Configuration and dataset plan reviewed in the share dialog. */
  reviewedPublish?: {
    dashboardConfig: Dashboard.T["config"];
    plan: PublishDatasetsPlan;
  };
  /** Choices from the share dialog. Left out, the stored ones are used. */
  publishSettings?: {
    settings: PublishSettings.T;
    expectedUpdatedAt: string | undefined;
    /** Receives the saved version even when a later publication step fails. */
    onSaved?: (saved: SavedPublishSettings) => void;
  };
};

/**
 * The access one publish depends on. It starts with the datasets known before
 * any row is read, and grows as the snapshot queries report their sources.
 */
export type PublishAccess = {
  /**
   * Whether access to every charted dataset, every dataset the published maps
   * read, and every source a snapshot query has read is still the access it
   * was read under. Nothing may be uploaded or committed once it is not.
   */
  isAccessCurrent: () => boolean;
  /**
   * Adds what a snapshot query read, such as the sources of a charted saved
   * query and of the saved queries nested under it.
   */
  recordSourcesRead: LocationSourcesReadListener;
};

/** The datasets a dashboard's published snapshot depends on. */
export type PublishDatasets = PublishAccess & {
  datasets: Dataset.T[];
  datasetIds: Dataset.Id[];
};

/** Everything a publish needs before it starts writing snapshot objects. */
export type PreparedPublishSnapshot = PublishDatasets & {
  plan: PublishDatasetsPlan;
  /**
   * Datasets whose stored Parquet differs from what a workspace query reads:
   * renamed, cast, or dictionary-converted columns, or filled location
   * columns. A whole-dataset slice of one cannot be copied as is.
   */
  datasetIdsWithColumnReplacements: ReadonlySet<Dataset.Id>;
  /**
   * Required location output column names per bound dataset, resolved strictly
   * by column ID so star-projected slices fail closed when outputs are absent.
   */
  requiredLocationOutputsByDatasetId: Readonly<
    Record<string, readonly string[]>
  >;
  slices: PublishSettings.T["slices"];
  plansByDataset: ReadonlyMap<Dataset.Id, PublishDatasetPlan>;
  derivedSnapshotAssertionContext?: Readonly<{
    settings: PublishSettings.T;
    datasets: readonly Dataset.T[];
    datasetColumns: readonly DatasetColumn.T[];
  }>;
};

/** Options for staging a publish snapshot into its bucket. */
export type StagePublishSnapshotOptions = {
  bucket: SnapshotBucketName;
  dashboard: Dashboard.T;
  logger: ILogger;
  prepared: PreparedPublishSnapshot;
  visibility: PublishedVisibility;
};

/** Options for committing a staged publish onto the dashboard row. */
export type PublishCommitOptions = {
  claimedDashboard: Dashboard.T;
  dashboardId: Dashboard.Id;
  logger: ILogger;
  snapshotRevision: string;
  updateModel: Partial<Dashboard.T>;
  visibility: PublishedVisibility;
};

/** The dashboard mutations layered on top of the generated CRUD client. */
export type DashboardMutations = {
  publishDashboard: (
    params: Readonly<PublishDashboardParams>,
  ) => Promise<Dashboard.T>;
  validateDashboardSlug: (
    options: Readonly<{
      slug: string;
      visibility: PublishedVisibility;
      dashboardId?: Dashboard.Id;
    }>,
  ) => Promise<{ isValid: true } | DashboardSlugValidationFailure>;
  unpublishDashboard: (
    params: Readonly<{ dashboardId: Dashboard.Id }>,
  ) => Promise<Dashboard.T>;
  fullDelete: (params: Readonly<{ id: Dashboard.Id }>) => Promise<void>;
};
