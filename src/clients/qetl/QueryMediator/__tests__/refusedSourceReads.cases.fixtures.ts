/** The reads the refused source read tests send, one case per read. */

import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { capturePublishAccess } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/capturePublishAccess";
import { preparePublishSnapshot } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots";
import { getSnapshotReplacementMetadata } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/snapshotReplacementMetadata";
import { GoogleSheetDatasetProxy } from "@/clients/google/GoogleSheetDatasetProxy/GoogleSheetDatasetProxy";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  LIVE_SOURCE,
  STORED_PARQUET,
} from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import { DASHBOARD } from "@/clients/qetl/QueryMediator/__tests__/refusedSourceReads.rows.fixtures";
import { makeCatalogTestDataset } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { NO_DATASET_LOCATIONS } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { getRelationSources } from "@/clients/qetl/QueryMediator/getRelationSources";
import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { getWrapperForRef } from "@/clients/qetl/RelationRegistry/RelationRegistry";
import { createDefaultRegistry } from "@/clients/qetl/wrappers/createDefaultRegistry";
import { createDatasetParquetWrapper } from "@/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper";
import { readDatasetRelationSchema } from "@/clients/qetl/wrappers/DatasetParquetWrapper/readDatasetRelationSchema";
import { createPostgresTableWrapper } from "@/clients/qetl/wrappers/PostgresTableWrapper/PostgresTableWrapper";
import { createVirtualDatasetWrapper } from "@/clients/qetl/wrappers/VirtualDatasetWrapper/VirtualDatasetWrapper";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import { fetchOpenDataParquetCopy } from "@/lib/openData/fetchOpenDataParquetCopy/fetchOpenDataParquetCopy";
import type { ILogger } from "@avandar/logger";

/** One server read and how to send it. */
export type ReadCase = Readonly<{
  read: string;
  resource: string;
  run: () => Promise<unknown>;
}>;

const SOURCE_REF = { kind: "dataset", id: LOCATED_DATASET_ID } as const;
const WRAPPER_CONTEXT = {
  workspaceId: LOCATED_WORKSPACE_ID,
  logger: createPartialDoubleForTest<ILogger>(console),
} as const;
/** What `acquire` is called with. */
export const ACQUIRE_ARGS = [
  { ref: SOURCE_REF, columns: "all" },
  WRAPPER_CONTEXT,
] as const;
const DESCRIBE_ARGS = [SOURCE_REF, WRAPPER_CONTEXT] as const;

function _rejectUnreachedRead(): Promise<never> {
  throw new Error("The refused read should have stopped this one");
}

function _loadReplacements(): Promise<unknown> {
  return loadColumnReplacements([LOCATED_DATASET_ID], {
    columns: [],
    locations: NO_DATASET_LOCATIONS,
  });
}

function _preparePublish(): Promise<unknown> {
  return preparePublishSnapshot({
    access: capturePublishAccess()(DASHBOARD.workspaceId),
    dashboard: DASHBOARD,
    settings: { version: 1, slices: {} },
    maps: [],
  });
}

/** Reads whose failure a query or publish reports. */
export const REPORTED_READS: readonly ReadCase[] = [
  {
    read: "the dataset rows a query loads",
    resource: "datasets",
    run: () => {
      return getRelationSources([LOCATED_DATASET_ID]);
    },
  },
  {
    read: "the source record of a dataset a query loads",
    resource: "datasets__csv_file",
    run: () => {
      return getRelationSources([LOCATED_DATASET_ID]);
    },
  },
  {
    read: "the dataset row a relation is described from",
    resource: "datasets",
    run: async () => {
      const registry = createDefaultRegistry({
        runParquetQuery: _rejectUnreachedRead,
      });
      return await getWrapperForRef(registry, SOURCE_REF)?.describe(
        ...DESCRIBE_ARGS,
      );
    },
  },
  {
    read: "the columns a relation is described from",
    resource: "dataset_columns",
    run: () => {
      return readDatasetRelationSchema(LOCATED_DATASET_ID);
    },
  },
  {
    read: "a stored file",
    resource: STORED_PARQUET,
    run: async () => {
      return await createDatasetParquetWrapper().acquire?.(...ACQUIRE_ARGS);
    },
  },
  {
    read: "the request for an open data copy",
    resource: LIVE_SOURCE,
    run: async () => {
      return await createDatasetParquetWrapper({
        getDataset: async () => {
          return { ...makeCatalogTestDataset(), sourceType: "open_data" };
        },
        fetchApiOpenDataParquetCopy: fetchOpenDataParquetCopy,
      }).acquire?.(...ACQUIRE_ARGS);
    },
  },
  {
    read: "the SQL of a virtual dataset",
    resource: "datasets__virtual",
    run: async () => {
      return await createVirtualDatasetWrapper({
        runParquetQuery: _rejectUnreachedRead,
      }).acquire?.(...ACQUIRE_ARGS);
    },
  },
  {
    read: "the rows of a Postgres table",
    resource: LIVE_SOURCE,
    run: async () => {
      return await createPostgresTableWrapper({
        readCsv: _rejectUnreachedRead,
      }).acquire?.(...ACQUIRE_ARGS);
    },
  },
  {
    read: "the rows of a Google Sheet",
    resource: LIVE_SOURCE,
    run: () => {
      return GoogleSheetDatasetProxy.fetchCsv({
        datasetId: LOCATED_DATASET_ID,
      });
    },
  },
  {
    read: "the version of a Google Sheet",
    resource: LIVE_SOURCE,
    run: () => {
      return GoogleSheetDatasetProxy.fetchVersion({
        datasetId: LOCATED_DATASET_ID,
      });
    },
  },
  {
    read: "the dataset rows a publish copies",
    resource: "datasets",
    run: _preparePublish,
  },
  {
    read: "the columns a publish copies",
    resource: "dataset_columns",
    run: _preparePublish,
  },
  {
    read: "the converted columns a publish copies",
    resource: "dataset_columns__dictionary_bindings",
    run: () => {
      return getSnapshotReplacementMetadata({
        columns: [],
        datasetIds: [LOCATED_DATASET_ID],
        workspaceId: LOCATED_WORKSPACE_ID,
      });
    },
  },
];

/** Reads a query can do without, so their failure is only logged. */
export const OPTIONAL_READS: readonly ReadCase[] = [
  {
    read: "the definitions of virtual datasets",
    resource: "datasets__virtual",
    run: () => {
      return getVirtualRelationDefinitions([LOCATED_DATASET_ID]);
    },
  },
  {
    read: "the columns to convert",
    resource: "dataset_columns__dictionary_bindings",
    run: _loadReplacements,
  },
  {
    read: "the code lists to convert with",
    resource: "data_dictionaries__code_lists",
    run: _loadReplacements,
  },
];
