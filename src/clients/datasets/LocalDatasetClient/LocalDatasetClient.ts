import { createLocalDatasetMutations } from "@/clients/datasets/LocalDatasetClient/localDatasetMutations";
import { createDexieCrudClient } from "@/clients/dexie/createDexieCrudClient/createDexieCrudClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { LocalDatasetParsers } from "@/models/LocalDataset/LocalDatasetParsers";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

export {
  dropLocalDatasetData,
  evictSourceCache,
} from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";

/** Manages datasets persisted in browser storage and loaded into DuckDB. */
export const LocalDatasetClient = createUsableServiceClient(
  createDexieCrudClient({
    db: AvaDexie.DB,
    modelName: "LocalDataset",
    parsers: LocalDatasetParsers,
    mutations: ({ logger }) => {
      return createLocalDatasetMutations(logger, (options) => {
        return LocalDatasetClient.insert(options);
      });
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
