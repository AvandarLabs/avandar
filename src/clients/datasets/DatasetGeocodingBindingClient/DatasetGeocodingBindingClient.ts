import { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

/**
 * Reads and saves how a dataset's addresses are read to find their
 * locations. The flow that finds locations saves the settings before a run;
 * the load step and the dataset page read them.
 */
export const DatasetGeocodingBindingClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "DatasetGeocodingBinding",
    tableName: "datasets__geocoding_bindings",
    dbTablePrimaryKey: "id",
    parsers: DatasetGeocodingBindingParsers,
    queries: ({ clientLogger }) => {
      return {
        /** The dataset's location settings, or undefined when it has none. */
        getByDatasetId: async (
          params: Readonly<{
            datasetId: Dataset.Id;
          }>,
        ): Promise<DatasetGeocodingBinding.T | undefined> => {
          const logger = clientLogger.appendName("getByDatasetId");
          logger.log("Reading location settings", params);
          // Call `getOne` on the finished client so the desktop app can
          // serve this read from its local mirror.
          return await DatasetGeocodingBindingClient.getOne({
            where: { dataset_id: { eq: params.datasetId } },
          });
        },
      };
    },
    mutations: ({ clientLogger, dbClient, parsers }) => {
      return {
        /**
         * Saves the dataset's location settings and returns them. The first
         * save adds the three location columns. A save that changes the
         * address columns or the country deletes the found locations.
         */
        save: async (
          params: Readonly<{
            datasetId: Dataset.Id;
            addressColumnIds: readonly DatasetColumn.Id[];
            countryCode: string;
            language: string;
          }>,
        ): Promise<DatasetGeocodingBinding.T> => {
          const logger = clientLogger.appendName("save");
          logger.log("Saving location settings", {
            datasetId: params.datasetId,
            addressColumnCount: params.addressColumnIds.length,
          });
          const { data } = await dbClient
            .rpc("rpc_datasets__save_geocoding_binding", {
              p_dataset_id: params.datasetId,
              p_address_column_ids: [...params.addressColumnIds],
              p_country_code: params.countryCode,
              p_language: params.language,
            })
            .throwOnError();
          return parsers.fromDBReadToModelRead(data);
        },
      };
    },
  }),
  {
    queryFns: ["getByDatasetId"],
    mutationFns: ["save"],
  },
);
