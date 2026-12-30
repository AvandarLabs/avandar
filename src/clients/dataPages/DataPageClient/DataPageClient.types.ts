import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageParsers } from "$/models/DataPage/DataPageParsers";
import type {
  PublishDatasetPlan,
  PublishDatasetsPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SavedPublishSettings } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsClient";
import type {
  PublishedVisibility,
  SnapshotBucketName,
} from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { ILogger } from "@avandar/logger";
import type { DataPageSlugValidationFailure } from "@sbfn/data-pages/DataPagesRoutes/DataPagesRoutes.types";

/** The client wiring that `createRdbCrudClient` hands to the mutations. */
export type DataPageMutationConfig = {
  clientLogger: ILogger;
  dbClient: AvaSupabaseDBClient;
  parsers: typeof DataPageParsers;
};

/**
 * The mutation config plus the client reads a mutation may perform.
 *
 * Those reads are injected rather than imported so the publish, transition,
 * and cleanup units do not have to import the client they are wired into.
 */
export type DataPageMutationContext = DataPageMutationConfig & {
  getDataPageById: (
    dataPageId: DataPage.Id,
  ) => Promise<DataPage.T | undefined>;
  getPublishSettings: (
    dataPageId: DataPage.Id,
  ) => Promise<SavedPublishSettings>;
  savePublishSettings: (options: {
    dataPageId: DataPage.Id;
    settings: PublishSettings.T;
    expectedUpdatedAt: string | undefined;
  }) => Promise<SavedPublishSettings>;
  validateDataPageSlug: (
    options: Readonly<{
      slug: string;
      visibility: PublishedVisibility;
      dataPageId?: DataPage.Id;
    }>,
  ) => Promise<{ isValid: true } | DataPageSlugValidationFailure>;
};

/** Parameters for publishing a data page at a given visibility. */
export type PublishDataPageParams = {
  dataPageId: DataPage.Id;
  visibility: PublishedVisibility;
  slug?: { action: "set"; value: string } | { action: "clear" };
  /** Configuration and dataset plan reviewed in the share dialog. */
  reviewedPublish?: {
    dataPageConfig: DataPage.T["config"];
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

/** The datasets a data page's published snapshot depends on. */
export type PublishDatasets = {
  datasets: Dataset.T[];
  datasetIds: Dataset.Id[];
};

/** Everything a publish needs before it starts writing snapshot objects. */
export type PreparedPublishSnapshot = PublishDatasets & {
  plan: PublishDatasetsPlan;
  /**
   * Datasets whose column catalog renames or casts a stored column. Their
   * stored Parquet does not have the names and types queries use, so a
   * whole-dataset slice of one cannot be copied as is.
   */
  datasetIdsWithColumnReplacements: ReadonlySet<Dataset.Id>;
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
  dataPage: DataPage.T;
  logger: ILogger;
  prepared: PreparedPublishSnapshot;
  visibility: PublishedVisibility;
};

/** Options for committing a staged publish onto the data page row. */
export type PublishCommitOptions = {
  claimedDataPage: DataPage.T;
  dataPageId: DataPage.Id;
  logger: ILogger;
  snapshotRevision: string;
  updateModel: Partial<DataPage.T>;
  visibility: PublishedVisibility;
};

/** The data page mutations layered on top of the generated CRUD client. */
export type DataPageMutations = {
  publishDataPage: (
    params: Readonly<PublishDataPageParams>,
  ) => Promise<DataPage.T>;
  validateDataPageSlug: (
    options: Readonly<{
      slug: string;
      visibility: PublishedVisibility;
      dataPageId?: DataPage.Id;
    }>,
  ) => Promise<{ isValid: true } | DataPageSlugValidationFailure>;
  unpublishDataPage: (
    params: Readonly<{ dataPageId: DataPage.Id }>,
  ) => Promise<DataPage.T>;
  fullDelete: (params: Readonly<{ id: DataPage.Id }>) => Promise<void>;
};
