import { createLocalCrudClient } from "@avandar/sync";
import { createLocalDatasetMutations } from "@/clients/datasets/LocalDatasetClient/localDatasetMutations";
import { getLocalStore } from "@/clients/localRecords/getLocalStore";
import { LocalDatasetParsers } from "@/models/LocalDataset/LocalDatasetParsers";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type {
  InsertLocalDatasetFn,
  LocalDatasetMutationRecord,
} from "@/clients/datasets/LocalDatasetClient/localDatasetMutations.types";
import type { LocalDatasetModel } from "@/models/LocalDataset/LocalDataset.types";
import type { LocalCrud, LocalSpec, LocalStore } from "@avandar/sync";
import type { EmptyObject } from "@avandar/utils";

/** How a local dataset row maps to a local record. */
export const LOCAL_DATASET_RECORD_SPEC = {
  parsers: LocalDatasetParsers,
  key: "datasetId",
  personColumn: "userId",
  workspaceColumn: "workspaceId",
  byteFields: ["parquetData", "sourceBytes"],
} as const satisfies Omit<LocalSpec<LocalDatasetModel>, "modelName">;

/**
 * Creates the client of locally stored datasets over any local store, for
 * example one that a test opened for a chosen person.
 */
export function createLocalDatasetClient(
  store: LocalStore,
): LocalCrud<LocalDatasetModel, EmptyObject, LocalDatasetMutationRecord> {
  const client: LocalCrud<
    LocalDatasetModel,
    EmptyObject,
    LocalDatasetMutationRecord
  > = createLocalCrudClient(
    {
      ...LOCAL_DATASET_RECORD_SPEC,
      modelName: "LocalDataset",
      mutations: ({ logger, records }) => {
        const insertLocalDataset: InsertLocalDatasetFn = (options) => {
          return client.insert(options);
        };
        return createLocalDatasetMutations({
          logger,
          records,
          insertLocalDataset,
        });
      },
    },
    store,
  );
  return client;
}

/**
 * Manages datasets kept on this computer and loaded into DuckDB. In the web
 * app a list holds the signed-in person's datasets, and a dataset ID reaches
 * the browser's one copy of that dataset, whoever stored it.
 */
export const LocalDatasetClient = createUsableServiceClient(
  createLocalDatasetClient(getLocalStore()),
  {
    mutationFns: [
      "startCsvImport",
      "startXlsxImport",
      "startPdfImport",
      "resumeImport",
      "dropLocalDataset",
      "fetchCloudDatasetToLocalStorage",
    ],
  },
);
