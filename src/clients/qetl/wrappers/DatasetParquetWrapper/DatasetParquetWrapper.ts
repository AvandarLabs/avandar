import { where } from "@avandar/utils";
import { match } from "ts-pattern";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { CsvFileDatasetClient } from "@/clients/datasets/source-datasets/CsvFileDatasetClient";
import { PdfFileDatasetClient } from "@/clients/datasets/source-datasets/PdfFileDatasetClient";
import { XlsxFileDatasetClient } from "@/clients/datasets/source-datasets/XlsxFileDatasetClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { downloadOpenDataParquet } from "@/clients/qetl/wrappers/DatasetParquetWrapper/downloadOpenDataParquet";
import { readDatasetRelationSchema } from "@/clients/qetl/wrappers/DatasetParquetWrapper/readDatasetRelationSchema";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RelationCapabilities } from "$/models/relations/RelationCapabilities/RelationCapabilities.types";
import type { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import type {
  AcquiredRelation,
  SourceWrapper,
} from "$/models/relations/SourceWrapper/SourceWrapper.types";
import type {
  ApiOpenDataOptions,
  FetchedParquet,
} from "@/clients/qetl/wrappers/DatasetParquetWrapper/downloadOpenDataParquet";

type DatasetRef = Extract<RelationRef.T, { kind: "dataset" }>;

const CAPABILITIES = {
  relations: "single",
  acquisitionUnit: { kind: "whole-relation" },

  /**
   * A Parquet blob in storage, or at a catalog URL, answers no questions: it
   * is downloaded whole and filtered locally. Declaring `none` is what tells
   * the mediator to acquire rather than to ask, and it is why this wrapper has
   * no `pushDown`.
   */
  predicatePushdown: "none",
  aggregatePushdown: false,
  wholeRelationAcquirable: "yes",
  maxRowsPerCall: "unbounded",
  maxBytesPerCall: "unbounded",

  /**
   * Stored Parquet carries no version we read. An API-backed catalog listing
   * does produce a token, which `acquire` returns on that path; the uploaded
   * file types still report none.
   */
  freshnessSignal: "none",

  /**
   * Parquet row order is stable for a given blob but carries no key, so rows
   * are identified by position only.
   */
  rowIdentity: "positional",

  /** One download produces the whole relation, so there is one snapshot. */
  multiCallAtomicity: true,
  quotaScope: { kind: "none" },
  grantedScope: [],
} satisfies RelationCapabilities;

type DatasetParquetWrapperOptions = {
  /**
   * Fetches one dataset's Parquet bytes. Defaults to the storage and catalog
   * download path the relation loader already uses; injected so a test can
   * drive
   * `acquire` without any client.
   */
  fetchParquet?: (ref: DatasetRef) => Promise<Blob>;

  /**
   * Resolves a dataset record. Injected so a caller that has already read the
   * dataset can hand it over rather than paying for a second read: the relation
   * loader resolves every relation to its dataset before acquisition begins,
   * and
   * re-reading here would add a query the old dispatch never made.
   */
  getDataset?: (id: Dataset.Id) => Promise<Dataset.T>;
} & ApiOpenDataOptions;

/**
 * Reads one dataset through the cached client.
 *
 * `getAll` with an `in` filter rather than `getById`, because that is the shape
 * every other caller of this client uses, including the relation loader this
 * wrapper replaced. The distinction is not cosmetic: `getById` is not part of
 * the surface `withEnsureQueryData()` exposes.
 */
async function _getDataset(datasetId: Dataset.Id): Promise<Dataset.T> {
  const datasets = await LocationReadScope.runRefusableRead({
    datasetIds: [datasetId],
    read: () => {
      return DatasetClient.withCache(AvaQueryClient)
        .withEnsureQueryData()
        .getAll(where("id", "in", [datasetId]));
    },
  });
  const dataset = datasets[0];
  if (!dataset) {
    throw new Error(`Dataset '${datasetId}' does not exist`);
  }
  return dataset;
}

type StoredFileSourceType = "csv_file" | "xlsx_file" | "pdf_file";

/**
 * The Parquet this device made from an uploaded file, if it has finished
 * making it. After a reload the transcode that makes it may still be running,
 * so a running transcode is awaited first.
 */
async function _findLocalParquet(
  datasetId: Dataset.Id,
): Promise<Blob | undefined> {
  if (ImportJobsManager.getJob(datasetId)?.status === "running") {
    await ImportJobsManager.waitForCompletion(datasetId);
  }
  const localDataset = await LocalDatasetClient.getById({ id: datasetId });
  return localDataset?.parseStatus === "ready"
    ? localDataset.parquetData
    : undefined;
}

/** Whether an uploaded file's source record says it was never stored. */
async function _isKeptOffline(options: {
  datasetId: Dataset.Id;
  sourceType: StoredFileSourceType;
}): Promise<boolean> {
  const sourceClient = match(options.sourceType)
    .with("csv_file", () => {
      return CsvFileDatasetClient;
    })
    .with("xlsx_file", () => {
      return XlsxFileDatasetClient;
    })
    .with("pdf_file", () => {
      return PdfFileDatasetClient;
    })
    .exhaustive();
  const sourceDatasets = await LocationReadScope.runRefusableRead({
    datasetIds: [options.datasetId],
    read: (): Promise<ReadonlyArray<{ isInCloudStorage: boolean }>> => {
      return sourceClient
        .withCache(AvaQueryClient)
        .withEnsureQueryData()
        .getAll(where("dataset_id", "in", [options.datasetId]));
    },
  });
  return sourceDatasets[0]?.isInCloudStorage === false;
}

/**
 * Reads an uploaded-file dataset's Parquet. A file kept offline has no stored
 * copy, so this device's copy is the only one. Any other file is downloaded,
 * and this device's copy answers when the download fails: offline, or when a
 * cached source record has not yet seen the file made offline-only. It never
 * answers for a download the server refused.
 */
async function _readStoredFileParquet(options: {
  dataset: Readonly<Dataset.T>;
  sourceType: StoredFileSourceType;
}): Promise<Blob> {
  const { dataset, sourceType } = options;
  if (await _isKeptOffline({ datasetId: dataset.id, sourceType })) {
    const localParquet = await _findLocalParquet(dataset.id);
    if (!localParquet) {
      throw new Error(
        `The ${sourceType} dataset '${dataset.id}' (${dataset.name}) is kept offline, and this device has no copy of its rows`,
      );
    }
    return localParquet;
  }
  try {
    return await LocationReadScope.runRefusableRead({
      datasetIds: [dataset.id],
      read: () => {
        return DatasetParquetStorageClient.downloadDataset({
          datasetId: dataset.id,
          workspaceId: dataset.workspaceId,
          throwIfNotFound: true,
        });
      },
    });
  } catch (downloadError) {
    if (getRefusedReadStatusFromError(downloadError) !== undefined) {
      throw downloadError;
    }
    const localParquet = await _findLocalParquet(dataset.id);
    if (!localParquet) {
      throw new Error(
        `Failed to download data for ${sourceType} dataset '${dataset.id}' (${dataset.name})`,
        { cause: downloadError },
      );
    }
    return localParquet;
  }
}

async function _fetchParquetFromSource(options: {
  ref: DatasetRef;
  getDataset: (id: Dataset.Id) => Promise<Dataset.T>;
  apiOptions: Readonly<ApiOpenDataOptions>;
}): Promise<FetchedParquet> {
  const dataset = await options.getDataset(options.ref.id);
  return match(dataset.sourceType)
    .with("csv_file", "xlsx_file", "pdf_file", async (sourceType) => {
      return {
        parquetBlob: await _readStoredFileParquet({ dataset, sourceType }),
        sourceVersion: undefined,
      };
    })
    .with("open_data", () => {
      return downloadOpenDataParquet({
        dataset,
        apiOptions: options.apiOptions,
      });
    })
    .with("virtual", "google_sheets", "postgres_table", (sourceType) => {
      throw new Error(
        `Dataset '${options.ref.id}' is a ${sourceType} dataset, which the dataset Parquet wrapper does not acquire`,
      );
    })
    .exhaustive();
}

/**
 * Acquires the dataset source types whose rows already exist as Parquet:
 * `csv_file`, `xlsx_file`, `pdf_file` and `open_data`. Each is downloaded
 * whole, because none of the four can be asked a question.
 *
 * `handles` narrows on the reference kind alone, which is all a `RelationRef`
 * carries; a dataset's source type is stored, not encoded in its reference, so
 * the registry is what keeps a `virtual` or `google_sheets` dataset from
 * arriving here. When one does, `acquire` refuses rather than guessing.
 */
export function createDatasetParquetWrapper(
  options: Readonly<DatasetParquetWrapperOptions> = {},
): SourceWrapper<DatasetRef> {
  const getDataset = options.getDataset ?? _getDataset;
  const apiOptions = {
    fetchApiOpenDataParquetCopy: options.fetchApiOpenDataParquetCopy,
    mergeParquetParts: options.mergeParquetParts,
  };

  return {
    name: "dataset-parquet",
    capabilities: CAPABILITIES,

    handles: (ref): ref is DatasetRef => {
      return ref.kind === "dataset";
    },

    describe: async (ref) => {
      return await readDatasetRelationSchema(ref.id);
    },

    // The column subset is ignored: these sources project nothing, and a
    // returned superset satisfies the request.
    acquire: async ({ ref }): Promise<AcquiredRelation> => {
      if (options.fetchParquet) {
        return {
          ref,
          parquetBlob: await options.fetchParquet(ref),
          sourceVersion: undefined,
        };
      }
      const fetched = await _fetchParquetFromSource({
        ref,
        getDataset,
        apiOptions,
      });
      return { ref, ...fetched };
    },
  };
}
