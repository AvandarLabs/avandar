import { createLocalDatasetMutations } from "@/clients/datasets/LocalDatasetClient/localDatasetMutations";
import { LocalDatasetSourceCache } from "@/clients/datasets/LocalDatasetClient/LocalDatasetSourceCache";
import { createDexieCrudClient } from "@/clients/dexie/createDexieCrudClient/createDexieCrudClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { LocalDatasetParsers } from "@/models/LocalDataset/LocalDatasetParsers";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type {
  InsertLocalDatasetFn,
  LocalDatasetMutationRecord,
} from "@/clients/datasets/LocalDatasetClient/localDatasetMutations.types";

/**
 * Discards a dataset's locally-materialized data so the next read
 * re-materializes it.
 */
export const dropLocalDatasetData =
  LocalDatasetSourceCache.dropLocalDatasetData;

/** Drops unpinned source-bytes entries until the cache is under budget. */
export const evictSourceCache = LocalDatasetSourceCache.evictSourceCache;

/** Manages datasets persisted in browser storage and loaded into DuckDB. */
export const LocalDatasetClient = createUsableServiceClient(
  createDexieCrudClient({
    db: AvaDexie.DB,
    modelName: "LocalDataset",
    parsers: LocalDatasetParsers,
    mutations: ({ logger }): LocalDatasetMutationRecord => {
      const insertLocalDataset: InsertLocalDatasetFn = (options) => {
        return LocalDatasetClient.insert(options);
      };
      return createLocalDatasetMutations(logger, insertLocalDataset);
    },
  }),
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
